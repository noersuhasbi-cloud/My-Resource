/**
 * GroceMart ERP — Canonical Relational PostgreSQL Repository (ACID)
 *
 * Uses parameterized SQL queries strictly through getPgPool() / withTransaction().
 * Zero truncation (no .slice(0, 25)). All multi-step stock and journal mutations
 * enforce SELECT ... FOR UPDATE row locking and balanced double-entry checks.
 */

import type { PoolClient } from 'pg';
import {
  getDbMode,
  getLocalRuntimeStateVersion,
  getPgPool,
  markLocalRuntimeStateVersion,
  withTransaction,
} from './pool.ts';

export interface StockLedgerInsertInput {
  entryId: string;
  branchId: string;
  sku: string;
  batchId?: string | null;
  lotNumber?: string | null;
  movementType: string;
  deltaBaseQty: number;
  balanceAfterQty: number;
  unitCostIdr: number;
  referenceDoc: string;
  operatorName: string;
  notes?: string | null;
}

export interface GeneralLedgerInsertInput {
  id: string;
  voucherNumber: string;
  branchId: string;
  accountCode: string;
  accountName: string;
  category?: string;
  debitIdr: number;
  creditIdr: number;
  referenceType: string;
  referenceId: string;
  description?: string | null;
  postedBy?: string | null;
}

export interface BatchLockDeductionResult {
  allocations: Array<{
    batchId: string;
    lotNumber: string;
    deductedQty: number;
    remainingQty: number;
    unitCost: number;
  }>;
  totalDeducted: number;
}

/**
 * Execute work inside an ACID PostgreSQL transaction when Cloud SQL is active;
 * gracefully runs the same callback with null client in fallback_memory dev mode.
 */
export async function withErpTransaction<T>(
  work: (client: PoolClient | null) => Promise<T>
): Promise<T> {
  if (getDbMode() !== 'cloud_sql' || !getPgPool()) {
    return work(null);
  }
  const result = await withTransaction(async (client) => work(client));
  return result as T;
}

/**
 * Lock FEFO batches with SELECT ... FOR UPDATE and deduct atomically.
 * Throws INSUFFICIENT_STOCK inside the transaction so PostgreSQL rolls back cleanly.
 */
export async function deductBatchesFefoForUpdate(
  client: PoolClient,
  params: {
    branchId: string;
    sku: string;
    quantity: number;
    allowNegativeStock?: boolean;
  }
): Promise<BatchLockDeductionResult> {
  const { branchId, sku, quantity, allowNegativeStock = false } = params;
  const reqQty = Math.max(0, Number(quantity) || 0);
  if (reqQty <= 0) return { allocations: [], totalDeducted: 0 };

  const lockedBatches = await client.query<{
    batch_id: string;
    lot_number: string;
    current_stock: string;
    unit_cost: string;
  }>(
    `SELECT batch_id, lot_number, current_stock, unit_cost
     FROM batches
     WHERE branch_id = $1
       AND sku = $2
       AND current_stock > 0
       AND status NOT IN ('expired', 'quarantined', 'recalled', 'depleted')
       AND (expiry_date IS NULL OR expiry_date > NOW())
     ORDER BY expiry_date ASC, batch_id ASC
     FOR UPDATE`,
    [branchId, sku]
  );

  let remaining = reqQty;
  const allocations: BatchLockDeductionResult['allocations'] = [];

  for (const row of lockedBatches.rows) {
    if (remaining <= 0) break;
    const available = Number(row.current_stock) || 0;
    const take = Math.min(available, remaining);
    const nextStock = Number((available - take).toFixed(3));
    const nextStatus = nextStock <= 0 ? 'depleted' : undefined;

    await client.query(
      `UPDATE batches
       SET current_stock = $1,
           status = COALESCE($2, status),
           version = version + 1,
           updated_at = NOW()
       WHERE batch_id = $3`,
      [nextStock, nextStatus || null, row.batch_id]
    );

    allocations.push({
      batchId: row.batch_id,
      lotNumber: row.lot_number,
      deductedQty: take,
      remainingQty: nextStock,
      unitCost: Number(row.unit_cost) || 0,
    });
    remaining = Number((remaining - take).toFixed(3));
  }

  if (remaining > 0.0001 && !allowNegativeStock) {
    const err = new Error(
      `INSUFFICIENT_STOCK: SKU ${sku} at branch ${branchId} short by ${remaining} unit(s).`
    ) as Error & { code?: string; status?: number };
    err.code = 'INSUFFICIENT_STOCK';
    err.status = 422;
    throw err;
  }

  // Lock & synchronize branch stock_quants row atomically
  const lockedQuant = await client.query<{
    id: string;
    physical_stock: string;
    reserved_stock: string;
    unit_cost: string;
    total_valuation: string;
  }>(
    `SELECT id, physical_stock, reserved_stock, unit_cost, total_valuation
     FROM stock_quants
     WHERE branch_id = $1 AND sku = $2
     FOR UPDATE`,
    [branchId, sku]
  );

  if (lockedQuant.rows.length > 0) {
    const q = lockedQuant.rows[0];
    const currentPhys = Number(q.physical_stock) || 0;
    const reserved = Number(q.reserved_stock) || 0;
    const unitCost = Math.max(0, Number(q.unit_cost) || 0);
    const currentVal = Number(q.total_valuation) || 0;
    const isConsignmentQuant = currentPhys > 0 && currentVal === 0;
    const nextPhys = Math.max(0, Number((currentPhys - reqQty).toFixed(3)));
    const nextReserved = Math.min(reserved, nextPhys);
    const nextAvail = Math.max(0, Number((nextPhys - nextReserved).toFixed(3)));
    const nextTotalVal = isConsignmentQuant ? 0 : Number((nextPhys * unitCost).toFixed(2));

    await client.query(
      `UPDATE stock_quants
       SET physical_stock = $1,
           reserved_stock = $2,
           available_stock = $3,
           total_valuation = $4,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $5`,
      [nextPhys, nextReserved, nextAvail, nextTotalVal, q.id]
    );
  }

  return {
    allocations,
    totalDeducted: Number((reqQty - remaining).toFixed(3)),
  };
}

/**
 * Append-only insert into immutable stock_ledger (trigger enforces zero UPDATE/DELETE).
 */
export async function appendStockLedgerRowTx(
  client: PoolClient,
  entry: StockLedgerInsertInput
): Promise<void> {
  await client.query(
    `INSERT INTO stock_ledger (
       entry_id, branch_id, sku, batch_id, lot_number, movement_type,
       delta_base_qty, balance_after_qty, unit_cost_idr, reference_doc, operator_name, notes
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT (entry_id) DO NOTHING`,
    [
      entry.entryId,
      entry.branchId,
      entry.sku,
      entry.batchId || null,
      entry.lotNumber || null,
      entry.movementType,
      entry.deltaBaseQty,
      entry.balanceAfterQty,
      Math.max(0, entry.unitCostIdr),
      entry.referenceDoc,
      entry.operatorName,
      entry.notes || null,
    ]
  );
}

/**
 * Double-entry balanced GL batch insertion into append-only general_ledger.
 * Validates SUM(debit) === SUM(credit) in app code AND database constraint trigger.
 */
export async function appendBalancedGeneralLedgerBatchTx(
  client: PoolClient,
  voucherNumber: string,
  entries: GeneralLedgerInsertInput[]
): Promise<void> {
  if (!entries.length) return;
  const totalDebit = Number(
    entries.reduce((sum, e) => sum + Math.max(0, Number(e.debitIdr) || 0), 0).toFixed(2)
  );
  const totalCredit = Number(
    entries.reduce((sum, e) => sum + Math.max(0, Number(e.creditIdr) || 0), 0).toFixed(2)
  );

  if (Math.abs(totalDebit - totalCredit) >= 0.005) {
    const err = new Error(
      `UNBALANCED_GL_BATCH: Voucher ${voucherNumber} debit (${totalDebit.toFixed(2)}) != credit (${totalCredit.toFixed(2)}).`
    ) as Error & { code?: string; status?: number };
    err.code = 'UNBALANCED_GL_BATCH';
    err.status = 422;
    throw err;
  }

  for (const e of entries) {
    const dr = Number(Math.max(0, Number(e.debitIdr) || 0).toFixed(2));
    const cr = Number(Math.max(0, Number(e.creditIdr) || 0).toFixed(2));
    if (dr === 0 && cr === 0) continue;
    await client.query(
      `INSERT INTO general_ledger (
         id, voucher_number, branch_id, account_code, account_name, category,
         debit_idr, credit_idr, reference_type, reference_id, description, posted_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (id) DO NOTHING`,
      [
        e.id,
        voucherNumber,
        e.branchId,
        e.accountCode,
        e.accountName,
        e.category || 'Asset',
        dr,
        cr,
        e.referenceType,
        e.referenceId,
        e.description || null,
        e.postedBy || null,
      ]
    );
  }
}

export async function appendAuditLogTx(
  client: PoolClient,
  log: {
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
  }
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (
       id, branch_id, module, action, reference_id, actor_id, actor_name, actor_role, summary, metadata
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      log.id,
      log.branchId,
      log.module,
      log.action,
      log.referenceId || null,
      log.actorId || null,
      log.actorName,
      log.actorRole || null,
      log.summary,
      JSON.stringify(log.metadata || {}),
    ]
  );
}

// Incremental relational sync watermarks to prevent 150-300 N+1 query storms on every POST.
const PG_RUNTIME_STATE_LOCK_KEY = 847291035;
let lastSyncedSettingsHash = '';
let lastSyncedUsersHash = '';
let lastSyncedTenantsHash = '';
let lastSyncedBranchesHash = '';
let lastSyncedProductsHash = '';
let lastSyncedRacksHash = '';
let lastSyncedSuppliersHash = '';
const syncedStockLedgerIds = new Set<string>();
const syncedGeneralLedgerIds = new Set<string>();
const syncedAuditLogIds = new Set<string>();
const syncedConsignmentSignatures = new Map<string, string>();
const syncedBatchSignatures = new Map<string, string>();
const syncedQuantSignatures = new Map<string, string>();

function buildConsignmentSignature(ce: Record<string, unknown>): string {
  return [
    String(ce.status || 'UNSETTLED'),
    String(ce.vendorBillId || ''),
    String(ce.settledAt || ''),
    JSON.stringify(ce.glVoucherIds || []),
  ].join('|');
}

function buildBatchSignature(b: Record<string, unknown>): string {
  return [
    String(b.storeId || b.branchId || ''),
    String(b.sku || ''),
    String(b.currentStock ?? 0),
    String(b.unitCost ?? 0),
    String(b.sellingPrice ?? 0),
    String(b.markdownDiscountPercent ?? 0),
    String(b.markdownRequestStatus || ''),
    String(b.dynamicDiscountSku || ''),
    String(Boolean(b.isConsignment)),
    String(Boolean(b.isRecalled)),
    String(b.status || ''),
    String(b.rackBinCode || ''),
  ].join('|');
}

function buildQuantSignature(q: Record<string, unknown>): string {
  return [
    String(q.storeId || q.branchId || ''),
    String(q.sku || ''),
    String(q.physicalStock ?? 0),
    String(q.reservedStock ?? 0),
    String(q.availableStock ?? 0),
    String(q.quarantineStock ?? 0),
    String(q.unitCost ?? 0),
    String(q.rackBinCode || ''),
  ].join('|');
}

export function resetRelationalSyncWatermarks(): void {
  lastSyncedSettingsHash = '';
  lastSyncedUsersHash = '';
  lastSyncedTenantsHash = '';
  lastSyncedBranchesHash = '';
  lastSyncedProductsHash = '';
  lastSyncedRacksHash = '';
  lastSyncedSuppliersHash = '';
  syncedStockLedgerIds.clear();
  syncedGeneralLedgerIds.clear();
  syncedAuditLogIds.clear();
  syncedConsignmentSignatures.clear();
  syncedBatchSignatures.clear();
  syncedQuantSignatures.clear();
}

export function primeRelationalSyncWatermarks(snapshot: {
  systemSettings?: Record<string, unknown>;
  users?: Array<Record<string, unknown>>;
  stockLedgerIds?: string[];
  generalLedgerIds?: string[];
  auditLogIds?: string[];
  consignmentLedger?: Array<Record<string, unknown>>;
  batches?: Array<Record<string, unknown>>;
  stockQuants?: Array<Record<string, unknown>>;
}): void {
  if (snapshot.systemSettings) {
    lastSyncedSettingsHash = JSON.stringify(snapshot.systemSettings);
  }
  if (snapshot.users) {
    lastSyncedUsersHash = JSON.stringify(snapshot.users);
  }
  if (snapshot.stockLedgerIds) {
    syncedStockLedgerIds.clear();
    for (const id of snapshot.stockLedgerIds) {
      if (id) syncedStockLedgerIds.add(id);
    }
  }
  if (snapshot.generalLedgerIds) {
    syncedGeneralLedgerIds.clear();
    for (const id of snapshot.generalLedgerIds) {
      if (id) syncedGeneralLedgerIds.add(id);
    }
  }
  if (snapshot.auditLogIds) {
    syncedAuditLogIds.clear();
    for (const id of snapshot.auditLogIds) {
      if (id) syncedAuditLogIds.add(id);
    }
  }
  if (snapshot.consignmentLedger) {
    syncedConsignmentSignatures.clear();
    for (const ce of snapshot.consignmentLedger) {
      const id = ce?.id ? String(ce.id) : '';
      if (id) syncedConsignmentSignatures.set(id, buildConsignmentSignature(ce));
    }
  }
  if (snapshot.batches) {
    syncedBatchSignatures.clear();
    for (const b of snapshot.batches) {
      const id = b?.batchId ? String(b.batchId) : '';
      if (id) syncedBatchSignatures.set(id, buildBatchSignature(b));
    }
  }
  if (snapshot.stockQuants) {
    syncedQuantSignatures.clear();
    for (const q of snapshot.stockQuants) {
      const branchId = String(q?.storeId || q?.branchId || '');
      const sku = String(q?.sku || '');
      if (branchId && sku) syncedQuantSignatures.set(`${branchId}::${sku}`, buildQuantSignature(q));
    }
  }
}

/**
 * Full untruncated relational synchronization of runtime ERP state inside one ACID transaction.
 * Uses incremental delta detection + single-statement UNNEST / jsonb_to_recordset batching +
 * advisory lock & optimistic CAS version guard on erp_runtime_state so concurrent serverless
 * instances never silently overwrite each other's committed writes.
 */
export async function syncFullErpStateRelational(
  payload: Record<string, unknown>,
  relational?: {
    tenantId?: string;
    tenants?: Array<{
      id: string;
      companyName: string;
      legalName?: string | null;
      partnerName?: string | null;
      taxId?: string | null;
      defaultLanguage?: string;
      licenseMode?: string;
    }>;
    branches?: Array<{
      id: string;
      tenantId?: string;
      code: string;
      name: string;
      city?: string;
      outletType?: string;
      address?: string | null;
      isActive?: boolean;
      isEmergencyClosed?: boolean;
      scheduleJson?: Record<string, unknown>;
    }>;
    products?: Array<{
      sku: string;
      tenantId?: string;
      name: string;
      category: string;
      unit?: string;
      baseUom?: string;
      conversionToBase?: number;
      barcode?: string | null;
      unitCost?: number;
      sellingPrice?: number;
      storageZone?: string;
      rotationStrategy?: string;
      halalStatus?: string;
      taxCategory?: string;
      isConsignment?: boolean;
      reorderPoint?: number;
      isActive?: boolean;
      metadata?: Record<string, unknown>;
    }>;
    racks?: Array<{
      id: string;
      branchId: string;
      rackBinCode: string;
      storageZone: string;
      rackHalalZone?: string;
      rotationPolicy?: string;
      maxCapacity?: number;
      currentOccupancy?: number;
      notes?: string | null;
    }>;
    suppliers?: Array<{
      id: string;
      tenantId?: string;
      code: string;
      name: string;
      npwpNik?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      defaultPaymentTerms?: string;
      isConsignment?: boolean;
      isActive?: boolean;
    }>;
    systemSettings?: Record<string, unknown>;
    users?: Array<Record<string, unknown>>;
    ledgerEntries?: StockLedgerInsertInput[];
    generalLedgerEntries?: GeneralLedgerInsertInput[];
    auditLogs?: Array<{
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
    }>;
    consignmentLedger?: Array<Record<string, unknown>>;
    batches?: Array<Record<string, unknown>>;
    stockQuants?: Array<Record<string, unknown>>;
    forceOverwriteVersion?: boolean;
  },
  existingClient?: PoolClient | null
): Promise<boolean> {
  if (getDbMode() !== 'cloud_sql' || !getPgPool()) return false;

  const defaultTenantId = String(relational?.tenantId || 'TENANT-GROCEMART-ID');

  const validTenants = (relational?.tenants || []).filter((t) => t.id && t.companyName);
  const nextTenantsHash = validTenants.length > 0 ? JSON.stringify(validTenants) : '';
  const shouldSyncTenants = Boolean(validTenants.length > 0 && nextTenantsHash !== lastSyncedTenantsHash);

  const validBranches = (relational?.branches || []).filter((b) => b.id && b.code && b.name);
  const nextBranchesHash = validBranches.length > 0 ? JSON.stringify(validBranches) : '';
  const shouldSyncBranches = Boolean(validBranches.length > 0 && nextBranchesHash !== lastSyncedBranchesHash);

  const validProducts = (relational?.products || []).filter((p) => p.sku && p.name);
  const nextProductsHash = validProducts.length > 0 ? JSON.stringify(validProducts) : '';
  const shouldSyncProducts = Boolean(validProducts.length > 0 && nextProductsHash !== lastSyncedProductsHash);

  const validRacks = (relational?.racks || []).filter((r) => r.id && r.branchId && r.rackBinCode);
  const nextRacksHash = validRacks.length > 0 ? JSON.stringify(validRacks) : '';
  const shouldSyncRacks = Boolean(validRacks.length > 0 && nextRacksHash !== lastSyncedRacksHash);

  const validSuppliers = (relational?.suppliers || []).filter((s) => s.id && s.code && s.name);
  const nextSuppliersHash = validSuppliers.length > 0 ? JSON.stringify(validSuppliers) : '';
  const shouldSyncSuppliers = Boolean(validSuppliers.length > 0 && nextSuppliersHash !== lastSyncedSuppliersHash);

  const nextSettingsHash = relational?.systemSettings ? JSON.stringify(relational.systemSettings) : '';
  const shouldSyncSettings = Boolean(
    relational?.systemSettings && relational.tenantId && nextSettingsHash !== lastSyncedSettingsHash
  );

  const validUsers = (relational?.users || []).filter((u) => u.id && u.username && u.email);
  const nextUsersHash = validUsers.length > 0 ? JSON.stringify(validUsers) : '';
  const shouldSyncUsers = Boolean(validUsers.length > 0 && nextUsersHash !== lastSyncedUsersHash);

  const newStockLedger = (relational?.ledgerEntries || []).filter(
    (le) => le.entryId && !syncedStockLedgerIds.has(le.entryId)
  );
  const newGlEntries = (relational?.generalLedgerEntries || []).filter(
    (gl) => gl.id && !syncedGeneralLedgerIds.has(gl.id)
  );
  const newAuditLogs = (relational?.auditLogs || []).filter(
    (al) => al.id && !syncedAuditLogIds.has(al.id)
  );
  const changedConsignment = (relational?.consignmentLedger || []).filter((ce) => {
    const id = ce?.id ? String(ce.id) : '';
    if (!id) return false;
    return syncedConsignmentSignatures.get(id) !== buildConsignmentSignature(ce);
  });
  const changedBatches = (relational?.batches || []).filter((b) => {
    const id = b?.batchId ? String(b.batchId) : '';
    const branchId = String(b?.storeId || b?.branchId || '');
    const sku = String(b?.sku || '');
    if (!id || !branchId || !sku) return false;
    return syncedBatchSignatures.get(id) !== buildBatchSignature(b);
  });
  const changedQuants = (relational?.stockQuants || []).filter((q) => {
    const branchId = String(q?.storeId || q?.branchId || '');
    const sku = String(q?.sku || '');
    if (!branchId || !sku) return false;
    return syncedQuantSignatures.get(`${branchId}::${sku}`) !== buildQuantSignature(q);
  });

  const expectedVersion = getLocalRuntimeStateVersion();
  const forceOverwrite = Boolean(relational?.forceOverwriteVersion);
  let committedVersion = 0;
  let committedUpdatedAt: string | null = null;

  const runRelationalSync = async (client: PoolClient) => {
    // Serialize erp_runtime_state snapshot commits across concurrent serverless instances
    await client.query('SELECT pg_advisory_xact_lock($1)', [PG_RUNTIME_STATE_LOCK_KEY]);

    const currentRow = await client.query<{ version: string }>(
      `SELECT version FROM erp_runtime_state WHERE state_key = $1 FOR UPDATE`,
      ['primary_erp_state']
    );

    if (currentRow.rows.length === 0) {
      const stateRes = await client.query(
        `INSERT INTO erp_runtime_state (state_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         RETURNING version, updated_at`,
        ['primary_erp_state', JSON.stringify(payload)]
      );
      if (stateRes.rows.length > 0) {
        committedVersion = Number(stateRes.rows[0].version || 1);
        committedUpdatedAt = stateRes.rows[0].updated_at ? String(stateRes.rows[0].updated_at) : null;
      }
    } else {
      const dbVersion = Number(currentRow.rows[0].version || 0);
      if (!forceOverwrite && Number.isFinite(expectedVersion) && expectedVersion >= 0 && dbVersion !== expectedVersion) {
        const conflictErr: any = new Error(
          `CONCURRENT_STATE_CONFLICT: erp_runtime_state version advanced on another instance (expected=${expectedVersion}, current=${dbVersion}). Retry after re-hydrating latest state.`
        );
        conflictErr.code = 'CONCURRENT_STATE_CONFLICT';
        conflictErr.statusCode = 409;
        conflictErr.expectedVersion = expectedVersion;
        conflictErr.currentVersion = dbVersion;
        throw conflictErr;
      }
      const stateRes = await client.query(
        `UPDATE erp_runtime_state
         SET payload = $2::jsonb,
             version = version + 1,
             updated_at = NOW()
         WHERE state_key = $1 AND version = $3
         RETURNING version, updated_at`,
        ['primary_erp_state', JSON.stringify(payload), dbVersion]
      );
      if (stateRes.rows.length === 0) {
        const conflictErr: any = new Error(
          `CONCURRENT_STATE_CONFLICT: Optimistic CAS update rejected for erp_runtime_state (version=${dbVersion}).`
        );
        conflictErr.code = 'CONCURRENT_STATE_CONFLICT';
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      committedVersion = Number(stateRes.rows[0].version || 0);
      committedUpdatedAt = stateRes.rows[0].updated_at ? String(stateRes.rows[0].updated_at) : null;
    }

    if (shouldSyncTenants) {
      const tenantRowsJson = JSON.stringify(
        validTenants.map((t) => ({
          id: String(t.id),
          company_name: String(t.companyName),
          legal_name: t.legalName ? String(t.legalName) : null,
          partner_name: t.partnerName ? String(t.partnerName) : null,
          tax_id: t.taxId ? String(t.taxId) : null,
          default_language: t.defaultLanguage === 'en' ? 'en' : 'id',
          license_mode: String(t.licenseMode || 'ENTERPRISE_PRODUCTION'),
        }))
      );
      await client.query(
        `INSERT INTO tenants (
           id, company_name, legal_name, partner_name, tax_id, default_language, license_mode
         )
         SELECT
           x.id, x.company_name, x.legal_name, x.partner_name, x.tax_id, x.default_language, x.license_mode
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           company_name TEXT,
           legal_name TEXT,
           partner_name TEXT,
           tax_id TEXT,
           default_language TEXT,
           license_mode TEXT
         )
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           legal_name = COALESCE(EXCLUDED.legal_name, tenants.legal_name),
           partner_name = COALESCE(EXCLUDED.partner_name, tenants.partner_name),
           tax_id = COALESCE(EXCLUDED.tax_id, tenants.tax_id),
           default_language = EXCLUDED.default_language,
           license_mode = EXCLUDED.license_mode,
           version = tenants.version + 1,
           updated_at = NOW()`,
        [tenantRowsJson]
      );
    }

    if (shouldSyncBranches) {
      const seenCodes = new Set<string>();
      const branchRowsJson = JSON.stringify(
        validBranches.map((b) => {
          const baseCode = String(b.code).trim();
          let uniqueCode = baseCode;
          if (seenCodes.has(uniqueCode.toUpperCase())) {
            uniqueCode = `${baseCode}-${String(b.id).slice(-4)}`;
          }
          seenCodes.add(uniqueCode.toUpperCase());
          return {
            id: String(b.id),
            tenant_id: String(b.tenantId || defaultTenantId),
            code: uniqueCode,
            name: String(b.name),
            city: String(b.city || 'Jakarta'),
            outlet_type: String(b.outletType || 'RETAIL_STORE'),
            address: b.address ? String(b.address) : null,
            is_active: b.isActive !== false,
            is_emergency_closed: Boolean(b.isEmergencyClosed),
            schedule_json: b.scheduleJson && typeof b.scheduleJson === 'object' ? b.scheduleJson : {},
          };
        })
      );
      await client.query(
        `UPDATE branches br
         SET code = br.code || '_ARCH_' || br.id,
             updated_at = NOW()
         FROM jsonb_to_recordset($1::jsonb) AS x(id TEXT, code TEXT)
         WHERE br.code = x.code AND br.id <> x.id`,
        [branchRowsJson]
      );
      await client.query(
        `INSERT INTO branches (
           id, tenant_id, code, name, city, outlet_type, address, is_active, is_emergency_closed, schedule_json
         )
         SELECT
           x.id, x.tenant_id, x.code, x.name, x.city, x.outlet_type, x.address,
           x.is_active, x.is_emergency_closed, x.schedule_json
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           tenant_id TEXT,
           code TEXT,
           name TEXT,
           city TEXT,
           outlet_type TEXT,
           address TEXT,
           is_active BOOLEAN,
           is_emergency_closed BOOLEAN,
           schedule_json JSONB
         )
         WHERE EXISTS (SELECT 1 FROM tenants t WHERE t.id = x.tenant_id)
         ON CONFLICT (id) DO UPDATE SET
           tenant_id = EXCLUDED.tenant_id,
           code = EXCLUDED.code,
           name = EXCLUDED.name,
           city = EXCLUDED.city,
           outlet_type = EXCLUDED.outlet_type,
           address = EXCLUDED.address,
           is_active = EXCLUDED.is_active,
           is_emergency_closed = EXCLUDED.is_emergency_closed,
           schedule_json = EXCLUDED.schedule_json,
           version = branches.version + 1,
           updated_at = NOW()`,
        [branchRowsJson]
      );
    }

    if (shouldSyncProducts) {
      const productRowsJson = JSON.stringify(
        validProducts.map((p) => ({
          sku: String(p.sku),
          tenant_id: String(p.tenantId || defaultTenantId),
          name: String(p.name),
          category: String(p.category || 'pantry_staples'),
          unit: String(p.unit || 'pcs'),
          base_uom: String(p.baseUom || p.unit || 'pcs'),
          conversion_to_base: Math.max(0.0001, Number(p.conversionToBase ?? 1) || 1),
          barcode: p.barcode ? String(p.barcode) : null,
          unit_cost: Math.max(0, Number(p.unitCost ?? 0) || 0),
          selling_price: Math.max(0, Number(p.sellingPrice ?? 0) || 0),
          storage_zone: String(p.storageZone || 'ambient_dry'),
          rotation_strategy: String(p.rotationStrategy || 'FEFO'),
          halal_status: String(p.halalStatus || 'HALAL_CERTIFIED'),
          tax_category: String(p.taxCategory || 'PPN_EXEMPT_STAPLE'),
          is_consignment: Boolean(p.isConsignment),
          reorder_point: Math.max(0, Math.round(Number(p.reorderPoint ?? 10) || 10)),
          is_active: p.isActive !== false,
          metadata: p.metadata && typeof p.metadata === 'object' ? p.metadata : {},
        }))
      );
      await client.query(
        `INSERT INTO products (
           sku, tenant_id, name, category, unit, base_uom, conversion_to_base,
           barcode, unit_cost, selling_price, storage_zone, rotation_strategy,
           halal_status, tax_category, is_consignment, reorder_point, is_active, metadata
         )
         SELECT
           x.sku, x.tenant_id, x.name, x.category, x.unit, x.base_uom, x.conversion_to_base,
           x.barcode, x.unit_cost, x.selling_price, x.storage_zone, x.rotation_strategy,
           x.halal_status, x.tax_category, x.is_consignment, x.reorder_point, x.is_active, x.metadata
         FROM jsonb_to_recordset($1::jsonb) AS x(
           sku TEXT,
           tenant_id TEXT,
           name TEXT,
           category TEXT,
           unit TEXT,
           base_uom TEXT,
           conversion_to_base NUMERIC,
           barcode TEXT,
           unit_cost NUMERIC,
           selling_price NUMERIC,
           storage_zone TEXT,
           rotation_strategy TEXT,
           halal_status TEXT,
           tax_category TEXT,
           is_consignment BOOLEAN,
           reorder_point INTEGER,
           is_active BOOLEAN,
           metadata JSONB
         )
         WHERE EXISTS (SELECT 1 FROM tenants t WHERE t.id = x.tenant_id)
         ON CONFLICT (sku) DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           unit = EXCLUDED.unit,
           base_uom = EXCLUDED.base_uom,
           conversion_to_base = EXCLUDED.conversion_to_base,
           barcode = COALESCE(EXCLUDED.barcode, products.barcode),
           unit_cost = EXCLUDED.unit_cost,
           selling_price = EXCLUDED.selling_price,
           storage_zone = EXCLUDED.storage_zone,
           rotation_strategy = EXCLUDED.rotation_strategy,
           halal_status = EXCLUDED.halal_status,
           tax_category = EXCLUDED.tax_category,
           is_consignment = EXCLUDED.is_consignment,
           reorder_point = EXCLUDED.reorder_point,
           is_active = EXCLUDED.is_active,
           metadata = EXCLUDED.metadata,
           version = products.version + 1,
           updated_at = NOW()`,
        [productRowsJson]
      );
    }

    if (shouldSyncRacks) {
      const rackRowsJson = JSON.stringify(
        validRacks.map((r) => ({
          id: String(r.id),
          branch_id: String(r.branchId),
          rack_bin_code: String(r.rackBinCode),
          storage_zone: String(r.storageZone || 'Ambient Dry'),
          rack_halal_zone: String(r.rackHalalZone || 'HALAL_DEDICATED'),
          rotation_policy: String(r.rotationPolicy || 'STRICT_FEFO'),
          max_capacity: Math.max(1, Math.round(Number(r.maxCapacity ?? 250) || 250)),
          current_occupancy: Math.max(0, Math.round(Number(r.currentOccupancy ?? 0) || 0)),
          notes: r.notes ? String(r.notes) : null,
        }))
      );
      await client.query(
        `DELETE FROM racks r
         USING jsonb_to_recordset($1::jsonb) AS x(id TEXT, branch_id TEXT, rack_bin_code TEXT)
         WHERE r.branch_id = x.branch_id
           AND r.rack_bin_code = x.rack_bin_code
           AND r.id <> x.id`,
        [rackRowsJson]
      );
      await client.query(
        `INSERT INTO racks (
           id, branch_id, rack_bin_code, storage_zone, rack_halal_zone,
           rotation_policy, max_capacity, current_occupancy, notes
         )
         SELECT
           x.id, x.branch_id, x.rack_bin_code, x.storage_zone, x.rack_halal_zone,
           x.rotation_policy, x.max_capacity, x.current_occupancy, x.notes
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           branch_id TEXT,
           rack_bin_code TEXT,
           storage_zone TEXT,
           rack_halal_zone TEXT,
           rotation_policy TEXT,
           max_capacity INTEGER,
           current_occupancy INTEGER,
           notes TEXT
         )
         WHERE EXISTS (SELECT 1 FROM branches br WHERE br.id = x.branch_id)
         ON CONFLICT (id) DO UPDATE SET
           branch_id = EXCLUDED.branch_id,
           rack_bin_code = EXCLUDED.rack_bin_code,
           storage_zone = EXCLUDED.storage_zone,
           rack_halal_zone = EXCLUDED.rack_halal_zone,
           rotation_policy = EXCLUDED.rotation_policy,
           max_capacity = EXCLUDED.max_capacity,
           current_occupancy = EXCLUDED.current_occupancy,
           notes = EXCLUDED.notes,
           version = racks.version + 1,
           updated_at = NOW()`,
        [rackRowsJson]
      );
    }

    if (shouldSyncSuppliers) {
      const supplierRowsJson = JSON.stringify(
        validSuppliers.map((s) => ({
          id: String(s.id),
          tenant_id: String(s.tenantId || 'default'),
          code: String(s.code),
          name: String(s.name),
          npwp_nik: s.npwpNik ? String(s.npwpNik) : null,
          phone: s.phone ? String(s.phone) : null,
          email: s.email ? String(s.email) : null,
          address: s.address ? String(s.address) : null,
          default_payment_terms: String(s.defaultPaymentTerms || 'Net 30'),
          is_consignment: Boolean(s.isConsignment),
          is_active: s.isActive !== false,
        }))
      );
      await client.query(
        `DELETE FROM suppliers s
         USING jsonb_to_recordset($1::jsonb) AS x(id TEXT, tenant_id TEXT, code TEXT, name TEXT)
         WHERE s.tenant_id = x.tenant_id
           AND s.id <> x.id
           AND (s.code = x.code OR lower(s.name) = lower(x.name))`,
        [supplierRowsJson]
      );
      await client.query(
        `INSERT INTO suppliers (
           id, tenant_id, code, name, npwp_nik, phone, email, address,
           default_payment_terms, is_consignment, is_active
         )
         SELECT
           x.id, x.tenant_id, x.code, x.name, x.npwp_nik, x.phone, x.email, x.address,
           x.default_payment_terms, x.is_consignment, x.is_active
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           tenant_id TEXT,
           code TEXT,
           name TEXT,
           npwp_nik TEXT,
           phone TEXT,
           email TEXT,
           address TEXT,
           default_payment_terms TEXT,
           is_consignment BOOLEAN,
           is_active BOOLEAN
         )
         ON CONFLICT (id) DO UPDATE SET
           tenant_id = EXCLUDED.tenant_id,
           code = EXCLUDED.code,
           name = EXCLUDED.name,
           npwp_nik = EXCLUDED.npwp_nik,
           phone = EXCLUDED.phone,
           email = EXCLUDED.email,
           address = EXCLUDED.address,
           default_payment_terms = EXCLUDED.default_payment_terms,
           is_consignment = EXCLUDED.is_consignment,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()`,
        [supplierRowsJson]
      );
    }

    if (shouldSyncSettings && relational?.systemSettings && relational.tenantId) {
      const s = relational.systemSettings;
      await client.query(
        `UPDATE system_settings
         SET active_modules = COALESCE($2::jsonb, active_modules),
             coa_mapping = COALESCE($3::jsonb, coa_mapping),
             business_rules = COALESCE($4::jsonb, business_rules),
             governance_policy = COALESCE($5::jsonb, governance_policy),
             erp_config = COALESCE($6::jsonb, erp_config),
             version = version + 1,
             updated_at = NOW()
         WHERE tenant_id = $1`,
        [
          relational.tenantId,
          s.activeModules ? JSON.stringify(s.activeModules) : null,
          s.coaMapping ? JSON.stringify(s.coaMapping) : null,
          s.businessRules ? JSON.stringify(s.businessRules) : null,
          s.governancePolicy ? JSON.stringify(s.governancePolicy) : null,
          s.erpConfig ? JSON.stringify(s.erpConfig) : null,
        ]
      );
    }

    if (shouldSyncUsers) {
      const tenantId = String(relational?.tenantId || 'TENANT-GROCEMART-ID');
      const userRowsJson = JSON.stringify(
        validUsers.map((u) => ({
          id: String(u.id),
          tenant_id: tenantId,
          branch_id: String(u.branchId || 'ALL'),
          username: String(u.username),
          email: String(u.email),
          full_name: String(u.fullName || u.username),
          password_hash: String(u.passwordHash || ''),
          supervisor_pin_hash: u.supervisorPinHash ? String(u.supervisorPinHash) : null,
          role: String(u.role || 'cashier'),
          role_code: String(u.roleCode || 'POS_CASHIER'),
          division_label: String(u.divisionLabel || u.roleCode || 'POS Cashier'),
          is_active: u.isActive !== false,
          hide_financial_cost: Boolean(u.hideFinancialCost),
          theme_preference: typeof u.themePreference === 'string' && u.themePreference.trim() ? u.themePreference.trim() : 'emerald-night',
          module_permissions: u.modulePermissions || {},
        }))
      );
      await client.query(
        `INSERT INTO users (
           id, tenant_id, branch_id, username, email, full_name,
           password_hash, supervisor_pin_hash, role, role_code,
           division_label, is_active, hide_financial_cost, theme_preference, module_permissions
         )
         SELECT
           id, tenant_id, branch_id, username, email, full_name,
           password_hash, supervisor_pin_hash, role, role_code,
           division_label, is_active, hide_financial_cost, theme_preference, module_permissions
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           tenant_id TEXT,
           branch_id TEXT,
           username TEXT,
           email TEXT,
           full_name TEXT,
           password_hash TEXT,
           supervisor_pin_hash TEXT,
           role TEXT,
           role_code TEXT,
           division_label TEXT,
           is_active BOOLEAN,
           hide_financial_cost BOOLEAN,
           theme_preference TEXT,
           module_permissions JSONB
         )
         ON CONFLICT (id) DO UPDATE SET
           branch_id = EXCLUDED.branch_id,
           full_name = EXCLUDED.full_name,
           password_hash = EXCLUDED.password_hash,
           supervisor_pin_hash = EXCLUDED.supervisor_pin_hash,
           role = EXCLUDED.role,
           role_code = EXCLUDED.role_code,
           division_label = EXCLUDED.division_label,
           is_active = EXCLUDED.is_active,
           hide_financial_cost = EXCLUDED.hide_financial_cost,
           theme_preference = COALESCE(NULLIF(EXCLUDED.theme_preference, ''), users.theme_preference, 'emerald-night'),
           module_permissions = EXCLUDED.module_permissions,
           version = users.version + 1,
           updated_at = NOW()`,
        [userRowsJson]
      );
    }

    if (newStockLedger.length > 0) {
      await client.query(
        `INSERT INTO stock_ledger (
           entry_id, branch_id, sku, batch_id, lot_number, movement_type,
           delta_base_qty, balance_after_qty, unit_cost_idr, reference_doc, operator_name, notes
         )
         SELECT * FROM UNNEST(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
           $7::numeric[], $8::numeric[], $9::numeric[], $10::text[], $11::text[], $12::text[]
         )
         ON CONFLICT (entry_id) DO NOTHING`,
        [
          newStockLedger.map((le) => le.entryId),
          newStockLedger.map((le) => le.branchId),
          newStockLedger.map((le) => le.sku),
          newStockLedger.map((le) => le.batchId || null),
          newStockLedger.map((le) => le.lotNumber || null),
          newStockLedger.map((le) => le.movementType),
          newStockLedger.map((le) => le.deltaBaseQty),
          newStockLedger.map((le) => le.balanceAfterQty),
          newStockLedger.map((le) => le.unitCostIdr),
          newStockLedger.map((le) => le.referenceDoc),
          newStockLedger.map((le) => le.operatorName),
          newStockLedger.map((le) => le.notes || null),
        ]
      );
    }

    if (newGlEntries.length > 0) {
      const grouped = new Map<string, GeneralLedgerInsertInput[]>();
      for (const gl of newGlEntries) {
        const list = grouped.get(gl.voucherNumber) || [];
        list.push(gl);
        grouped.set(gl.voucherNumber, list);
      }
      const balancedRows: GeneralLedgerInsertInput[] = [];
      for (const [voucher, lines] of grouped.entries()) {
        const nonZeroLines = lines.filter(
          (l) => Math.max(0, Number(l.debitIdr || 0)) > 0 || Math.max(0, Number(l.creditIdr || 0)) > 0
        );
        if (nonZeroLines.length === 0) continue;
        const totalDebit = nonZeroLines.reduce((sum, l) => sum + Math.max(0, Number(l.debitIdr || 0)), 0);
        const totalCredit = nonZeroLines.reduce((sum, l) => sum + Math.max(0, Number(l.creditIdr || 0)), 0);
        if (Math.abs(totalDebit - totalCredit) > 0.001) {
          throw new Error(
            `UNBALANCED_GL_VOUCHER: Voucher ${voucher} failed double-entry balance (Debit=${totalDebit}, Credit=${totalCredit}).`
          );
        }
        balancedRows.push(...nonZeroLines);
      }
      if (balancedRows.length > 0) {
        await client.query(
          `INSERT INTO general_ledger (
             id, voucher_number, branch_id, account_code, account_name, category,
             debit_idr, credit_idr, reference_type, reference_id, description, posted_by
           )
           SELECT * FROM UNNEST(
             $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
             $7::numeric[], $8::numeric[], $9::text[], $10::text[], $11::text[], $12::text[]
           )
           ON CONFLICT (id) DO NOTHING`,
          [
            balancedRows.map((l) => l.id),
            balancedRows.map((l) => l.voucherNumber),
            balancedRows.map((l) => l.branchId),
            balancedRows.map((l) => l.accountCode),
            balancedRows.map((l) => l.accountName),
            balancedRows.map((l) => l.category || 'GENERAL'),
            balancedRows.map((l) => Number(l.debitIdr || 0)),
            balancedRows.map((l) => Number(l.creditIdr || 0)),
            balancedRows.map((l) => l.referenceType),
            balancedRows.map((l) => l.referenceId),
            balancedRows.map((l) => l.description || null),
            balancedRows.map((l) => l.postedBy || null),
          ]
        );
      }
    }

    if (newAuditLogs.length > 0) {
      await client.query(
        `INSERT INTO audit_logs (
           id, branch_id, module, action, reference_id, actor_id, actor_name, actor_role, summary, metadata
         )
         SELECT
           u.id, u.branch_id, u.module, u.action, u.reference_id, u.actor_id,
           u.actor_name, u.actor_role, u.summary, COALESCE(u.metadata, '{}'::jsonb)
         FROM UNNEST(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
           $6::text[], $7::text[], $8::text[], $9::text[], $10::jsonb[]
         ) AS u(id, branch_id, module, action, reference_id, actor_id, actor_name, actor_role, summary, metadata)
         ON CONFLICT (id) DO NOTHING`,
        [
          newAuditLogs.map((al) => al.id),
          newAuditLogs.map((al) => al.branchId),
          newAuditLogs.map((al) => al.module),
          newAuditLogs.map((al) => al.action),
          newAuditLogs.map((al) => al.referenceId || null),
          newAuditLogs.map((al) => al.actorId || null),
          newAuditLogs.map((al) => al.actorName),
          newAuditLogs.map((al) => al.actorRole || null),
          newAuditLogs.map((al) => al.summary),
          newAuditLogs.map((al) =>
            JSON.stringify(al.metadata && typeof al.metadata === 'object' ? al.metadata : {})
          ),
        ]
      );
    }

    if (changedConsignment.length > 0) {
      for (const ce of changedConsignment) {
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
             version = consignment_ledger.version + 1,
             updated_at = NOW()`,
          [
            String(ce.id),
            String(ce.storeId || ce.branchId || 'store-jkt-senopati'),
            String(ce.storeName || ''),
            String(ce.channel || 'POS'),
            String(ce.referenceId || ''),
            String(ce.sku || ''),
            String(ce.productName || ''),
            ce.consignmentSupplierId ? String(ce.consignmentSupplierId) : null,
            String(ce.supplierName || ''),
            ce.lotNumber ? String(ce.lotNumber) : null,
            Number(ce.quantitySold) || 0,
            Number(ce.sellingPriceIDR) || 0,
            Number(ce.grossSalesIDR) || 0,
            Number(ce.commissionPercent) || 20,
            Number(ce.storeMarginIDR) || 0,
            Number(ce.payableToVendorIDR) || 0,
            String(ce.status || 'UNSETTLED'),
            ce.vendorBillId ? String(ce.vendorBillId) : null,
            ce.settledAt ? String(ce.settledAt) : null,
            JSON.stringify(ce.glVoucherIds || []),
            ce.timestamp ? String(ce.timestamp) : null,
          ]
        );
      }
    }
    if (changedBatches.length > 0) {
      const batchRowsJson = JSON.stringify(
        changedBatches.map((b) => ({
          batch_id: String(b.batchId),
          branch_id: String(b.storeId || b.branchId),
          sku: String(b.sku),
          product_name: String(b.productName || b.sku),
          lot_number: String(b.lotNumber || b.batchId),
          rack_bin_code: b.rackBinCode ? String(b.rackBinCode) : null,
          storage_zone: String(b.storageZone || 'cold_chilled'),
          rotation_strategy: String(b.rotationStrategy || 'FEFO'),
          received_date: b.receivedDate ? String(b.receivedDate) : new Date().toISOString(),
          expiry_date: b.expiryDate ? String(b.expiryDate) : new Date(Date.now() + 30 * 86400000).toISOString(),
          initial_quantity: Math.max(0, Number(b.initialQuantity ?? b.currentStock ?? 0)),
          current_stock: Math.max(0, Number(b.currentStock ?? 0)),
          unit_cost: Math.max(0, Number(b.unitCost ?? 0)),
          selling_price: Math.max(0, Number(b.sellingPrice ?? 0)),
          markdown_discount_percent: Math.max(0, Math.min(100, Math.round(Number(b.markdownDiscountPercent ?? 0)))),
          markdown_request_status: b.markdownRequestStatus ? String(b.markdownRequestStatus) : null,
          dynamic_discount_sku: b.dynamicDiscountSku ? String(b.dynamicDiscountSku) : null,
          is_consignment: Boolean(b.isConsignment),
          is_recalled: Boolean(b.isRecalled),
          status: String(b.status || 'active'),
        }))
      );
      await client.query(
        `INSERT INTO batches (
           batch_id, branch_id, sku, product_name, lot_number, rack_bin_code, storage_zone,
           rotation_strategy, received_date, expiry_date, initial_quantity, current_stock,
           unit_cost, selling_price, markdown_discount_percent, markdown_request_status,
           dynamic_discount_sku, is_consignment, is_recalled, status
         )
         SELECT
           x.batch_id, x.branch_id, x.sku, x.product_name, x.lot_number, x.rack_bin_code, x.storage_zone,
           x.rotation_strategy, x.received_date::timestamptz, x.expiry_date::timestamptz, x.initial_quantity, x.current_stock,
           x.unit_cost, x.selling_price, x.markdown_discount_percent, x.markdown_request_status,
           x.dynamic_discount_sku, x.is_consignment, x.is_recalled, x.status
         FROM jsonb_to_recordset($1::jsonb) AS x(
           batch_id TEXT,
           branch_id TEXT,
           sku TEXT,
           product_name TEXT,
           lot_number TEXT,
           rack_bin_code TEXT,
           storage_zone TEXT,
           rotation_strategy TEXT,
           received_date TEXT,
           expiry_date TEXT,
           initial_quantity NUMERIC,
           current_stock NUMERIC,
           unit_cost NUMERIC,
           selling_price NUMERIC,
           markdown_discount_percent INTEGER,
           markdown_request_status TEXT,
           dynamic_discount_sku TEXT,
           is_consignment BOOLEAN,
           is_recalled BOOLEAN,
           status TEXT
         )
         WHERE EXISTS (SELECT 1 FROM branches br WHERE br.id = x.branch_id)
           AND EXISTS (SELECT 1 FROM products pr WHERE pr.sku = x.sku)
         ON CONFLICT (batch_id) DO UPDATE SET
           rack_bin_code = COALESCE(EXCLUDED.rack_bin_code, batches.rack_bin_code),
           current_stock = EXCLUDED.current_stock,
           unit_cost = EXCLUDED.unit_cost,
           selling_price = EXCLUDED.selling_price,
           markdown_discount_percent = EXCLUDED.markdown_discount_percent,
           markdown_request_status = EXCLUDED.markdown_request_status,
           dynamic_discount_sku = EXCLUDED.dynamic_discount_sku,
           is_consignment = EXCLUDED.is_consignment,
           is_recalled = EXCLUDED.is_recalled,
           status = EXCLUDED.status,
           version = batches.version + 1,
           updated_at = NOW()`,
        [batchRowsJson]
      );
    }

    if (changedQuants.length > 0) {
      const quantRowsJson = JSON.stringify(
        changedQuants.map((q) => {
          const branchId = String(q.storeId || q.branchId);
          const sku = String(q.sku);
          const phys = Math.max(0, Number(q.physicalStock ?? 0));
          const resv = Math.max(0, Number(q.reservedStock ?? 0));
          const avail = Number(q.availableStock ?? Math.max(0, phys - resv));
          const quar = Math.max(0, Number(q.quarantineStock ?? 0));
          const cost = Math.max(0, Number(q.unitCost ?? 0));
          return {
            id: String(q.id || `SQ-${branchId}-${sku}`),
            branch_id: branchId,
            sku,
            rack_bin_code: q.rackBinCode ? String(q.rackBinCode) : null,
            physical_stock: phys,
            reserved_stock: resv,
            available_stock: avail,
            quarantine_stock: quar,
            unit_cost: cost,
            total_valuation: Number((phys * cost).toFixed(2)),
          };
        })
      );
      await client.query(
        `INSERT INTO stock_quants (
           id, branch_id, sku, rack_bin_code, physical_stock, reserved_stock,
           available_stock, quarantine_stock, unit_cost, total_valuation
         )
         SELECT
           x.id, x.branch_id, x.sku, x.rack_bin_code, x.physical_stock, x.reserved_stock,
           x.available_stock, x.quarantine_stock, x.unit_cost, x.total_valuation
         FROM jsonb_to_recordset($1::jsonb) AS x(
           id TEXT,
           branch_id TEXT,
           sku TEXT,
           rack_bin_code TEXT,
           physical_stock NUMERIC,
           reserved_stock NUMERIC,
           available_stock NUMERIC,
           quarantine_stock NUMERIC,
           unit_cost NUMERIC,
           total_valuation NUMERIC
         )
         WHERE EXISTS (SELECT 1 FROM branches br WHERE br.id = x.branch_id)
           AND EXISTS (SELECT 1 FROM products pr WHERE pr.sku = x.sku)
         ON CONFLICT (branch_id, sku) DO UPDATE SET
           rack_bin_code = COALESCE(EXCLUDED.rack_bin_code, stock_quants.rack_bin_code),
           physical_stock = EXCLUDED.physical_stock,
           reserved_stock = EXCLUDED.reserved_stock,
           available_stock = EXCLUDED.available_stock,
           quarantine_stock = EXCLUDED.quarantine_stock,
           unit_cost = EXCLUDED.unit_cost,
           total_valuation = EXCLUDED.total_valuation,
           version = stock_quants.version + 1,
           updated_at = NOW()`,
        [quantRowsJson]
      );
    }
  };

  if (existingClient) {
    await runRelationalSync(existingClient);
  } else {
    await withTransaction(runRelationalSync);
  }

  // Update watermarks strictly AFTER ACID transaction commits and invalidate the 150ms GET coalesce window
  if (committedVersion > 0) {
    markLocalRuntimeStateVersion(committedVersion, committedUpdatedAt, { invalidateReadWindow: true });
  }
  if (shouldSyncTenants) lastSyncedTenantsHash = nextTenantsHash;
  if (shouldSyncBranches) lastSyncedBranchesHash = nextBranchesHash;
  if (shouldSyncProducts) lastSyncedProductsHash = nextProductsHash;
  if (shouldSyncRacks) lastSyncedRacksHash = nextRacksHash;
  if (shouldSyncSuppliers) lastSyncedSuppliersHash = nextSuppliersHash;
  if (shouldSyncSettings) lastSyncedSettingsHash = nextSettingsHash;
  if (shouldSyncUsers) lastSyncedUsersHash = nextUsersHash;
  for (const le of newStockLedger) syncedStockLedgerIds.add(le.entryId);
  for (const gl of newGlEntries) syncedGeneralLedgerIds.add(gl.id);
  for (const al of newAuditLogs) syncedAuditLogIds.add(al.id);
  for (const ce of changedConsignment) {
    const id = ce?.id ? String(ce.id) : '';
    if (id) syncedConsignmentSignatures.set(id, buildConsignmentSignature(ce));
  }
  for (const b of changedBatches) {
    const id = b?.batchId ? String(b.batchId) : '';
    if (id) syncedBatchSignatures.set(id, buildBatchSignature(b));
  }
  for (const q of changedQuants) {
    const branchId = String(q?.storeId || q?.branchId || '');
    const sku = String(q?.sku || '');
    if (branchId && sku) syncedQuantSignatures.set(`${branchId}::${sku}`, buildQuantSignature(q));
  }

  return true;
}

/**
 * Persist domain-specific records atomically inside an active transaction.
 */
export async function upsertPosShiftTx(
  client: PoolClient,
  shift: {
    shiftId: string;
    branchId: string;
    registerId: string;
    cashierId: string;
    cashierName: string;
    status: 'OPEN' | 'CLOSED';
    openingFloatIdr: number;
    expectedCashIdr: number;
    blindCountedCashIdr?: number | null;
    varianceIdr?: number | null;
    denominations?: unknown[];
    openedAt?: string;
    closedAt?: string | null;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO pos_shifts (
       shift_id, branch_id, register_id, cashier_id, cashier_name, status,
       opening_float_idr, expected_cash_idr, blind_counted_cash_idr,
       variance_idr, denominations_json, opened_at, closed_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,COALESCE($12::timestamptz, NOW()),$13::timestamptz)
     ON CONFLICT (shift_id) DO UPDATE SET
       status = EXCLUDED.status,
       expected_cash_idr = EXCLUDED.expected_cash_idr,
       blind_counted_cash_idr = EXCLUDED.blind_counted_cash_idr,
       variance_idr = EXCLUDED.variance_idr,
       denominations_json = EXCLUDED.denominations_json,
       closed_at = EXCLUDED.closed_at,
       version = pos_shifts.version + 1,
       updated_at = NOW()`,
    [
      shift.shiftId,
      shift.branchId,
      shift.registerId,
      shift.cashierId,
      shift.cashierName,
      shift.status,
      shift.openingFloatIdr,
      shift.expectedCashIdr,
      shift.blindCountedCashIdr ?? null,
      shift.varianceIdr ?? null,
      JSON.stringify(shift.denominations || []),
      shift.openedAt || null,
      shift.closedAt || null,
    ]
  );
}

export async function upsertPosTransactionTx(
  client: PoolClient,
  tx: {
    id: string;
    receiptNumber: string;
    branchId: string;
    shiftId?: string | null;
    cashierId: string;
    cashierName: string;
    crmAccountId?: string | null;
    paymentMethod: string;
    splitPayments?: unknown[];
    items: unknown[];
    subtotalIdr: number;
    discountIdr: number;
    taxIdr: number;
    totalIdr: number;
    totalCogsIdr: number;
    promoCode?: string | null;
    idempotencyKey?: string | null;
    glVoucherRef?: string | null;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO pos_transactions (
       id, receipt_number, branch_id, shift_id, cashier_id, cashier_name, crm_account_id,
       payment_method, split_payments_json, items_json, subtotal_idr, discount_idr,
       tax_idr, total_idr, total_cogs_idr, promo_code, idempotency_key, gl_voucher_ref
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18)
     ON CONFLICT (id) DO NOTHING`,
    [
      tx.id,
      tx.receiptNumber,
      tx.branchId,
      tx.shiftId || null,
      tx.cashierId,
      tx.cashierName,
      tx.crmAccountId || null,
      tx.paymentMethod,
      JSON.stringify(tx.splitPayments || []),
      JSON.stringify(tx.items || []),
      tx.subtotalIdr,
      tx.discountIdr,
      tx.taxIdr,
      tx.totalIdr,
      tx.totalCogsIdr,
      tx.promoCode || null,
      tx.idempotencyKey || null,
      tx.glVoucherRef || null,
    ]
  );
}

export async function upsertApprovalQueueItemTx(
  client: PoolClient,
  item: {
    id: string;
    module: string;
    documentId: string;
    documentTitle: string;
    branchId: string;
    requestedBy: string;
    amountIdr: number;
    currentTierLevel: number;
    requiredTierLevel: number;
    status: string;
    payloadSummary: Record<string, unknown>;
    history: unknown[];
  }
): Promise<void> {
  await client.query(
    `INSERT INTO approval_queue (
       id, module, document_id, document_title, branch_id, requested_by,
       amount_idr, current_tier_level, required_tier_level, status,
       payload_summary, history_json
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       current_tier_level = EXCLUDED.current_tier_level,
       status = EXCLUDED.status,
       history_json = EXCLUDED.history_json,
       resolved_at = CASE WHEN EXCLUDED.status IN ('APPROVED','REJECTED') THEN NOW() ELSE approval_queue.resolved_at END,
       version = approval_queue.version + 1,
       updated_at = NOW()`,
    [
      item.id,
      item.module,
      item.documentId,
      item.documentTitle,
      item.branchId,
      item.requestedBy,
      item.amountIdr,
      item.currentTierLevel,
      item.requiredTierLevel,
      item.status,
      JSON.stringify(item.payloadSummary || {}),
      JSON.stringify(item.history || []),
    ]
  );
}

export async function upsertReturnableContainerTx(
  client: PoolClient,
  rec: {
    id: string;
    branchId: string;
    containerCode: string;
    containerType: string;
    counterpartyName: string;
    qtyIssued: number;
    qtyReturned: number;
    depositValueIdr: number;
    status: string;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO returnable_containers (
       id, branch_id, container_code, container_type, counterparty_name,
       qty_issued, qty_returned, deposit_value_idr, status
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET
       qty_issued = EXCLUDED.qty_issued,
       qty_returned = EXCLUDED.qty_returned,
       deposit_value_idr = EXCLUDED.deposit_value_idr,
       status = EXCLUDED.status,
       version = returnable_containers.version + 1,
       updated_at = NOW()`,
    [
      rec.id,
      rec.branchId,
      rec.containerCode,
      rec.containerType,
      rec.counterpartyName,
      rec.qtyIssued,
      rec.qtyReturned,
      rec.depositValueIdr,
      rec.status,
    ]
  );
}

export async function upsertStockTransferTx(
  client: PoolClient,
  transfer: {
    id: string;
    sourceBranchId: string;
    destinationBranchId: string;
    sku: string;
    productName: string;
    quantity: number;
    unitCostIdr: number;
    status: string;
    requestedBy?: string | null;
    approvedBy?: string | null;
    notes?: string | null;
  }
): Promise<void> {
  const itemsJson = JSON.stringify([
    {
      sku: transfer.sku,
      productName: transfer.productName,
      quantity: Number(transfer.quantity || 0),
      unitCostIdr: Number(transfer.unitCostIdr || 0),
    },
  ]);
  await client.query(
    `INSERT INTO stock_transfers (
       id, transfer_number, source_branch_id, target_branch_id, status,
       items_json, requested_by, approved_by, notes
     )
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status,
       items_json = EXCLUDED.items_json,
       approved_by = COALESCE(EXCLUDED.approved_by, stock_transfers.approved_by),
       notes = COALESCE(EXCLUDED.notes, stock_transfers.notes),
       version = stock_transfers.version + 1,
       updated_at = NOW()`,
    [
      transfer.id,
      transfer.id,
      transfer.sourceBranchId,
      transfer.destinationBranchId,
      transfer.status,
      itemsJson,
      transfer.requestedBy || 'System',
      transfer.approvedBy || null,
      transfer.notes || null,
    ]
  );
}

export async function upsertDestinationTransferStockTx(
  client: PoolClient,
  params: {
    destinationBranchId: string;
    sku: string;
    productName: string;
    quantityAdded: number;
    unitCostIdr: number;
    sellingPriceIdr: number;
    isConsignment?: boolean;
    batches: Array<{
      batchId: string;
      lotNumber: string;
      storageZone: string;
      receivedDate: string;
      expiryDate: string;
      quantity: number;
      unitCost: number;
      sellingPrice: number;
      status: string;
    }>;
  }
): Promise<void> {
  for (const b of params.batches) {
    await client.query(
      `INSERT INTO batches (
         batch_id, branch_id, sku, product_name, lot_number, storage_zone,
         rotation_strategy, received_date, expiry_date, initial_quantity,
         current_stock, unit_cost, selling_price, is_consignment, status
       )
       VALUES ($1,$2,$3,$4,$5,$6,'FEFO',$7::timestamptz,$8::timestamptz,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (batch_id) DO UPDATE SET
         current_stock = EXCLUDED.current_stock,
         status = EXCLUDED.status,
         version = batches.version + 1,
         updated_at = NOW()`,
      [
        b.batchId,
        params.destinationBranchId,
        params.sku,
        params.productName,
        b.lotNumber,
        b.storageZone || 'cold_chilled',
        b.receivedDate,
        b.expiryDate,
        Number(b.quantity || 0),
        Number(b.quantity || 0),
        Number(b.unitCost || 0),
        Number(b.sellingPrice || 0),
        Boolean(params.isConsignment),
        b.status || 'fresh',
      ]
    );
  }

  const lockedDest = await client.query<{
    id: string;
    physical_stock: string;
    reserved_stock: string;
    unit_cost: string;
  }>(
    `SELECT id, physical_stock, reserved_stock, unit_cost
     FROM stock_quants
     WHERE branch_id = $1 AND sku = $2
     FOR UPDATE`,
    [params.destinationBranchId, params.sku]
  );

  if (lockedDest.rows.length > 0) {
    const row = lockedDest.rows[0];
    const oldPhys = Math.max(0, Number(row.physical_stock) || 0);
    const reserved = Math.max(0, Number(row.reserved_stock) || 0);
    const oldCost = Number(row.unit_cost) || params.unitCostIdr;
    const nextPhys = Number((oldPhys + params.quantityAdded).toFixed(3));
    const nextAvail = Math.max(0, Number((nextPhys - reserved).toFixed(3)));
    const nextWac =
      nextPhys > 0
        ? Number((((oldPhys * oldCost) + (params.quantityAdded * params.unitCostIdr)) / nextPhys).toFixed(2))
        : params.unitCostIdr;

    const nextTotalVal = params.isConsignment ? 0 : Number((nextPhys * nextWac).toFixed(2));

    await client.query(
      `UPDATE stock_quants
       SET physical_stock = $1,
           available_stock = $2,
           unit_cost = $3,
           total_valuation = $4,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $5`,
      [nextPhys, nextAvail, nextWac, nextTotalVal, row.id]
    );
  } else {
    const quantId = `SQ-${params.destinationBranchId}-${params.sku}`;
    const qtyAdded = Number(params.quantityAdded || 0);
    const unitCost = Number(params.unitCostIdr || 0);
    const isConsignment = Boolean(params.isConsignment);
    const totalVal = isConsignment ? 0 : Number((qtyAdded * unitCost).toFixed(2));
    await client.query(
      `INSERT INTO stock_quants (
         id, branch_id, sku, physical_stock, reserved_stock, available_stock, unit_cost, total_valuation
       )
       VALUES ($1,$2,$3,$4,0,$4,$5,$6)
       ON CONFLICT (branch_id, sku) DO UPDATE SET
         physical_stock = stock_quants.physical_stock + EXCLUDED.physical_stock,
         available_stock = GREATEST(0, (stock_quants.physical_stock + EXCLUDED.physical_stock) - stock_quants.reserved_stock),
         unit_cost = CASE
           WHEN (stock_quants.physical_stock + EXCLUDED.physical_stock) > 0
           THEN ROUND((((stock_quants.physical_stock * stock_quants.unit_cost) + (EXCLUDED.physical_stock * EXCLUDED.unit_cost)) / (stock_quants.physical_stock + EXCLUDED.physical_stock))::numeric, 2)
           ELSE EXCLUDED.unit_cost
         END,
         total_valuation = CASE
           WHEN $7::boolean THEN 0
           ELSE ROUND(((stock_quants.physical_stock * stock_quants.unit_cost) + (EXCLUDED.physical_stock * EXCLUDED.unit_cost))::numeric, 2)
         END,
         version = stock_quants.version + 1,
         updated_at = NOW()`,
      [
        quantId,
        params.destinationBranchId,
        params.sku,
        qtyAdded,
        unitCost,
        totalVal,
        isConsignment,
      ]
    );
  }
}

export async function loadRelationalSnapshotCounts(): Promise<Record<string, number> | null> {
  const pool = getPgPool();
  if (!pool || getDbMode() !== 'cloud_sql') return null;
  const tables = [
    'tenants',
    'branches',
    'users',
    'products',
    'racks',
    'batches',
    'stock_quants',
    'stock_ledger',
    'general_ledger',
    'pos_shifts',
    'pos_transactions',
    'sync_idempotency_log',
  ];
  const counts: Record<string, number> = {};
  for (const tbl of tables) {
    const res = await pool.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM ${tbl}`);
    counts[tbl] = Number(res.rows[0]?.cnt || 0);
  }
  return counts;
}
