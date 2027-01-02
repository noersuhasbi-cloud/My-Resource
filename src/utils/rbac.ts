import type {
  AccountingSubFlagKey,
  ActiveModulesFlags,
  BusinessModePreset,
  BusinessModePresetId,
  DivisionRoleCode,
  InventorySubModulesFlags,
  ModulePermissionAction,
  ModulePermissionKey,
  ModulePermissionSet,
  ModulePermissionsMap,
  RbacDepartmentGroup,
  RbacFifteenRoleMatrixRow,
  StaffShiftSession,
  UserRole,
} from '../types/index.ts';
import type { AccountingSubTab, AdminDashboardTab } from '../components/AdminDashboard/AdminSidebar';

export type CanonicalEnterpriseRole =
  | 'cashier'
  | 'warehouse'
  | 'purchasing'
  | 'store_manager'
  | 'admin'
  | 'coo'
  | 'super_admin';

export const MODULE_PERMISSION_KEYS: ModulePermissionKey[] = [
  'dashboard',
  'pos',
  'storefront',
  'crm',
  'quotations',
  'outlets',
  'inventory',
  'fefoBatches',
  'wasteShrinkage',
  'fulfillment',
  'warehouseTransfers',
  'logistics',
  'procurement',
  'qualityControl',
  'approvalMatrix',
  'analytics',
  'accounting',
  'fraudRadar',
  'settings',
];

export const ACCOUNTING_SUB_FLAGS: Array<{
  key: AccountingSubFlagKey;
  label: string;
  labelId: string;
  description: string;
  descriptionId: string;
}> = [
  {
    key: 'canAccessAR',
    label: 'AR & Incoming Giro',
    labelId: 'Piutang & Giro Masuk',
    description: 'B2B AR Aging, Giro Clearing, Safe Drop & Salesman Cash Advances',
    descriptionId: 'Umur Piutang B2B, Kliring Giro, Safe Drop & Kasbon Kanvas',
  },
  {
    key: 'canAccessAP',
    label: 'AP & Vendor Bills',
    labelId: 'Hutang & Tagihan Pemasok',
    description: '3-Way Match, Vendor Bills, Input VAT & PPh 22/23',
    descriptionId: 'Pencocokan 3-Arah, Tagihan Pemasok, PPN Masukan & PPh 22/23',
  },
  {
    key: 'canAccessGLTax',
    label: 'GL, COA & Coretax',
    labelId: 'Buku Besar, COA & Coretax',
    description: 'General Ledger, COA, P&L, Balance Sheet & e-Faktur CSV',
    descriptionId: 'Buku Besar, Bagan Akun COA, Laba Rugi, Neraca & e-Faktur CSV',
  },
  {
    key: 'canApprovePayments',
    label: 'Approve Payment Release',
    labelId: 'Setujui Rilis Pembayaran',
    description: 'Approve AP payment release, Outgoing Giro & Settlement',
    descriptionId: 'Setujui pembayaran hutang AP, Giro Keluar & Settlement',
  },
  {
    key: 'canLockPeriod',
    label: 'Accounting Period Lock',
    labelId: 'Kunci Periode Akuntansi',
    description: 'Lock/unlock accounting cut-off period & GL reversal',
    descriptionId: 'Kunci/buka periode tutup buku akuntansi & jurnal pembalik GL',
  },
];

export const MODULE_PERMISSION_META: Array<{
  key: ModulePermissionKey;
  label: string;
  labelId: string;
  category: string;
  categoryId: string;
  description: string;
  descriptionId: string;
  masterDataHint?: string;
  masterDataHintId?: string;
}> = [
  {
    key: 'dashboard',
    label: 'Executive Dashboard',
    labelId: 'Dasbor Eksekutif',
    category: 'Executive',
    categoryId: 'Eksekutif',
    description: 'Omzet KPIs, multi-branch sales summary & executive overview',
    descriptionId: 'KPI omzet, ringkasan penjualan multi-cabang & pantauan eksekutif',
  },
  {
    key: 'pos',
    label: 'POS Cashier Station',
    labelId: 'Stasiun Kasir POS',
    category: 'Frontline',
    categoryId: 'Kasir & Toko',
    description: 'Checkout, Split Payment, Ojol, Scale Barcode, Z-Report & Paid-Out',
    descriptionId: 'Checkout, Split Payment, Ojol, Barcode Timbangan, Z-Report & Kas Keluar',
  },
  {
    key: 'storefront',
    label: 'Storefront View',
    labelId: 'Tampilan Toko Online',
    category: 'Frontline',
    categoryId: 'Kasir & Toko',
    description: 'Switch from ERP back-office to Customer Storefront view',
    descriptionId: 'Beralih dari ERP back-office ke tampilan etalase pelanggan',
  },
  {
    key: 'crm',
    label: 'CRM & Loyalty 360',
    labelId: 'CRM & Loyalitas 360',
    category: 'Commercial',
    categoryId: 'Komersial',
    description: 'Customer loyalty tiers, B2B credit limit & freshness claims',
    descriptionId: 'Tingkatan loyalitas member, plafon kredit B2B & klaim kesegaran',
    masterDataHint: 'incl. B2B Directory',
    masterDataHintId: 'termasuk Direktori B2B',
  },
  {
    key: 'quotations',
    label: 'Quotations & Pro Forma B2B',
    labelId: 'Penawaran & Pro Forma B2B',
    category: 'Commercial',
    categoryId: 'Komersial',
    description: 'B2B wholesale quotations, pro forma & order conversion',
    descriptionId: 'Penawaran grosir B2B, faktur pro forma & konversi pesanan',
  },
  {
    key: 'outlets',
    label: 'Store & Outlets',
    labelId: 'Toko & Cabang',
    category: 'Operations',
    categoryId: 'Operasional',
    description: 'Store operating hours, emergency closure & outlet network status',
    descriptionId: 'Jam operasional toko, penutupan darurat & status jaringan cabang',
    masterDataHint: 'incl. Branches & Racks',
    masterDataHintId: 'termasuk Cabang & Rak',
  },
  {
    key: 'inventory',
    label: 'Multi-Warehouse & Stock',
    labelId: 'Multi-Gudang & Stok',
    category: 'Warehouse',
    categoryId: 'Gudang',
    description: 'Stock Quants, Stocktake/Blind Opname, Bulk Import & Markdown',
    descriptionId: 'Kuantitas stok, Stock Opname/Blind Count, Impor Massal & Markdown',
    masterDataHint: 'incl. SKU & Racks',
    masterDataHintId: 'termasuk SKU & Rak',
  },
  {
    key: 'fefoBatches',
    label: 'FEFO & Expiry Batches',
    labelId: 'Batch FEFO & Kedaluwarsa',
    category: 'Warehouse',
    categoryId: 'Gudang',
    description: 'Lot/batch expiry ledger, FEFO allocation & near-expiry alerts',
    descriptionId: 'Buku besar batch/lot kedaluwarsa, alokasi FEFO & peringatan H-7',
  },
  {
    key: 'wasteShrinkage',
    label: 'Waste & Shrinkage',
    labelId: 'Susut & Waste',
    category: 'Warehouse',
    categoryId: 'Gudang',
    description: 'Spoilage write-off, natural shrinkage & waste approvals',
    descriptionId: 'Penghapusan barang rusak, susut alami & persetujuan waste',
  },
  {
    key: 'fulfillment',
    label: 'Fulfillment & Catch Weight',
    labelId: 'Picking & Timbang Berat',
    category: 'Fulfillment',
    categoryId: 'Penyiapan & Kirim',
    description: 'Order picking, packing, catch-weight reconciliation & substitutions',
    descriptionId: 'Picking pesanan, pengemasan, rekonsiliasi timbangan & substitusi',
  },
  {
    key: 'warehouseTransfers',
    label: 'Warehouse Transfers',
    labelId: 'Transfer Antar-Gudang',
    category: 'Warehouse',
    categoryId: 'Gudang',
    description: 'Inter-warehouse stock transfer dispatch, double sign-off & loss',
    descriptionId: 'Pengiriman transfer stok antar-gudang, serah-terima ganda & selisih',
  },
  {
    key: 'logistics',
    label: 'Logistics & Delivery Order',
    labelId: 'Logistik & Surat Jalan',
    category: 'Fulfillment',
    categoryId: 'Penyiapan & Kirim',
    description: 'Fleet trips, dispatch notes, crates & e-POD delivery',
    descriptionId: 'Perjalanan armada, penerbitan Surat Jalan, krat & bukti kirim e-POD',
  },
  {
    key: 'procurement',
    label: 'Procurement PR/PO/GR',
    labelId: 'Pengadaan PR/PO/GR',
    category: 'Supply Chain',
    categoryId: 'Rantai Pasok',
    description: 'Demand Forecast, PR/PO, FOC/SPSI, Rafaksi & Dock Goods Receipt',
    descriptionId: 'Proyeksi permintaan, PR/PO, FOC/SPSI, Rafaksi & Penerimaan Gudang',
    masterDataHint: 'incl. Supplier Master',
    masterDataHintId: 'termasuk Master Pemasok',
  },
  {
    key: 'qualityControl',
    label: 'Quality Control QC',
    labelId: 'Kontrol Kualitas (QC)',
    category: 'Quality',
    categoryId: 'Kualitas & Halal',
    description: 'GR Quality/Cold-Chain/Halal BPJPH inspection & Batch Recall',
    descriptionId: 'Inspeksi kualitas GR/Cold-Chain/Halal BPJPH & penarikan batch',
  },
  {
    key: 'approvalMatrix',
    label: 'Approval Matrix',
    labelId: 'Matriks Persetujuan',
    category: 'Governance',
    categoryId: 'Tata Kelola',
    description: 'Multi-tier approval workflow routing & authorization queue',
    descriptionId: 'Alur otorisasi persetujuan berjenjang & antrean persetujuan',
  },
  {
    key: 'analytics',
    label: 'Grocery Analytics',
    labelId: 'Analitik Grosir & Ritel',
    category: 'Analytics',
    categoryId: 'Analitik',
    description: 'Margin intelligence, branch omzet analytics & KPI exports',
    descriptionId: 'Inteligensi margin produk, analitik omzet cabang & ekspor KPI',
  },
  {
    key: 'accounting',
    label: 'Accounting & Finance Suite',
    labelId: 'Akuntansi & Keuangan',
    category: 'Finance',
    categoryId: 'Keuangan',
    description: 'AR, AP, COA, General Ledger, Coretax e-Faktur, P&L & Period Lock',
    descriptionId: 'Piutang, Hutang, COA, Buku Besar, Coretax e-Faktur, Laba Rugi & Kunci Periode',
    masterDataHint: 'incl. COA & B2B',
    masterDataHintId: 'termasuk COA & B2B',
  },
  {
    key: 'fraudRadar',
    label: 'Audit Trail & Fraud Radar',
    labelId: 'Jejak Audit & Radar Fraud',
    category: 'Governance',
    categoryId: 'Tata Kelola',
    description: 'Anomaly alerts, margin overrides, shrinkage spikes & immutable audit',
    descriptionId: 'Peringatan anomali, override margin, lonjakan susut & log audit permanen',
  },
  {
    key: 'settings',
    label: 'Enterprise Settings',
    labelId: 'Pengaturan Perusahaan',
    category: 'System',
    categoryId: 'Sistem',
    description: 'SaaS Config, Branches, User Accounts, Backups & Gateway Config',
    descriptionId: 'Konfigurasi SaaS, Cabang, Akun User, Cadangan Data & Gateway',
    masterDataHint: 'incl. Branches, Users & QRIS',
    masterDataHintId: 'termasuk Cabang, User & QRIS',
  },
];

export function getLocalizedModulePermissionMeta(lang: 'id' | 'en') {
  const isId = lang === 'id';
  return MODULE_PERMISSION_META.map((mod) => ({
    ...mod,
    label: isId ? mod.labelId : mod.label,
    category: isId ? mod.categoryId : mod.category,
    description: isId ? mod.descriptionId : mod.description,
    masterDataHint: mod.masterDataHint
      ? isId
        ? mod.masterDataHintId || mod.masterDataHint
        : mod.masterDataHint
      : undefined,
  }));
}

export function getLocalizedAccountingSubFlags(lang: 'id' | 'en') {
  const isId = lang === 'id';
  return ACCOUNTING_SUB_FLAGS.map((sf) => ({
    ...sf,
    label: isId ? sf.labelId : sf.label,
    description: isId ? sf.descriptionId : sf.description,
  }));
}

const ALL_PERM = (): ModulePermissionSet => ({ view: true, create: true, edit: true, approve: true, export: true });
const ALL_ACCOUNTING_PERM = (): ModulePermissionSet => ({
  view: true,
  create: true,
  edit: true,
  approve: true,
  export: true,
  canAccessAR: true,
  canAccessAP: true,
  canAccessGLTax: true,
  canApprovePayments: true,
  canLockPeriod: true,
});
const NO_PERM = (): ModulePermissionSet => ({ view: false, create: false, edit: false, approve: false, export: false });
const NO_ACCOUNTING_PERM = (): ModulePermissionSet => ({
  view: false,
  create: false,
  edit: false,
  approve: false,
  export: false,
  canAccessAR: false,
  canAccessAP: false,
  canAccessGLTax: false,
  canApprovePayments: false,
  canLockPeriod: false,
});

const makePerm = (p: Partial<ModulePermissionSet>): ModulePermissionSet => ({
  view: p.view === true,
  create: p.create === true,
  edit: p.edit === true,
  approve: p.approve === true,
  export: p.export === true,
});

const makeAccountingPerm = (p: Partial<ModulePermissionSet>): ModulePermissionSet => ({
  view: p.view === true,
  create: p.create === true,
  edit: p.edit === true,
  approve: p.approve === true,
  export: p.export === true,
  canAccessAR: p.canAccessAR === true,
  canAccessAP: p.canAccessAP === true,
  canAccessGLTax: p.canAccessGLTax === true,
  canApprovePayments: p.canApprovePayments === true,
  canLockPeriod: p.canLockPeriod === true,
});

export interface DivisionRolePreset {
  roleCode: DivisionRoleCode;
  divisionLabel: string;
  canonicalRole: CanonicalEnterpriseRole;
  defaultBranchId: string;
  defaultLandingTab: string;
  hideFinancialCost: boolean;
  defaultViewCost: boolean;
  defaultSupervisorPin?: string;
  description: string;
  permissions: ModulePermissionsMap;
}

function buildModuleMap(overrides: Partial<Record<ModulePermissionKey, ModulePermissionSet>>): ModulePermissionsMap {
  return {
    dashboard: overrides.dashboard ? makePerm(overrides.dashboard) : NO_PERM(),
    pos: overrides.pos ? makePerm(overrides.pos) : NO_PERM(),
    storefront: overrides.storefront ? makePerm(overrides.storefront) : NO_PERM(),
    crm: overrides.crm ? makePerm(overrides.crm) : NO_PERM(),
    quotations: overrides.quotations ? makePerm(overrides.quotations) : NO_PERM(),
    outlets: overrides.outlets ? makePerm(overrides.outlets) : NO_PERM(),
    inventory: overrides.inventory ? makePerm(overrides.inventory) : NO_PERM(),
    fefoBatches: overrides.fefoBatches ? makePerm(overrides.fefoBatches) : NO_PERM(),
    wasteShrinkage: overrides.wasteShrinkage ? makePerm(overrides.wasteShrinkage) : NO_PERM(),
    fulfillment: overrides.fulfillment ? makePerm(overrides.fulfillment) : NO_PERM(),
    warehouseTransfers: overrides.warehouseTransfers ? makePerm(overrides.warehouseTransfers) : NO_PERM(),
    logistics: overrides.logistics ? makePerm(overrides.logistics) : NO_PERM(),
    procurement: overrides.procurement ? makePerm(overrides.procurement) : NO_PERM(),
    qualityControl: overrides.qualityControl ? makePerm(overrides.qualityControl) : NO_PERM(),
    approvalMatrix: overrides.approvalMatrix ? makePerm(overrides.approvalMatrix) : NO_PERM(),
    analytics: overrides.analytics ? makePerm(overrides.analytics) : NO_PERM(),
    accounting: overrides.accounting ? makeAccountingPerm(overrides.accounting) : NO_ACCOUNTING_PERM(),
    fraudRadar: overrides.fraudRadar ? makePerm(overrides.fraudRadar) : NO_PERM(),
    settings: overrides.settings ? makePerm(overrides.settings) : NO_PERM(),
  };
}

export function isOwnerRoleCode(roleCode?: string | null): boolean {
  return roleCode === 'PLATFORM_OWNER' || roleCode === 'CLIENT_OWNER' || roleCode === 'SUPER_ADMIN';
}

export function isFinanceRoleCode(roleCode?: string | null, userRole?: UserRole | string | null): boolean {
  if (
    roleCode === 'FINANCE_MANAGER' ||
    roleCode === 'HEAD_ACCOUNTING' ||
    roleCode === 'ACCOUNTING_TAX' ||
    roleCode === 'AR_STAFF' ||
    roleCode === 'AP_STAFF'
  ) {
    return true;
  }
  if (!roleCode && (userRole === 'coo' || userRole === 'executive')) {
    return true;
  }
  return false;
}

export function isSuperAdminSession(session?: StaffShiftSession | null): boolean {
  if (!session) return false;
  if (isOwnerRoleCode(session.roleCode)) return true;
  return !session.roleCode && normalizeEnterpriseRole(session.userRole) === 'super_admin';
}

/**
 * Strictly identifies the Platform Vendor Owner (`PLATFORM_OWNER`).
 * NEVER returns true for `CLIENT_OWNER`, `coo`, or operational tenant roles.
 */
export function isPlatformOwnerSession(session?: StaffShiftSession | null): boolean {
  if (!session) return false;
  return session.roleCode === 'PLATFORM_OWNER';
}

export function canViewExecutiveTicker(session?: StaffShiftSession | null): boolean {
  if (!session) return false;
  return isSuperAdminSession(session) || isFinanceRoleCode(session.roleCode, session.userRole);
}

export function canSelectAllOutlets(session?: StaffShiftSession | null): boolean {
  if (!session) return false;
  return isSuperAdminSession(session) || isFinanceRoleCode(session.roleCode, session.userRole);
}

export const DEFAULT_INVENTORY_SUB_MODULES_FLAGS: InventorySubModulesFlags = {
  kanbanOperations: true,
  fefoRackHeatmap: true,
  warehouseRackSetup: true,
  repacking: true,
  cratesDeposits: true,
};

export const DEFAULT_ACTIVE_MODULES_FLAGS: ActiveModulesFlags = {
  inventoryFefo: true,
  wasteShrinkage: true,
  purchasing: true,
  posKasir: true,
  akuntansiCoa: true,
  crm: true,
  fleetLogistik: true,
  iotColdChain: false,
  inventorySubModules: { ...DEFAULT_INVENTORY_SUB_MODULES_FLAGS },
};

export const BUSINESS_MODE_PRESETS: BusinessModePreset[] = [
  {
    id: 'back_office_core',
    activeModules: {
      inventoryFefo: true,
      wasteShrinkage: true,
      purchasing: true,
      posKasir: false,
      akuntansiCoa: false,
      crm: false,
      fleetLogistik: false,
    },
    inventorySubModules: {
      kanbanOperations: false,
      fefoRackHeatmap: false,
      warehouseRackSetup: false,
      repacking: false,
      cratesDeposits: false,
    },
    enableB2BAndStorefrontPortal: false,
  },
  {
    id: 'b2c_retail',
    activeModules: {
      inventoryFefo: true,
      wasteShrinkage: true,
      purchasing: true,
      posKasir: true,
      akuntansiCoa: true,
      crm: true,
      fleetLogistik: false,
    },
    inventorySubModules: {
      kanbanOperations: false,
      fefoRackHeatmap: true,
      warehouseRackSetup: false,
      repacking: true,
      cratesDeposits: false,
    },
    enableB2BAndStorefrontPortal: false,
  },
  {
    id: 'b2b_wholesale',
    activeModules: {
      inventoryFefo: true,
      wasteShrinkage: true,
      purchasing: true,
      posKasir: false,
      akuntansiCoa: true,
      crm: true,
      fleetLogistik: true,
    },
    inventorySubModules: {
      kanbanOperations: true,
      fefoRackHeatmap: true,
      warehouseRackSetup: true,
      repacking: true,
      cratesDeposits: true,
    },
    enableB2BAndStorefrontPortal: true,
  },
  {
    id: 'hybrid_all_in',
    activeModules: {
      inventoryFefo: true,
      wasteShrinkage: true,
      purchasing: true,
      posKasir: true,
      akuntansiCoa: true,
      crm: true,
      fleetLogistik: true,
    },
    inventorySubModules: {
      kanbanOperations: true,
      fefoRackHeatmap: true,
      warehouseRackSetup: true,
      repacking: true,
      cratesDeposits: true,
    },
    enableB2BAndStorefrontPortal: true,
  },
];

export function getPresetInventorySubModules(
  presetId?: BusinessModePresetId | null
): InventorySubModulesFlags {
  if (!presetId) return { ...DEFAULT_INVENTORY_SUB_MODULES_FLAGS };
  const found = BUSINESS_MODE_PRESETS.find((p) => p.id === presetId);
  return found ? { ...found.inventorySubModules } : { ...DEFAULT_INVENTORY_SUB_MODULES_FLAGS };
}

export function mergeInventorySubModules(
  raw?: Partial<InventorySubModulesFlags> | null,
  fallbackPresetId?: BusinessModePresetId | null
): InventorySubModulesFlags {
  const base = fallbackPresetId
    ? getPresetInventorySubModules(fallbackPresetId)
    : DEFAULT_INVENTORY_SUB_MODULES_FLAGS;
  return {
    kanbanOperations:
      raw?.kanbanOperations !== undefined ? Boolean(raw.kanbanOperations) : base.kanbanOperations,
    fefoRackHeatmap:
      raw?.fefoRackHeatmap !== undefined ? Boolean(raw.fefoRackHeatmap) : base.fefoRackHeatmap,
    warehouseRackSetup:
      raw?.warehouseRackSetup !== undefined
        ? Boolean(raw.warehouseRackSetup)
        : base.warehouseRackSetup,
    repacking: raw?.repacking !== undefined ? Boolean(raw.repacking) : base.repacking,
    cratesDeposits:
      raw?.cratesDeposits !== undefined ? Boolean(raw.cratesDeposits) : base.cratesDeposits,
  };
}

export function detectBusinessModePreset(
  activeModules?: Partial<ActiveModulesFlags> | null,
  enableB2BAndStorefrontPortal?: boolean
): BusinessModePresetId | null {
  const merged: ActiveModulesFlags = {
    ...DEFAULT_ACTIVE_MODULES_FLAGS,
    ...(activeModules || {}),
  };
  const b2bOn = Boolean(enableB2BAndStorefrontPortal);
  for (const preset of BUSINESS_MODE_PRESETS) {
    const modKeys = Object.keys(preset.activeModules) as Array<keyof BusinessModePreset['activeModules']>;
    const modsMatch = modKeys.every((k) => Boolean(merged[k]) === preset.activeModules[k]);
    if (modsMatch && b2bOn === preset.enableB2BAndStorefrontPortal) {
      return preset.id;
    }
  }
  return null;
}

export function isTabEnabledByFeatureFlags(
  tab: AdminDashboardTab,
  activeModules?: Partial<ActiveModulesFlags> | null
): boolean {
  if (!activeModules) return true;
  const flags: ActiveModulesFlags = {
    ...DEFAULT_ACTIVE_MODULES_FLAGS,
    ...activeModules,
  };
  switch (tab) {
    case 'inventory':
    case 'fefo':
    case 'picker':
    case 'qc':
    case 'transfers':
      return flags.inventoryFefo !== false;
    case 'waste':
      return flags.wasteShrinkage !== false;
    case 'procurement':
      return flags.purchasing !== false;
    case 'pos':
      return flags.posKasir !== false;
    case 'accounting':
    case 'reports':
      return flags.akuntansiCoa !== false;
    case 'crm':
      return flags.crm !== false;
    case 'logistics':
      return flags.fleetLogistik !== false;
    default:
      return true;
  }
}

export const DIVISION_ROLE_PRESETS: Record<DivisionRoleCode, DivisionRolePreset> = {
  PLATFORM_OWNER: {
    roleCode: 'PLATFORM_OWNER',
    divisionLabel: 'Platform Owner',
    canonicalRole: 'super_admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'dashboard',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Platform Principal with unrestricted governance across all 19 ERP modules, SaaS quotas & user matrix.',
    permissions: buildModuleMap({
      dashboard: ALL_PERM(),
      pos: ALL_PERM(),
      storefront: ALL_PERM(),
      crm: ALL_PERM(),
      quotations: ALL_PERM(),
      outlets: ALL_PERM(),
      inventory: ALL_PERM(),
      fefoBatches: ALL_PERM(),
      wasteShrinkage: ALL_PERM(),
      fulfillment: ALL_PERM(),
      warehouseTransfers: ALL_PERM(),
      logistics: ALL_PERM(),
      procurement: ALL_PERM(),
      qualityControl: ALL_PERM(),
      approvalMatrix: ALL_PERM(),
      analytics: ALL_PERM(),
      accounting: ALL_ACCOUNTING_PERM(),
      fraudRadar: ALL_PERM(),
      settings: ALL_PERM(),
    }),
  },
  CLIENT_OWNER: {
    roleCode: 'CLIENT_OWNER',
    divisionLabel: 'Client Owner',
    canonicalRole: 'super_admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'dashboard',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Enterprise Owner / Super Admin with full operational, financial, and user administration authority.',
    permissions: buildModuleMap({
      dashboard: ALL_PERM(),
      pos: ALL_PERM(),
      storefront: ALL_PERM(),
      crm: ALL_PERM(),
      quotations: ALL_PERM(),
      outlets: ALL_PERM(),
      inventory: ALL_PERM(),
      fefoBatches: ALL_PERM(),
      wasteShrinkage: ALL_PERM(),
      fulfillment: ALL_PERM(),
      warehouseTransfers: ALL_PERM(),
      logistics: ALL_PERM(),
      procurement: ALL_PERM(),
      qualityControl: ALL_PERM(),
      approvalMatrix: ALL_PERM(),
      analytics: ALL_PERM(),
      accounting: ALL_ACCOUNTING_PERM(),
      fraudRadar: ALL_PERM(),
      settings: ALL_PERM(),
    }),
  },
  SUPER_ADMIN: {
    roleCode: 'SUPER_ADMIN',
    divisionLabel: 'Owner / Super Admin',
    canonicalRole: 'super_admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'dashboard',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Full unrestricted access across all 19 ERP modules, user management & system governance.',
    permissions: buildModuleMap({
      dashboard: ALL_PERM(),
      pos: ALL_PERM(),
      storefront: ALL_PERM(),
      crm: ALL_PERM(),
      quotations: ALL_PERM(),
      outlets: ALL_PERM(),
      inventory: ALL_PERM(),
      fefoBatches: ALL_PERM(),
      wasteShrinkage: ALL_PERM(),
      fulfillment: ALL_PERM(),
      warehouseTransfers: ALL_PERM(),
      logistics: ALL_PERM(),
      procurement: ALL_PERM(),
      qualityControl: ALL_PERM(),
      approvalMatrix: ALL_PERM(),
      analytics: ALL_PERM(),
      accounting: ALL_ACCOUNTING_PERM(),
      fraudRadar: ALL_PERM(),
      settings: ALL_PERM(),
    }),
  },
  WAREHOUSE_STAFF: {
    roleCode: 'WAREHOUSE_STAFF',
    divisionLabel: 'Staf Gudang',
    canonicalRole: 'warehouse',
    defaultBranchId: 'store-jkt-senopati',
    defaultLandingTab: 'inventory',
    hideFinancialCost: true,
    defaultViewCost: false,
    description: 'Blind GR physical count, Putaway, FEFO, Fulfillment, Transfers & Blind Stocktake; cost/valuation hidden.',
    permissions: buildModuleMap({
      inventory: makePerm({ view: true, create: true, edit: true }),
      fefoBatches: makePerm({ view: true }),
      wasteShrinkage: makePerm({ view: true, create: true }),
      fulfillment: makePerm({ view: true, create: true, edit: true }),
      warehouseTransfers: makePerm({ view: true, create: true }), // Submit PENDING_APPROVAL transfer requests only; manager approves
      logistics: makePerm({ view: true, create: true, edit: true }),
      procurement: makePerm({ view: true }), // View incoming POs for dock GR; physical GR authorized via inventory.create
    }),
  },
  WAREHOUSE_ADMIN: {
    roleCode: 'WAREHOUSE_ADMIN',
    divisionLabel: 'Admin Gudang',
    canonicalRole: 'warehouse',
    defaultBranchId: 'store-jkt-senopati',
    defaultLandingTab: 'inventory',
    hideFinancialCost: true,
    defaultViewCost: false,
    description: 'Inventory, FEFO, Waste draft, Fulfillment, Transfers, Logistics & GR; cost/valuation hidden, no Approve/Accounting.',
    permissions: buildModuleMap({
      inventory: makePerm({ view: true, create: true, edit: true, export: true }),
      fefoBatches: makePerm({ view: true, create: true, edit: true, export: true }),
      wasteShrinkage: makePerm({ view: true, create: true, edit: true, export: true }),
      fulfillment: makePerm({ view: true, create: true, edit: true, export: true }),
      warehouseTransfers: makePerm({ view: true, create: true, edit: true, export: true }),
      logistics: makePerm({ view: true, create: true, edit: true, export: true }),
      procurement: makePerm({ view: true }), // View incoming POs for dock GR; physical GR authorized via inventory.create
    }),
  },
  WAREHOUSE_HEAD: {
    roleCode: 'WAREHOUSE_HEAD',
    divisionLabel: 'Head Gudang',
    canonicalRole: 'warehouse',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'inventory',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Full Warehouse + Approve Opname/Waste/Transfer Loss/Trips + QC Batch Recall; no PO creation, CRM or GL posting.',
    permissions: buildModuleMap({
      inventory: ALL_PERM(),
      fefoBatches: ALL_PERM(),
      wasteShrinkage: ALL_PERM(),
      fulfillment: ALL_PERM(),
      warehouseTransfers: ALL_PERM(),
      logistics: ALL_PERM(),
      qualityControl: ALL_PERM(),
      procurement: makePerm({ view: true }), // View incoming POs & dock GR status; no PO creation/approval
      approvalMatrix: makePerm({ view: true, approve: true }),
    }),
  },
  PURCHASING_STAFF: {
    roleCode: 'PURCHASING_STAFF',
    divisionLabel: 'Staf Purchasing',
    canonicalRole: 'purchasing',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'procurement',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Demand Forecast, PR/PO draft, FOC & SPSI input, Rafaksi draft; no PO Approve, physical GR, CRM or Settings.',
    permissions: buildModuleMap({
      procurement: makePerm({ view: true, create: true, edit: true, export: true }),
      inventory: makePerm({ view: true, export: true }),
      fefoBatches: makePerm({ view: true }),
    }),
  },
  PURCHASING_HEAD: {
    roleCode: 'PURCHASING_HEAD',
    divisionLabel: 'Head Purchasing',
    canonicalRole: 'purchasing',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'procurement',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Approve PO, Approve Rafaksi, Approve 3-Way Match price tolerance; no Stock Adjustment, CRM, Bank Payment or Settings.',
    permissions: buildModuleMap({
      procurement: ALL_PERM(),
      inventory: makePerm({ view: true, export: true }),
      fefoBatches: makePerm({ view: true, export: true }),
      approvalMatrix: makePerm({ view: true, approve: true }),
      analytics: makePerm({ view: true, export: true }),
    }),
  },
  QC_INSPECTOR: {
    roleCode: 'QC_INSPECTOR',
    divisionLabel: 'QC & Halal Inspector',
    canonicalRole: 'warehouse',
    defaultBranchId: 'store-jkt-senopati',
    defaultLandingTab: 'qualityControl',
    hideFinancialCost: true,
    defaultViewCost: false,
    description: 'GR Quality/Cold-Chain/Halal BPJPH inspection, FEFO expiry quarantine & spoilage log; zero commercial/finance leakage.',
    permissions: buildModuleMap({
      qualityControl: ALL_PERM(),
      fefoBatches: makePerm({ view: true, edit: true, approve: true, export: true }),
      wasteShrinkage: makePerm({ view: true, create: true }),
    }),
  },
  POS_CASHIER: {
    roleCode: 'POS_CASHIER',
    divisionLabel: 'Kasir POS',
    canonicalRole: 'cashier',
    defaultBranchId: 'store-jkt-senopati',
    defaultLandingTab: 'pos',
    hideFinancialCost: true,
    defaultViewCost: false,
    description: 'POS Checkout, Split Payment, Ojol, Scale Barcode & Z-Report only; cost/HPP, CRM, P&L & Settings hidden.',
    permissions: buildModuleMap({
      pos: makePerm({ view: true, create: true, edit: true, export: true }),
    }),
  },
  STORE_MANAGER: {
    roleCode: 'STORE_MANAGER',
    divisionLabel: 'Store Manager / Supervisor',
    canonicalRole: 'store_manager',
    defaultBranchId: 'store-jkt-senopati',
    defaultLandingTab: 'dashboard',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Branch Executive Dashboard, POS + supervisor PIN overrides, Storefront, CRM, Quotations, Outlets, Stock & Approvals; no Accounting/Settings.',
    permissions: buildModuleMap({
      dashboard: makePerm({ view: true, export: true }),
      pos: ALL_PERM(),
      storefront: makePerm({ view: true }),
      crm: ALL_PERM(),
      quotations: ALL_PERM(),
      outlets: makePerm({ view: true, edit: true, approve: true }),
      inventory: ALL_PERM(),
      fefoBatches: ALL_PERM(),
      wasteShrinkage: ALL_PERM(),
      fulfillment: ALL_PERM(),
      warehouseTransfers: makePerm({ view: true, create: true, edit: true, approve: true, export: true }),
      logistics: makePerm({ view: true, create: true, edit: true, export: true }),
      qualityControl: makePerm({ view: true, create: true, edit: true, export: true }),
      approvalMatrix: makePerm({ view: true, approve: true }),
      analytics: makePerm({ view: true, export: true }),
      fraudRadar: makePerm({ view: true }),
    }),
  },
  AR_STAFF: {
    roleCode: 'AR_STAFF',
    divisionLabel: 'Account Receivable',
    canonicalRole: 'admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'accounting',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'B2B Invoices, Quotations, CRM Credit Limit, AR Aging, Bilyet Giro Masuk & Kasbon Kanvas; no AP, GL edit or Settings.',
    permissions: buildModuleMap({
      accounting: makeAccountingPerm({
        view: true,
        create: true,
        edit: true,
        approve: false,
        export: true,
        canAccessAR: true,
        canAccessAP: false,
        canAccessGLTax: false,
        canApprovePayments: false,
        canLockPeriod: false,
      }),
      crm: makePerm({ view: true, create: true, edit: true, export: true }),
      quotations: makePerm({ view: true, create: true, edit: true, export: true }),
    }),
  },
  AP_STAFF: {
    roleCode: 'AP_STAFF',
    divisionLabel: 'Account Payable',
    canonicalRole: 'admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'accounting',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: '3-Way Matching, Vendor Bills, Non-Creditable Input VAT & PPh 22/23; no Bank Payment Release, CRM, Quotations or Settings.',
    permissions: buildModuleMap({
      accounting: makeAccountingPerm({
        view: true,
        create: true,
        edit: true,
        approve: false,
        export: true,
        canAccessAR: false,
        canAccessAP: true,
        canAccessGLTax: false,
        canApprovePayments: false,
        canLockPeriod: false,
      }),
      procurement: makePerm({ view: true, export: true }),
    }),
  },
  ACCOUNTING_TAX: {
    roleCode: 'ACCOUNTING_TAX',
    divisionLabel: 'Accounting & Tax',
    canonicalRole: 'admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'accounting',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Chart of Accounts, General Ledger, Coretax e-Faktur CSV, P&L/Balance Sheet & Analytics; no Payment Release, Period Lock or Settings.',
    permissions: buildModuleMap({
      accounting: makeAccountingPerm({
        view: true,
        create: true,
        edit: true,
        approve: false,
        export: true,
        canAccessAR: true,
        canAccessAP: true,
        canAccessGLTax: true,
        canApprovePayments: false,
        canLockPeriod: false,
      }),
      analytics: makePerm({ view: true, export: true }),
    }),
  },
  FINANCE_MANAGER: {
    roleCode: 'FINANCE_MANAGER',
    divisionLabel: 'Finance Manager',
    canonicalRole: 'admin',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'accounting',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Executive Dashboard, Full Finance & AP Payment Release, Settlement Approval, Approvals & Fraud Radar (view); no Period Lock or Settings.',
    permissions: buildModuleMap({
      dashboard: makePerm({ view: true, export: true }),
      accounting: makeAccountingPerm({
        view: true,
        create: true,
        edit: true,
        approve: true,
        export: true,
        canAccessAR: true,
        canAccessAP: true,
        canAccessGLTax: true,
        canApprovePayments: true,
        canLockPeriod: false,
      }),
      approvalMatrix: makePerm({ view: true, approve: true, export: true }),
      analytics: makePerm({ view: true, export: true }),
      fraudRadar: makePerm({ view: true, export: true }),
    }),
  },
  HEAD_ACCOUNTING: {
    roleCode: 'HEAD_ACCOUNTING',
    divisionLabel: 'Head Accounting / Controller',
    canonicalRole: 'coo',
    defaultBranchId: 'ALL',
    defaultLandingTab: 'accounting',
    hideFinancialCost: false,
    defaultViewCost: true,
    description: 'Executive Dashboard, Full Accounting + Period Lock, GL Reversal Approval, Approvals & Fraud Radar Resolution; no Commercial/Settings.',
    permissions: buildModuleMap({
      dashboard: makePerm({ view: true, export: true }),
      accounting: ALL_ACCOUNTING_PERM(),
      approvalMatrix: ALL_PERM(),
      analytics: makePerm({ view: true, export: true }),
      fraudRadar: ALL_PERM(),
    }),
  },
};

export const DIVISION_ROLE_CODES: DivisionRoleCode[] = Object.keys(DIVISION_ROLE_PRESETS) as DivisionRoleCode[];

export const SELECTABLE_DIVISION_ROLE_CODES: DivisionRoleCode[] = [
  'PLATFORM_OWNER',
  'CLIENT_OWNER',
  'WAREHOUSE_STAFF',
  'WAREHOUSE_ADMIN',
  'WAREHOUSE_HEAD',
  'PURCHASING_STAFF',
  'PURCHASING_HEAD',
  'QC_INSPECTOR',
  'POS_CASHIER',
  'STORE_MANAGER',
  'AR_STAFF',
  'AP_STAFF',
  'ACCOUNTING_TAX',
  'FINANCE_MANAGER',
  'HEAD_ACCOUNTING',
];

export const DIVISION_ROLE_GROUPS: Array<{
  groupId: string;
  label: string;
  labelId: string;
  roles: DivisionRoleCode[];
}> = [
  { groupId: 'owner', label: 'Owner & Platform Governance', labelId: 'Owner & Tata Kelola Platform', roles: ['PLATFORM_OWNER', 'CLIENT_OWNER'] },
  { groupId: 'inventory', label: 'Inventory & Warehouse', labelId: 'Inventaris & Gudang', roles: ['WAREHOUSE_STAFF', 'WAREHOUSE_ADMIN', 'WAREHOUSE_HEAD'] },
  { groupId: 'purchasing', label: 'Purchasing & Procurement', labelId: 'Pembelian & Pengadaan', roles: ['PURCHASING_STAFF', 'PURCHASING_HEAD'] },
  { groupId: 'pos', label: 'Point of Sale & Store Ops', labelId: 'Kasir POS & Operasional Toko', roles: ['POS_CASHIER', 'STORE_MANAGER'] },
  { groupId: 'accounting', label: 'Accounting & Finance', labelId: 'Akuntansi & Keuangan', roles: ['AR_STAFF', 'AP_STAFF', 'ACCOUNTING_TAX', 'FINANCE_MANAGER', 'HEAD_ACCOUNTING'] },
  { groupId: 'qc', label: 'Quality Control & Halal', labelId: 'Kontrol Kualitas & Halal', roles: ['QC_INSPECTOR'] },
];

export function getRoleGroupDisplayLabel(groupId: string, lang: 'id' | 'en'): string {
  const found = DIVISION_ROLE_GROUPS.find((g) => g.groupId === groupId);
  if (!found) return groupId;
  return lang === 'id' ? found.labelId : found.label;
}

export function getDefaultModulePermissions(roleCode: DivisionRoleCode): ModulePermissionsMap {
  const preset = DIVISION_ROLE_PRESETS[roleCode] || DIVISION_ROLE_PRESETS.POS_CASHIER;
  return JSON.parse(JSON.stringify(preset.permissions));
}

export function getDefaultLandingTabKey(roleCode?: DivisionRoleCode | string | null): string {
  if (!roleCode) return 'dashboard';
  const preset = DIVISION_ROLE_PRESETS[roleCode as DivisionRoleCode];
  return preset ? preset.defaultLandingTab : 'dashboard';
}

export function mapLandingKeyToDashboardTab(landingKey?: string | null): AdminDashboardTab {
  switch (landingKey) {
    case 'dashboard':
    case 'overview':
      return 'overview';
    case 'pos':
      return 'pos';
    case 'crm':
      return 'crm';
    case 'quotations':
      return 'quotations';
    case 'outlets':
    case 'operations':
      return 'operations';
    case 'inventory':
      return 'inventory';
    case 'fefoBatches':
    case 'fefo':
      return 'fefo';
    case 'wasteShrinkage':
    case 'waste':
      return 'waste';
    case 'fulfillment':
    case 'picker':
      return 'picker';
    case 'warehouseTransfers':
    case 'transfers':
      return 'transfers';
    case 'logistics':
      return 'logistics';
    case 'procurement':
      return 'procurement';
    case 'qualityControl':
    case 'qc':
      return 'qc';
    case 'approvalMatrix':
    case 'approvals':
      return 'approvals';
    case 'analytics':
    case 'reports':
      return 'reports';
    case 'accounting':
      return 'accounting';
    case 'fraudRadar':
    case 'audit':
      return 'audit';
    case 'settings':
      return 'settings';
    case 'master_data':
      return 'master_data';
    default:
      return 'overview';
  }
}

export function divisionRoleToCanonicalRole(roleCode?: DivisionRoleCode | string | null): CanonicalEnterpriseRole {
  if (!roleCode) return 'super_admin';
  const preset = DIVISION_ROLE_PRESETS[roleCode as DivisionRoleCode];
  if (preset) return preset.canonicalRole;
  return normalizeEnterpriseRole(roleCode);
}

export function normalizeEnterpriseRole(role?: UserRole | string | null): CanonicalEnterpriseRole {
  switch (role) {
    case 'cashier':
    case 'POS_CASHIER':
      return 'cashier';
    case 'warehouse':
    case 'warehouse_picker':
    case 'receiving_clerk':
    case 'WAREHOUSE_STAFF':
    case 'WAREHOUSE_ADMIN':
    case 'WAREHOUSE_HEAD':
    case 'QC_INSPECTOR':
      return 'warehouse';
    case 'purchasing':
    case 'PURCHASING_STAFF':
    case 'PURCHASING_HEAD':
      return 'purchasing';
    case 'store_manager':
    case 'STORE_MANAGER':
      return 'store_manager';
    case 'admin':
    case 'AR_STAFF':
    case 'AP_STAFF':
    case 'ACCOUNTING_TAX':
    case 'FINANCE_MANAGER':
      return 'admin';
    case 'coo':
    case 'executive':
    case 'HEAD_ACCOUNTING':
      return 'coo';
    case 'super_admin':
    case 'SUPER_ADMIN':
    case 'PLATFORM_OWNER':
    case 'CLIENT_OWNER':
    default:
      return 'super_admin';
  }
}

export function isBranchScopedRole(role?: UserRole | string | null): boolean {
  const canonical = normalizeEnterpriseRole(role);
  return canonical === 'cashier' || canonical === 'warehouse' || canonical === 'store_manager';
}

export function getSessionAssignedBranchId(session?: StaffShiftSession | null): string {
  if (!session) return 'ALL';
  if (canSelectAllOutlets(session)) return 'ALL';
  const raw = session.branchId || session.assignedBranchId || session.storeId;
  if (raw && raw !== 'ALL' && raw !== 'CONSOLIDATED') {
    return raw;
  }
  if (session.roleCode) {
    const preset = DIVISION_ROLE_PRESETS[session.roleCode];
    if (preset && preset.defaultBranchId && preset.defaultBranchId !== 'ALL') {
      return preset.defaultBranchId;
    }
  }
  // Strict single-branch lock fallback for non-Owner / non-Finance staff
  return 'store-jkt-senopati';
}

export function isSessionBranchScoped(session?: StaffShiftSession | null): boolean {
  if (!session) return false;
  if (canSelectAllOutlets(session)) return false;
  // All non-Owner & non-Finance roles are strictly locked to their single branch_id
  return true;
}

const ROLE_ALLOWED_TABS: Record<CanonicalEnterpriseRole, AdminDashboardTab[]> = {
  cashier: ['pos'],
  warehouse: ['inventory', 'fefo', 'picker', 'procurement', 'qc', 'logistics', 'transfers'],
  purchasing: ['procurement', 'qc', 'inventory'],
  store_manager: ['overview', 'master_data', 'pos', 'crm', 'inventory', 'fefo', 'waste', 'picker', 'reports'],
  admin: ['overview', 'master_data', 'crm', 'operations', 'inventory', 'procurement', 'logistics', 'reports', 'accounting', 'settings'],
  coo: [
    'overview',
    'master_data',
    'pos',
    'crm',
    'operations',
    'inventory',
    'fefo',
    'waste',
    'picker',
    'procurement',
    'quotations',
    'qc',
    'logistics',
    'transfers',
    'approvals',
    'reports',
    'settings',
    'accounting',
    'rbac',
    'audit',
  ],
  super_admin: [
    'overview',
    'master_data',
    'pos',
    'crm',
    'operations',
    'inventory',
    'fefo',
    'waste',
    'picker',
    'procurement',
    'quotations',
    'qc',
    'logistics',
    'transfers',
    'approvals',
    'reports',
    'settings',
    'system_settings',
    'accounting',
    'rbac',
    'audit',
    'openapi',
    'erd',
  ],
};

/**
 * Strict Default-Deny helper (=== true for all non-SUPER_ADMIN users).
 * Never falls back to `!== false`.
 */
export function hasModuleAccess(
  session: StaffShiftSession | null | undefined,
  moduleKey: ModulePermissionKey,
  action: ModulePermissionAction = 'view'
): boolean {
  if (!session) return false;
  if (isOwnerRoleCode(session.roleCode)) return true;
  if (session.modulePermissions) {
    return session.modulePermissions[moduleKey]?.[action] === true;
  }
  // Legacy session without modulePermissions map
  if (normalizeEnterpriseRole(session.userRole) === 'super_admin') return true;
  if (moduleKey === 'storefront') {
    const canonical = normalizeEnterpriseRole(session.userRole);
    return canonical === 'store_manager' || canonical === 'coo' || canonical === 'super_admin';
  }
  const tab = mapLandingKeyToDashboardTab(moduleKey);
  return isRoleTabAllowed(session.userRole, tab);
}

/**
 * Strict 1-to-1 tab visibility check using exact `=== true` default-deny evaluation.
 */
export function isModulePermissionTabAllowed(
  mp: ModulePermissionsMap,
  tab: AdminDashboardTab,
  roleCode?: DivisionRoleCode
): boolean {
  if (isOwnerRoleCode(roleCode)) return true;
  switch (tab) {
    case 'overview':
      return mp.dashboard?.view === true;
    case 'master_data':
      return (
        mp.settings?.view === true ||
        mp.outlets?.view === true ||
        mp.accounting?.view === true ||
        mp.procurement?.view === true
      );
    case 'pos':
      return mp.pos?.view === true;
    case 'crm':
      return mp.crm?.view === true;
    case 'quotations':
      return mp.quotations?.view === true;
    case 'operations':
      return mp.outlets?.view === true;
    case 'inventory':
      return mp.inventory?.view === true;
    case 'fefo':
      return mp.fefoBatches?.view === true;
    case 'waste':
      return mp.wasteShrinkage?.view === true;
    case 'picker':
      return mp.fulfillment?.view === true;
    case 'transfers':
      return mp.warehouseTransfers?.view === true;
    case 'logistics':
      return mp.logistics?.view === true;
    case 'procurement':
      return mp.procurement?.view === true;
    case 'qc':
      return mp.qualityControl?.view === true;
    case 'approvals':
      return mp.approvalMatrix?.view === true;
    case 'reports':
      return mp.analytics?.view === true;
    case 'accounting':
      return mp.accounting?.view === true;
    case 'audit':
      return mp.fraudRadar?.view === true;
    case 'settings':
      return mp.settings?.view === true;
    case 'system_settings':
      return isOwnerRoleCode(roleCode);
    case 'rbac':
      return mp.settings?.approve === true;
    case 'openapi':
    case 'erd':
      return roleCode === 'PLATFORM_OWNER';
    default:
      return false;
  }
}

export function isAccountingSubTabAllowed(
  session: StaffShiftSession | null | undefined,
  subTab: AccountingSubTab
): boolean {
  if (!session) return false;
  if (isOwnerRoleCode(session.roleCode)) return true;
  const acct = session.modulePermissions?.accounting;
  if (!acct) return true; // legacy session fallback
  if (acct.view !== true) return false;

  const canAR = acct.canAccessAR === true;
  const canAP = acct.canAccessAP === true;
  const canGL = acct.canAccessGLTax === true;

  switch (subTab) {
    case 'b2b_ar':
      return canAR;
    case 'vendor_bills':
      return canAP;
    case 'pnl':
    case 'balance_sheet':
    case 'trial_balance':
    case 'cash_flow':
    case 'gl':
    case 'coa':
    case 'analytic_budgets':
    case 'margin_analysis':
    case 'consignment':
      return canGL;
    default:
      return canGL || canAR || canAP;
  }
}

export function getDefaultAccountingSubTabForSession(session?: StaffShiftSession | null): AccountingSubTab {
  if (!session || isOwnerRoleCode(session.roleCode)) return 'pnl';
  const acct = session.modulePermissions?.accounting;
  if (!acct) return 'pnl';
  if (acct.canAccessGLTax === true) return 'pnl';
  if (acct.canAccessAR === true) return 'b2b_ar';
  if (acct.canAccessAP === true) return 'vendor_bills';
  return 'pnl';
}

export function isRoleTabAllowed(role: UserRole | string | null | undefined, tab: AdminDashboardTab): boolean {
  if (!role) return true;
  const canonical = normalizeEnterpriseRole(role);
  return ROLE_ALLOWED_TABS[canonical].includes(tab);
}

export function getDefaultTabForRole(role?: UserRole | string | null): AdminDashboardTab {
  const canonical = normalizeEnterpriseRole(role);
  switch (canonical) {
    case 'cashier':
      return 'pos';
    case 'warehouse':
      return 'inventory';
    case 'purchasing':
      return 'procurement';
    case 'store_manager':
    case 'admin':
    case 'coo':
    case 'super_admin':
    default:
      return 'overview';
  }
}

export function getDefaultTabForSession(session?: StaffShiftSession | null): AdminDashboardTab {
  if (!session) return 'overview';
  if (isOwnerRoleCode(session.roleCode)) return 'overview';

  if (session.modulePermissions) {
    const preferredKey = session.defaultLandingTab || getDefaultLandingTabKey(session.roleCode);
    const preferredTab = mapLandingKeyToDashboardTab(preferredKey);
    if (isModulePermissionTabAllowed(session.modulePermissions, preferredTab, session.roleCode)) {
      return preferredTab;
    }

    const ordered: AdminDashboardTab[] = [
      'overview',
      'pos',
      'inventory',
      'fefo',
      'waste',
      'picker',
      'transfers',
      'logistics',
      'procurement',
      'qc',
      'crm',
      'quotations',
      'operations',
      'accounting',
      'approvals',
      'reports',
      'audit',
      'settings',
    ];
    for (const tab of ordered) {
      if (isModulePermissionTabAllowed(session.modulePermissions, tab, session.roleCode)) {
        return tab;
      }
    }
  }
  return getDefaultTabForRole(session.userRole);
}

export function hasModulePermission(
  session: StaffShiftSession | null | undefined,
  moduleKey: ModulePermissionKey,
  action: ModulePermissionAction
): boolean {
  return hasModuleAccess(session, moduleKey, action);
}

export function canSessionViewValuation(session?: StaffShiftSession | null): boolean {
  if (!session) return true;
  if (isOwnerRoleCode(session.roleCode)) return true;
  if (session.hideFinancialCost === true || session.viewCost === false) return false;
  if (session.roleCode) {
    const preset = DIVISION_ROLE_PRESETS[session.roleCode];
    if (preset && preset.hideFinancialCost === true && session.viewCost !== true) return false;
    return true;
  }
  const canonical = normalizeEnterpriseRole(session.userRole);
  if (canonical === 'warehouse' || canonical === 'cashier') return false;
  return session.permissions?.canViewValuation !== false;
}

export function getRoleDisplayLabel(role?: UserRole | string | null): string {
  if (role && DIVISION_ROLE_PRESETS[role as DivisionRoleCode]) {
    return DIVISION_ROLE_PRESETS[role as DivisionRoleCode].divisionLabel;
  }
  const canonical = normalizeEnterpriseRole(role);
  switch (canonical) {
    case 'cashier':
      return 'Cashier';
    case 'warehouse':
      return 'Warehouse Ops';
    case 'purchasing':
      return 'Purchasing';
    case 'store_manager':
      return 'Store Manager';
    case 'admin':
      return 'Back-Office Admin';
    case 'coo':
      return 'COO';
    case 'super_admin':
      return 'Super Admin';
  }
}

export function stripParenthesizedRoleSuffix(fullName?: string | null): string {
  const raw = String(fullName || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(/\s*\([^)]+\)\s*$/, '').trim();
  return stripped || raw;
}

export const RBAC_DEPARTMENT_GROUPS: Array<{
  id: RbacDepartmentGroup;
  labelEn: string;
  labelId: string;
  roles: DivisionRoleCode[];
}> = [
  {
    id: 'executive',
    labelEn: 'Executive & Platform',
    labelId: 'Eksekutif & Platform',
    roles: ['PLATFORM_OWNER', 'CLIENT_OWNER'],
  },
  {
    id: 'store_pos',
    labelEn: 'Store & POS Operations',
    labelId: 'Operasional Toko & Kasir POS',
    roles: ['STORE_MANAGER', 'POS_CASHIER'],
  },
  {
    id: 'warehouse_quality',
    labelEn: 'Warehouse & Quality',
    labelId: 'Gudang & Kontrol Kualitas (QC)',
    roles: ['WAREHOUSE_HEAD', 'WAREHOUSE_ADMIN', 'WAREHOUSE_STAFF', 'QC_INSPECTOR'],
  },
  {
    id: 'procurement',
    labelEn: 'Procurement',
    labelId: 'Pembelian & Pemasok',
    roles: ['PURCHASING_HEAD', 'PURCHASING_STAFF'],
  },
  {
    id: 'finance_tax',
    labelEn: 'Finance, Accounting & Tax',
    labelId: 'Keuangan, Akuntansi & Pajak',
    roles: ['HEAD_ACCOUNTING', 'FINANCE_MANAGER', 'ACCOUNTING_TAX', 'AR_STAFF', 'AP_STAFF'],
  },
];

export function getRoleDepartmentGroup(roleCode: DivisionRoleCode): RbacDepartmentGroup {
  const found = RBAC_DEPARTMENT_GROUPS.find((g) => g.roles.includes(roleCode));
  return found ? found.id : 'store_pos';
}

export function countActiveModulePermissions(perms?: ModulePermissionsMap | null): number {
  if (!perms) return 0;
  return MODULE_PERMISSION_KEYS.filter((k) => perms[k]?.view === true).length;
}

export function buildDefaultRbac15RoleMatrix(): RbacFifteenRoleMatrixRow[] {
  const orderedRoles: DivisionRoleCode[] = RBAC_DEPARTMENT_GROUPS.flatMap((g) => g.roles);
  return orderedRoles.map((roleCode) => {
    const preset = DIVISION_ROLE_PRESETS[roleCode];
    const p = preset.permissions;
    const isMultiBranchDefault =
      isOwnerRoleCode(roleCode) ||
      roleCode === 'HEAD_ACCOUNTING' ||
      roleCode === 'FINANCE_MANAGER' ||
      roleCode === 'ACCOUNTING_TAX' ||
      roleCode === 'AR_STAFF' ||
      roleCode === 'AP_STAFF' ||
      roleCode === 'WAREHOUSE_HEAD' ||
      roleCode === 'PURCHASING_HEAD';
    const isBlindOpnameRole = roleCode === 'WAREHOUSE_STAFF' || roleCode === 'WAREHOUSE_ADMIN';

    return {
      roleCode,
      label: preset.divisionLabel,
      department: getRoleDepartmentGroup(roleCode),
      branchLocked: !isMultiBranchDefault,
      canViewExecutiveTicker: isOwnerRoleCode(roleCode) || roleCode === 'HEAD_ACCOUNTING' || roleCode === 'FINANCE_MANAGER',
      canSelectAllOutlets: isMultiBranchDefault,
      blindOpnameOnly: isBlindOpnameRole,
      hideFinancialCost: preset.hideFinancialCost,
      modules: {
        inventoryFefo: Boolean(p.inventory?.view || p.fefoBatches?.view),
        wasteShrinkage: Boolean(p.wasteShrinkage?.view),
        qualityControl: Boolean(p.qualityControl?.view),
        purchasing: Boolean(p.procurement?.view),
        posKasir: Boolean(p.pos?.view),
        akuntansiCoa: Boolean(p.accounting?.view),
        crm: Boolean(p.crm?.view),
        fleetLogistik: Boolean(p.logistics?.view || p.fulfillment?.view || p.warehouseTransfers?.view),
      },
      activeModulesCount: countActiveModulePermissions(p),
    };
  });
}

export function mergeRbac15RoleMatrix(
  raw?: RbacFifteenRoleMatrixRow[] | null
): RbacFifteenRoleMatrixRow[] {
  const defaults = buildDefaultRbac15RoleMatrix();
  if (!Array.isArray(raw) || raw.length === 0) {
    return defaults;
  }
  return defaults.map((defRow) => {
    const incoming = raw.find((r) => r && r.roleCode === defRow.roleCode);
    if (!incoming) return defRow;
    const isOwner = isOwnerRoleCode(defRow.roleCode);
    if (isOwner) {
      return {
        ...defRow,
        branchLocked: false,
        canViewExecutiveTicker: true,
        canSelectAllOutlets: true,
        blindOpnameOnly: false,
        hideFinancialCost: false,
      };
    }
    const branchLocked = incoming.branchLocked !== undefined ? Boolean(incoming.branchLocked) : defRow.branchLocked;
    return {
      roleCode: defRow.roleCode,
      label: defRow.label,
      department: defRow.department,
      branchLocked,
      canSelectAllOutlets: !branchLocked,
      canViewExecutiveTicker: !branchLocked && (incoming.canViewExecutiveTicker ?? defRow.canViewExecutiveTicker),
      blindOpnameOnly:
        incoming.blindOpnameOnly !== undefined ? Boolean(incoming.blindOpnameOnly) : defRow.blindOpnameOnly,
      hideFinancialCost:
        incoming.hideFinancialCost !== undefined ? Boolean(incoming.hideFinancialCost) : defRow.hideFinancialCost,
      modules: {
        inventoryFefo:
          incoming.modules?.inventoryFefo !== undefined
            ? Boolean(incoming.modules.inventoryFefo)
            : defRow.modules.inventoryFefo,
        wasteShrinkage:
          incoming.modules?.wasteShrinkage !== undefined
            ? Boolean(incoming.modules.wasteShrinkage)
            : defRow.modules.wasteShrinkage,
        qualityControl:
          incoming.modules?.qualityControl !== undefined
            ? Boolean(incoming.modules.qualityControl)
            : defRow.modules.qualityControl,
        purchasing:
          incoming.modules?.purchasing !== undefined
            ? Boolean(incoming.modules.purchasing)
            : defRow.modules.purchasing,
        posKasir:
          incoming.modules?.posKasir !== undefined ? Boolean(incoming.modules.posKasir) : defRow.modules.posKasir,
        akuntansiCoa:
          incoming.modules?.akuntansiCoa !== undefined
            ? Boolean(incoming.modules.akuntansiCoa)
            : defRow.modules.akuntansiCoa,
        crm: incoming.modules?.crm !== undefined ? Boolean(incoming.modules.crm) : defRow.modules.crm,
        fleetLogistik:
          incoming.modules?.fleetLogistik !== undefined
            ? Boolean(incoming.modules.fleetLogistik)
            : defRow.modules.fleetLogistik,
      },
      activeModulesCount: incoming.activeModulesCount ?? defRow.activeModulesCount,
    };
  });
}

export function applyRbac15RowToModulePermissions(
  existing: ModulePermissionsMap | undefined,
  row: RbacFifteenRoleMatrixRow
): ModulePermissionsMap {
  const base = existing
    ? (JSON.parse(JSON.stringify(existing)) as ModulePermissionsMap)
    : getDefaultModulePermissions(row.roleCode);
  if (isOwnerRoleCode(row.roleCode)) return base;

  const setKey = (key: ModulePermissionKey, enabled: boolean) => {
    const cur = base[key] || { view: false, create: false, edit: false, approve: false, export: false };
    if (enabled) {
      base[key] = { ...cur, view: true, create: cur.create || true };
    } else {
      base[key] = { ...cur, view: false, create: false, edit: false, approve: false, export: false };
    }
  };

  setKey('inventory', row.modules.inventoryFefo);
  setKey('fefoBatches', row.modules.inventoryFefo);
  setKey('wasteShrinkage', row.modules.wasteShrinkage);
  setKey('qualityControl', row.modules.qualityControl);
  setKey('procurement', row.modules.purchasing);
  setKey('pos', row.modules.posKasir);
  setKey('crm', row.modules.crm);
  setKey('logistics', row.modules.fleetLogistik);

  if (row.modules.akuntansiCoa) {
    base.accounting = {
      ...(base.accounting || {}),
      view: true,
      create: base.accounting?.create ?? true,
      edit: base.accounting?.edit ?? false,
      approve: base.accounting?.approve ?? false,
      export: base.accounting?.export ?? false,
    };
  } else {
    base.accounting = {
      ...(base.accounting || {}),
      view: false,
      create: false,
      edit: false,
      approve: false,
      export: false,
      canAccessAR: false,
      canAccessAP: false,
      canAccessGLTax: false,
      canApprovePayments: false,
      canLockPeriod: false,
    };
  }

  return base;
}

export function normalizeApprovalRoleCode(raw?: string | null): DivisionRoleCode {
  const clean = String(raw || '').trim();
  const upper = clean.toUpperCase() as DivisionRoleCode;
  if (DIVISION_ROLE_PRESETS[upper]) {
    return upper;
  }
  const lower = clean.toLowerCase();
  switch (lower) {
    case 'platform_owner':
    case 'super_admin':
      return 'PLATFORM_OWNER';
    case 'client_owner':
    case 'executive':
    case 'coo':
    case 'owner':
      return 'CLIENT_OWNER';
    case 'store_manager':
    case 'kepala_cabang':
      return 'STORE_MANAGER';
    case 'purchasing_head':
    case 'purchasing':
    case 'admin':
      return 'PURCHASING_HEAD';
    case 'purchasing_staff':
      return 'PURCHASING_STAFF';
    case 'finance_manager':
    case 'finance':
      return 'FINANCE_MANAGER';
    case 'head_accounting':
    case 'auditor':
    case 'controller':
      return 'HEAD_ACCOUNTING';
    case 'accounting_tax':
      return 'ACCOUNTING_TAX';
    case 'ar_staff':
      return 'AR_STAFF';
    case 'ap_staff':
      return 'AP_STAFF';
    case 'warehouse_head':
    case 'warehouse':
      return 'WAREHOUSE_HEAD';
    case 'warehouse_admin':
      return 'WAREHOUSE_ADMIN';
    case 'warehouse_staff':
      return 'WAREHOUSE_STAFF';
    case 'qc_inspector':
      return 'QC_INSPECTOR';
    case 'pos_cashier':
    case 'cashier':
      return 'POS_CASHIER';
    default:
      return 'STORE_MANAGER';
  }
}

