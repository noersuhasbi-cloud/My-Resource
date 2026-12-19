-- ============================================================================
-- GroceMart ERP — Production Anti-Fraud & Immutable Stock Ledger Schema
-- Target: PostgreSQL 15+ / Supabase Migration-Ready DDL
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Multi-Tenant & Branch Master
CREATE TABLE IF NOT EXISTS tenants (
  tenant_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name    TEXT NOT NULL,
  default_lang    TEXT NOT NULL DEFAULT 'id' CHECK (default_lang IN ('id', 'en')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS branches (
  branch_id       TEXT PRIMARY KEY,
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_name     TEXT NOT NULL,
  city            TEXT NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches (tenant_id);

-- 2. Tenant Feature Flags & Business Rules
CREATE TABLE IF NOT EXISTS tenant_feature_flags (
  tenant_id               UUID PRIMARY KEY REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  inventory_fefo          BOOLEAN NOT NULL DEFAULT TRUE,
  waste_shrinkage         BOOLEAN NOT NULL DEFAULT TRUE,
  purchasing              BOOLEAN NOT NULL DEFAULT TRUE,
  pos_kasir               BOOLEAN NOT NULL DEFAULT TRUE,
  akuntansi_coa           BOOLEAN NOT NULL DEFAULT TRUE,
  crm                     BOOLEAN NOT NULL DEFAULT TRUE,
  fleet_logistik          BOOLEAN NOT NULL DEFAULT TRUE,
  iot_cold_chain          BOOLEAN NOT NULL DEFAULT FALSE,
  cold_storage_mode       TEXT NOT NULL DEFAULT 'MANUAL_LOG' CHECK (cold_storage_mode IN ('MANUAL_LOG', 'IOT_WEBHOOK')),
  allow_negative_stock    BOOLEAN NOT NULL DEFAULT FALSE,
  pos_blind_close         BOOLEAN NOT NULL DEFAULT TRUE,
  language                TEXT NOT NULL DEFAULT 'id' CHECK (language IN ('id', 'en')),
  updated_by              TEXT NOT NULL,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Dynamic COA Mappings (Zero Hardcoded Account Codes in Operational UIs)
CREATE TABLE IF NOT EXISTS coa_mappings (
  tenant_id                 UUID PRIMARY KEY REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  inventory_account_code    TEXT NOT NULL DEFAULT '1040',
  cogs_account_code         TEXT NOT NULL DEFAULT '5010',
  shrinkage_account_code    TEXT NOT NULL DEFAULT '6030',
  cash_short_account_code   TEXT NOT NULL DEFAULT '6090',
  cash_over_account_code    TEXT NOT NULL DEFAULT '4090',
  updated_by                TEXT NOT NULL,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Master Products with Smallest Unit (base_uom) & Exact Numeric Costing
CREATE TABLE IF NOT EXISTS products (
  sku_id               TEXT PRIMARY KEY,
  tenant_id            UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  product_name         TEXT NOT NULL,
  category             TEXT NOT NULL,
  base_uom             TEXT NOT NULL CHECK (base_uom IN ('g', 'ml', 'pcs')),
  display_uom          TEXT NOT NULL,
  conversion_to_base   NUMERIC(18, 4) NOT NULL DEFAULT 1 CHECK (conversion_to_base > 0),
  unit_cost_base_idr   NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (unit_cost_base_idr >= 0),
  is_consignment       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_tenant_category ON products (tenant_id, category);

-- 5. FEFO Inventory Batches (Metadata Only — On-Hand Stock Derived Strictly from stock_ledger)
CREATE TABLE IF NOT EXISTS inventory_batches (
  batch_id               TEXT PRIMARY KEY,
  tenant_id              UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id              TEXT NOT NULL REFERENCES branches(branch_id) ON DELETE RESTRICT,
  sku_id                 TEXT NOT NULL REFERENCES products(sku_id) ON DELETE RESTRICT,
  lot_number             TEXT NOT NULL,
  expiry_date            DATE NOT NULL,
  unit_cost_base_idr     NUMERIC(18, 4) NOT NULL CHECK (unit_cost_base_idr >= 0),
  markdown_discount_pct  NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (markdown_discount_pct BETWEEN 0 AND 100),
  is_recalled            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_batches_tenant_branch_expiry ON inventory_batches (tenant_id, branch_id, expiry_date);

-- 6. Immutable Append-Only Stock Ledger (Single Source of Truth in base_uom)
CREATE TABLE IF NOT EXISTS stock_ledger (
  ledger_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id            TEXT NOT NULL REFERENCES branches(branch_id) ON DELETE RESTRICT,
  sku_id               TEXT NOT NULL REFERENCES products(sku_id) ON DELETE RESTRICT,
  batch_id             TEXT REFERENCES inventory_batches(batch_id) ON DELETE RESTRICT,
  movement_type        TEXT NOT NULL CHECK (movement_type IN (
                         'OPENING_BALANCE',
                         'GOODS_RECEIPT',
                         'POS_SALE',
                         'POS_RETURN_RESTOCK',
                         'WASTE_APPROVED',
                         'STOCK_OPNAME_ADJ',
                         'TRANSFER_OUT',
                         'TRANSFER_IN',
                         'FEFO_ALLOCATION'
                       )),
  qty_in_base          NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (qty_in_base >= 0),
  qty_out_base         NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (qty_out_base >= 0),
  base_uom             TEXT NOT NULL CHECK (base_uom IN ('g', 'ml', 'pcs')),
  unit_cost_base_idr   NUMERIC(18, 4) NOT NULL CHECK (unit_cost_base_idr >= 0),
  reference_type       TEXT NOT NULL,
  reference_id         TEXT NOT NULL,
  created_by           TEXT NOT NULL,
  occurred_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes                TEXT,
  CONSTRAINT chk_stock_ledger_one_direction CHECK (
    (qty_in_base > 0 AND qty_out_base = 0) OR (qty_out_base > 0 AND qty_in_base = 0)
  )
);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_lookup ON stock_ledger (tenant_id, branch_id, sku_id, batch_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_ref ON stock_ledger (reference_type, reference_id);

-- Enforce Append-Only Immutability at Database Level
CREATE OR REPLACE FUNCTION enforce_immutable_stock_ledger()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'stock_ledger is strictly immutable (append-only). Post a compensating entry instead.';
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_ledger_no_update_delete ON stock_ledger;
CREATE TRIGGER trg_stock_ledger_no_update_delete
BEFORE UPDATE OR DELETE ON stock_ledger
FOR EACH ROW EXECUTE FUNCTION enforce_immutable_stock_ledger();

-- 7. Derived Batch On-Hand View & Unified FEFO KPI View (Zero Discrepancy)
CREATE OR REPLACE VIEW v_batch_stock_on_hand AS
SELECT
  b.tenant_id,
  b.branch_id,
  b.batch_id,
  b.sku_id,
  p.product_name,
  p.base_uom,
  p.conversion_to_base,
  b.lot_number,
  b.expiry_date,
  (b.expiry_date - CURRENT_DATE) AS days_until_expiry,
  COALESCE(SUM(l.qty_in_base) - SUM(l.qty_out_base), 0) AS on_hand_base_qty,
  ROUND(COALESCE(SUM(l.qty_in_base) - SUM(l.qty_out_base), 0) * b.unit_cost_base_idr) AS batch_valuation_idr,
  b.markdown_discount_pct,
  b.is_recalled
FROM inventory_batches b
JOIN products p ON p.sku_id = b.sku_id
LEFT JOIN stock_ledger l
  ON l.tenant_id = b.tenant_id
 AND l.branch_id = b.branch_id
 AND l.batch_id = b.batch_id
GROUP BY b.tenant_id, b.branch_id, b.batch_id, b.sku_id, p.product_name, p.base_uom, p.conversion_to_base;

CREATE OR REPLACE VIEW v_fefo_unified_metrics AS
SELECT
  tenant_id,
  branch_id,
  COUNT(*) FILTER (WHERE on_hand_base_qty > 0 AND NOT is_recalled) AS total_active_batches,
  COUNT(*) FILTER (WHERE on_hand_base_qty > 0 AND NOT is_recalled AND days_until_expiry <= 2) AS critical_count,
  COUNT(*) FILTER (WHERE on_hand_base_qty > 0 AND NOT is_recalled AND days_until_expiry BETWEEN 3 AND 5) AS warning_count,
  COUNT(*) FILTER (WHERE on_hand_base_qty > 0 AND NOT is_recalled AND days_until_expiry > 5) AS fresh_count,
  COALESCE(SUM(batch_valuation_idr) FILTER (WHERE on_hand_base_qty > 0 AND NOT is_recalled AND days_until_expiry <= 2), 0) AS shrinkage_risk_value_idr
FROM v_batch_stock_on_hand
GROUP BY tenant_id, branch_id;

-- 8. POS Register Devices & Blind Cashier Shifts (Anti-Fraud)
CREATE TABLE IF NOT EXISTS pos_register_devices (
  terminal_id            TEXT PRIMARY KEY,
  tenant_id              UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id              TEXT NOT NULL REFERENCES branches(branch_id) ON DELETE RESTRICT,
  min_opening_float_idr  BIGINT NOT NULL DEFAULT 0 CHECK (min_opening_float_idr >= 0),
  max_opening_float_idr  BIGINT NOT NULL DEFAULT 10000000 CHECK (max_opening_float_idr >= min_opening_float_idr),
  updated_by             TEXT NOT NULL,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_shifts (
  shift_id               TEXT PRIMARY KEY,
  tenant_id              UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id              TEXT NOT NULL REFERENCES branches(branch_id) ON DELETE RESTRICT,
  terminal_id            TEXT NOT NULL REFERENCES pos_register_devices(terminal_id),
  cashier_id             TEXT NOT NULL,
  shift_name             TEXT NOT NULL,
  status                 TEXT NOT NULL CHECK (status IN ('OPEN', 'CLOSED')),
  opening_float_idr      BIGINT NOT NULL CHECK (opening_float_idr BETWEEN 0 AND 10000000),
  expected_cash_idr      BIGINT NOT NULL DEFAULT 0,
  counted_cash_idr       BIGINT,
  cash_variance_idr      BIGINT,
  opened_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at              TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_pos_shifts_tenant_branch ON pos_shifts (tenant_id, branch_id, status);

-- 9. Waste & Shrinkage Adjustments with Mandatory Photo Proof & Canonical Approval Matrix
CREATE TABLE IF NOT EXISTS waste_adjustments (
  waste_id                    TEXT PRIMARY KEY,
  tenant_id                   UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  branch_id                   TEXT NOT NULL REFERENCES branches(branch_id) ON DELETE RESTRICT,
  sku_id                      TEXT NOT NULL REFERENCES products(sku_id) ON DELETE RESTRICT,
  batch_id                    TEXT REFERENCES inventory_batches(batch_id) ON DELETE RESTRICT,
  qty_base                    NUMERIC(18, 4) NOT NULL CHECK (qty_base > 0),
  base_uom                    TEXT NOT NULL CHECK (base_uom IN ('g', 'ml', 'pcs')),
  basis_stock_base            NUMERIC(18, 4) NOT NULL CHECK (basis_stock_base > 0),
  shrinkage_percent           NUMERIC(6, 2) NOT NULL CHECK (shrinkage_percent >= 0),
  category_tolerance_percent  NUMERIC(6, 2) NOT NULL CHECK (category_tolerance_percent >= 0),
  reason_code                 TEXT NOT NULL CHECK (reason_code IN (
                                'EXPIRED', 'DAMAGED', 'MOISTURE_LOSS', 'MISSING_DISCREPANCY'
                              )),
  evidence_photo_url          TEXT NOT NULL CHECK (length(trim(evidence_photo_url)) > 0),
  evidence_mime_type          TEXT NOT NULL CHECK (evidence_mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  estimated_loss_idr          BIGINT NOT NULL CHECK (estimated_loss_idr >= 0),
  realized_loss_idr           BIGINT NOT NULL DEFAULT 0 CHECK (realized_loss_idr >= 0),
  approval_status             TEXT NOT NULL CHECK (approval_status IN (
                                'AUTO_APPROVED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'
                              )),
  reported_by                 TEXT NOT NULL,
  reported_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by                 TEXT,
  approved_by_role            TEXT,
  approved_at                 TIMESTAMPTZ,
  rejection_reason            TEXT,
  stock_ledger_id             UUID REFERENCES stock_ledger(ledger_id),
  CONSTRAINT chk_pending_waste_never_realized CHECK (
    approval_status <> 'PENDING_APPROVAL' OR (realized_loss_idr = 0 AND stock_ledger_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_waste_tenant_branch_status ON waste_adjustments (tenant_id, branch_id, approval_status);
