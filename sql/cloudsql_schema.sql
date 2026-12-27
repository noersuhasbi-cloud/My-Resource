-- ============================================================================
-- GroceMart ERP — Production PostgreSQL Schema (Google Cloud SQL Ready)
-- ACID-compliant DDL with Foreign Keys, Branch Isolation & Operational Indexes
-- ============================================================================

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
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);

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
CREATE INDEX IF NOT EXISTS idx_users_branch ON users(branch_id);
CREATE INDEX IF NOT EXISTS idx_users_role_code ON users(role_code);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(LOWER(email));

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
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(branch_id, rack_bin_code)
);
CREATE INDEX IF NOT EXISTS idx_racks_branch ON racks(branch_id);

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
CREATE INDEX IF NOT EXISTS idx_batches_branch_sku_expiry ON batches(branch_id, sku, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);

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
CREATE INDEX IF NOT EXISTS idx_stock_quants_branch ON stock_quants(branch_id);

-- Immutable Append-Only FEFO Stock Ledger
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
CREATE INDEX IF NOT EXISTS idx_stock_ledger_branch_created ON stock_ledger(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_sku ON stock_ledger(sku);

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
CREATE INDEX IF NOT EXISTS idx_waste_logs_branch_status ON waste_logs(branch_id, approval_status);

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
CREATE INDEX IF NOT EXISTS idx_markdown_requests_branch_status ON markdown_requests(branch_id, status);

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
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_branch ON goods_receipts(branch_id, received_at DESC);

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_returnable_containers_branch ON returnable_containers(branch_id);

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
CREATE INDEX IF NOT EXISTS idx_pos_shifts_branch_status ON pos_shifts(branch_id, status);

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

-- B2C Storefront Customer Accounts & Orders (Replaces Firebase Auth & Firestore)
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_orders_customer ON customer_orders(customer_id, created_at DESC);

-- Lossless Runtime State Sync (ensures complete cold-start continuity across Vercel Serverless)
CREATE TABLE IF NOT EXISTS erp_runtime_state (
  state_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hybrid Offline/Online Sync Idempotency Log (Prevents duplicate stock deductions or double ledger entries)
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

-- Optimistic Concurrency & Conflict Detection Columns across Transactional Tables (Idempotent Upgrade)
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

-- Normalized Consignment (Titip Jual) Sales & Settlement Ledger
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


