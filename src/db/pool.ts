import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { Pool, type PoolClient, type PoolConfig } from 'pg';

export type DbMode = 'cloud_sql' | 'fallback_memory';

declare global {
  // Singleton pool persisted across warm Vercel serverless invocations
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __pgBootstrapPromise: Promise<boolean> | undefined;
  // eslint-disable-next-line no-var
  var __pgBootstrapCompleted: boolean | undefined;
  // eslint-disable-next-line no-var
  var __pgDbMode: DbMode | undefined;
  // eslint-disable-next-line no-var
  var __pgLastError: string | undefined;
  // eslint-disable-next-line no-var
  var __pgLastBootstrapFailedAt: number | undefined;
  // eslint-disable-next-line no-var
  var __pgLastSyncedVersion: number | undefined;
  // eslint-disable-next-line no-var
  var __pgLastSyncedUpdatedAt: string | undefined;
  // eslint-disable-next-line no-var
  var __pgLastVersionCheckAt: number | undefined;
  // eslint-disable-next-line no-var
  var __pgFreshnessSyncPromise: Promise<boolean> | undefined;
}

const PG_BOOTSTRAP_RETRY_BACKOFF_MS = 12_000;
const PG_BOOTSTRAP_ADVISORY_LOCK_KEY = 847291034;
// 150ms read-burst coalesce window applies strictly to GET/non-forced reads.
// Every transactional POST/PUT/PATCH/DELETE uses { force: true } (0ms),
// and every local write immediately invalidates this window via invalidateReadFreshnessWindow().
const PG_READ_FRESHNESS_COALESCE_MS = 150;

export function getLocalRuntimeStateVersion(): number {
  return Number(globalThis.__pgLastSyncedVersion || 0);
}

export function invalidateReadFreshnessWindow(): void {
  globalThis.__pgLastVersionCheckAt = 0;
}

export function markLocalRuntimeStateVersion(
  version: number,
  updatedAt?: string | Date | null,
  options?: { invalidateReadWindow?: boolean }
): void {
  if (Number.isFinite(version) && version >= 0) {
    globalThis.__pgLastSyncedVersion = version;
  }
  if (updatedAt) {
    globalThis.__pgLastSyncedUpdatedAt =
      updatedAt instanceof Date ? updatedAt.toISOString() : String(updatedAt);
  }
  globalThis.__pgLastVersionCheckAt = options?.invalidateReadWindow ? 0 : Date.now();
}

const __poolDirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL_PATH = path.resolve(__poolDirname, '../../sql/cloudsql_schema.sql');

export function isDatabaseConfigured(): boolean {
  const url = (process.env.DATABASE_URL || '').trim();
  const instance = (process.env.INSTANCE_CONNECTION_NAME || '').trim();
  return Boolean(url || instance);
}

export function getDbMode(): DbMode {
  if (!isDatabaseConfigured()) return 'fallback_memory';
  return globalThis.__pgDbMode || 'cloud_sql';
}

export function getDbLastError(): string | null {
  return globalThis.__pgLastError || null;
}

function isLocalOrSocketDatabaseUrl(databaseUrl: string): boolean {
  if (!databaseUrl) return false;
  if (databaseUrl.includes('/cloudsql/')) return true;
  try {
    const parsed = new URL(databaseUrl);
    const hostname = (parsed.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    // Fail-closed: if URL cannot be parsed cleanly, keep TLS enabled
    return false;
  }
}

export function isPgSslEnabled(): boolean {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const instanceConnectionName = (process.env.INSTANCE_CONNECTION_NAME || '').trim();
  if (!databaseUrl && !instanceConnectionName) return false;
  if (
    instanceConnectionName &&
    !databaseUrl.startsWith('postgres://') &&
    !databaseUrl.startsWith('postgresql://')
  ) {
    return false;
  }
  const isLocalOrSocket = isLocalOrSocketDatabaseUrl(databaseUrl);
  if (process.env.DB_SSL === 'false') return false;
  if (process.env.DB_SSL === 'true') return true;
  return !isLocalOrSocket;
}

function buildPoolConfig(): PoolConfig | null {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const instanceConnectionName = (process.env.INSTANCE_CONNECTION_NAME || '').trim();

  if (!databaseUrl && !instanceConnectionName) {
    return null;
  }

  const baseConfig: PoolConfig = {
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 12000,
    allowExitOnIdle: true,
  };

  // Option A: Google Cloud SQL Unix domain socket (/cloudsql/PROJECT:REGION:INSTANCE)
  if (
    instanceConnectionName &&
    !databaseUrl.startsWith('postgres://') &&
    !databaseUrl.startsWith('postgresql://')
  ) {
    return {
      ...baseConfig,
      host: `/cloudsql/${instanceConnectionName}`,
      user: process.env.DB_USER || process.env.PGUSER || 'postgres',
      password: process.env.DB_PASSWORD || process.env.PGPASSWORD || undefined,
      database: process.env.DB_NAME || process.env.PGDATABASE || 'grocemart_erp',
      ssl: false,
    };
  }

  // Option B: Standard PostgreSQL URI (Cloud SQL Public IP, Cloud SQL Proxy, Neon/RDS)
  const isLocalOrSocket = isLocalOrSocketDatabaseUrl(databaseUrl);

  const rejectUnauthorized =
    process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false' || process.env.DB_SSL === 'no-verify'
      ? false
      : true;

  const sslSetting =
    process.env.DB_SSL === 'false'
      ? false
      : process.env.DB_SSL === 'true'
      ? { rejectUnauthorized }
      : isLocalOrSocket
      ? false
      : { rejectUnauthorized };

  return {
    ...baseConfig,
    connectionString: databaseUrl,
    ssl: sslSetting,
  };
}

export function getPgPool(): Pool | null {
  if (!isDatabaseConfigured()) {
    globalThis.__pgDbMode = 'fallback_memory';
    return null;
  }
  if (globalThis.__pgPool) {
    return globalThis.__pgPool;
  }
  const config = buildPoolConfig();
  if (!config) {
    globalThis.__pgDbMode = 'fallback_memory';
    return null;
  }

  const pool = new Pool(config);
  pool.on('error', (err) => {
    console.error('[CloudSQL Pool] Idle client error:', err.message);
    globalThis.__pgLastError = err.message;
  });
  globalThis.__pgPool = pool;
  globalThis.__pgDbMode = 'cloud_sql';
  return pool;
}

/**
 * Execute an ACID PostgreSQL transaction (BEGIN ... COMMIT / ROLLBACK).
 * Returns null only when DATABASE_URL / INSTANCE_CONNECTION_NAME is not configured.
 */
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>
): Promise<T | null> {
  const pool = getPgPool();
  if (!pool) return null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error on closed connection
    }
    throw err;
  } finally {
    client.release();
  }
}

export function loadCanonicalSchemaDdl(): string {
  if (fs.existsSync(SCHEMA_SQL_PATH)) {
    const content = fs.readFileSync(SCHEMA_SQL_PATH, 'utf-8');
    if (content && content.trim().length > 100) {
      return content;
    }
  }
  throw new Error(`Canonical PostgreSQL schema file not found at ${SCHEMA_SQL_PATH}`);
}

export interface ErpSeedSource {
  getInitialStatePayload: () => Record<string, unknown>;
  applyHydratedStatePayload: (payload: Record<string, unknown>) => void;
  getSeedEntities: () => {
    tenant: { id: string; companyName: string; partnerName?: string; defaultLanguage: string };
    branches: Array<{
      id: string;
      code: string;
      name: string;
      city: string;
      outletType: string;
      isActive: boolean;
      isEmergencyClosed: boolean;
    }>;
    users: Array<{
      id: string;
      branchId: string;
      username: string;
      email: string;
      fullName: string;
      passwordHash: string;
      supervisorPinHash?: string;
      role: string;
      roleCode: string;
      divisionLabel: string;
      isActive: boolean;
      hideFinancialCost: boolean;
      themePreference?: string;
      modulePermissions: Record<string, unknown>;
    }>;
    products: Array<{
      sku: string;
      name: string;
      category: string;
      unit: string;
      barcode?: string;
      unitCost: number;
      sellingPrice: number;
      storageZone: string;
      rotationStrategy: string;
      halalStatus: string;
      isConsignment?: boolean;
      reorderPoint: number;
    }>;
    racks: Array<{
      id: string;
      branchId: string;
      rackBinCode: string;
      storageZone: string;
      rackHalalZone: string;
      rotationPolicy: string;
      maxCapacity: number;
      currentOccupancy: number;
      notes?: string;
    }>;
    batches: Array<{
      batchId: string;
      branchId: string;
      sku: string;
      productName: string;
      lotNumber: string;
      rackBinCode?: string;
      storageZone: string;
      rotationStrategy: string;
      receivedDate: string;
      expiryDate: string;
      initialQuantity: number;
      currentStock: number;
      unitCost: number;
      sellingPrice: number;
      markdownDiscountPercent: number;
      markdownRequestStatus?: string;
      isConsignment?: boolean;
      status: string;
    }>;
    systemSettings: {
      defaultLanguage: string;
      coldStorageMode: string;
      activeModules: Record<string, unknown>;
      rbacMatrix: unknown[];
      allowWarehouseStockOpname: boolean;
      coaMapping: Record<string, unknown>;
      businessRules: Record<string, unknown>;
      weightTolerances: unknown[];
      governancePolicy?: Record<string, unknown>;
    };
  };
}

/**
 * Lazy, idempotent schema creation + relational baseline seed on first API request
 * when DATABASE_URL is configured. Falls back cleanly to memory mode if unreachable.
 */
export async function ensureSchemaAndSeed(source: ErpSeedSource): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    globalThis.__pgDbMode = 'fallback_memory';
    return false;
  }
  if (globalThis.__pgBootstrapCompleted) {
    return globalThis.__pgDbMode === 'cloud_sql';
  }
  if (
    globalThis.__pgLastBootstrapFailedAt &&
    Date.now() - globalThis.__pgLastBootstrapFailedAt < PG_BOOTSTRAP_RETRY_BACKOFF_MS
  ) {
    return false;
  }
  if (globalThis.__pgBootstrapPromise) {
    return globalThis.__pgBootstrapPromise;
  }

  globalThis.__pgBootstrapPromise = (async () => {
    const pool = getPgPool();
    if (!pool) {
      globalThis.__pgDbMode = 'fallback_memory';
      return false;
    }

    try {
      // Fast-path: check if schema & primary runtime state already exist before touching DDL or locks.
      // Eliminates redundant CREATE TABLE / DROP TRIGGER execution on warm & concurrent Vercel cold starts.
      try {
        const fastStateRes = await pool.query(
          'SELECT payload, version, updated_at FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
          ['primary_erp_state']
        );
        if (fastStateRes.rows.length > 0 && fastStateRes.rows[0]?.payload) {
          source.applyHydratedStatePayload(fastStateRes.rows[0].payload as Record<string, unknown>);
          markLocalRuntimeStateVersion(
            Number(fastStateRes.rows[0].version || 1),
            fastStateRes.rows[0].updated_at ? String(fastStateRes.rows[0].updated_at) : null
          );
          globalThis.__pgDbMode = 'cloud_sql';
          globalThis.__pgLastError = undefined;
          globalThis.__pgLastBootstrapFailedAt = undefined;
          globalThis.__pgBootstrapCompleted = true;
          console.log(
            `[CloudSQL] Fast-path hydrated runtime state (v${getLocalRuntimeStateVersion()}) without DDL lock.`
          );
          return true;
        }
      } catch (fastErr: unknown) {
        const pgCode = (fastErr as { code?: string })?.code;
        // 42P01 = undefined_table, 42703 = undefined_column -> fall through to advisory-locked bootstrap.
        if (pgCode && pgCode !== '42P01' && pgCode !== '42703') {
          throw fastErr;
        }
      }

      // First-time cold bootstrap serialized across all concurrent Lambda instances via PostgreSQL advisory lock.
      // Prevents concurrent DROP TRIGGER / CREATE TRIGGER / seed INSERT deadlocks on Neon.
      const lockClient = await pool.connect();
      try {
        await lockClient.query('SELECT pg_advisory_lock($1)', [PG_BOOTSTRAP_ADVISORY_LOCK_KEY]);

        let hydratedUnderLock = false;
        try {
          const postLockStateRes = await lockClient.query(
            'SELECT payload, version, updated_at FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
            ['primary_erp_state']
          );
          if (postLockStateRes.rows.length > 0 && postLockStateRes.rows[0]?.payload) {
            source.applyHydratedStatePayload(postLockStateRes.rows[0].payload as Record<string, unknown>);
            markLocalRuntimeStateVersion(
              Number(postLockStateRes.rows[0].version || 1),
              postLockStateRes.rows[0].updated_at ? String(postLockStateRes.rows[0].updated_at) : null
            );
            hydratedUnderLock = true;
          }
        } catch (postLockErr: unknown) {
          const pgCode = (postLockErr as { code?: string })?.code;
          if (pgCode && pgCode !== '42P01' && pgCode !== '42703') {
            throw postLockErr;
          }
        }

        if (!hydratedUnderLock) {
          const ddl = loadCanonicalSchemaDdl();
          await lockClient.query(ddl);

          const stateRes = await lockClient.query(
            'SELECT payload, version, updated_at FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
            ['primary_erp_state']
          );

          if (stateRes.rows.length > 0 && stateRes.rows[0]?.payload) {
            source.applyHydratedStatePayload(stateRes.rows[0].payload as Record<string, unknown>);
            markLocalRuntimeStateVersion(
              Number(stateRes.rows[0].version || 1),
              stateRes.rows[0].updated_at ? String(stateRes.rows[0].updated_at) : null
            );
          } else {
            const entities = source.getSeedEntities();
            await lockClient.query('BEGIN');
            try {
              await lockClient.query(
                `INSERT INTO tenants (id, company_name, partner_name, default_language)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (id) DO NOTHING`,
                [
                  entities.tenant.id,
                  entities.tenant.companyName,
                  entities.tenant.partnerName || null,
                  entities.tenant.defaultLanguage || 'id',
                ]
              );

              for (const br of entities.branches) {
                await lockClient.query(
                  `INSERT INTO branches (id, tenant_id, code, name, city, outlet_type, is_active, is_emergency_closed)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                   ON CONFLICT (id) DO NOTHING`,
                  [
                    br.id,
                    entities.tenant.id,
                    br.code,
                    br.name,
                    br.city,
                    br.outletType,
                    br.isActive,
                    br.isEmergencyClosed,
                  ]
                );
              }

              for (const u of entities.users) {
                await lockClient.query(
                  `INSERT INTO users (
                     id, tenant_id, branch_id, username, email, full_name,
                     password_hash, supervisor_pin_hash, role, role_code,
                     division_label, is_active, hide_financial_cost, theme_preference, module_permissions
                   )
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
                   ON CONFLICT (id) DO NOTHING`,
                  [
                    u.id,
                    entities.tenant.id,
                    u.branchId,
                    u.username,
                    u.email,
                    u.fullName,
                    u.passwordHash,
                    u.supervisorPinHash || null,
                    u.role,
                    u.roleCode,
                    u.divisionLabel,
                    u.isActive,
                    u.hideFinancialCost,
                    u.themePreference || 'emerald-night',
                    JSON.stringify(u.modulePermissions || {}),
                  ]
                );
              }

              await lockClient.query(
                `INSERT INTO system_settings (
                   tenant_id, default_language, cold_storage_mode, active_modules,
                   rbac_matrix, allow_warehouse_stock_opname, coa_mapping,
                   business_rules, weight_tolerances, governance_policy
                 )
                 VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb)
                 ON CONFLICT (tenant_id) DO NOTHING`,
                [
                  entities.tenant.id,
                  entities.systemSettings.defaultLanguage,
                  entities.systemSettings.coldStorageMode,
                  JSON.stringify(entities.systemSettings.activeModules || {}),
                  JSON.stringify(entities.systemSettings.rbacMatrix || []),
                  entities.systemSettings.allowWarehouseStockOpname,
                  JSON.stringify(entities.systemSettings.coaMapping || {}),
                  JSON.stringify(entities.systemSettings.businessRules || {}),
                  JSON.stringify(entities.systemSettings.weightTolerances || []),
                  JSON.stringify(entities.systemSettings.governancePolicy || {}),
                ]
              );

              for (const p of entities.products) {
                await lockClient.query(
                  `INSERT INTO products (
                     sku, tenant_id, name, category, unit, base_uom, barcode,
                     unit_cost, selling_price, storage_zone, rotation_strategy,
                     halal_status, is_consignment, reorder_point
                   )
                   VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                   ON CONFLICT (sku) DO NOTHING`,
                  [
                    p.sku,
                    entities.tenant.id,
                    p.name,
                    p.category,
                    p.unit,
                    p.barcode || null,
                    p.unitCost,
                    p.sellingPrice,
                    p.storageZone,
                    p.rotationStrategy,
                    p.halalStatus,
                    Boolean(p.isConsignment),
                    p.reorderPoint,
                  ]
                );
              }

              const branchIds = new Set(entities.branches.map((b) => b.id));
              for (const r of entities.racks) {
                if (!branchIds.has(r.branchId)) continue;
                await lockClient.query(
                  `INSERT INTO racks (
                     id, branch_id, rack_bin_code, storage_zone, rack_halal_zone,
                     rotation_policy, max_capacity, current_occupancy, notes
                   )
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                   ON CONFLICT (id) DO NOTHING`,
                  [
                    r.id,
                    r.branchId,
                    r.rackBinCode,
                    r.storageZone,
                    r.rackHalalZone,
                    r.rotationPolicy,
                    r.maxCapacity,
                    r.currentOccupancy,
                    r.notes || null,
                  ]
                );
              }

              const productSkus = new Set(entities.products.map((p) => p.sku));
              for (const b of entities.batches) {
                if (!branchIds.has(b.branchId) || !productSkus.has(b.sku)) continue;
                await lockClient.query(
                  `INSERT INTO batches (
                     batch_id, branch_id, sku, product_name, lot_number, rack_bin_code,
                     storage_zone, rotation_strategy, received_date, expiry_date,
                     initial_quantity, current_stock, unit_cost, selling_price,
                     markdown_discount_percent, markdown_request_status, is_consignment, status
                   )
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
                   ON CONFLICT (batch_id) DO NOTHING`,
                  [
                    b.batchId,
                    b.branchId,
                    b.sku,
                    b.productName,
                    b.lotNumber,
                    b.rackBinCode || null,
                    b.storageZone,
                    b.rotationStrategy,
                    b.receivedDate,
                    b.expiryDate,
                    b.initialQuantity,
                    Math.max(0, b.currentStock),
                    b.unitCost,
                    b.sellingPrice,
                    b.markdownDiscountPercent,
                    b.markdownRequestStatus || null,
                    Boolean(b.isConsignment),
                    b.status,
                  ]
                );
              }

              const insertedState = await lockClient.query(
                `INSERT INTO erp_runtime_state (state_key, payload, version, updated_at)
                 VALUES ($1, $2::jsonb, 1, NOW())
                 ON CONFLICT (state_key) DO NOTHING
                 RETURNING version, updated_at`,
                ['primary_erp_state', JSON.stringify(source.getInitialStatePayload())]
              );
              await lockClient.query('COMMIT');
              if (insertedState.rows.length > 0) {
                markLocalRuntimeStateVersion(
                  Number(insertedState.rows[0].version || 1),
                  insertedState.rows[0].updated_at ? String(insertedState.rows[0].updated_at) : null
                );
              } else {
                markLocalRuntimeStateVersion(1, new Date().toISOString());
              }
            } catch (seedErr) {
              await lockClient.query('ROLLBACK').catch(() => {});
              throw seedErr;
            }
          }
        }
      } finally {
        await lockClient.query('SELECT pg_advisory_unlock($1)', [PG_BOOTSTRAP_ADVISORY_LOCK_KEY]).catch(() => {});
        lockClient.release();
      }

      globalThis.__pgDbMode = 'cloud_sql';
      globalThis.__pgLastError = undefined;
      globalThis.__pgLastBootstrapFailedAt = undefined;
      globalThis.__pgBootstrapCompleted = true;
      console.log('[CloudSQL] Canonical PostgreSQL schema verified and state synchronized.');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      globalThis.__pgLastError = msg;
      globalThis.__pgBootstrapCompleted = false;
      const isProdOrVercel = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
      if (isProdOrVercel) {
        console.error('[CloudSQL] FATAL: PostgreSQL bootstrap failed in production/Vercel (fail-fast):', msg);
        throw err;
      }
      console.warn(
        `[CloudSQL] PostgreSQL unavailable, using seeded fallback memory mode (auto-retry in ${Math.round(
          PG_BOOTSTRAP_RETRY_BACKOFF_MS / 1000
        )}s):`,
        msg
      );
      globalThis.__pgDbMode = 'fallback_memory';
      globalThis.__pgLastBootstrapFailedAt = Date.now();
      return false;
    } finally {
      globalThis.__pgBootstrapPromise = undefined;
    }
  })();

  return globalThis.__pgBootstrapPromise;
}

let activeInProcessMutations = 0;
let activeMutationWaiters: Array<() => void> = [];

export function beginInProcessRuntimeMutation(): () => void {
  activeInProcessMutations += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeInProcessMutations = Math.max(0, activeInProcessMutations - 1);
    if (activeInProcessMutations === 0 && activeMutationWaiters.length > 0) {
      const waiters = activeMutationWaiters;
      activeMutationWaiters = [];
      waiters.forEach((resolve) => resolve());
    }
  };
}

export async function waitForActiveRuntimeMutations(timeoutMs: number = 15000): Promise<void> {
  if (activeInProcessMutations === 0) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    activeMutationWaiters.push(() => {
      clearTimeout(timer);
      done();
    });
  });
}

/**
 * Cross-instance serverless freshness synchronizer.
 * Checks lightweight `version`/`updated_at` in `erp_runtime_state` and re-hydrates RAM whenever
 * another Vercel container has committed a newer write. Prevents split-brain stale KPI reads
 * and stale container overwrites. Serializes against active in-process mutations and fails closed on DB error.
 */
export async function ensureLatestRuntimeStateFromDb(
  applyHydratedStatePayload: (payload: Record<string, unknown>) => void,
  options?: { force?: boolean }
): Promise<boolean> {
  if (!isDatabaseConfigured() || getDbMode() !== 'cloud_sql') return false;
  const pool = getPgPool();
  if (!pool) {
    const err = new Error('PostgreSQL pool unavailable during freshness sync (fail-closed).') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 503;
    err.code = 'DB_FRESHNESS_SYNC_FAILED';
    throw err;
  }

  // Wait for any in-flight local mutating request on this container before mutating shared RAM
  await waitForActiveRuntimeMutations();

  const force = Boolean(options?.force);
  const now = Date.now();
  if (
    !force &&
    globalThis.__pgLastVersionCheckAt &&
    now - globalThis.__pgLastVersionCheckAt < PG_READ_FRESHNESS_COALESCE_MS
  ) {
    return false;
  }

  if (globalThis.__pgFreshnessSyncPromise) {
    return globalThis.__pgFreshnessSyncPromise;
  }

  globalThis.__pgFreshnessSyncPromise = (async () => {
    try {
      const metaRes = await pool.query(
        'SELECT version, updated_at FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
        ['primary_erp_state']
      );
      globalThis.__pgLastVersionCheckAt = Date.now();
      if (metaRes.rows.length === 0) return false;

      const remoteVersion = Number(metaRes.rows[0].version || 0);
      const remoteUpdatedAt = metaRes.rows[0].updated_at
        ? String(metaRes.rows[0].updated_at)
        : '';
      const localVersion = Number(globalThis.__pgLastSyncedVersion || 0);
      const localUpdatedAt = String(globalThis.__pgLastSyncedUpdatedAt || '');

      const isStale =
        remoteVersion !== localVersion ||
        (remoteVersion === localVersion && remoteUpdatedAt !== '' && remoteUpdatedAt !== localUpdatedAt);

      if (!isStale) {
        return false;
      }

      const fullRes = await pool.query(
        'SELECT payload, version, updated_at FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
        ['primary_erp_state']
      );
      if (fullRes.rows.length > 0 && fullRes.rows[0]?.payload) {
        // Re-check that no mutation entered while awaiting DB I/O before applying hydrated RAM state
        await waitForActiveRuntimeMutations();
        applyHydratedStatePayload(fullRes.rows[0].payload as Record<string, unknown>);
        markLocalRuntimeStateVersion(
          Number(fullRes.rows[0].version || remoteVersion),
          fullRes.rows[0].updated_at ? String(fullRes.rows[0].updated_at) : remoteUpdatedAt
        );
        return true;
      }
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      globalThis.__pgLastError = msg;
      console.error('[CloudSQL] Cross-instance freshness sync failed (fail-closed):', msg);
      const syncErr = new Error(`Database freshness sync failed: ${msg}`) as Error & {
        statusCode?: number;
        code?: string;
      };
      syncErr.statusCode = 503;
      syncErr.code = 'DB_FRESHNESS_SYNC_FAILED';
      throw syncErr;
    } finally {
      globalThis.__pgFreshnessSyncPromise = undefined;
    }
  })();

  return globalThis.__pgFreshnessSyncPromise;
}

export interface SyncIdempotencyRow {
  client_mutation_id: string;
  entity_type: string;
  branch_id: string | null;
  user_id: string | null;
  status: string;
  response_json: unknown;
  processed_at: string;
}

export async function lookupSyncIdempotencyLog(
  clientMutationId: string,
  client?: PoolClient
): Promise<SyncIdempotencyRow | null> {
  if (getDbMode() !== 'cloud_sql') return null;
  const executor = client || getPgPool();
  if (!executor) {
    const err = new Error('PostgreSQL executor unavailable for idempotency lookup (fail-closed).') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 503;
    err.code = 'IDEMPOTENCY_STORE_UNAVAILABLE';
    throw err;
  }
  try {
    const res = await executor.query<SyncIdempotencyRow>(
      `SELECT client_mutation_id, entity_type, branch_id, user_id, status, response_json, processed_at
       FROM sync_idempotency_log
       WHERE client_mutation_id = $1
       LIMIT 1`,
      [clientMutationId]
    );
    return res.rows[0] || null;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[CloudSQL] Sync idempotency lookup failed (fail-closed):', msg);
    const idempErr = new Error(`Idempotency store lookup failed: ${msg}`) as Error & {
      statusCode?: number;
      code?: string;
    };
    idempErr.statusCode = 503;
    idempErr.code = 'IDEMPOTENCY_STORE_UNAVAILABLE';
    throw idempErr;
  }
}

export function canonicalizeJsonValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (Array.isArray(val)) return val.map(canonicalizeJsonValue);
  if (typeof val === 'object') {
    if (val instanceof Date) return val.toISOString();
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      const v = (val as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = canonicalizeJsonValue(v);
      }
    }
    return out;
  }
  return val;
}

export function computeCanonicalPayloadHash(payload: unknown): string {
  const canonical = JSON.stringify(canonicalizeJsonValue(payload ?? {}));
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export async function saveSyncIdempotencyLog(
  record: {
    clientMutationId: string;
    entityType: string;
    branchId?: string | null;
    userId?: string | null;
    status: string;
    responseJson: unknown;
    payloadHash?: string;
  },
  client?: PoolClient
): Promise<boolean> {
  if (getDbMode() !== 'cloud_sql') return false;
  const executor = client || getPgPool();
  if (!executor) return false;
  const persistedJson =
    record.payloadHash &&
    record.responseJson &&
    typeof record.responseJson === 'object' &&
    !Array.isArray(record.responseJson)
      ? { ...(record.responseJson as Record<string, unknown>), __payloadHash: record.payloadHash }
      : record.payloadHash
      ? { value: record.responseJson ?? null, __payloadHash: record.payloadHash }
      : record.responseJson ?? {};
  try {
    await executor.query(
      `INSERT INTO sync_idempotency_log (client_mutation_id, entity_type, branch_id, user_id, status, response_json, processed_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
       ON CONFLICT (client_mutation_id) DO UPDATE SET
         status = EXCLUDED.status,
         response_json = EXCLUDED.response_json,
         processed_at = NOW()`,
      [
        record.clientMutationId,
        record.entityType,
        record.branchId || null,
        record.userId || null,
        record.status,
        JSON.stringify(persistedJson),
      ]
    );
    return true;
  } catch (err: unknown) {
    console.warn('[CloudSQL] Sync idempotency insert notice:', err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Atomically claim a client_mutation_id before executing a mutating handler.
 * Returns { claimed: true } if this request acquired the unique lock; otherwise returns
 * { claimed: false, existing, payloadMismatch } with the prior row (either PROCESSING or SYNCED).
 */
export function normalizeIdempotencyClientKey(scope: string, rawKey: string): string {
  const cleanKey = String(rawKey || '').trim();
  if (!cleanKey) return '';
  const cleanScope = String(scope || 'sync_batch').trim().toLowerCase().replace(/[^a-z0-9_:-]+/g, '_');
  const prefix = `${cleanScope}:`;
  return cleanKey.startsWith(prefix) ? cleanKey : `${prefix}${cleanKey}`;
}

export async function claimSyncIdempotencyLog(
  record: {
    clientMutationId: string;
    entityType: string;
    branchId?: string | null;
    userId?: string | null;
    payloadHash?: string;
  },
  client?: PoolClient
): Promise<{ claimed: boolean; existing?: SyncIdempotencyRow | null; payloadMismatch?: boolean }> {
  if (getDbMode() !== 'cloud_sql') return { claimed: true };
  const executor = client || getPgPool();
  if (!executor) {
    const err = new Error('Penyimpanan idempotensi PostgreSQL tidak tersedia (fail-closed).') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 503;
    err.code = 'IDEMPOTENCY_STORE_UNAVAILABLE';
    throw err;
  }
  const scopedClientMutationId = record.clientMutationId.includes(':')
    ? record.clientMutationId.trim()
    : normalizeIdempotencyClientKey('sync_batch', record.clientMutationId);
  const initialJson = JSON.stringify(record.payloadHash ? { __payloadHash: record.payloadHash } : {});
  // Atomically acquire new key OR reclaim stale PROCESSING row older than 120 seconds (TTL reaper)
  const inserted = await executor.query<{ client_mutation_id: string }>(
    `INSERT INTO sync_idempotency_log (client_mutation_id, entity_type, branch_id, user_id, status, response_json, processed_at)
     VALUES ($1, $2, $3, $4, 'PROCESSING', $5::jsonb, NOW())
     ON CONFLICT (client_mutation_id) DO UPDATE
       SET entity_type = EXCLUDED.entity_type,
           branch_id = EXCLUDED.branch_id,
           user_id = EXCLUDED.user_id,
           status = 'PROCESSING',
           response_json = EXCLUDED.response_json,
           processed_at = NOW()
       WHERE sync_idempotency_log.status = 'PROCESSING'
         AND sync_idempotency_log.processed_at < NOW() - INTERVAL '120 seconds'
     RETURNING client_mutation_id`,
    [
      scopedClientMutationId,
      record.entityType,
      record.branchId || null,
      record.userId || null,
      initialJson,
    ]
  );
  if (inserted.rows.length > 0) {
    return { claimed: true };
  }
  const existing = await lookupSyncIdempotencyLog(scopedClientMutationId, client);
  const existingObj =
    existing?.response_json && typeof existing.response_json === 'object' && !Array.isArray(existing.response_json)
      ? (existing.response_json as Record<string, unknown>)
      : null;
  const existingPayloadHash =
    typeof existingObj?.__payloadHash === 'string' ? existingObj.__payloadHash : undefined;
  const payloadMismatch = Boolean(
    record.payloadHash && existingPayloadHash && existingPayloadHash !== record.payloadHash
  );
  return { claimed: false, existing, payloadMismatch };
}

/**
 * Release an in-flight PROCESSING claim when execution fails so valid retries are not permanently blocked.
 */
export async function releaseSyncIdempotencyClaim(
  clientMutationId: string,
  client?: PoolClient
): Promise<void> {
  if (getDbMode() !== 'cloud_sql') return;
  const executor = client || getPgPool();
  if (!executor) return;
  try {
    await executor.query(
      `DELETE FROM sync_idempotency_log
       WHERE client_mutation_id = $1 AND status = 'PROCESSING'`,
      [clientMutationId]
    );
  } catch (err: unknown) {
    console.warn('[CloudSQL] Sync idempotency release notice:', err instanceof Error ? err.message : err);
  }
}

/**
 * Lightweight single-row per-user theme preference update (zero full-state sync overhead).
 */
export async function updateUserThemePreferenceInDb(
  userId: string,
  themePreference: string
): Promise<boolean> {
  if (getDbMode() !== 'cloud_sql') return false;
  const pool = getPgPool();
  if (!pool) return false;
  const res = await pool.query(
    `UPDATE users
        SET theme_preference = $1,
            updated_at = NOW()
      WHERE id = $2`,
    [themePreference, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

/**
 * Lightweight connectivity ping used by /api/health?warm=1 to wake Neon compute
 * while the user is typing credentials on the login page.
 */
export async function pingDbLightweight(): Promise<boolean> {
  if (!isDatabaseConfigured() || getDbMode() !== 'cloud_sql') return false;
  const pool = getPgPool();
  if (!pool) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Lightweight single-row audit insert for login events so authentication never blocks on
 * or triggers a full erp_runtime_state JSONB rewrite / syncFullErpStateRelational().
 */
export async function insertLoginAuditLogDirect(entry: {
  id: string;
  branchId: string;
  module: string;
  action: string;
  referenceId?: string | null;
  actorId?: string | null;
  actorName: string;
  actorRole?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<boolean> {
  if (!isDatabaseConfigured() || getDbMode() !== 'cloud_sql') return false;
  const pool = getPgPool();
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO audit_logs (
         id, branch_id, module, action, reference_id, actor_id, actor_name, actor_role, summary, metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.branchId || 'ALL',
        entry.module,
        entry.action,
        entry.referenceId || null,
        entry.actorId || null,
        entry.actorName,
        entry.actorRole || null,
        entry.summary,
        JSON.stringify(entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {}),
      ]
    );
    return true;
  } catch {
    return false;
  }
}



