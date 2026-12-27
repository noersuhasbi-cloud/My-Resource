import fs from 'fs';
import path from 'path';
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

export function isPgSslEnabled(): boolean {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const instanceConnectionName = (process.env.INSTANCE_CONNECTION_NAME || '').trim();
  if (!databaseUrl && !instanceConnectionName) return false;
  if (instanceConnectionName && !databaseUrl.startsWith('postgres://') && !databaseUrl.startsWith('postgresql://')) {
    return false;
  }
  const isLocalOrSocket =
    databaseUrl.includes('localhost') ||
    databaseUrl.includes('127.0.0.1') ||
    databaseUrl.includes('/cloudsql/');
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
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
  };

  // Option A: Google Cloud SQL Unix domain socket (/cloudsql/PROJECT:REGION:INSTANCE)
  if (instanceConnectionName && !databaseUrl.startsWith('postgres://') && !databaseUrl.startsWith('postgresql://')) {
    return {
      ...baseConfig,
      host: `/cloudsql/${instanceConnectionName}`,
      user: process.env.DB_USER || process.env.PGUSER || 'postgres',
      password: process.env.DB_PASSWORD || process.env.PGPASSWORD || undefined,
      database: process.env.DB_NAME || process.env.PGDATABASE || 'grocemart_erp',
      ssl: false,
    };
  }

  // Option B: Standard PostgreSQL URI (Cloud SQL Public IP, Cloud SQL Proxy, Neon/Supabase/RDS)
  const isLocalOrSocket =
    databaseUrl.includes('localhost') ||
    databaseUrl.includes('127.0.0.1') ||
    databaseUrl.includes('/cloudsql/');

  const sslSetting =
    process.env.DB_SSL === 'false'
      ? false
      : process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: false }
      : isLocalOrSocket
      ? false
      : { rejectUnauthorized: false };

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
 * Used for multi-step operations: FEFO deduction, GR confirmation, Waste approval,
 * Stock Adjustment, and Blind POS Shift close.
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

const EMBEDDED_FALLBACK_DDL = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  legal_name TEXT,
  partner_name TEXT,
  tax_id TEXT,
  default_language VARCHAR(5) NOT NULL DEFAULT 'id',
  license_mode TEXT NOT NULL DEFAULT 'ENTERPRISE_PRODUCTION',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Jakarta',
  outlet_type TEXT NOT NULL DEFAULT 'RETAIL_STORE',
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_emergency_closed BOOLEAN NOT NULL DEFAULT FALSE,
  schedule_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  role_code TEXT NOT NULL,
  division_label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  hide_financial_cost BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_language VARCHAR(5),
  module_permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS system_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  default_language VARCHAR(5) NOT NULL DEFAULT 'id',
  cold_storage_mode TEXT NOT NULL DEFAULT 'manual_log',
  active_modules JSONB NOT NULL DEFAULT '{}'::jsonb,
  rbac_matrix JSONB NOT NULL DEFAULT '[]'::jsonb,
  allow_warehouse_stock_opname BOOLEAN NOT NULL DEFAULT TRUE,
  coa_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  weight_tolerances JSONB NOT NULL DEFAULT '[]'::jsonb,
  erp_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pcs',
  barcode TEXT,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  storage_zone TEXT NOT NULL DEFAULT 'ambient_dry',
  rotation_strategy TEXT NOT NULL DEFAULT 'FEFO',
  halal_status TEXT NOT NULL DEFAULT 'HALAL_CERTIFIED',
  tax_category TEXT NOT NULL DEFAULT 'PPN_EXEMPT_STAPLE',
  reorder_point INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS racks (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  rack_bin_code TEXT NOT NULL,
  storage_zone TEXT NOT NULL,
  rack_halal_zone TEXT NOT NULL DEFAULT 'HALAL_DEDICATED',
  rotation_policy TEXT NOT NULL DEFAULT 'STRICT_FEFO',
  max_capacity INTEGER NOT NULL DEFAULT 250,
  current_occupancy INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(branch_id, rack_bin_code)
);
CREATE TABLE IF NOT EXISTS batches (
  batch_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL REFERENCES products(sku) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  lot_number TEXT NOT NULL,
  rack_bin_code TEXT,
  storage_zone TEXT NOT NULL DEFAULT 'cold_chilled',
  rotation_strategy TEXT NOT NULL DEFAULT 'FEFO',
  received_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_date TIMESTAMPTZ NOT NULL,
  initial_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  current_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  markdown_discount_percent INTEGER NOT NULL DEFAULT 0,
  markdown_request_status TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS stock_quants (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL REFERENCES products(sku) ON DELETE RESTRICT,
  rack_bin_code TEXT,
  physical_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (physical_stock >= 0),
  reserved_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  available_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
  quarantine_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(branch_id, sku)
);
CREATE TABLE IF NOT EXISTS stock_ledger (
  entry_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  batch_id TEXT,
  lot_number TEXT,
  movement_type TEXT NOT NULL,
  delta_base_qty NUMERIC(14,3) NOT NULL,
  balance_after_qty NUMERIC(14,3) NOT NULL,
  unit_cost_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_doc TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS waste_logs (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  batch_id TEXT,
  product_name TEXT NOT NULL,
  quantity NUMERIC(14,3) NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pcs',
  reason_code TEXT NOT NULL,
  loss_value_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  approval_status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  reported_by TEXT NOT NULL,
  approved_by TEXT,
  photo_evidence_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS markdown_requests (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  suggested_discount_percent INTEGER NOT NULL,
  routing_target TEXT NOT NULL,
  notify_pos_on_approval BOOLEAN NOT NULL DEFAULT TRUE,
  ready_for_front_rack BOOLEAN NOT NULL DEFAULT TRUE,
  target_rack_bin_code TEXT,
  condition_note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_MARKDOWN_APPROVAL',
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SENT',
  total_amount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_delivery_date TIMESTAMPTZ,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS goods_receipts (
  id TEXT PRIMARY KEY,
  gr_number TEXT NOT NULL UNIQUE,
  po_id TEXT REFERENCES purchase_orders(id) ON DELETE SET NULL,
  po_number TEXT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  received_by TEXT NOT NULL,
  cold_chain_temp_c NUMERIC(5,2),
  total_received_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_received_value_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  gl_voucher_ref TEXT,
  status TEXT NOT NULL DEFAULT 'RECEIVED',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS stock_transfers (
  id TEXT PRIMARY KEY,
  transfer_number TEXT NOT NULL UNIQUE,
  source_branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  target_branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'REQUESTED',
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS stock_opnames (
  id TEXT PRIMARY KEY,
  opname_number TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  zone_scope TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  counted_by TEXT NOT NULL,
  approved_by TEXT,
  lines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  variance_value_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS returnable_containers (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  container_code TEXT NOT NULL,
  container_type TEXT NOT NULL,
  counterparty_name TEXT NOT NULL,
  qty_issued INTEGER NOT NULL DEFAULT 0,
  qty_returned INTEGER NOT NULL DEFAULT 0,
  deposit_value_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OUTSTANDING',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS pos_shifts (
  shift_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  register_id TEXT NOT NULL,
  cashier_id TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  opening_float_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_cash_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  blind_counted_cash_idr NUMERIC(14,2),
  variance_idr NUMERIC(14,2),
  denominations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS coa_journals (
  id TEXT PRIMARY KEY,
  voucher_number TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  debit_idr NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (debit_idr >= 0),
  credit_idr NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (credit_idr >= 0),
  reference_doc TEXT,
  description TEXT,
  posted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  reference_id TEXT,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS customer_accounts (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  phone TEXT,
  name TEXT NOT NULL,
  password_hash TEXT,
  member_tier TEXT NOT NULL DEFAULT 'Silver Member',
  groce_points INTEGER NOT NULL DEFAULT 0,
  member_since TEXT NOT NULL DEFAULT '2026',
  saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS customer_orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT REFERENCES customer_accounts(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT,
  delivery_method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  payment_method TEXT NOT NULL DEFAULT 'qris',
  payment_status TEXT NOT NULL DEFAULT 'paid',
  total_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  order_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS erp_runtime_state (
  state_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sync_idempotency_log (
  client_mutation_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  branch_id TEXT,
  user_id TEXT,
  status TEXT NOT NULL,
  response_json JSONB,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE batches ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_quants ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE waste_logs ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE markdown_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE markdown_requests ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_opnames ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stock_opnames ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE pos_shifts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE pos_shifts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS consignment_ledger (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  store_name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('POS', 'B2B')),
  reference_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  consignment_supplier_id TEXT,
  supplier_name TEXT NOT NULL,
  lot_number TEXT,
  quantity_sold NUMERIC(14,3) NOT NULL DEFAULT 0,
  selling_price_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  gross_sales_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  commission_percent NUMERIC(6,2) NOT NULL DEFAULT 20,
  store_margin_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  payable_to_vendor_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'UNSETTLED' CHECK (status IN ('UNSETTLED', 'SETTLED')),
  vendor_bill_id TEXT,
  settled_at TIMESTAMPTZ,
  gl_voucher_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_branch_status ON consignment_ledger(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_sku ON consignment_ledger(sku);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_ref ON consignment_ledger(reference_id);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_supplier ON consignment_ledger(supplier_name);
`;

function loadSchemaDdl(): string {
  try {
    if (fs.existsSync(SCHEMA_SQL_PATH)) {
      const content = fs.readFileSync(SCHEMA_SQL_PATH, 'utf-8');
      if (content && content.trim().length > 100) {
        return content;
      }
    }
  } catch {
    // Vercel serverless bundle fallback
  }
  return EMBEDDED_FALLBACK_DDL;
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
      role: string;
      roleCode: string;
      divisionLabel: string;
      isActive: boolean;
      hideFinancialCost: boolean;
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
    };
  };
}

/**
 * Lazy, idempotent schema creation + baseline seed on first API request when DATABASE_URL is connected.
 * Never crashes cold starts: falls back gracefully to seeded in-memory mode if unreachable.
 */
export async function ensureSchemaAndSeed(source: ErpSeedSource): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    globalThis.__pgDbMode = 'fallback_memory';
    return false;
  }
  if (globalThis.__pgBootstrapCompleted) {
    return globalThis.__pgDbMode === 'cloud_sql';
  }
  if (globalThis.__pgBootstrapPromise) {
    return globalThis.__pgBootstrapPromise;
  }

  globalThis.__pgBootstrapPromise = (async () => {
    const pool = getPgPool();
    if (!pool) {
      globalThis.__pgDbMode = 'fallback_memory';
      globalThis.__pgBootstrapCompleted = true;
      return false;
    }

    try {
      const ddl = loadSchemaDdl();
      await pool.query(ddl);

      // Check if an existing runtime snapshot exists in PostgreSQL
      const stateRes = await pool.query(
        'SELECT payload FROM erp_runtime_state WHERE state_key = $1 LIMIT 1',
        ['primary_erp_state']
      );

      if (stateRes.rows.length > 0 && stateRes.rows[0]?.payload) {
        source.applyHydratedStatePayload(stateRes.rows[0].payload as Record<string, unknown>);
      } else {
        // First-time idempotent relational + runtime seed inside an ACID transaction
        const entities = source.getSeedEntities();
        await withTransaction(async (client) => {
          await client.query(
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
            await client.query(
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
            await client.query(
              `INSERT INTO users (id, tenant_id, branch_id, username, email, full_name, password_hash, role, role_code, division_label, is_active, hide_financial_cost, module_permissions)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
               ON CONFLICT (id) DO NOTHING`,
              [
                u.id,
                entities.tenant.id,
                u.branchId,
                u.username,
                u.email,
                u.fullName,
                u.passwordHash,
                u.role,
                u.roleCode,
                u.divisionLabel,
                u.isActive,
                u.hideFinancialCost,
                JSON.stringify(u.modulePermissions || {}),
              ]
            );
          }

          await client.query(
            `INSERT INTO system_settings (tenant_id, default_language, cold_storage_mode, active_modules, rbac_matrix, allow_warehouse_stock_opname, coa_mapping, business_rules, weight_tolerances)
             VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7::jsonb, $8::jsonb, $9::jsonb)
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
            ]
          );

          for (const p of entities.products) {
            await client.query(
              `INSERT INTO products (sku, tenant_id, name, category, unit, barcode, unit_cost, selling_price, storage_zone, rotation_strategy, halal_status, reorder_point)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
                p.reorderPoint,
              ]
            );
          }

          const branchIds = new Set(entities.branches.map((b) => b.id));
          for (const r of entities.racks) {
            if (!branchIds.has(r.branchId)) continue;
            await client.query(
              `INSERT INTO racks (id, branch_id, rack_bin_code, storage_zone, rack_halal_zone, rotation_policy, max_capacity, current_occupancy, notes)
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
            await client.query(
              `INSERT INTO batches (batch_id, branch_id, sku, product_name, lot_number, rack_bin_code, storage_zone, rotation_strategy, received_date, expiry_date, initial_quantity, current_stock, unit_cost, selling_price, markdown_discount_percent, markdown_request_status, status)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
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
                b.status,
              ]
            );
          }

          await client.query(
            `INSERT INTO erp_runtime_state (state_key, payload, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (state_key) DO NOTHING`,
            ['primary_erp_state', JSON.stringify(source.getInitialStatePayload())]
          );
        });
      }

      globalThis.__pgDbMode = 'cloud_sql';
      globalThis.__pgLastError = undefined;
      globalThis.__pgBootstrapCompleted = true;
      console.log('[CloudSQL] PostgreSQL schema verified and runtime state synchronized.');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[CloudSQL] PostgreSQL unavailable, using seeded fallback memory mode:', msg);
      globalThis.__pgLastError = msg;
      globalThis.__pgDbMode = 'fallback_memory';
      globalThis.__pgBootstrapCompleted = true;
      return false;
    } finally {
      globalThis.__pgBootstrapPromise = undefined;
    }
  })();

  return globalThis.__pgBootstrapPromise;
}

/**
 * Persist updated ERP runtime state + key transactional relational records to Cloud SQL PostgreSQL.
 */
export async function persistErpStateToPostgres(
  payload: Record<string, unknown>,
  relationalSync?: {
    ledgerEntries?: Array<{
      entryId: string;
      branchId: string;
      sku: string;
      batchId?: string;
      lotNumber?: string;
      movementType: string;
      deltaBaseQty: number;
      balanceAfterQty: number;
      unitCostIdr: number;
      referenceDoc: string;
      operatorName: string;
      notes?: string;
    }>;
    coaJournals?: Array<{
      id: string;
      voucherNumber: string;
      branchId: string;
      accountCode: string;
      accountName: string;
      debitIdr: number;
      creditIdr: number;
      referenceDoc?: string;
      description?: string;
      postedBy?: string;
    }>;
    auditLogs?: Array<{
      id: string;
      branchId: string;
      module: string;
      action: string;
      referenceId?: string;
      actorId?: string;
      actorName: string;
      actorRole?: string;
      summary: string;
    }>;
    consignmentLedger?: Array<{
      id: string;
      storeId: string;
      storeName: string;
      channel: 'POS' | 'B2B';
      referenceId: string;
      sku: string;
      productName: string;
      consignmentSupplierId?: string;
      supplierName: string;
      lotNumber?: string;
      quantitySold: number;
      sellingPriceIDR: number;
      grossSalesIDR: number;
      commissionPercent: number;
      storeMarginIDR: number;
      payableToVendorIDR: number;
      status: 'UNSETTLED' | 'SETTLED';
      vendorBillId?: string;
      settledAt?: string;
      glVoucherIds?: string[];
      timestamp?: string;
    }>;
  }
): Promise<boolean> {
  if (getDbMode() !== 'cloud_sql') return false;
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO erp_runtime_state (state_key, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (state_key)
         DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        ['primary_erp_state', JSON.stringify(payload)]
      );

      if (relationalSync?.ledgerEntries?.length) {
        for (const le of relationalSync.ledgerEntries.slice(0, 25)) {
          await client.query(
            `INSERT INTO stock_ledger (entry_id, branch_id, sku, batch_id, lot_number, movement_type, delta_base_qty, balance_after_qty, unit_cost_idr, reference_doc, operator_name, notes)
             SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
             WHERE EXISTS (SELECT 1 FROM branches WHERE id = $2)
             ON CONFLICT (entry_id) DO NOTHING`,
            [
              le.entryId,
              le.branchId,
              le.sku,
              le.batchId || null,
              le.lotNumber || null,
              le.movementType,
              le.deltaBaseQty,
              le.balanceAfterQty,
              le.unitCostIdr,
              le.referenceDoc,
              le.operatorName,
              le.notes || null,
            ]
          );
        }
      }

      if (relationalSync?.coaJournals?.length) {
        for (const gl of relationalSync.coaJournals.slice(0, 25)) {
          await client.query(
            `INSERT INTO coa_journals (id, voucher_number, branch_id, account_code, account_name, debit_idr, credit_idr, reference_doc, description, posted_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT (id) DO NOTHING`,
            [
              gl.id,
              gl.voucherNumber,
              gl.branchId,
              gl.accountCode,
              gl.accountName,
              Math.max(0, gl.debitIdr),
              Math.max(0, gl.creditIdr),
              gl.referenceDoc || null,
              gl.description || null,
              gl.postedBy || null,
            ]
          );
        }
      }

      if (relationalSync?.auditLogs?.length) {
        for (const al of relationalSync.auditLogs.slice(0, 20)) {
          await client.query(
            `INSERT INTO audit_logs (id, branch_id, module, action, reference_id, actor_id, actor_name, actor_role, summary)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (id) DO NOTHING`,
            [
              al.id,
              al.branchId,
              al.module,
              al.action,
              al.referenceId || null,
              al.actorId || null,
              al.actorName,
              al.actorRole || null,
              al.summary,
            ]
          );
        }
      }

      if (relationalSync?.consignmentLedger?.length) {
        for (const ce of relationalSync.consignmentLedger.slice(0, 100)) {
          await client.query(
            `INSERT INTO consignment_ledger (
               id, branch_id, store_name, channel, reference_id, sku, product_name,
               consignment_supplier_id, supplier_name, lot_number, quantity_sold,
               selling_price_idr, gross_sales_idr, commission_percent, store_margin_idr,
               payable_to_vendor_idr, status, vendor_bill_id, settled_at, gl_voucher_ids_json,
               occurred_at, updated_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,COALESCE($21::timestamptz, NOW()),NOW())
             ON CONFLICT (id)
             DO UPDATE SET
               status = EXCLUDED.status,
               vendor_bill_id = EXCLUDED.vendor_bill_id,
               settled_at = EXCLUDED.settled_at,
               gl_voucher_ids_json = EXCLUDED.gl_voucher_ids_json,
               updated_at = NOW()`,
            [
              ce.id,
              ce.storeId,
              ce.storeName,
              ce.channel,
              ce.referenceId,
              ce.sku,
              ce.productName,
              ce.consignmentSupplierId || null,
              ce.supplierName,
              ce.lotNumber || null,
              ce.quantitySold,
              ce.sellingPriceIDR,
              ce.grossSalesIDR,
              ce.commissionPercent,
              ce.storeMarginIDR,
              ce.payableToVendorIDR,
              ce.status,
              ce.vendorBillId || null,
              ce.settledAt || null,
              JSON.stringify(ce.glVoucherIds || []),
              ce.timestamp || null,
            ]
          );
        }
      }
    });
    return true;
  } catch (err: unknown) {
    console.warn('[CloudSQL] State persistence notice:', err instanceof Error ? err.message : err);
    return false;
  }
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
  if (!executor) return null;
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
    console.warn('[CloudSQL] Sync idempotency lookup notice:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function saveSyncIdempotencyLog(
  record: {
    clientMutationId: string;
    entityType: string;
    branchId?: string | null;
    userId?: string | null;
    status: string;
    responseJson: unknown;
  },
  client?: PoolClient
): Promise<boolean> {
  if (getDbMode() !== 'cloud_sql') return false;
  const executor = client || getPgPool();
  if (!executor) return false;
  try {
    await executor.query(
      `INSERT INTO sync_idempotency_log (client_mutation_id, entity_type, branch_id, user_id, status, response_json, processed_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
       ON CONFLICT (client_mutation_id) DO NOTHING`,
      [
        record.clientMutationId,
        record.entityType,
        record.branchId || null,
        record.userId || null,
        record.status,
        JSON.stringify(record.responseJson ?? {}),
      ]
    );
    return true;
  } catch (err: unknown) {
    console.warn('[CloudSQL] Sync idempotency insert notice:', err instanceof Error ? err.message : err);
    return false;
  }
}

