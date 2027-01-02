-- ============================================================================
-- GroceMart ERP — Canonical Production PostgreSQL Schema (Google Cloud SQL)
-- Single Source of Truth for ALL 16 ERP Domains (PostgreSQL 15/16 Ready)
--
-- Standardization Rules:
--  * Consistent TEXT business keys matching ERP domain IDs:
--      e.g. 'store-jkt-senopati', 'SKU-PRD-001', 'BAT-2026-074', 'GR-2026-038'
--  * Strict foreign keys, branch_id operational indexes, optimistic version
--    columns (version INTEGER NOT NULL DEFAULT 1), and updated_at TIMESTAMPTZ
--  * Append-only immutability triggers on stock_ledger & general_ledger
--    (BEFORE UPDATE OR DELETE raises exception)
--  * Balanced Double-Entry GL voucher assertion (SUM(debit) === SUM(credit))
--
-- NOTE: The legacy supabase/migrations/20261218_antifraud_stock_ledger.sql
--       file has been neutralized in favor of this single canonical schema.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Multi-Tenant & Branch Master
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  legal_name TEXT,
  partner_name TEXT,
  tax_id TEXT,
  default_language VARCHAR(5) NOT NULL DEFAULT 'id' CHECK (default_language IN ('id', 'en')),
  license_mode TEXT NOT NULL DEFAULT 'ENTERPRISE_PRODUCTION',
  version INTEGER NOT NULL DEFAULT 1,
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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);
CREATE INDEX IF NOT EXISTS idx_branches_active ON branches(is_active);

-- ----------------------------------------------------------------------------
-- 2. Enterprise Users (15 Division Roles + scrypt Hashes + Branch Isolation)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  supervisor_pin_hash TEXT,
  role TEXT NOT NULL,
  role_code TEXT NOT NULL,
  division_label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  hide_financial_cost BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_language VARCHAR(5),
  theme_preference VARCHAR(30) NOT NULL DEFAULT 'emerald-night',
  module_permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_branch ON users(branch_id);
CREATE INDEX IF NOT EXISTS idx_users_role_code ON users(role_code);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(LOWER(email));

-- ----------------------------------------------------------------------------
-- 3. System Settings (Feature Flags, RBAC Matrix, COA Mapping, Business Rules)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  default_language VARCHAR(5) NOT NULL DEFAULT 'id',
  cold_storage_mode TEXT NOT NULL DEFAULT 'manual_log',
  active_modules JSONB NOT NULL DEFAULT '{}'::jsonb,
  rbac_matrix JSONB NOT NULL DEFAULT '[]'::jsonb,
  allow_warehouse_stock_opname BOOLEAN NOT NULL DEFAULT FALSE,
  coa_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  weight_tolerances JSONB NOT NULL DEFAULT '[]'::jsonb,
  governance_policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  erp_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Master Products & Warehouse Racks
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pcs',
  base_uom TEXT NOT NULL DEFAULT 'pcs',
  conversion_to_base NUMERIC(14,4) NOT NULL DEFAULT 1 CHECK (conversion_to_base > 0),
  barcode TEXT,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  storage_zone TEXT NOT NULL DEFAULT 'ambient_dry',
  rotation_strategy TEXT NOT NULL DEFAULT 'FEFO',
  halal_status TEXT NOT NULL DEFAULT 'HALAL_CERTIFIED',
  tax_category TEXT NOT NULL DEFAULT 'PPN_EXEMPT_STAPLE',
  is_consignment BOOLEAN NOT NULL DEFAULT FALSE,
  reorder_point INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_tenant_category ON products(tenant_id, category);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);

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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(branch_id, rack_bin_code)
);
CREATE INDEX IF NOT EXISTS idx_racks_branch ON racks(branch_id);

-- ----------------------------------------------------------------------------
-- 5. FEFO Inventory Batches & Branch Stock Quants
-- ----------------------------------------------------------------------------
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
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  markdown_discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (markdown_discount_percent BETWEEN 0 AND 100),
  markdown_request_status TEXT,
  dynamic_discount_sku TEXT,
  is_consignment BOOLEAN NOT NULL DEFAULT FALSE,
  is_recalled BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_batches_branch_sku_expiry ON batches(branch_id, sku, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_branch_status ON batches(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_batches_sku ON batches(sku);

CREATE TABLE IF NOT EXISTS stock_quants (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL REFERENCES products(sku) ON DELETE RESTRICT,
  rack_bin_code TEXT,
  physical_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (physical_stock >= 0),
  reserved_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  available_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
  quarantine_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quarantine_stock >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_valuation NUMERIC(16,2) NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(branch_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_stock_quants_branch ON stock_quants(branch_id);
CREATE INDEX IF NOT EXISTS idx_stock_quants_sku ON stock_quants(sku);

-- ----------------------------------------------------------------------------
-- 6. Immutable Append-Only Stock Ledger (Trigger-Protected)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_ledger (
  entry_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  batch_id TEXT,
  lot_number TEXT,
  movement_type TEXT NOT NULL,
  delta_base_qty NUMERIC(14,3) NOT NULL,
  balance_after_qty NUMERIC(14,3) NOT NULL,
  unit_cost_idr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost_idr >= 0),
  reference_doc TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_branch_created ON stock_ledger(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_sku ON stock_ledger(sku);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_batch ON stock_ledger(batch_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_ref ON stock_ledger(reference_doc);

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

-- ----------------------------------------------------------------------------
-- 7. Waste Logs, QC Inspections & Markdown Requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS waste_logs (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  batch_id TEXT,
  product_name TEXT NOT NULL,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'pcs',
  reason_code TEXT NOT NULL,
  loss_value_idr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (loss_value_idr >= 0),
  is_consignment BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  reported_by TEXT NOT NULL,
  approved_by TEXT,
  photo_evidence_url TEXT,
  notes TEXT,
  stock_ledger_id TEXT REFERENCES stock_ledger(entry_id),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_waste_logs_branch_status ON waste_logs(branch_id, approval_status);

CREATE TABLE IF NOT EXISTS qc_inspections (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  batch_id TEXT,
  lot_number TEXT,
  reference_type TEXT NOT NULL DEFAULT 'GOODS_RECEIPT',
  reference_id TEXT,
  inspector_name TEXT NOT NULL,
  temperature_c NUMERIC(5,2),
  visual_status TEXT NOT NULL DEFAULT 'PASS',
  halal_check_status TEXT NOT NULL DEFAULT 'PASS',
  decision TEXT NOT NULL DEFAULT 'APPROVED' CHECK (decision IN ('APPROVED', 'QUARANTINE', 'REJECTED', 'RETURN_TO_VENDOR')),
  defect_notes TEXT,
  photo_evidence_url TEXT,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_qc_inspections_branch_date ON qc_inspections(branch_id, inspected_at DESC);
CREATE INDEX IF NOT EXISTS idx_qc_inspections_batch ON qc_inspections(batch_id);

CREATE TABLE IF NOT EXISTS markdown_requests (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  suggested_discount_percent INTEGER NOT NULL CHECK (suggested_discount_percent BETWEEN 1 AND 100),
  routing_target TEXT NOT NULL,
  notify_pos_on_approval BOOLEAN NOT NULL DEFAULT TRUE,
  ready_for_front_rack BOOLEAN NOT NULL DEFAULT TRUE,
  target_rack_bin_code TEXT,
  condition_note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_MARKDOWN_APPROVAL',
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_markdown_requests_branch_status ON markdown_requests(branch_id, status);

-- ----------------------------------------------------------------------------
-- 8. Procurement: Suppliers Master, Purchase Requests, Orders, GR & Vendor Bills
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  npwp_nik TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  default_payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  is_consignment BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_tenant_lower_name ON suppliers(tenant_id, lower(name));
CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_active ON suppliers(tenant_id, is_active);

CREATE TABLE IF NOT EXISTS purchase_requests (
  id TEXT PRIMARY KEY,
  pr_number TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  department TEXT,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  total_estimated_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  linked_po_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_branch_status ON purchase_requests(branch_id, status);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT NOT NULL UNIQUE,
  pr_id TEXT REFERENCES purchase_requests(id) ON DELETE SET NULL,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SENT',
  total_amount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_delivery_date TIMESTAMPTZ,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_branch_status ON purchase_orders(branch_id, status);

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
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_branch ON goods_receipts(branch_id, received_at DESC);

CREATE TABLE IF NOT EXISTS vendor_bills (
  id TEXT PRIMARY KEY,
  bill_number TEXT NOT NULL UNIQUE,
  po_id TEXT REFERENCES purchase_orders(id) ON DELETE SET NULL,
  goods_receipt_id TEXT REFERENCES goods_receipts(id) ON DELETE SET NULL,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'IDR',
  subtotal_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_amount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  pph_amount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  grand_total_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount_paid_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  remaining_due_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  due_date TIMESTAMPTZ,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vendor_bills_branch_status ON vendor_bills(branch_id, status);

-- ----------------------------------------------------------------------------
-- 9. Inter-Branch Stock Transfers, Stock Opnames & Returnable Containers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_transfers (
  id TEXT PRIMARY KEY,
  transfer_number TEXT NOT NULL UNIQUE,
  source_branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  target_branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_branches ON stock_transfers(source_branch_id, target_branch_id, status);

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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_opnames_branch_status ON stock_opnames(branch_id, status);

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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_returnable_containers_branch ON returnable_containers(branch_id);

-- ----------------------------------------------------------------------------
-- 10. POS Register Shifts & POS Sales Transactions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pos_shifts (
  shift_id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  register_id TEXT NOT NULL,
  cashier_id TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opening_float_idr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (opening_float_idr >= 0),
  expected_cash_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  blind_counted_cash_idr NUMERIC(14,2),
  variance_idr NUMERIC(14,2),
  denominations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pos_shifts_branch_status ON pos_shifts(branch_id, status);

CREATE TABLE IF NOT EXISTS pos_transactions (
  id TEXT PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  shift_id TEXT REFERENCES pos_shifts(shift_id) ON DELETE SET NULL,
  cashier_id TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  crm_account_id TEXT,
  payment_method TEXT NOT NULL,
  split_payments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cogs_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  promo_code TEXT,
  idempotency_key TEXT UNIQUE,
  gl_voucher_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pos_tx_branch_created ON pos_transactions(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_tx_shift ON pos_transactions(shift_id);

-- ----------------------------------------------------------------------------
-- 11. CRM Accounts & Loyalty Ledgers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS crm_accounts (
  id TEXT PRIMARY KEY,
  branch_id TEXT,
  account_type TEXT NOT NULL DEFAULT 'B2C_RETAIL',
  name TEXT NOT NULL,
  company_name TEXT,
  email TEXT,
  phone TEXT,
  loyalty_tier TEXT NOT NULL DEFAULT 'SILVER',
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  credit_limit_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit_used_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_spend_idr NUMERIC(16,2) NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_crm_accounts_branch ON crm_accounts(branch_id);
CREATE INDEX IF NOT EXISTS idx_crm_accounts_phone ON crm_accounts(phone);

-- ----------------------------------------------------------------------------
-- 12. Unified Approval Queue Matrix
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS approval_queue (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  document_id TEXT NOT NULL,
  document_title TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  amount_idr NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_tier_level INTEGER NOT NULL DEFAULT 1,
  required_tier_level INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  payload_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_approval_queue_branch_status ON approval_queue(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_queue_module ON approval_queue(module, status);

-- ----------------------------------------------------------------------------
-- 13. Immutable Append-Only General Ledger (Trigger + Balanced Batch Check)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS general_ledger (
  id TEXT PRIMARY KEY,
  voucher_number TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Asset',
  debit_idr NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (debit_idr >= 0),
  credit_idr NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (credit_idr >= 0),
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  description TEXT,
  posted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_gl_one_side_positive CHECK (
    (debit_idr > 0 AND credit_idr = 0) OR (credit_idr > 0 AND debit_idr = 0)
  )
);
CREATE INDEX IF NOT EXISTS idx_general_ledger_branch_date ON general_ledger(branch_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_general_ledger_voucher ON general_ledger(voucher_number);
CREATE INDEX IF NOT EXISTS idx_general_ledger_ref ON general_ledger(reference_type, reference_id);

CREATE OR REPLACE FUNCTION enforce_immutable_general_ledger()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'general_ledger is strictly immutable (append-only). Post a reversing journal entry instead.';
END;
$$;

DROP TRIGGER IF EXISTS trg_general_ledger_no_update_delete ON general_ledger;
CREATE TRIGGER trg_general_ledger_no_update_delete
BEFORE UPDATE OR DELETE ON general_ledger
FOR EACH ROW EXECUTE FUNCTION enforce_immutable_general_ledger();

CREATE OR REPLACE FUNCTION assert_general_ledger_voucher_balanced()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_debit NUMERIC(16,2);
  v_credit NUMERIC(16,2);
BEGIN
  SELECT COALESCE(SUM(debit_idr), 0), COALESCE(SUM(credit_idr), 0)
    INTO v_debit, v_credit
  FROM general_ledger
  WHERE voucher_number = NEW.voucher_number;

  IF v_debit <> v_credit THEN
    RAISE EXCEPTION 'Unbalanced general_ledger voucher %: debit (%) != credit (%)',
      NEW.voucher_number, v_debit, v_credit;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_general_ledger_balanced_voucher ON general_ledger;
CREATE CONSTRAINT TRIGGER trg_general_ledger_balanced_voucher
AFTER INSERT ON general_ledger
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION assert_general_ledger_voucher_balanced();

-- Backward-compatible legacy table reference kept synchronized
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
CREATE INDEX IF NOT EXISTS idx_coa_journals_branch_date ON coa_journals(branch_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_coa_journals_voucher ON coa_journals(voucher_number);

-- ----------------------------------------------------------------------------
-- 14. Audit Trail Logs & Hybrid Sync Idempotency Log
-- ----------------------------------------------------------------------------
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
CREATE INDEX IF NOT EXISTS idx_audit_logs_branch_created ON audit_logs(branch_id, created_at DESC);

CREATE OR REPLACE FUNCTION enforce_immutable_audit_logs()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is strictly immutable (append-only). Update or delete operations are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update_delete
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_logs();

CREATE TABLE IF NOT EXISTS sync_idempotency_log (
  client_mutation_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  branch_id TEXT,
  user_id TEXT,
  status TEXT NOT NULL,
  response_json JSONB,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sync_idempotency_entity_time ON sync_idempotency_log(entity_type, processed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_idempotency_branch ON sync_idempotency_log(branch_id);

-- ----------------------------------------------------------------------------
-- 15. Consignment (Titip Jual) Ledger & B2C Storefront Tables
-- ----------------------------------------------------------------------------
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
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_branch_status ON consignment_ledger(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_sku ON consignment_ledger(sku);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_ref ON consignment_ledger(reference_id);
CREATE INDEX IF NOT EXISTS idx_consignment_ledger_supplier ON consignment_ledger(supplier_name);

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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_accounts_phone ON customer_accounts(phone);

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
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_orders_customer ON customer_orders(customer_id, created_at DESC);

-- Auxiliary Cold-Start Snapshot Table (kept strictly synchronized without truncation)
CREATE TABLE IF NOT EXISTS erp_runtime_state (
  state_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 16. Unified Derived FEFO Views (Consistent TEXT Keys)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_batch_stock_on_hand AS
SELECT
  b.branch_id,
  b.batch_id,
  b.sku,
  p.name AS product_name,
  p.base_uom,
  p.conversion_to_base,
  b.lot_number,
  b.expiry_date,
  (b.expiry_date::date - CURRENT_DATE) AS days_until_expiry,
  b.current_stock AS on_hand_qty,
  COALESCE(SUM(l.delta_base_qty), 0) AS ledger_net_qty,
  ROUND(b.current_stock * b.unit_cost) AS batch_valuation_idr,
  b.markdown_discount_percent,
  b.is_recalled,
  b.is_consignment
FROM batches b
JOIN products p ON p.sku = b.sku
LEFT JOIN stock_ledger l
  ON l.branch_id = b.branch_id
 AND l.batch_id = b.batch_id
GROUP BY
  b.branch_id, b.batch_id, b.sku, p.name, p.base_uom, p.conversion_to_base,
  b.lot_number, b.expiry_date, b.current_stock, b.unit_cost,
  b.markdown_discount_percent, b.is_recalled, b.is_consignment;

CREATE OR REPLACE VIEW v_fefo_unified_metrics AS
SELECT
  branch_id,
  COUNT(*) FILTER (WHERE on_hand_qty > 0 AND NOT is_recalled) AS total_active_batches,
  COUNT(*) FILTER (WHERE on_hand_qty > 0 AND NOT is_recalled AND days_until_expiry <= 2) AS critical_count,
  COUNT(*) FILTER (WHERE on_hand_qty > 0 AND NOT is_recalled AND days_until_expiry BETWEEN 3 AND 5) AS warning_count,
  COUNT(*) FILTER (WHERE on_hand_qty > 0 AND NOT is_recalled AND days_until_expiry > 5) AS fresh_count,
  COALESCE(SUM(batch_valuation_idr) FILTER (WHERE on_hand_qty > 0 AND NOT is_recalled AND NOT is_consignment AND days_until_expiry <= 2), 0) AS shrinkage_risk_value_idr
FROM v_batch_stock_on_hand
GROUP BY branch_id;

-- Idempotent column upgrades for pre-existing databases
ALTER TABLE users ADD COLUMN IF NOT EXISTS supervisor_pin_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme_preference VARCHAR(30) NOT NULL DEFAULT 'emerald-night';
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS governance_policy JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE batches ADD COLUMN IF NOT EXISTS dynamic_discount_sku TEXT;
ALTER TABLE batches ADD COLUMN IF NOT EXISTS is_consignment BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE batches ADD COLUMN IF NOT EXISTS is_recalled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE batches ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_quants ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE stock_quants ADD COLUMN IF NOT EXISTS total_valuation NUMERIC(16,2) NOT NULL DEFAULT 0;
ALTER TABLE stock_quants ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE waste_logs ADD COLUMN IF NOT EXISTS is_consignment BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE waste_logs ADD COLUMN IF NOT EXISTS stock_ledger_id TEXT;
ALTER TABLE waste_logs ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE markdown_requests ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE markdown_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE goods_receipts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stock_opnames ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stock_opnames ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE pos_shifts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE pos_shifts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
