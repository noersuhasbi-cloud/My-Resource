import React, { Suspense, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import type {
  ChartOfAccount,
  CoaMappingConfig,
  PosCheckoutConfig,
  PosRoundingRule,
  BulkInventoryImportRow,
  InventoryImportDraft,
  InventoryImportDraftRow,
  InventoryImportIntent,
  StockOpnameSession,
  StockOpnameItem,
  StockTransferRecord,
  StoreOutletSchedule,
  WarehouseZone,
  StoreInventoryStock,
  ApprovalTierRule,
  ApprovalRequest,
  PromotionRule,
  PromotionType,
  MemberLoyaltyTier,
  EnterpriseSettingsConfig,
  LandedCostRecord,
  WarehouseBinLocation,
  WarehouseMultiStepRoute,
  VendorBill,
  PurchaseOrder,
  GoodsReceiptRecord,
  StaffShiftSession,
  BranchMonitorResponse,
  OperatorBranchAssignment,
  UserRole,
  DivisionRoleCode,
  ModulePermissionAction,
  ModulePermissionKey,
  ModulePermissionsMap,
  SystemUserAccount,
  ErpConfigurationSettings,
  OutletType,
  BranchMonitorHubSummary,
  ItemClassification,
  TrialGovernanceStatusSnapshot,
  ImportExportDiagnosticReport,
  CompanyProfile,
  IndonesiaTimezone,
  ActiveModulesFlags,
  PosRegisterDevice,
} from '../../types/index.ts';
import { TrialGovernancePanel } from './TrialGovernancePanel';
import {
  analyzeSnapshotRestorePayload,
  buildDiagnosticFromError,
} from '../../utils/importExportDiagnostics';
import {
  INITIAL_ENTERPRISE_SETTINGS,
  INITIAL_ERP_SETTINGS,
  INITIAL_LANDED_COSTS,
  INITIAL_WAREHOUSE_BINS,
  INITIAL_WAREHOUSE_ROUTES,
  INITIAL_INVENTORY,
} from '../../data/inventoryData';
import { apiClient } from '../../services/apiClient';
import { formatIDR, isSafeLogoUrl, getCompanyMonogram } from '../../utils/formatters';
import {
  normalizeEnterpriseRole,
  getRoleDisplayLabel,
  isBranchScopedRole,
  isSessionBranchScoped,
  getSessionAssignedBranchId,
  canSessionViewValuation,
  DIVISION_ROLE_CODES,
  SELECTABLE_DIVISION_ROLE_CODES,
  DIVISION_ROLE_GROUPS,
  DIVISION_ROLE_PRESETS,
  MODULE_PERMISSION_META,
  ACCOUNTING_SUB_FLAGS,
  getDefaultModulePermissions,
  isOwnerRoleCode,
  isSuperAdminSession,
  hasModuleAccess,
} from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';
import { InfoTooltip } from '../InfoTooltip';
import { CurrencyIdrInput, QuantityInput } from '../common/NumericInputs';
import {
  Settings,
  Building2,
  CreditCard,
  Boxes,
  Truck,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  Download,
  Upload,
  ArrowLeft,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  ReceiptText,
  DollarSign,
  Percent,
  Sliders,
  Sparkles,
  ArrowRightLeft,
  FileCheck2,
  Clock,
  ShieldCheck,
  Check,
  Search,
  Plus,
  Trash2,
  Archive,
  Edit3,
  X,
  Printer,
  FileText,
  Tag,
  Gift,
  Zap,
  Scale,
  Warehouse,
  Layers,
  BarChart3,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Users,
  PackageCheck,
  MapPin,
  Mail,
  History,
  Barcode,
  Camera,
  Globe,
  Phone,
  Link2,
  ChevronDown,
  ChevronUp,
  Info,
  Copy,
  QrCode,
} from 'lucide-react';
import { getEnterpriseSkuProfile } from '../../utils/inventorySkuHelper';
import { ApprovalMatrixModule } from './ApprovalMatrixModule';
import { ValuationCostingSettingsTab } from './ValuationCostingSettingsTab';
import { WarehouseRoutingSettingsTab } from './WarehouseRoutingSettingsTab';
import { ThreeWayMatchingSettingsTab } from './ThreeWayMatchingSettingsTab';
import { BlindOpnamePanel } from './BlindOpnamePanel';
import { IndonesianTaxRulesPanel } from './IndonesianTaxRulesPanel';
import { CommunicationGatewaySettingsTab } from './CommunicationGatewaySettingsTab';
import { AuditTrailKpiTab } from './AuditTrailKpiTab';
import { QuickBarcodeScannerBar } from './QuickBarcodeScannerBar';
import type { SettingsNavGroupId } from './AdminSidebar';

const MobileBarcodeScannerModal = React.lazy(() =>
  import('../MobileBarcodeScannerModal').then((m) => ({ default: m.MobileBarcodeScannerModal }))
);

export type SettingsSubTab =
  | 'enterprise'
  | 'branch_monitor'
  | 'valuation'
  | 'warehouse'
  | 'matching'
  | 'coa'
  | 'pos'
  | 'promotions'
  | 'import_opname'
  | 'transfer'
  | 'approval_matrix'
  | 'communication_gateway'
  | 'audit_kpis';

interface SettingsModuleProps {
  theme: 'light' | 'dark';
  activeStaffSession?: StaffShiftSession | null;
  chartOfAccounts: ChartOfAccount[];
  storeOutlets: StoreOutletSchedule[];
  warehouseZones: WarehouseZone[];
  inventoryTiers: StoreInventoryStock[];
  initialSubTab?: SettingsSubTab;
  settingsNavGroup?: SettingsNavGroupId;
  standaloneMode?: 'transfer' | 'import_opname' | 'master_data';
  masterDataSection?: 'companies_branches' | 'coa' | 'users_pos';
  externalActionTrigger?: {
    action: 'company' | 'outlet' | 'coa' | 'user' | 'manual_sku';
    nonce: number;
  } | null;
  opnameSectionMode?: 'stock_opname' | 'stock_adjustment';
  onShowToast: (title: string, message: string) => void;
  onRefreshData?: () => void;
  onPromotionsCountChange?: (count: number) => void;
  onOperatorAssignmentsUpdated?: (data: {
    currentSession: StaffShiftSession;
    availableProfiles: StaffShiftSession[];
  }) => void;
  onNavigateToVendorBills?: () => void;
  onNavigateToAnalytic?: () => void;
  onNavigateToMargin?: () => void;
  onNavigateToQuotations?: () => void;
  onTrialGovernanceUpdated?: (snapshot: TrialGovernanceStatusSnapshot) => void;
  onErpSettingsUpdated?: (erpSettings: ErpConfigurationSettings) => void;
  activeModules?: ActiveModulesFlags;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  theme,
  activeStaffSession,
  chartOfAccounts,
  storeOutlets,
  warehouseZones,
  inventoryTiers,
  initialSubTab,
  settingsNavGroup,
  standaloneMode,
  masterDataSection,
  externalActionTrigger,
  opnameSectionMode,
  onShowToast,
  onRefreshData,
  onPromotionsCountChange,
  onOperatorAssignmentsUpdated,
  onNavigateToVendorBills,
  onNavigateToAnalytic,
  onNavigateToMargin,
  onNavigateToQuotations,
  onTrialGovernanceUpdated,
  onErpSettingsUpdated,
  activeModules,
}) => {
  const { dict, language } = useTranslation();
  const isEn = language === 'en';
  const isAccountingActive = activeModules ? activeModules.akuntansiCoa !== false : true;
  const tt = dict.transfers;
  const inv = dict.inventory;
  const ms = dict.masterSettings;
  const rm = dict.rbacMeta;
  const isLight = theme === 'light';
  const currentRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const isSuperAdmin = currentRole === 'super_admin';
  const isCoo = currentRole === 'coo';
  const isAdminRole = currentRole === 'admin';
  const isWarehouseStaff = currentRole === 'warehouse' && !canViewValuation;
  const canApproveTransfers = !isWarehouseStaff && (isSuperAdmin || isCoo || currentRole === 'store_manager');
  const canViewBranchMonitor = isSuperAdmin || isCoo || isAdminRole;
  const canViewAuditAndKpis = isSuperAdmin || isCoo;
  const canConfirmArrivals = isSuperAdmin || isCoo || currentRole === 'warehouse' || currentRole === 'store_manager';
  const canManagePromotions = isSuperAdmin || isCoo || currentRole === 'store_manager';
  const canMutateStock = isSuperAdmin || isCoo || currentRole === 'warehouse' || currentRole === 'store_manager';
  const canBulkImportStock = !isWarehouseStaff && (isSuperAdmin || isCoo || currentRole === 'store_manager');
  const isReadOnlyPolicyRole = isAdminRole;
  const mp =
    activeStaffSession?.modulePermissions ??
    (activeStaffSession?.roleCode ? getDefaultModulePermissions(activeStaffSession.roleCode) : undefined);
  const isOwnerRole = !activeStaffSession || isSuperAdminSession(activeStaffSession);
  const canMutateCoa =
    isOwnerRole ||
    (mp?.accounting?.view === true &&
      mp?.accounting?.canAccessGLTax === true &&
      (mp?.accounting?.create === true || mp?.accounting?.edit === true));
  const isBranchScoped = isSessionBranchScoped(activeStaffSession);
  const isOpnameStoreLocked = isBranchScoped || isWarehouseStaff || currentRole === 'store_manager';
  const lockedBranchId = getSessionAssignedBranchId(activeStaffSession) || 'store-jkt-senopati';
  const safeZero = (n: number): number => (Object.is(n, -0) || n === 0 ? 0 : n);

  const isMasterDataHub = standaloneMode === 'master_data';
  const isMasterCompanies = isMasterDataHub && masterDataSection === 'companies_branches';
  const isMasterCoa = isMasterDataHub && masterDataSection === 'coa';
  const isMasterUsersPos = isMasterDataHub && masterDataSection === 'users_pos';

  const resolvedStandaloneSubTab: SettingsSubTab | undefined =
    standaloneMode === 'master_data'
      ? masterDataSection === 'coa'
        ? 'coa'
        : masterDataSection === 'users_pos'
        ? 'pos'
        : 'branch_monitor'
      : standaloneMode;

  // Active Sub-Tab
  const resolvedGroup: SettingsNavGroupId = settingsNavGroup || 'company_branches_tax';
  const [activeSubTab, setActiveSubTab] = useState<SettingsSubTab>(() => {
    if (resolvedStandaloneSubTab || initialSubTab) return resolvedStandaloneSubTab || initialSubTab || 'enterprise';
    if (resolvedGroup === 'company_branches_tax') {
      return canViewBranchMonitor ? 'branch_monitor' : 'enterprise';
    }
    if (resolvedGroup === 'inventory_erp_rules') return 'valuation';
    if (resolvedGroup === 'finance_approvals') return 'coa';
    if (resolvedGroup === 'pos_promo_loyalty') return 'pos';
    if (resolvedGroup === 'communication_gateway') return 'communication_gateway';
    return 'enterprise';
  });

  useEffect(() => {
    const nextTab = resolvedStandaloneSubTab || initialSubTab;
    if (nextTab && nextTab !== activeSubTab) {
      setActiveSubTab(nextTab);
    }
  }, [resolvedStandaloneSubTab, initialSubTab, activeSubTab]);

  useEffect(() => {
    if (!standaloneMode && (activeSubTab === 'transfer' || activeSubTab === 'import_opname')) {
      setActiveSubTab(canViewBranchMonitor ? 'branch_monitor' : 'enterprise');
      return;
    }
    if (activeSubTab === 'audit_kpis' && !canViewAuditAndKpis) {
      setActiveSubTab('enterprise');
    }
  }, [standaloneMode, activeSubTab, canViewAuditAndKpis, canViewBranchMonitor]);

  const [opnameSubTab, setOpnameSubTab] = useState<'stocktake' | 'bulk_import'>(
    opnameSectionMode === 'stock_adjustment' && canBulkImportStock ? 'bulk_import' : 'stocktake'
  );
  const [opnameAuditMode, setOpnameAuditMode] = useState<'standard' | 'blind'>(
    isWarehouseStaff ? 'blind' : 'blind'
  );

  useEffect(() => {
    if (opnameSectionMode === 'stock_adjustment' && canBulkImportStock) {
      setOpnameSubTab('bulk_import');
    } else if (opnameSectionMode === 'stock_opname') {
      setOpnameSubTab('stocktake');
    }
  }, [opnameSectionMode, canBulkImportStock]);

  useEffect(() => {
    if (isWarehouseStaff) {
      setOpnameAuditMode('blind');
      setOpnameSubTab('stocktake');
    }
  }, [isWarehouseStaff]);

  useEffect(() => {
    if (!canBulkImportStock && opnameSubTab === 'bulk_import') {
      setOpnameSubTab('stocktake');
    }
  }, [canBulkImportStock, opnameSubTab]);

  // Enterprise Settings & Related Logistics State
  const [enterpriseSettings, setEnterpriseSettings] = useState<EnterpriseSettingsConfig>(INITIAL_ENTERPRISE_SETTINGS);
  const [erpConfigDraft, setErpConfigDraft] = useState<ErpConfigurationSettings>(INITIAL_ERP_SETTINGS);
  const [isSavingErpConfig, setIsSavingErpConfig] = useState<boolean>(false);
  const [isDownloadingBackup, setIsDownloadingBackup] = useState<boolean>(false);
  const [isRestoringSnapshot, setIsRestoringSnapshot] = useState<boolean>(false);
  const [isInitializingProduction, setIsInitializingProduction] = useState<boolean>(false);
  const [isResettingDemo, setIsResettingDemo] = useState<boolean>(false);
  const [confirmSystemAction, setConfirmSystemAction] = useState<'init_production' | 'reset_demo' | null>(null);
  const restoreFileInputRef = useRef<HTMLInputElement>(null);
  const [landedCosts, setLandedCosts] = useState<LandedCostRecord[]>(INITIAL_LANDED_COSTS);
  const [warehouseBins, setWarehouseBins] = useState<WarehouseBinLocation[]>(INITIAL_WAREHOUSE_BINS);
  const [warehouseRoutes, setWarehouseRoutes] = useState<WarehouseMultiStepRoute[]>(INITIAL_WAREHOUSE_ROUTES);
  const [vendorBills, setVendorBills] = useState<VendorBill[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [isSavingEnterprise, setIsSavingEnterprise] = useState<boolean>(false);
  const [enterpriseQuickFilter, setEnterpriseQuickFilter] = useState<
    'ALL' | 'VALUATION' | 'WAREHOUSE' | 'ANALYTICS' | 'QUOTATIONS' | 'MATCHING' | 'TAX' | 'ERP_CONFIG' | 'TRIAL_GOV'
  >('TAX');

  // Synchronize active sub-tab and enterprise panel strictly to the selected sidebar group
  useEffect(() => {
    if (standaloneMode) return;
    if (resolvedGroup === 'company_branches_tax') {
      if (canViewBranchMonitor) {
        setActiveSubTab('branch_monitor');
        setEnterpriseQuickFilter('TAX');
      } else {
        setActiveSubTab('enterprise');
        setEnterpriseQuickFilter('TAX');
      }
    } else if (resolvedGroup === 'inventory_erp_rules') {
      setActiveSubTab('valuation');
      setEnterpriseQuickFilter('VALUATION');
    } else if (resolvedGroup === 'finance_approvals') {
      setActiveSubTab('coa');
      setEnterpriseQuickFilter('QUOTATIONS');
    } else if (resolvedGroup === 'pos_promo_loyalty') {
      setActiveSubTab('pos');
    } else if (resolvedGroup === 'communication_gateway') {
      setActiveSubTab('communication_gateway');
    }
  }, [resolvedGroup, standaloneMode, canViewBranchMonitor]);
  const [snapshotDiagnosticReport, setSnapshotDiagnosticReport] = useState<ImportExportDiagnosticReport | null>(null);
  const [bulkImportDiagnosticReport, setBulkImportDiagnosticReport] = useState<ImportExportDiagnosticReport | null>(null);
  const [diagnosticRefreshKey, setDiagnosticRefreshKey] = useState<number>(0);

  // Configurable Unified 15-User Database & Master-Detail ERP User Access Control State
  const [systemUsersList, setSystemUsersList] = useState<SystemUserAccount[]>([]);
  const [userQuota, setUserQuota] = useState<{
    activeUsers: number;
    totalUsers: number;
    maxAllowedUsers: number;
    remainingSlots: number;
  } | null>(null);
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userDivisionFilter, setUserDivisionFilter] = useState<string>('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [userViewMode, setUserViewMode] = useState<'list' | 'detail'>('list');
  const [editingSystemUser, setEditingSystemUser] = useState<SystemUserAccount | null>(null);
  const [userFormFullName, setUserFormFullName] = useState<string>('');
  const [userFormUsername, setUserFormUsername] = useState<string>('');
  const [userFormEmail, setUserFormEmail] = useState<string>('');
  const [userFormPassword, setUserFormPassword] = useState<string>('');
  const [showUserFormPassword, setShowUserFormPassword] = useState<boolean>(false);
  const [userFormRoleCode, setUserFormRoleCode] = useState<DivisionRoleCode>('POS_CASHIER');
  const [userFormBranchId, setUserFormBranchId] = useState<string>('store-jkt-senopati');
  const [userFormIsActive, setUserFormIsActive] = useState<boolean>(true);
  const [userFormSupervisorPin, setUserFormSupervisorPin] = useState<string>('');
  const [userFormViewCost, setUserFormViewCost] = useState<boolean>(false);
  const [userFormPermissions, setUserFormPermissions] = useState<ModulePermissionsMap>(() =>
    getDefaultModulePermissions('POS_CASHIER')
  );
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [isSavingSystemUser, setIsSavingSystemUser] = useState<boolean>(false);

  // Loading states
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSavingCoa, setIsSavingCoa] = useState<boolean>(false);
  const [isSavingPos, setIsSavingPos] = useState<boolean>(false);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isTransferring, setIsTransferring] = useState<boolean>(false);

  // 0B. Multi-Branch Monitor (Cabang, Omzet & Barang Datang)
  const [branchMonitorData, setBranchMonitorData] = useState<BranchMonitorResponse | null>(null);
  const [isLoadingMonitor, setIsLoadingMonitor] = useState<boolean>(false);
  const [confirmingArrivalId, setConfirmingArrivalId] = useState<string | null>(null);
  const [branchAssignmentOptions, setBranchAssignmentOptions] = useState<
    { storeId: string; storeName: string; hubType: string }[]
  >([]);

  // 0B-2. Master Companies State (Multi-Company Hierarchy)
  const [companiesList, setCompaniesList] = useState<CompanyProfile[]>([]);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState<boolean>(false);
  const [editingCompany, setEditingCompany] = useState<CompanyProfile | null>(null);
  const [isSavingCompany, setIsSavingCompany] = useState<boolean>(false);
  const [compFormName, setCompFormName] = useState<string>('');
  const [compFormPartnerName, setCompFormPartnerName] = useState<string>('');
  const [compFormLogoUrl, setCompFormLogoUrl] = useState<string>('');
  const [compFormNpwp, setCompFormNpwp] = useState<string>('');
  const [compFormIsPrimary, setCompFormIsPrimary] = useState<boolean>(false);
  const [compFormStreet, setCompFormStreet] = useState<string>('');
  const [compFormCity, setCompFormCity] = useState<string>('Jakarta Selatan');
  const [compFormProvince, setCompFormProvince] = useState<string>('DKI Jakarta');
  const [compFormPostalCode, setCompFormPostalCode] = useState<string>('12190');
  const [compFormTimezone, setCompFormTimezone] = useState<IndonesiaTimezone>('Asia/Jakarta');
  const [compFormEmailDomain, setCompFormEmailDomain] = useState<string>('');
  const [compFormEmail, setCompFormEmail] = useState<string>('');
  const [compFormPhone, setCompFormPhone] = useState<string>('');
  const [compFormWebsite, setCompFormWebsite] = useState<string>('');
  const [compFormInstagram, setCompFormInstagram] = useState<string>('');
  const [compFormWhatsapp, setCompFormWhatsapp] = useState<string>('');
  const [compFormTiktok, setCompFormTiktok] = useState<string>('');
  const [compFormLinkedin, setCompFormLinkedin] = useState<string>('');

  // Outlet Profile Create / Edit Modal State
  const [isOutletModalOpen, setIsOutletModalOpen] = useState<boolean>(false);
  const [editingOutletProfile, setEditingOutletProfile] = useState<BranchMonitorHubSummary | null>(null);
  const [outletFormParentCompanyId, setOutletFormParentCompanyId] = useState<string>('COMP-001');
  const [outletFormBranchPartnerName, setOutletFormBranchPartnerName] = useState<string>('');
  const [outletFormBranchCode, setOutletFormBranchCode] = useState<string>('');
  const [outletFormName, setOutletFormName] = useState<string>('');
  const [outletFormType, setOutletFormType] = useState<OutletType>('FLAGSHIP_STORE');
  const [outletFormCity, setOutletFormCity] = useState<string>('Jakarta');
  const [outletFormDistrict, setOutletFormDistrict] = useState<string>('Central');
  const [outletFormAddress, setOutletFormAddress] = useState<string>('');
  const [outletFormPhone, setOutletFormPhone] = useState<string>('+62 21 5550199');
  const [outletFormTargetOmzetIDR, setOutletFormTargetOmzetIDR] = useState<number>(35000000);
  const [outletFormReceiptNote, setOutletFormReceiptNote] = useState<string>(
    'Terima kasih telah berbelanja di GroceMart Indonesia!'
  );
  const [outletFormOpenTime, setOutletFormOpenTime] = useState<string>('07:00');
  const [outletFormCloseTime, setOutletFormCloseTime] = useState<string>('22:00');
  const [outletFormTimezone, setOutletFormTimezone] = useState<'WIB' | 'WITA' | 'WIT'>('WIB');
  const [outletFormIsActive, setOutletFormIsActive] = useState<boolean>(true);
  const [isSavingOutletProfile, setIsSavingOutletProfile] = useState<boolean>(false);
  const [deleteOutletTarget, setDeleteOutletTarget] = useState<BranchMonitorHubSummary | null>(null);
  const [deleteOutletConflict, setDeleteOutletConflict] = useState<{
    totalTransactions: number;
    transactionCounts: Record<string, number>;
    message: string;
  } | null>(null);
  const [deleteOutletError, setDeleteOutletError] = useState<string | null>(null);
  const [isDeletingOutlet, setIsDeletingOutlet] = useState<boolean>(false);
  const [isArchivingOutlet, setIsArchivingOutlet] = useState<boolean>(false);

  // 1. COA Management & Mapping State
  const [coaViewMode, setCoaViewMode] = useState<'directory' | 'mapping'>('directory');
  const [isAddingCoa, setIsAddingCoa] = useState<boolean>(false);
  const [editingCoa, setEditingCoa] = useState<ChartOfAccount | null>(null);
  const [newCoaCode, setNewCoaCode] = useState<string>('');
  const [newCoaName, setNewCoaName] = useState<string>('');
  const [newCoaCategory, setNewCoaCategory] = useState<'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'>('Asset');
  const [newCoaNormalBal, setNewCoaNormalBal] = useState<'Debit' | 'Credit'>('Debit');
  const [newCoaBalance, setNewCoaBalance] = useState<number>(0);
  const [newCoaStore, setNewCoaStore] = useState<string>('CONSOLIDATED');
  const [newCoaDesc, setNewCoaDesc] = useState<string>('');
  const [isSavingAccount, setIsSavingAccount] = useState<boolean>(false);

  const [coaConfig, setCoaConfig] = useState<CoaMappingConfig>({
    posRevenueAccountCode: '4010',
    posRevenueAccountName: 'Grocery Sales Revenue - Retail Storefront',
    inventoryAssetAccountCode: '1040',
    inventoryAssetAccountName: 'Merchandise Inventory Asset',
    shrinkageExpenseAccountCode: '5030',
    shrinkageExpenseAccountName: 'Waste, Spoilage & Shrinkage Expense',
    cogsAccountCode: '5010',
    cogsAccountName: 'Cost of Goods Sold (COGS) - FIFO / WAC',
    cashClearingAccountCode: '1010',
    cashClearingAccountName: 'Cash & Register Drawer Clearing',
    qrisClearingAccountCode: '1030',
    qrisClearingAccountName: 'QRIS Settlement Receivable (ASPI Clearing)',
    edcClearingAccountCode: '1020',
    edcClearingAccountName: 'Bank BCA Operational Clearing (EDC Card)',
    taxPayableAccountCode: '2020',
    taxPayableAccountName: 'Value-Added Tax (PPN) Output Payable',
    fixedAssetAccountCode: '1510',
    fixedAssetAccountName: 'Fixed Assets & Store Equipment',
    consumableAccountCode: '1050',
    consumableAccountName: 'Store Supplies & Consumables',
    openingEquityAccountCode: '3010',
    openingEquityAccountName: 'Opening Balance & Paid-In Capital Equity',
    inventoryVarianceAccountCode: '5210',
    inventoryVarianceAccountName: 'Inventory Shrinkage & Blind Opname Variance Expense',
    updatedAt: new Date().toISOString(),
    updatedBy: 'Siti Rahmawati',
  });

  // 2. POS Configuration State
  const [posConfig, setPosConfig] = useState<PosCheckoutConfig>({
    roundingRule: 'nearest_100',
    ppnTaxPercent: 11,
    isTaxInclusive: false,
    maxCashierDiscountPercent: 15,
    enableVivoNearExpiryDiscount: true,
    vivoNearExpiryDiscountPercent: 25,
    cashDrawerFloatIDR: 500000,
    loyaltyPointsPer1000IDR: 1,
    requireManagerPinForVoid: true,
    storeReceiptFooterText: 'Thank you for shopping at GroceMart! Fresh harvest daily.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'Budi Santoso',
  });
  const [deletingCoaCode, setDeletingCoaCode] = useState<string | null>(null);
  const [confirmDeleteCoaCode, setConfirmDeleteCoaCode] = useState<string | null>(null);
  const [coaActionError, setCoaActionError] = useState<string | null>(null);

  // 2B. Per-Branch POS Register Device, QRIS NMID & Thermal Printer Config State
  const [posDevices, setPosDevices] = useState<PosRegisterDevice[]>([]);
  const [selectedDeviceBranchId, setSelectedDeviceBranchId] = useState<string>(
    isBranchScoped ? lockedBranchId : 'store-jkt-senopati'
  );
  const [posDeviceDraft, setPosDeviceDraft] = useState<{
    registerId: string;
    deviceLabel: string;
    qrisNmid: string;
    qrisMerchantName: string;
    printerPaperWidth: '58mm' | '80mm';
    scannerMode: 'USB_HID' | 'CAMERA' | 'BOTH';
    maxOpeningFloatIDR: number;
  }>({
    registerId: 'REG-01',
    deviceLabel: '',
    qrisNmid: '',
    qrisMerchantName: '',
    printerPaperWidth: '80mm',
    scannerMode: 'USB_HID',
    maxOpeningFloatIDR: 10000000,
  });
  const [canModifyPosDevice, setCanModifyPosDevice] = useState<boolean>(true);
  const canModifyPosQris = canModifyPosDevice && isOwnerRole;
  const [isLoadingPosDevices, setIsLoadingPosDevices] = useState<boolean>(false);
  const [isSavingPosDevice, setIsSavingPosDevice] = useState<boolean>(false);
  const [posDeviceError, setPosDeviceError] = useState<string | null>(null);
  const [branchSearch, setBranchSearch] = useState<string>('');
  const [coaSearch, setCoaSearch] = useState<string>('');
  const [coaCategoryFilter, setCoaCategoryFilter] = useState<string>('ALL');
  const lastExternalNonceRef = useRef<number>(0);

  // 3. Stock Opname State
  const [opnameStoreId, setOpnameStoreId] = useState<string>(
    isBranchScoped ? lockedBranchId : 'store-jkt-senopati'
  );
  const [opnameCategoryFilter, setOpnameCategoryFilter] = useState<string>('ALL');
  const [opnameZoneFilter, setOpnameZoneFilter] = useState<string>('ALL');
  const [opnameSearch, setOpnameSearch] = useState<string>('');
  const [isPartialCycleMode, setIsPartialCycleMode] = useState<boolean>(false);
  const [showOpnameBarcodeScanner, setShowOpnameBarcodeScanner] = useState<boolean>(false);
  const [showOpnameCameraScanner, setShowOpnameCameraScanner] = useState<boolean>(false);
  const [opnameCameraNonce, setOpnameCameraNonce] = useState<number>(1);
  const [opnameItems, setOpnameItems] = useState<Record<string, number>>({});
  const [opnameNotes, setOpnameNotes] = useState<Record<string, string>>({});
  const [opnameSessions, setOpnameSessions] = useState<StockOpnameSession[]>([]);

  // 4. Bulk Import Draft Staging State (Rack, Lot & Serial Number SN)
  const [csvText, setCsvText] = useState<string>('');
  const [parsedImportRows, setParsedImportRows] = useState<BulkInventoryImportRow[]>([]);
  const [importTargetStoreId, setImportTargetStoreId] = useState<string>(
    isBranchScoped ? lockedBranchId : 'store-jkt-senopati'
  );

  useEffect(() => {
    if (isBranchScoped && lockedBranchId) {
      setOpnameStoreId((prev) => (prev === lockedBranchId ? prev : lockedBranchId));
      setImportTargetStoreId((prev) => (prev === lockedBranchId ? prev : lockedBranchId));
      return;
    }
    if (!isBranchScoped && storeOutlets.length > 0) {
      const fallbackStoreId = storeOutlets[0].storeId;
      setOpnameStoreId((prev) =>
        storeOutlets.some((s) => s.storeId === prev) ? prev : fallbackStoreId
      );
      setImportTargetStoreId((prev) =>
        storeOutlets.some((s) => s.storeId === prev) ? prev : fallbackStoreId
      );
    }
  }, [isBranchScoped, lockedBranchId, storeOutlets]);
  const bulkImportFileInputRef = useRef<HTMLInputElement>(null);
  const draftReviewTableRef = useRef<HTMLDivElement>(null);
  const manualSkuInputRef = useRef<HTMLInputElement>(null);
  const manualPhotoInputRef = useRef<HTMLInputElement>(null);
  const [importDraftsList, setImportDraftsList] = useState<InventoryImportDraft[]>([]);
  const [masterSkuList, setMasterSkuList] = useState<string[]>([]);
  const [activeImportDraft, setActiveImportDraft] = useState<InventoryImportDraft | null>(null);
  const [draftEditableRows, setDraftEditableRows] = useState<InventoryImportDraftRow[]>([]);
  const [draftSnTextMap, setDraftSnTextMap] = useState<Record<string, string>>({});
  const [isStagingDraft, setIsStagingDraft] = useState<boolean>(false);
  const [isSavingDraft, setIsSavingDraft] = useState<boolean>(false);
  const [isApplyingDraft, setIsApplyingDraft] = useState<boolean>(false);
  const [isDiscardingDraft, setIsDiscardingDraft] = useState<boolean>(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [lastImportFilename, setLastImportFilename] = useState<string>('');
  const [pendingImportMatrix, setPendingImportMatrix] = useState<string[][]>([]);
  const [pendingImportFilename, setPendingImportFilename] = useState<string>('');
  const [importColumnMapping, setImportColumnMapping] = useState<Record<string, number>>({});
  const [isManualImportModalOpen, setIsManualImportModalOpen] = useState<boolean>(false);
  const [manualModalIntent, setManualModalIntent] = useState<InventoryImportIntent>('CATALOG_ONLY');
  type ManualEntryItem = {
    rowKey: string;
    sku: string;
    productName: string;
    category: string;
    taxCategory: 'PPN_BKP_11' | 'PPN_EXEMPT_STAPLE' | 'PB1_10';
    unit: string;
    isWeighted: boolean;
    isConsignment: boolean;
    unitCost: string;
    sellingPrice: string;
    qty: string;
    rackLocation: string;
    barcode: string;
    lotNumber: string;
    expiryDate: string;
    minimumThreshold: string;
    itemClassification: ItemClassification;
    salesChannel: 'BOTH' | 'B2C' | 'B2B';
    storageZone: 'AMBIENT' | 'CHILLED' | 'SUB_ZERO';
    imageDataUrl: string;
    enableMultiUom: boolean;
    bulkUnitLabel: string;
    unitsPerBulkPack: string;
    bulkPackPrice: string;
  };
  const createEmptyManualItem = (): ManualEntryItem => ({
    rowKey: `MAN-${Math.random().toString(36).slice(2, 9)}`,
    sku: '',
    productName: '',
    category: 'dry_pantry',
    taxCategory: 'PPN_BKP_11',
    unit: 'pcs',
    isWeighted: false,
    isConsignment: false,
    unitCost: '',
    sellingPrice: '',
    qty: '',
    rackLocation: 'RACK-GEN-01',
    barcode: '',
    lotNumber: '',
    expiryDate: '',
    minimumThreshold: '10',
    itemClassification: 'MERCHANDISE',
    salesChannel: 'BOTH',
    storageZone: 'AMBIENT',
    imageDataUrl: '',
    enableMultiUom: false,
    bulkUnitLabel: '',
    unitsPerBulkPack: '',
    bulkPackPrice: '',
  });
  const [manualDraftForm, setManualDraftForm] = useState<ManualEntryItem>(() => createEmptyManualItem());
  const [manualFormShowOptional, setManualFormShowOptional] = useState<boolean>(false);
  const [manualQueueItems, setManualQueueItems] = useState<ManualEntryItem[]>([]);
  const [editingQueueKey, setEditingQueueKey] = useState<string | null>(null);
  const [manualFormError, setManualFormError] = useState<{ message: string; duplicateKey?: string } | null>(null);
  const [showManualCloseConfirm, setShowManualCloseConfirm] = useState<boolean>(false);

  useEffect(() => {
    if (!isManualImportModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (manualQueueItems.length > 0) {
          setShowManualCloseConfirm(true);
        } else {
          setIsManualImportModalOpen(false);
          setManualFormError(null);
          setEditingQueueKey(null);
          setShowManualCloseConfirm(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isManualImportModalOpen, manualQueueItems.length]);

  // 5. Stock Transfer State
  const [transferRecords, setTransferRecords] = useState<StockTransferRecord[]>([]);
  const [transferSku, setTransferSku] = useState<string>('SKU-PRD-001');
  const [transferSourceStore, setTransferSourceStore] = useState<string>(
    isBranchScoped ? lockedBranchId : 'store-jkt-senopati'
  );
  const [transferDestStore, setTransferDestStore] = useState<string>(
    (isBranchScoped ? lockedBranchId : 'store-jkt-senopati') === 'store-jkt-pik'
      ? 'store-jkt-menteng'
      : 'store-jkt-pik'
  );
  const [transferQty, setTransferQty] = useState<number>(10);
  const [transferNotes, setTransferNotes] = useState<string>('Weekly stock rebalance');
  const [transferFilterStatus, setTransferFilterStatus] = useState<string>('ALL');
  const [transferSearchQuery, setTransferSearchQuery] = useState<string>('');
  const [isTransferDrawerOpen, setIsTransferDrawerOpen] = useState<boolean>(false);
  const [processingTransferId, setProcessingTransferId] = useState<string | null>(null);
  const [transferAssetType, setTransferAssetType] = useState<string>('NONE');
  const [transferAssetIds, setTransferAssetIds] = useState<string>('');
  const [transferAssetQty, setTransferAssetQty] = useState<number>(2);
  const [returningAssetTransferId, setReturningAssetTransferId] = useState<string | null>(null);

  useEffect(() => {
    if ((isBranchScoped || isWarehouseStaff) && lockedBranchId) {
      setTransferSourceStore(lockedBranchId);
      setTransferDestStore((prev) => {
        if (prev && prev !== lockedBranchId) return prev;
        const alt = storeOutlets.find((s) => s.storeId !== lockedBranchId)?.storeId;
        return alt || (lockedBranchId === 'store-jkt-pik' ? 'store-jkt-menteng' : 'store-jkt-pik');
      });
    }
  }, [isBranchScoped, isWarehouseStaff, lockedBranchId, storeOutlets]);

  // 6. Approval Matrix State
  const [approvalRules, setApprovalRules] = useState<ApprovalTierRule[]>([]);
  const [approvalQueue, setApprovalQueue] = useState<ApprovalRequest[]>([]);

  // 7. Promotions & Loyalty Engine State
  const [promotions, setPromotions] = useState<PromotionRule[]>([]);
  const [isCreatingPromo, setIsCreatingPromo] = useState<boolean>(false);
  const [promoTypeFilter, setPromoTypeFilter] = useState<string>('ALL');
  const [promoSearch, setPromoSearch] = useState<string>('');

  // New Promotion Form Fields
  const [newPromoName, setNewPromoName] = useState<string>('');
  const [newPromoCode, setNewPromoCode] = useState<string>('');
  const [newPromoType, setNewPromoType] = useState<PromotionType>('PERCENTAGE_DISCOUNT');
  const [newPromoTargetType, setNewPromoTargetType] = useState<'ALL' | 'CATEGORY' | 'SKU'>('CATEGORY');
  const [newPromoTargetValue, setNewPromoTargetValue] = useState<string>('produce');
  const [newPromoDiscountPercent, setNewPromoDiscountPercent] = useState<number>(20);
  const [newPromoDiscountAmount, setNewPromoDiscountAmount] = useState<number>(0);
  const [newPromoMinSpend, setNewPromoMinSpend] = useState<number>(50000);
  const [newPromoBuyQty, setNewPromoBuyQty] = useState<number>(2);
  const [newPromoGetQty, setNewPromoGetQty] = useState<number>(1);
  const [newPromoMemberTier, setNewPromoMemberTier] = useState<MemberLoyaltyTier>('GOLD');
  const [newPromoDesc, setNewPromoDesc] = useState<string>('');
  const [isSavingPromo, setIsSavingPromo] = useState<boolean>(false);

  // Load configs on mount
  const fetchAllSettings = async () => {
    setIsLoading(true);
    try {
      const sess = activeStaffSession;
      const canAccounting = !sess || hasModuleAccess(sess, 'accounting', 'view');
      const canAccessAP =
        !sess ||
        isOwnerRoleCode(sess.roleCode) ||
        (canAccounting && (!sess.modulePermissions || sess.modulePermissions.accounting?.canAccessAP === true));
      const canInventory = !sess || hasModuleAccess(sess, 'inventory', 'view');
      const canTransfers = !sess || hasModuleAccess(sess, 'warehouseTransfers', 'view');
      const canApprovals = !sess || hasModuleAccess(sess, 'approvalMatrix', 'view');
      const canCrm = !sess || hasModuleAccess(sess, 'crm', 'view');
      const canProcurement = !sess || hasModuleAccess(sess, 'procurement', 'view') || canAccessAP;
      const canVendorBills = canAccessAP || !sess || hasModuleAccess(sess, 'procurement', 'approve');
      const canGoodsReceipts = canProcurement || canInventory;
      const canMonitor =
        !sess || hasModuleAccess(sess, 'settings', 'view') || hasModuleAccess(sess, 'dashboard', 'view');
      const canSysUsers = !sess || hasModuleAccess(sess, 'settings', 'view');
      const canReadCompanies = canViewBranchMonitor || canMonitor;

      const [
        coaRes,
        posRes,
        opnameRes,
        transferRes,
        rulesRes,
        queueRes,
        promoRes,
        entRes,
        lcRes,
        binsRes,
        routesRes,
        billsRes,
        poRes,
        grRes,
        monitorRes,
        sysUsersRes,
        companiesRes,
        posDevicesRes,
      ] = await Promise.all([
        canAccounting ? apiClient.getCoaMapping().catch(() => null) : Promise.resolve(null),
        apiClient.getPosConfig().catch(() => null),
        canInventory ? apiClient.getStockOpnameSessions().catch(() => []) : Promise.resolve([]),
        canTransfers ? apiClient.getStockTransfers().catch(() => []) : Promise.resolve([]),
        canApprovals ? apiClient.getApprovalRules().catch(() => []) : Promise.resolve([]),
        canApprovals ? apiClient.getApprovalQueue().catch(() => []) : Promise.resolve([]),
        canCrm ? apiClient.getPromotions().catch(() => []) : Promise.resolve([]),
        apiClient.getEnterpriseSettings().catch(() => INITIAL_ENTERPRISE_SETTINGS),
        canProcurement ? apiClient.getLandedCosts().catch(() => INITIAL_LANDED_COSTS) : Promise.resolve([]),
        canInventory ? apiClient.getWarehouseBins().catch(() => INITIAL_WAREHOUSE_BINS) : Promise.resolve([]),
        canInventory ? apiClient.getWarehouseRoutes().catch(() => INITIAL_WAREHOUSE_ROUTES) : Promise.resolve([]),
        canVendorBills ? apiClient.getVendorBills().catch(() => []) : Promise.resolve([]),
        canProcurement ? apiClient.getPurchaseOrders().catch(() => []) : Promise.resolve([]),
        canGoodsReceipts ? apiClient.getGoodsReceipts().catch(() => []) : Promise.resolve([]),
        canViewBranchMonitor && canMonitor ? apiClient.getBranchMonitor().catch(() => null) : Promise.resolve(null),
        canViewBranchMonitor && canSysUsers ? apiClient.getSystemUsers().catch(() => null) : Promise.resolve(null),
        canReadCompanies ? apiClient.getAdminCompanies().catch(() => null) : Promise.resolve(null),
        apiClient.getPosRegisterDevices().catch(() => null),
      ]);

      if (coaRes) setCoaConfig(coaRes);
      if (posRes) setPosConfig(posRes);
      if (opnameRes) setOpnameSessions(opnameRes);
      if (transferRes) setTransferRecords(transferRes);
      if (rulesRes) setApprovalRules(rulesRes);
      if (queueRes) setApprovalQueue(queueRes);
      if (promoRes) {
        setPromotions(promoRes);
        onPromotionsCountChange?.(promoRes.filter((p) => p.active !== false).length);
      }
      if (entRes) {
        setEnterpriseSettings(entRes);
        if (entRes.erpSettings) {
          setErpConfigDraft({
            ...INITIAL_ERP_SETTINGS,
            ...entRes.erpSettings,
            ojolChannelRates: {
              ...INITIAL_ERP_SETTINGS.ojolChannelRates,
              ...(entRes.erpSettings.ojolChannelRates || {}),
            },
          });
        }
      }
      apiClient
        .getErpSettingsConfig()
        .then((cfgRes) => {
          const cfg = cfgRes?.config || cfgRes?.erpSettings;
          if (cfg) {
            setErpConfigDraft({
              ...INITIAL_ERP_SETTINGS,
              ...cfg,
              ojolChannelRates: {
                ...INITIAL_ERP_SETTINGS.ojolChannelRates,
                ...(cfg.ojolChannelRates || {}),
              },
            });
          }
        })
        .catch(() => {});
      if (lcRes) setLandedCosts(lcRes);
      if (binsRes) setWarehouseBins(binsRes);
      if (routesRes) setWarehouseRoutes(routesRes);
      if (billsRes) setVendorBills(billsRes);
      if (poRes) setPurchaseOrders(poRes);
      if (grRes) setGoodsReceipts(grRes);
      if (monitorRes) setBranchMonitorData(monitorRes);
      if (sysUsersRes?.users) {
        setSystemUsersList(sysUsersRes.users);
        if (sysUsersRes.quota) setUserQuota(sysUsersRes.quota);
        if (sysUsersRes.branchOptions?.length) {
          setBranchAssignmentOptions(sysUsersRes.branchOptions);
        }
      }
      if (companiesRes?.companies) {
        setCompaniesList(companiesRes.companies);
      }
      if (posDevicesRes?.devices) {
        setPosDevices(posDevicesRes.devices);
        if (typeof posDevicesRes.canModify === 'boolean') {
          setCanModifyPosDevice(posDevicesRes.canModify);
        } else if (typeof posDevicesRes.canModifyDevice === 'boolean') {
          setCanModifyPosDevice(posDevicesRes.canModifyDevice);
        }
      }
    } catch (err) {
      console.error('Failed to load Settings & Configuration:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadBranchMonitorData = async () => {
    const canMonitor =
      !activeStaffSession ||
      hasModuleAccess(activeStaffSession, 'settings', 'view') ||
      hasModuleAccess(activeStaffSession, 'dashboard', 'view');
    const canSysUsers = !activeStaffSession || hasModuleAccess(activeStaffSession, 'settings', 'view');
    if (!canViewBranchMonitor && !canMonitor) return;
    setIsLoadingMonitor(true);
    try {
      const [monitorRes, sysUsersRes, companiesRes] = await Promise.all([
        canViewBranchMonitor && canMonitor ? apiClient.getBranchMonitor().catch(() => null) : Promise.resolve(null),
        canViewBranchMonitor && canSysUsers ? apiClient.getSystemUsers().catch(() => null) : Promise.resolve(null),
        apiClient.getAdminCompanies().catch(() => null),
      ]);
      if (monitorRes) setBranchMonitorData(monitorRes);
      if (sysUsersRes?.users) {
        setSystemUsersList(sysUsersRes.users);
        if (sysUsersRes.quota) setUserQuota(sysUsersRes.quota);
        if (sysUsersRes.branchOptions?.length) {
          setBranchAssignmentOptions(sysUsersRes.branchOptions);
        }
      }
      if (companiesRes?.companies) {
        setCompaniesList(companiesRes.companies);
      }
    } finally {
      setIsLoadingMonitor(false);
    }
  };

  useEffect(() => {
    const canSysUsers = !activeStaffSession || hasModuleAccess(activeStaffSession, 'settings', 'view');
    if (canViewBranchMonitor && canSysUsers) {
      apiClient
        .getSystemUsers()
        .then((res) => {
          if (res?.users) setSystemUsersList(res.users);
          if (res?.quota) setUserQuota(res.quota);
          if (res?.branchOptions?.length) setBranchAssignmentOptions(res.branchOptions);
        })
        .catch(() => {});
    }
  }, [canViewBranchMonitor, activeStaffSession]);

  const openCreateSystemUserForm = () => {
    const defaultRole: DivisionRoleCode = 'POS_CASHIER';
    const preset = DIVISION_ROLE_PRESETS[defaultRole];
    setEditingSystemUser(null);
    setUserFormFullName('');
    setUserFormUsername('');
    setUserFormEmail('');
    setUserFormPassword('');
    setShowUserFormPassword(false);
    setUserFormRoleCode(defaultRole);
    setUserFormBranchId(preset.defaultBranchId);
    setUserFormIsActive(true);
    setUserFormSupervisorPin(preset.defaultSupervisorPin || '');
    setUserFormViewCost(preset.defaultViewCost);
    setUserFormPermissions(getDefaultModulePermissions(defaultRole));
    setUserFormError(null);
    setUserViewMode('detail');
  };

  const openEditSystemUserForm = (user: SystemUserAccount) => {
    const preset = DIVISION_ROLE_PRESETS[user.roleCode] || DIVISION_ROLE_PRESETS.POS_CASHIER;
    setEditingSystemUser(user);
    setUserFormFullName(user.fullName);
    setUserFormUsername(user.username || user.email.split('@')[0] || '');
    setUserFormEmail(user.email);
    setUserFormPassword('');
    setShowUserFormPassword(false);
    setUserFormRoleCode(user.roleCode);
    setUserFormBranchId(user.branchId || 'ALL');
    setUserFormIsActive(user.isActive !== false);
    setUserFormSupervisorPin(user.supervisorPin || '');
    setUserFormViewCost(user.viewCost ?? (user.hideFinancialCost ? false : preset.defaultViewCost));
    setUserFormPermissions(
      JSON.parse(JSON.stringify(user.modulePermissions || getDefaultModulePermissions(user.roleCode)))
    );
    setUserFormError(null);
    setUserViewMode('detail');
  };

  const handleSelectUserRolePreset = (nextRole: DivisionRoleCode) => {
    const preset = DIVISION_ROLE_PRESETS[nextRole] || DIVISION_ROLE_PRESETS.POS_CASHIER;
    setUserFormRoleCode(nextRole);
    setUserFormViewCost(preset.defaultViewCost);
    if (preset.defaultSupervisorPin && !userFormSupervisorPin) {
      setUserFormSupervisorPin(preset.defaultSupervisorPin);
    }
    if (preset.defaultBranchId && (!editingSystemUser || isOwnerRoleCode(nextRole))) {
      setUserFormBranchId(preset.defaultBranchId);
    }
    setUserFormPermissions(getDefaultModulePermissions(nextRole));
  };

  const handleResetPermissionsToPreset = () => {
    setUserFormPermissions(getDefaultModulePermissions(userFormRoleCode));
  };

  const handleToggleUserFormPermissionCell = (modKey: ModulePermissionKey, action: ModulePermissionAction) => {
    setUserFormPermissions((prev) => {
      const currentSet = prev[modKey] || { view: false, create: false, edit: false, approve: false, export: false };
      const nextVal = !currentSet[action];
      return {
        ...prev,
        [modKey]: {
          ...currentSet,
          [action]: nextVal,
          ...(action !== 'view' && nextVal ? { view: true } : {}),
        },
      };
    });
  };

  const handleToggleUserFormAccountingSubFlag = (
    flagKey: 'canAccessAR' | 'canAccessAP' | 'canAccessGLTax' | 'canApprovePayments' | 'canLockPeriod'
  ) => {
    setUserFormPermissions((prev) => {
      const currentAcct = prev.accounting || {
        view: false,
        create: false,
        edit: false,
        approve: false,
        export: false,
      };
      const nextVal = !(currentAcct[flagKey] === true);
      return {
        ...prev,
        accounting: {
          ...currentAcct,
          [flagKey]: nextVal,
          ...(nextVal ? { view: true } : {}),
        },
      };
    });
  };

  const handleSaveSystemUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setUserFormError(null);

    const trimmedName = userFormFullName.trim();
    const trimmedUsername = userFormUsername.trim().toLowerCase();
    const trimmedEmail = userFormEmail.trim().toLowerCase();

    if (!trimmedName) {
      setUserFormError(ms.toastUserErrName);
      return;
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(trimmedUsername)) {
      setUserFormError(ms.toastUserErrUsername);
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setUserFormError(ms.toastUserErrEmail);
      return;
    }
    const duplicateUsername = systemUsersList.find(
      (u) => u.id !== editingSystemUser?.id && (u.username || '').toLowerCase() === trimmedUsername
    );
    if (duplicateUsername) {
      setUserFormError(ms.toastUserErrDupUsername);
      return;
    }
    const duplicateEmail = systemUsersList.find(
      (u) => u.id !== editingSystemUser?.id && u.email.toLowerCase() === trimmedEmail
    );
    if (duplicateEmail) {
      setUserFormError(ms.toastUserErrDupEmail);
      return;
    }
    if (!editingSystemUser && userFormPassword.length < 6) {
      setUserFormError(ms.toastUserErrPassNew);
      return;
    }
    if (editingSystemUser && userFormPassword.length > 0 && userFormPassword.length < 6) {
      setUserFormError(ms.toastUserErrPassEdit);
      return;
    }

    setIsSavingSystemUser(true);
    try {
      if (editingSystemUser) {
        const patch: Parameters<typeof apiClient.updateSystemUser>[1] = {
          fullName: trimmedName,
          username: trimmedUsername,
          email: trimmedEmail,
          roleCode: userFormRoleCode,
          branchId: userFormBranchId,
          isActive: userFormIsActive,
          supervisorPin: userFormSupervisorPin.trim(),
          viewCost: userFormViewCost,
          hideFinancialCost: !userFormViewCost,
          modulePermissions: userFormPermissions,
        };
        if (userFormPassword.length > 0) {
          patch.password = userFormPassword;
        }
        const res = await apiClient.updateSystemUser(editingSystemUser.id, patch);
        setSystemUsersList(res.users || []);
        if (res.quota) setUserQuota(res.quota);
        setDiagnosticRefreshKey((k) => k + 1);
        apiClient.getTrialGovernance().then((g) => g?.governance && onTrialGovernanceUpdated?.(g.governance)).catch(() => {});
        apiClient
          .getRbacSession()
          .then((rbacRes) => {
            if (rbacRes?.currentSession && rbacRes?.availableProfiles) {
              onOperatorAssignmentsUpdated?.({
                currentSession: rbacRes.currentSession,
                availableProfiles: rbacRes.availableProfiles,
              });
            }
          })
          .catch(() => {});
        onShowToast(ms.toastUserUpdatedTitle, res.message);
      } else {
        const res = await apiClient.createSystemUser({
          fullName: trimmedName,
          username: trimmedUsername,
          email: trimmedEmail,
          password: userFormPassword,
          roleCode: userFormRoleCode,
          branchId: userFormBranchId,
          isActive: userFormIsActive,
          supervisorPin: userFormSupervisorPin.trim() || undefined,
          viewCost: userFormViewCost,
          hideFinancialCost: !userFormViewCost,
          modulePermissions: userFormPermissions,
        });
        setSystemUsersList(res.users || []);
        if (res.quota) setUserQuota(res.quota);
        setDiagnosticRefreshKey((k) => k + 1);
        apiClient.getTrialGovernance().then((g) => g?.governance && onTrialGovernanceUpdated?.(g.governance)).catch(() => {});
        apiClient
          .getRbacSession()
          .then((rbacRes) => {
            if (rbacRes?.currentSession && rbacRes?.availableProfiles) {
              onOperatorAssignmentsUpdated?.({
                currentSession: rbacRes.currentSession,
                availableProfiles: rbacRes.availableProfiles,
              });
            }
          })
          .catch(() => {});
        onShowToast(ms.toastUserAddedTitle, res.message);
      }
      setUserViewMode('list');
      setEditingSystemUser(null);
      setUserFormPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setUserFormError(msg);
      onShowToast(ms.toastUserSaveFailTitle, msg);
    } finally {
      setIsSavingSystemUser(false);
    }
  };

  const openCreateCompanyModal = () => {
    setEditingCompany(null);
    setCompFormName('');
    setCompFormPartnerName('');
    setCompFormLogoUrl('');
    setCompFormNpwp('');
    setCompFormIsPrimary(companiesList.length === 0);
    setCompFormStreet('');
    setCompFormCity('Jakarta Selatan');
    setCompFormProvince('DKI Jakarta');
    setCompFormPostalCode('12190');
    setCompFormTimezone('Asia/Jakarta');
    setCompFormEmailDomain('');
    setCompFormEmail('');
    setCompFormPhone('+62 21 ');
    setCompFormWebsite('https://');
    setCompFormInstagram('');
    setCompFormWhatsapp('');
    setCompFormTiktok('');
    setCompFormLinkedin('');
    setIsCompanyModalOpen(true);
  };

  const openEditCompanyModal = (comp: CompanyProfile) => {
    setEditingCompany(comp);
    setCompFormName(comp.companyName || '');
    setCompFormPartnerName(comp.partnerName || '');
    setCompFormLogoUrl(comp.logoUrl || '');
    setCompFormNpwp(comp.npwp || '');
    setCompFormIsPrimary(comp.isPrimary === true);
    setCompFormStreet(comp.street || '');
    setCompFormCity(comp.city || 'Jakarta Selatan');
    setCompFormProvince(comp.province || 'DKI Jakarta');
    setCompFormPostalCode(comp.postalCode || '12190');
    setCompFormTimezone(comp.timezone || 'Asia/Jakarta');
    setCompFormEmailDomain(comp.emailDomain || '');
    setCompFormEmail(comp.companyEmail || '');
    setCompFormPhone(comp.phoneNumber || '');
    setCompFormWebsite(comp.website || '');
    setCompFormInstagram(comp.socialMedia?.instagram || '');
    setCompFormWhatsapp(comp.socialMedia?.whatsappBusiness || '');
    setCompFormTiktok(comp.socialMedia?.tiktok || '');
    setCompFormLinkedin(comp.socialMedia?.linkedin || '');
    setIsCompanyModalOpen(true);
  };

  const handleCompanyLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      onShowToast(ms.toastLogoTypeTitle, ms.toastLogoTypeDesc);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onShowToast(ms.toastLogoSizeTitle, ms.toastLogoSizeDesc);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (isSafeLogoUrl(result)) {
        setCompFormLogoUrl(result);
      } else {
        onShowToast(ms.toastLogoInvalidTitle, ms.toastLogoInvalidDesc);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (!compFormName.trim()) {
      onShowToast(ms.toastCompNameReqTitle, ms.toastCompNameReqDesc);
      return;
    }
    if (compFormLogoUrl.trim() && !isSafeLogoUrl(compFormLogoUrl.trim())) {
      onShowToast(ms.toastLogoUrlUnsafeTitle, ms.toastLogoUrlUnsafeDesc);
      return;
    }
    setIsSavingCompany(true);
    try {
      const payload = {
        companyName: compFormName.trim(),
        partnerName: compFormPartnerName.trim(),
        logoUrl: compFormLogoUrl.trim(),
        npwp: compFormNpwp.trim(),
        isPrimary: compFormIsPrimary,
        street: compFormStreet.trim(),
        city: compFormCity.trim(),
        province: compFormProvince.trim(),
        postalCode: compFormPostalCode.trim(),
        country: 'Indonesia' as const,
        currency: 'IDR' as const,
        timezone: compFormTimezone,
        emailDomain: compFormEmailDomain.trim(),
        companyEmail: compFormEmail.trim(),
        phoneNumber: compFormPhone.trim(),
        website: compFormWebsite.trim(),
        socialMedia: {
          instagram: compFormInstagram.trim() || undefined,
          whatsappBusiness: compFormWhatsapp.trim() || undefined,
          tiktok: compFormTiktok.trim() || undefined,
          linkedin: compFormLinkedin.trim() || undefined,
        },
      };
      const res = editingCompany
        ? await apiClient.updateAdminCompany(editingCompany.id, payload)
        : await apiClient.createAdminCompany(payload);

      if (res.companies) setCompaniesList(res.companies);
      if (res.primaryCompany) {
        window.dispatchEvent(
          new CustomEvent('grocemart-company-branding-updated', { detail: res.primaryCompany })
        );
      }
      onShowToast(
        editingCompany ? ms.toastCompUpdatedTitle : ms.toastCompAddedTitle,
        res.message
      );
      setIsCompanyModalOpen(false);
      setEditingCompany(null);
      await loadBranchMonitorData();
      onRefreshData?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(ms.toastCompSaveFailTitle, msg);
    } finally {
      setIsSavingCompany(false);
    }
  };

  const openCreateOutletModal = () => {
    const defaultComp = companiesList.find((c) => c.isPrimary) || companiesList[0];
    setEditingOutletProfile(null);
    setOutletFormParentCompanyId(defaultComp?.id || 'COMP-001');
    setOutletFormBranchPartnerName(defaultComp?.partnerName || '');
    setOutletFormBranchCode('');
    setOutletFormName('');
    setOutletFormType('FLAGSHIP_STORE');
    setOutletFormCity('Jakarta');
    setOutletFormDistrict('Central');
    setOutletFormAddress('');
    setOutletFormPhone('+62 21 5550199');
    setOutletFormTargetOmzetIDR(35000000);
    setOutletFormReceiptNote(ms.outletDefaultReceiptNote);
    setOutletFormOpenTime('07:00');
    setOutletFormCloseTime('22:00');
    setOutletFormTimezone('WIB');
    setOutletFormIsActive(true);
    setIsOutletModalOpen(true);
  };

  const openEditOutletModal = (branch: BranchMonitorHubSummary) => {
    const matchedSched = storeOutlets.find((s) => s.storeId === branch.storeId);
    const defaultComp = companiesList.find((c) => c.isPrimary) || companiesList[0];
    setEditingOutletProfile(branch);
    setOutletFormParentCompanyId(
      branch.parentCompanyId || matchedSched?.parentCompanyId || defaultComp?.id || 'COMP-001'
    );
    setOutletFormBranchPartnerName(
      branch.branchPartnerName || matchedSched?.branchPartnerName || ''
    );
    setOutletFormBranchCode(branch.branchCode || matchedSched?.branchCode || '');
    setOutletFormName(branch.storeName || matchedSched?.name || '');
    setOutletFormType(
      branch.outletType ||
        matchedSched?.outletType ||
        (branch.hubType === 'Dark Store'
          ? 'DARK_STORE'
          : branch.hubType === 'Central CDC'
          ? 'CENTRAL_HUB'
          : branch.hubType === 'Express Mart'
          ? 'EXPRESS_MART'
          : 'FLAGSHIP_STORE')
    );
    setOutletFormCity(branch.city || matchedSched?.city || 'Jakarta');
    setOutletFormDistrict(branch.district || matchedSched?.district || 'Central');
    setOutletFormAddress(branch.address || matchedSched?.address || '');
    setOutletFormPhone(branch.phone || matchedSched?.phone || matchedSched?.contactPhone || '+62 21 5550199');
    setOutletFormTargetOmzetIDR(
      branch.targetDailyOmzetIDR ?? matchedSched?.targetDailyOmzetIDR ?? 35000000
    );
    setOutletFormReceiptNote(
      branch.receiptHeaderNote ??
        matchedSched?.receiptHeaderNote ??
        ms.outletDefaultReceiptNote
    );
    setOutletFormOpenTime(branch.openTime || matchedSched?.openTime || '07:00');
    setOutletFormCloseTime(branch.closeTime || matchedSched?.closeTime || '22:00');
    setOutletFormTimezone(
      (branch.timezone || matchedSched?.timezone || 'WIB') as 'WIB' | 'WITA' | 'WIT'
    );
    setOutletFormIsActive(branch.isActive !== false && matchedSched?.isActive !== false);
    setIsOutletModalOpen(true);
  };

  const handleSaveOutletProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setIsSavingOutletProfile(true);
    try {
      if (editingOutletProfile) {
        const res = await apiClient.updateAdminOutlet(editingOutletProfile.storeId, {
          parentCompanyId: outletFormParentCompanyId || undefined,
          branchPartnerName: outletFormBranchPartnerName.trim() || undefined,
          branchCode: outletFormBranchCode.trim().toUpperCase(),
          name: outletFormName.trim(),
          outletType: outletFormType,
          city: outletFormCity.trim(),
          district: outletFormDistrict.trim(),
          address: outletFormAddress.trim(),
          phone: outletFormPhone.trim(),
          targetDailyOmzetIDR: Math.max(0, Math.round(Number(outletFormTargetOmzetIDR) || 0)),
          receiptHeaderNote: outletFormReceiptNote.trim(),
          openTime: outletFormOpenTime.trim(),
          closeTime: outletFormCloseTime.trim(),
          timezone: outletFormTimezone,
          isActive: outletFormIsActive,
        });
        if (res.branchOptions?.length) setBranchAssignmentOptions(res.branchOptions);
        if (res.companies?.length) setCompaniesList(res.companies);
        onShowToast(ms.toastOutletUpdatedTitle, res.message);
      } else {
        const res = await apiClient.createAdminOutlet({
          parentCompanyId: outletFormParentCompanyId || undefined,
          branchPartnerName: outletFormBranchPartnerName.trim() || undefined,
          branchCode: outletFormBranchCode.trim().toUpperCase(),
          name: outletFormName.trim(),
          outletType: outletFormType,
          city: outletFormCity.trim(),
          district: outletFormDistrict.trim(),
          address: outletFormAddress.trim() || `${outletFormDistrict.trim()}, ${outletFormCity.trim()}`,
          phone: outletFormPhone.trim(),
          targetDailyOmzetIDR: Math.max(0, Math.round(Number(outletFormTargetOmzetIDR) || 0)),
          receiptHeaderNote: outletFormReceiptNote.trim(),
          openTime: outletFormOpenTime.trim(),
          closeTime: outletFormCloseTime.trim(),
          timezone: outletFormTimezone,
          isActive: outletFormIsActive,
        });
        if (res.branchOptions?.length) setBranchAssignmentOptions(res.branchOptions);
        if (res.companies?.length) setCompaniesList(res.companies);
        onShowToast(ms.toastOutletAddedTitle, res.message);
      }
      setIsOutletModalOpen(false);
      setEditingOutletProfile(null);
      await loadBranchMonitorData();
      onRefreshData?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(ms.toastOutletSaveFailTitle, msg);
    } finally {
      setIsSavingOutletProfile(false);
    }
  };

  const openDeleteOutletModal = (branch: BranchMonitorHubSummary) => {
    setDeleteOutletTarget(branch);
    setDeleteOutletConflict(null);
    setDeleteOutletError(null);
  };

  const handleConfirmDeleteOutlet = async () => {
    if (!deleteOutletTarget) return;
    setIsDeletingOutlet(true);
    setDeleteOutletError(null);
    try {
      const res = await apiClient.deleteAdminOutlet(deleteOutletTarget.storeId);
      if (res.branchOptions?.length) setBranchAssignmentOptions(res.branchOptions);
      if (res.companies?.length) setCompaniesList(res.companies);
      onShowToast(
        isEn ? 'Branch Deleted' : 'Cabang Dihapus',
        res.message
      );
      setDeleteOutletTarget(null);
      setDeleteOutletConflict(null);
      await loadBranchMonitorData();
      onRefreshData?.();
    } catch (err: unknown) {
      const e = err as Error & {
        code?: string;
        canArchive?: boolean;
        totalTransactions?: number;
        transactionCounts?: Record<string, number>;
      };
      if (e.code === 'BRANCH_HAS_TRANSACTIONS' && e.canArchive) {
        setDeleteOutletConflict({
          totalTransactions: e.totalTransactions ?? 0,
          transactionCounts: e.transactionCounts ?? {},
          message: e.message,
        });
      } else {
        setDeleteOutletError(e.message || (isEn ? 'Failed to delete branch.' : 'Gagal menghapus cabang.'));
      }
    } finally {
      setIsDeletingOutlet(false);
    }
  };

  const handleArchiveOutlet = async () => {
    if (!deleteOutletTarget) return;
    setIsArchivingOutlet(true);
    setDeleteOutletError(null);
    try {
      const res = await apiClient.updateAdminOutlet(deleteOutletTarget.storeId, {
        isActive: false,
      });
      if (res.branchOptions?.length) setBranchAssignmentOptions(res.branchOptions);
      if (res.companies?.length) setCompaniesList(res.companies);
      onShowToast(
        isEn ? 'Branch Archived' : 'Cabang Diarsipkan',
        isEn
          ? `${deleteOutletTarget.storeName} has been deactivated and hidden from active selectors. Historical reports remain intact.`
          : `${deleteOutletTarget.storeName} telah dinonaktifkan dan disembunyikan dari pilihan aktif. Laporan historis tetap terjaga.`
      );
      setDeleteOutletTarget(null);
      setDeleteOutletConflict(null);
      await loadBranchMonitorData();
      onRefreshData?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setDeleteOutletError(msg);
    } finally {
      setIsArchivingOutlet(false);
    }
  };

  const handleConfirmArrival = async (type: 'TRANSFER' | 'PO', id: string) => {
    setConfirmingArrivalId(`${type}:${id}`);
    try {
      const res = await apiClient.confirmBranchArrival({ type, id });
      onShowToast(ms.toastArrivalOkTitle, res.message);
      await loadBranchMonitorData();
      onRefreshData?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(ms.toastArrivalFailTitle, msg);
    } finally {
      setConfirmingArrivalId(null);
    }
  };

  const handleUpdateEnterpriseSettings = async (updated: Partial<EnterpriseSettingsConfig>) => {
    setIsSavingEnterprise(true);
    try {
      const res = await apiClient.updateEnterpriseSettings(updated);
      if (res.success && res.settings) {
        setEnterpriseSettings(res.settings);
        if (res.settings.erpSettings) {
          setErpConfigDraft((prev) => ({ ...prev, ...res.settings.erpSettings }));
        }
        onShowToast('Enterprise Settings Updated', 'System configurations synchronized across all modules.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Error', msg);
    } finally {
      setIsSavingEnterprise(false);
    }
  };

  const handleSaveErpConfig = async () => {
    setIsSavingErpConfig(true);
    try {
      const res = await apiClient.updateErpSettingsConfig(erpConfigDraft);
      if (res.success) {
        const nextErp: ErpConfigurationSettings = {
          ...INITIAL_ERP_SETTINGS,
          ...(res.config || res.erpSettings),
          ojolChannelRates: {
            ...INITIAL_ERP_SETTINGS.ojolChannelRates,
            ...((res.config || res.erpSettings)?.ojolChannelRates || {}),
          },
        };
        setErpConfigDraft(nextErp);
        if (res.settings) setEnterpriseSettings(res.settings);
        onErpSettingsUpdated?.(nextErp);
        onShowToast('ERP Policy Parameters Saved', res.message || 'Dynamic tax, POS treasury, compliance, and period lock parameters updated.');
        onRefreshData?.();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Save ERP Parameters Failed', msg);
    } finally {
      setIsSavingErpConfig(false);
    }
  };

  const handleRefreshLandedCosts = async () => {
    try {
      const res = await apiClient.getLandedCosts();
      setLandedCosts(res);
    } catch {
      // ignore
    }
  };

  const handleRefreshBins = async () => {
    try {
      const res = await apiClient.getWarehouseBins();
      setWarehouseBins(res);
    } catch {
      // ignore
    }
  };

  const handleRefreshRoutes = async () => {
    try {
      const res = await apiClient.getWarehouseRoutes();
      setWarehouseRoutes(res);
    } catch {
      // ignore
    }
  };

  const handleTogglePromoActive = async (rule: PromotionRule) => {
    try {
      const res = await apiClient.updatePromotion(rule.id, { active: !rule.active });
      if (res.success) {
        setPromotions((prev) => prev.map((r) => (r.id === rule.id ? res.rule : r)));
        onShowToast('Promotion Updated', `[${res.rule.code}] is now ${res.rule.active ? 'ACTIVE' : 'PAUSED'}.`);
      }
    } catch (err: any) {
      onShowToast('Error', err.message || 'Failed to update promotion');
    }
  };

  const handleDeletePromo = async (id: string) => {
    try {
      const res = await apiClient.deletePromotion(id);
      if (res.success) {
        setPromotions((prev) => prev.map((r) => (r.id === id ? { ...r, active: false } : r)));
        onShowToast('Promotion Deactivated', res.message);
      }
    } catch (err: any) {
      onShowToast('Error', err.message || 'Failed to deactivate promotion');
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoName.trim() || !newPromoCode.trim()) {
      onShowToast('Validation Error', 'Promotion Name and Promo Code are required.');
      return;
    }
    setIsSavingPromo(true);
    try {
      const payload: Partial<PromotionRule> = {
        name: newPromoName.trim(),
        code: newPromoCode.trim().toUpperCase(),
        type: newPromoType,
        targetType: newPromoTargetType,
        targetValue: newPromoTargetValue,
        discountPercent: newPromoType === 'PERCENTAGE_DISCOUNT' || newPromoType === 'MEMBER_TIER' || newPromoType === 'CATEGORY_BUNDLE' ? Number(newPromoDiscountPercent) : undefined,
        discountAmountIDR: newPromoType === 'FIXED_DISCOUNT' ? Number(newPromoDiscountAmount) : undefined,
        minOrderSubtotalIDR: Number(newPromoMinSpend) || undefined,
        buyQty: newPromoType === 'BOGO' ? Number(newPromoBuyQty) : undefined,
        getQty: newPromoType === 'BOGO' ? Number(newPromoGetQty) : undefined,
        getDiscountPercent: 100,
        memberTier: newPromoType === 'MEMBER_TIER' ? newPromoMemberTier : undefined,
        active: true,
        description: newPromoDesc.trim() || `${newPromoName} retail promotion`,
      };

      const res = await apiClient.createPromotion(payload);
      if (res.success) {
        setPromotions((prev) => [res.rule, ...prev]);
        setIsCreatingPromo(false);
        setNewPromoName('');
        setNewPromoCode('');
        setNewPromoDesc('');
        onShowToast('Promotion Rule Created', `Active coupon [${res.rule.code}] live across POS and Storefront.`);
      }
    } catch (err: any) {
      onShowToast('Error', err.message || 'Failed to create promotion rule');
    } finally {
      setIsSavingPromo(false);
    }
  };

  useEffect(() => {
    fetchAllSettings();
  }, []);

  // Initialize stock opname counted quantities when store changes or tiers change
  useEffect(() => {
    const storeTiers = inventoryTiers.filter(
      (t) => t.storeId === opnameStoreId || (!inventoryTiers.some((x) => x.storeId === opnameStoreId) && t.storeId === 'store-jkt-senopati')
    );
    const initialCounts: Record<string, number> = {};
    const initialNotes: Record<string, string> = {};

    storeTiers.forEach((tier) => {
      initialCounts[tier.sku] = tier.physicalStock;
      initialNotes[tier.sku] = '';
    });

    setOpnameItems(initialCounts);
    setOpnameNotes(initialNotes);
  }, [opnameStoreId, inventoryTiers]);

  // Handle Save COA Mapping
  const handleSaveCoa = async () => {
    setIsSavingCoa(true);
    try {
      const res = await apiClient.updateCoaMapping(coaConfig);
      if (res.success) {
        setCoaConfig(res.config);
        onShowToast(ms.toastCoaMapSavedTitle, ms.toastCoaMapSavedDesc);
      }
    } catch (err: any) {
      onShowToast(ms.toastCoaMapFailTitle, err.message || ms.toastCoaMapFailDesc);
    } finally {
      setIsSavingCoa(false);
    }
  };

  // Handle Create or Update COA Account (Manual COA Management)
  const handleSaveCoaAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoaCode.trim() || !newCoaName.trim()) {
      onShowToast(ms.toastCoaValErrTitle, ms.toastCoaValErrDesc);
      return;
    }
    setIsSavingAccount(true);
    try {
      if (editingCoa) {
        const res = await apiClient.updateCoaAccount(editingCoa.accountCode, {
          accountName: newCoaName,
          category: newCoaCategory,
          normalBalance: newCoaNormalBal,
          description: newCoaDesc,
          balance: newCoaBalance,
        });
        if (res.success) {
          onShowToast(
            ms.toastCoaAccUpdatedTitle,
            isEn
              ? `Account [${res.account.accountCode}] ${res.account.accountName} updated.`
              : `Akun [${res.account.accountCode}] ${res.account.accountName} diperbarui.`
          );
          setEditingCoa(null);
          setIsAddingCoa(false);
          if (onRefreshData) onRefreshData();
        }
      } else {
        const res = await apiClient.createCoaAccount({
          accountCode: newCoaCode.trim(),
          accountName: newCoaName.trim(),
          category: newCoaCategory,
          storeId: newCoaStore,
          normalBalance: newCoaNormalBal,
          balance: Number(newCoaBalance) || 0,
          description: newCoaDesc,
        });
        if (res.success) {
          onShowToast(
            ms.toastCoaAccCreatedTitle,
            isEn
              ? `Created COA account [${res.account.accountCode}] ${res.account.accountName}.`
              : `Akun COA [${res.account.accountCode}] ${res.account.accountName} berhasil dibuat.`
          );
          setIsAddingCoa(false);
          setNewCoaCode('');
          setNewCoaName('');
          setNewCoaDesc('');
          setNewCoaBalance(0);
          if (onRefreshData) onRefreshData();
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(ms.toastErrTitle, msg);
    } finally {
      setIsSavingAccount(false);
    }
  };

  const openCreateAccountModal = () => {
    setEditingCoa(null);
    setNewCoaCode('');
    setNewCoaName('');
    setNewCoaCategory('Asset');
    setNewCoaNormalBal('Debit');
    setNewCoaBalance(0);
    setNewCoaDesc('');
    setIsAddingCoa(true);
  };

  const openEditAccountModal = (account: ChartOfAccount) => {
    setEditingCoa(account);
    setNewCoaCode(account.accountCode);
    setNewCoaName(account.accountName);
    setNewCoaCategory(account.category);
    setNewCoaNormalBal(account.normalBalance);
    setNewCoaBalance(account.balance);
    setNewCoaDesc(account.description || '');
    setIsAddingCoa(true);
  };

  // Handle Save POS Configuration
  const handleSavePosConfig = async () => {
    setIsSavingPos(true);
    try {
      const res = await apiClient.updatePosConfig(posConfig);
      if (res.success) {
        setPosConfig(res.config);
        onShowToast(
          isEn ? 'POS Rules Saved' : 'Aturan POS Tersimpan',
          isEn
            ? 'Rounding, tax, discount limits & float updated for all registers.'
            : 'Pembulatan, pajak, batas diskon & modal laci diperbarui untuk semua kasir.'
        );
      }
    } catch (err: any) {
      onShowToast(ms.toastSaveErrTitle, err.message || (isEn ? 'Failed to save POS configuration' : 'Gagal menyimpan konfigurasi POS'));
    } finally {
      setIsSavingPos(false);
    }
  };

  const handleDeleteCoaAccount = async (accountCode: string) => {
    setDeletingCoaCode(accountCode);
    setCoaActionError(null);
    try {
      const res = await apiClient.deleteCoaAccount(accountCode);
      setConfirmDeleteCoaCode(null);
      onShowToast(
        ms.toastCoaAccDelTitle,
        res.message || (isEn ? `COA account ${accountCode} deleted.` : `Akun COA ${accountCode} berhasil dihapus.`)
      );
      if (onRefreshData) onRefreshData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCoaActionError(msg);
      setConfirmDeleteCoaCode(null);
      onShowToast(ms.toastCoaAccDelFailTitle, msg);
    } finally {
      setDeletingCoaCode(null);
    }
  };

  const loadPosRegisterDevices = async () => {
    setIsLoadingPosDevices(true);
    try {
      const res = await apiClient.getPosRegisterDevices();
      if (res?.devices) {
        setPosDevices(res.devices);
      }
      if (typeof res?.canModify === 'boolean') {
        setCanModifyPosDevice(res.canModify);
      } else if (typeof res?.canModifyDevice === 'boolean') {
        setCanModifyPosDevice(res.canModifyDevice);
      }
    } catch {
      // silent if restricted
    } finally {
      setIsLoadingPosDevices(false);
    }
  };

  useEffect(() => {
    if (isBranchScoped && lockedBranchId) {
      setSelectedDeviceBranchId(lockedBranchId);
    } else if (storeOutlets.length > 0 && !storeOutlets.some((o) => o.storeId === selectedDeviceBranchId)) {
      setSelectedDeviceBranchId(storeOutlets[0].storeId);
    }
  }, [isBranchScoped, lockedBranchId, storeOutlets, selectedDeviceBranchId]);

  useEffect(() => {
    if (activeSubTab === 'pos') {
      void loadPosRegisterDevices();
    }
  }, [activeSubTab]);

  useEffect(() => {
    const dev = posDevices.find((d) => d.branchId === selectedDeviceBranchId);
    const outlet = storeOutlets.find((o) => o.storeId === selectedDeviceBranchId);
    const primaryCompany = companiesList.find((c) => c.isPrimary) || companiesList[0];
    setPosDeviceDraft({
      registerId: dev?.registerId || dev?.terminalId || 'REG-01',
      deviceLabel: dev?.deviceLabel || (outlet ? `${outlet.storeName} Lane 01` : 'Main Lane 01'),
      qrisNmid: dev?.qrisNmid || '',
      qrisMerchantName: dev?.qrisMerchantName || primaryCompany?.companyName || '',
      printerPaperWidth: dev?.printerPaperWidth === '58mm' ? '58mm' : '80mm',
      scannerMode:
        dev?.scannerMode === 'CAMERA' || dev?.scannerMode === 'BOTH' ? dev.scannerMode : 'USB_HID',
      maxOpeningFloatIDR: Number(dev?.maxOpeningFloatIDR || 10000000),
    });
    setPosDeviceError(null);
  }, [selectedDeviceBranchId, posDevices, storeOutlets, companiesList]);

  const handleSavePosDevice = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedDeviceBranchId) return;
    setIsSavingPosDevice(true);
    setPosDeviceError(null);
    try {
      const payload: {
        registerId?: string;
        terminalId?: string;
        deviceLabel?: string;
        maxOpeningFloatIDR?: number;
        qrisNmid?: string;
        qrisMerchantName?: string;
        printerPaperWidth?: '58mm' | '80mm';
        scannerMode?: 'USB_HID' | 'CAMERA' | 'BOTH';
      } = {
        registerId: posDeviceDraft.registerId.trim() || undefined,
        terminalId: posDeviceDraft.registerId.trim() || undefined,
        deviceLabel: posDeviceDraft.deviceLabel.trim() || undefined,
        printerPaperWidth: posDeviceDraft.printerPaperWidth,
        scannerMode: posDeviceDraft.scannerMode,
        maxOpeningFloatIDR: Math.max(
          100000,
          Math.min(50000000, Math.round(Number(posDeviceDraft.maxOpeningFloatIDR) || 10000000))
        ),
      };
      if (canModifyPosQris) {
        payload.qrisNmid = posDeviceDraft.qrisNmid.trim();
        payload.qrisMerchantName = posDeviceDraft.qrisMerchantName.trim();
      }
      const res = await apiClient.updatePosRegisterDevice(selectedDeviceBranchId, payload);
      if (res?.device) {
        setPosDevices((prev) => {
          const exists = prev.some((d) => d.branchId === res.device.branchId);
          return exists
            ? prev.map((d) => (d.branchId === res.device.branchId ? res.device : d))
            : [...prev, res.device];
        });
      }
      onShowToast(
        ms.toastPosDevSavedTitle,
        res?.message || `${ms.toastPosDevSavedDescPrefix} ${selectedDeviceBranchId}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ms.toastPosDevFailDesc;
      setPosDeviceError(msg);
      onShowToast(ms.toastSaveErrTitle, msg);
    } finally {
      setIsSavingPosDevice(false);
    }
  };

  useEffect(() => {
    if (!externalActionTrigger || !externalActionTrigger.nonce) return;
    if (externalActionTrigger.nonce === lastExternalNonceRef.current) return;
    lastExternalNonceRef.current = externalActionTrigger.nonce;
    if (externalActionTrigger.action === 'company' && isSuperAdmin) {
      openCreateCompanyModal();
    } else if (externalActionTrigger.action === 'outlet' && isSuperAdmin) {
      openCreateOutletModal();
    } else if (externalActionTrigger.action === 'coa' && canMutateCoa) {
      setCoaViewMode('directory');
      openCreateAccountModal();
    } else if (externalActionTrigger.action === 'user' && isSuperAdmin) {
      setUserViewMode('detail');
      openCreateSystemUserForm();
    } else if (externalActionTrigger.action === 'manual_sku' && canBulkImportStock && canMutateStock) {
      setOpnameSubTab('bulk_import');
      setShowManualCloseConfirm(false);
      setManualFormError(null);
      setIsManualImportModalOpen(true);
      setTimeout(() => manualSkuInputRef.current?.focus(), 80);
    }
  }, [externalActionTrigger]);

  const syncActiveDraftState = (draft: InventoryImportDraft | null) => {
    const safeDraft = draft && draft.status === 'DRAFT' ? draft : null;
    setActiveImportDraft(safeDraft);
    if (!safeDraft) {
      setDraftEditableRows([]);
      setDraftSnTextMap({});
      return;
    }
    setDraftEditableRows(safeDraft.rows || []);
    const snMap: Record<string, string> = {};
    (safeDraft.rows || []).forEach((r) => {
      snMap[r.rowId] = Array.isArray(r.serialNumbers) ? r.serialNumbers.join(', ') : '';
    });
    setDraftSnTextMap(snMap);
  };

  const loadImportDrafts = async () => {
    try {
      const res = await apiClient.getInventoryImportDrafts();
      const drafts = res.drafts || [];
      if (Array.isArray(res.masterSkus)) {
        setMasterSkuList(res.masterSkus.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean));
      }
      setImportDraftsList(drafts);
      if (activeImportDraft) {
        const latest = drafts.find((d) => d.id === activeImportDraft.id) || null;
        if (!latest || latest.status !== 'DRAFT') {
          syncActiveDraftState(null);
        }
      } else {
        const pending = drafts.find((d) => d.status === 'DRAFT') || null;
        if (pending) syncActiveDraftState(pending);
      }
    } catch {
      // silent if read restricted
    }
  };

  useEffect(() => {
    if (activeSubTab === 'import_opname' && opnameSubTab === 'bulk_import') {
      void loadImportDrafts();
    }
  }, [activeSubTab, opnameSubTab]);

  const inferSmartExpiryDate = (category: string): string => {
    const cat = String(category || '').toLowerCase();
    const days =
      cat.includes('produce') || cat.includes('bakery') || cat.includes('fresh')
        ? 14
        : cat.includes('dairy') || cat.includes('egg') || cat.includes('meat') || cat.includes('seafood')
        ? 30
        : 180;
    return new Date(Date.now() + days * 86400000).toISOString().split('T')[0];
  };

  const parseCsvLineQuoted = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const autoDetectImportColumnMapping = (rawHeaders: string[]): Record<string, number> => {
    const headers = rawHeaders.map((h) => String(h || '').trim().toLowerCase());
    const findCol = (patterns: string[], fallbackIdx: number): number => {
      const idx = headers.findIndex((h) => patterns.some((p) => h.includes(p)));
      return idx >= 0 ? idx : fallbackIdx;
    };
    const findOptionalCol = (patterns: string[]): number => {
      return headers.findIndex((h) => patterns.some((p) => h.includes(p)));
    };
    return {
      sku: findCol(['sku', 'kode'], 0),
      productName: findCol(['product', 'nama', 'name'], 1),
      category: findCol(['cat', 'kategori'], 2),
      physicalStock: findCol(['stock', 'qty', 'stok', 'jumlah'], 3),
      unitCost: findCol(['cost', 'hpp', 'beli'], 4),
      sellingPrice: findCol(['sell', 'jual', 'price', 'harga'], 5),
      minimumThreshold: findCol(['min', 'thresh'], 6),
      unit: findCol(['unit', 'uom', 'satuan'], 7),
      supplierName: findCol(['supp', 'vendor', 'pemasok'], 8),
      rackLocation: findCol(['rack', 'bin', 'rak', 'lokasi'], 9),
      lotNumber: findCol(['lot', 'batch'], 10),
      expiryDate: findCol(['exp', 'kadaluarsa', 'ed'], 11),
      serialNumbers: findCol(['serial', 'sn'], 12),
      itemClassification: findOptionalCol(['class', 'klasifikasi', 'item_class', 'asset_type']),
      bulkUnitLabel: findOptionalCol(['bulk_unit_label', 'bulk_unit', 'satuan_grosir', 'pack_label']),
      unitsPerBulkPack: findOptionalCol(['units_per_pack', 'units_per_bulk', 'isi_per_pack', 'pack_qty', 'conversion']),
      taxCategory: findOptionalCol(['tax_category', 'kategori_pajak', 'pajak', 'tax_cat']),
      rotationStrategy: findOptionalCol(['rotation_strategy', 'removal_strategy', 'rotasi', 'fefo', 'fifo']),
    };
  };

  const parseTabularRowsToDraftInput = (
    matrix: string[][],
    columnMappingOverride?: Record<string, number>
  ): Partial<InventoryImportDraftRow>[] => {
    if (matrix.length < 2) return [];
    const detected = autoDetectImportColumnMapping(matrix[0]);
    const mapping = columnMappingOverride ? { ...detected, ...columnMappingOverride } : detected;

    const skuIdx = mapping.sku;
    const nameIdx = mapping.productName;
    const catIdx = mapping.category;
    const stockIdx = mapping.physicalStock;
    const costIdx = mapping.unitCost;
    const priceIdx = mapping.sellingPrice;
    const minIdx = mapping.minimumThreshold;
    const unitIdx = mapping.unit;
    const supIdx = mapping.supplierName;
    const rackIdx = mapping.rackLocation;
    const lotIdx = mapping.lotNumber;
    const expIdx = mapping.expiryDate;
    const snIdx = mapping.serialNumbers;
    const classIdx = mapping.itemClassification;
    const bulkUnitIdx = mapping.bulkUnitLabel;
    const unitsPerPackIdx = mapping.unitsPerBulkPack;
    const taxCatIdx = mapping.taxCategory;
    const rotationIdx = mapping.rotationStrategy;

    const normalizeDraftClass = (raw: string): ItemClassification => {
      const up = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
      if (up === 'FIXED_ASSET' || up === 'ASSET' || up === 'ASET_TETAP' || up === 'EQUIPMENT') {
        return 'FIXED_ASSET';
      }
      if (up === 'CONSUMABLE' || up === 'SUPPLIES' || up === 'BAHAN_HABIS_PAKAI') {
        return 'CONSUMABLE';
      }
      return 'MERCHANDISE';
    };

    const normalizeTaxCategory = (
      raw: string
    ): InventoryImportDraftRow['taxCategory'] | undefined => {
      const up = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
      if (!up) return undefined;
      if (up.includes('EXEMPT') || up.includes('DIBEBASKAN') || up.includes('BEBAS') || up.includes('SEMBAKO')) {
        return 'PPN_EXEMPT_STAPLE';
      }
      if (up.includes('PB1') || up.includes('RESTAURANT') || up.includes('NON_BKP')) {
        return 'PB1_10';
      }
      return 'PPN_BKP_11';
    };

    const normalizeRotationStrategy = (raw: string): 'FEFO' | 'FIFO' | undefined => {
      const up = raw.trim().toUpperCase();
      if (up === 'FEFO' || up === 'FIFO') return up;
      return undefined;
    };

    const todayStamp = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const parsed: Partial<InventoryImportDraftRow>[] = [];

    for (let i = 1; i < matrix.length; i++) {
      const cells = matrix[i];
      if (!cells || cells.every((c) => !String(c || '').trim())) continue;
      const getVal = (idx: number) => (idx >= 0 && idx < cells.length ? String(cells[idx] ?? '').trim() : '');
      const sku = getVal(skuIdx).toUpperCase();
      if (!sku) continue;
      const seq = String(parsed.length + 1).padStart(2, '0');
      const category = getVal(catIdx) || 'produce';
      const unitCost = Math.round(Number(getVal(costIdx).replace(/[^0-9.-]/g, '')) || 0);
      const rawPrice = getVal(priceIdx).replace(/[^0-9.-]/g, '');
      const sellingPrice = rawPrice ? Math.round(Number(rawPrice)) : Math.round(Math.max(0, unitCost) * 1.4);
      const physicalStock = Number(getVal(stockIdx).replace(/[^0-9.-]/g, '')) || 0;
      const minimumThreshold = Math.round(Number(getVal(minIdx).replace(/[^0-9.-]/g, '')) || 10);
      const rawSn = getVal(snIdx);
      const serialNumbers = rawSn
        ? Array.from(new Set(rawSn.split(/[;,|]+/).map((s) => s.trim()).filter(Boolean)))
        : [];
      const rawClassVal = classIdx >= 0 ? getVal(classIdx) : '';
      const itemClassification: ItemClassification | undefined = rawClassVal
        ? normalizeDraftClass(rawClassVal)
        : undefined;
      const bulkUnitLabel = bulkUnitIdx >= 0 ? getVal(bulkUnitIdx) || undefined : undefined;
      const rawUnitsPerPack = unitsPerPackIdx >= 0 ? Number(getVal(unitsPerPackIdx).replace(/[^0-9.-]/g, '')) : NaN;
      const unitsPerBulkPack =
        Number.isFinite(rawUnitsPerPack) && rawUnitsPerPack > 0 ? rawUnitsPerPack : undefined;
      const taxCategory = taxCatIdx >= 0 ? normalizeTaxCategory(getVal(taxCatIdx)) : undefined;
      const rotationStrategy =
        rotationIdx >= 0 ? normalizeRotationStrategy(getVal(rotationIdx)) : undefined;

      parsed.push({
        sku,
        productName: getVal(nameIdx) || `Product ${sku}`,
        category,
        itemClassification,
        ...(bulkUnitLabel ? { bulkUnitLabel } : {}),
        ...(unitsPerBulkPack ? { unitsPerBulkPack } : {}),
        ...(taxCategory ? { taxCategory } : {}),
        ...(rotationStrategy ? { rotationStrategy } : {}),
        physicalStock,
        unitCost,
        sellingPrice,
        minimumThreshold,
        unit: getVal(unitIdx) || 'pack',
        supplierName: getVal(supIdx) || 'Local Farm Coop',
        rackLocation: (getVal(rackIdx) || 'RACK-GEN-01').toUpperCase(),
        lotNumber: getVal(lotIdx) || `LOT-IMP-${todayStamp}-${seq}`,
        expiryDate: getVal(expIdx) || inferSmartExpiryDate(category),
        serialNumbers,
      });
    }
    return parsed;
  };

  const stageRowsAsServerDraft = async (
    rowsToStage: Partial<InventoryImportDraftRow>[],
    sourceFilename?: string,
    targetStoreOverride?: string,
    importIntentOverride?: InventoryImportIntent
  ): Promise<InventoryImportDraft | null> => {
    if (rowsToStage.length === 0) {
      onShowToast('No Valid Rows', 'Enter or upload at least 1 valid inventory row to stage a draft.');
      return null;
    }
    setIsStagingDraft(true);
    setBulkImportDiagnosticReport(null);
    try {
      const res = await apiClient.createInventoryImportDraft({
        storeId: targetStoreOverride || importTargetStoreId,
        sourceFilename,
        ...(importIntentOverride ? { importIntent: importIntentOverride } : {}),
        rows: rowsToStage,
      });
      if (res.diagnosticReport && (res.diagnosticReport.errorCount > 0 || res.diagnosticReport.warningCount > 0)) {
        setBulkImportDiagnosticReport(res.diagnosticReport);
        setDiagnosticRefreshKey((k) => k + 1);
      }
      if (res.success && res.draft) {
        syncActiveDraftState(res.draft);
        setImportDraftsList((prev) => [res.draft, ...prev.filter((d) => d.id !== res.draft.id)]);
        onShowToast('Import Draft Staged', res.message);
        return res.draft;
      }
      return null;
    } catch (err: any) {
      const diag = buildDiagnosticFromError({
        operation: 'IMPORT',
        source: sourceFilename || 'bulk_inventory_import.csv',
        error: err,
        totalRecords: rowsToStage.length,
        actorName: activeStaffSession?.userName,
      });
      setBulkImportDiagnosticReport(diag);
      if (!err?.diagnosticReport) {
        apiClient.recordImportExportDiagnostic(diag).catch(() => {});
      }
      setDiagnosticRefreshKey((k) => k + 1);
      onShowToast('Draft Staging Failed', err.message || 'Could not create import draft');
      return null;
    } finally {
      setIsStagingDraft(false);
    }
  };

  // Handle Parse CSV for Bulk Import (updates local preview; staging happens via Draft endpoint)
  const handleParseCsv = (rawText: string) => {
    setCsvText(rawText);
    const lines = rawText
      .replace(/\r\n/g, '\n')
      .trim()
      .split('\n')
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setParsedImportRows([]);
      return;
    }

    const matrix = lines.map(parseCsvLineQuoted);
    const draftInput = parseTabularRowsToDraftInput(matrix);
    const store = storeOutlets.find((s) => s.storeId === importTargetStoreId);
    const defaultStoreName = store?.storeName || 'Senopati Flagship';

    const preview: BulkInventoryImportRow[] = draftInput.map((d) => ({
      sku: d.sku || '',
      productName: d.productName || '',
      category: d.category || 'produce',
      storeId: importTargetStoreId,
      storeName: defaultStoreName,
      warehouseZoneId: store?.activeWarehouses[0] || 'WH-JKT-SEN-AMB',
      storageType:
        d.category === 'produce' || d.category === 'dairy_eggs'
          ? 'cold_chilled'
          : d.category === 'meat_seafood'
          ? 'freezer'
          : 'ambient',
      physicalStock: d.physicalStock || 0,
      unitCost: d.unitCost || 0,
      sellingPrice: d.sellingPrice || 0,
      minimumThreshold: d.minimumThreshold || 10,
      unit: d.unit || 'pack',
      supplierName: d.supplierName || 'Local Farm Coop',
      rackLocation: d.rackLocation,
      lotNumber: d.lotNumber,
      expiryDate: d.expiryDate,
      serialNumbers: d.serialNumbers,
    }));

    setParsedImportRows(preview);
  };

  const handleBulkImportFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLastImportFilename(file.name);
    try {
      const lowerName = file.name.toLowerCase();
      let matrix: string[][] = [];
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) throw new Error('Excel workbook contains no sheets.');
        const aoa = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[firstSheet], { header: 1, raw: false });
        matrix = aoa.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '').trim()) : []));
        const csvPreview = matrix.map((r) => r.join(',')).join('\n');
        setCsvText(csvPreview);
      } else {
        const text = await file.text();
        setCsvText(text);
        matrix = text
          .replace(/\r\n/g, '\n')
          .trim()
          .split('\n')
          .filter((l) => l.trim().length > 0)
          .map(parseCsvLineQuoted);
      }

      if (matrix.length < 2 || parseTabularRowsToDraftInput(matrix).length === 0) {
        const emptyDiag = buildDiagnosticFromError({
          operation: 'IMPORT',
          source: file.name,
          error: new Error('No valid data rows found in the uploaded file. Verify column headers (SKU, Product Name, Stock, Unit Cost).'),
          totalRecords: 0,
          actorName: activeStaffSession?.userName,
        });
        setBulkImportDiagnosticReport(emptyDiag);
        apiClient.recordImportExportDiagnostic(emptyDiag).catch(() => {});
        setDiagnosticRefreshKey((k) => k + 1);
        onShowToast('Empty File', 'No valid data rows found in the uploaded file.');
        return;
      }
      setPendingImportMatrix(matrix);
      setPendingImportFilename(file.name);
      setImportColumnMapping(autoDetectImportColumnMapping(matrix[0]));
      onShowToast('Review Column Mapping', `Detected ${matrix[0].length} columns in ${file.name}. Confirm mapping to stage draft.`);
    } catch (err: any) {
      const parseDiag = buildDiagnosticFromError({
        operation: 'IMPORT',
        source: file.name,
        error: err,
        totalRecords: 0,
        actorName: activeStaffSession?.userName,
      });
      setBulkImportDiagnosticReport(parseDiag);
      apiClient.recordImportExportDiagnostic(parseDiag).catch(() => {});
      setDiagnosticRefreshKey((k) => k + 1);
      onShowToast('File Parse Error', err.message || 'Failed to read .CSV / .XLSX file');
    } finally {
      if (bulkImportFileInputRef.current) bulkImportFileInputRef.current.value = '';
    }
  };

  // Sample CSV generator (stages directly as a safe DRAFT for inline review)
  const handleLoadSampleCsv = async () => {
    const todayStamp = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const expFresh = inferSmartExpiryDate('produce');
    const expCold = inferSmartExpiryDate('dairy_eggs');
    const sample = `SKU,Product Name,Category,Physical Stock,Unit Cost (IDR),Selling Price (IDR),Min Threshold,Unit,Supplier,Rack Location,Lot Number,Expiry Date,Serial Numbers (SN)
SKU-PRD-001,Organic Hydroponic Butterhead Lettuce,produce,65,11000,18500,20,250g head,Kebun Lembang Eco,CHILL-A1,LOT-IMP-${todayStamp}-01,${expFresh},
SKU-PRD-002,Heirloom Vine-Ripened Sweet Tomatoes,produce,30,14500,24000,15,500g pack,Ciwidey Farmers,CHILL-A2,LOT-IMP-${todayStamp}-02,${expFresh},
SKU-DAI-001,Pastured Free-Range Omega-3 Eggs,dairy_eggs,45,22000,34000,20,10-pack tray,Bogor Pastures,CHILL-B1,LOT-IMP-${todayStamp}-03,${expCold},
SKU-MEA-001,Grass-Fed Angus Ribeye Steak,meat_seafood,18,78000,125000,10,250g cut,Santosa Prime Butchery,FREEZ-C1,LOT-IMP-${todayStamp}-04,${expCold},SN-RIB-001;SN-RIB-002
SKU-BAK-001,Artisan Country Sourdough Loaf,bakery,28,24000,40000,10,650g loaf,Heritage Woodfire Oven,AMB-D1,LOT-IMP-${todayStamp}-05,${expFresh},`;

    setLastImportFilename('sample_inventory_matrix.csv');
    handleParseCsv(sample);
    const matrix = sample
      .trim()
      .split('\n')
      .map(parseCsvLineQuoted);
    await stageRowsAsServerDraft(parseTabularRowsToDraftInput(matrix), 'sample_inventory_matrix.csv');
  };

  const handleStagePastedCsvAsDraft = async () => {
    const lines = csvText
      .replace(/\r\n/g, '\n')
      .trim()
      .split('\n')
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      onShowToast('Invalid CSV', 'Paste a header row plus at least 1 data row first.');
      return;
    }
    try {
      const matrix = lines.map(parseCsvLineQuoted);
      await stageRowsAsServerDraft(parseTabularRowsToDraftInput(matrix), lastImportFilename || 'pasted_csv_import.csv');
    } catch (err: any) {
      onShowToast('CSV Staging Failed', err?.message || 'Failed to parse or stage pasted CSV rows.');
    }
  };

  const handleConfirmMappedImportDraft = async () => {
    if (pendingImportMatrix.length < 2) return;
    const mappedRows = parseTabularRowsToDraftInput(pendingImportMatrix, importColumnMapping);
    if (mappedRows.length === 0) {
      onShowToast('No Valid Rows', 'Check column mapping — at least one row with a valid SKU is required.');
      return;
    }
    const staged = await stageRowsAsServerDraft(mappedRows, pendingImportFilename || 'mapped_import.csv');
    if (staged) {
      setPendingImportMatrix([]);
      setPendingImportFilename('');
      setImportColumnMapping({});
    }
  };

  const estimateDataUrlBytes = (dataUrl: string): number => {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return 0;
    const base64 = dataUrl.slice(commaIdx + 1);
    const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  };

  const validateManualImageUrl = (raw: string): { valid: boolean; message?: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { valid: true };
    if (/^https:\/\/.+/i.test(trimmed)) return { valid: true };
    if (/^data:image\/(webp|jpeg|png);base64,/i.test(trimmed)) {
      const decodedBytes = estimateDataUrlBytes(trimmed);
      if (decodedBytes > 65536) {
        return {
          valid: false,
          message: isEn
            ? `Image exceeds 64 KB (${Math.ceil(decodedBytes / 1024)} KB). Upload via picker to auto-compress.`
            : `Ukuran foto melebihi 64 KB (${Math.ceil(decodedBytes / 1024)} KB). Gunakan tombol Upload Foto untuk kompresi otomatis.`,
        };
      }
      return { valid: true };
    }
    return {
      valid: false,
      message: isEn
        ? 'Photo must be an https:// URL or compressed WebP/JPEG/PNG image (SVG rejected).'
        : 'Foto harus berupa URL https:// atau gambar WebP/JPEG/PNG terkompresi (SVG ditolak).',
    };
  };

  const handleManualPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      const msg = isEn
        ? 'Unsupported format. Use JPG, PNG, or WebP (SVG is not allowed).'
        : 'Format tidak didukung. Gunakan JPG, PNG, atau WebP (SVG tidak diizinkan).';
      setManualFormError({ message: msg });
      onShowToast(isEn ? 'Invalid Photo Format' : 'Format Foto Ditolak', msg);
      return;
    }

    setIsCompressingPhoto(true);
    setManualFormError(null);
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode image'));
        el.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const maxDim = 400;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      let targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
      let targetH = Math.max(1, Math.round((img.height || maxDim) * scale));

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const MAX_BYTES = 61440; // 60 KB strict client budget (server cap 64 KB)
      const qualities = [0.72, 0.55, 0.4, 0.25];
      let compressed = '';

      for (let sizeAttempt = 0; sizeAttempt < 2 && !compressed; sizeAttempt += 1) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        for (const mime of ['image/webp', 'image/jpeg']) {
          for (const q of qualities) {
            const candidate = canvas.toDataURL(mime, q);
            if (candidate.startsWith(`data:${mime};base64,`) && estimateDataUrlBytes(candidate) <= MAX_BYTES) {
              compressed = candidate;
              break;
            }
          }
          if (compressed) break;
        }
        targetW = Math.max(160, Math.round(targetW * 0.72));
        targetH = Math.max(160, Math.round(targetH * 0.72));
      }

      if (!compressed) {
        throw new Error(
          isEn
            ? 'Image could not be compressed under 60 KB. Try a smaller photo or an https:// URL.'
            : 'Foto gagal dikompresi di bawah 60 KB. Coba foto lebih kecil atau tempel URL https://.'
        );
      }
      setManualDraftForm((prev) => ({ ...prev, imageDataUrl: compressed }));
      const kb = (estimateDataUrlBytes(compressed) / 1024).toFixed(1);
      onShowToast(
        isEn ? 'Photo Ready' : 'Foto Siap',
        isEn ? `Compressed to ${kb} KB.` : `Foto berhasil dikompresi menjadi ${kb} KB.`
      );
    } catch (err: any) {
      const msg =
        err?.message ||
        (isEn ? 'Failed to process image.' : 'Gagal memproses gambar.');
      setManualFormError({ message: msg });
      onShowToast(isEn ? 'Photo Error' : 'Gagal Upload Foto', msg);
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleManualIntentChange = (nextIntent: InventoryImportIntent) => {
    // Non-destructive switch: keep queued items' stored qty intact.
    // Rows with qty <= 0 are visually highlighted when switching to stock-affecting intents.
    setManualModalIntent(nextIntent);
    setManualFormError(null);
  };

  const handleManualFormFieldChange = <K extends keyof ManualEntryItem>(
    field: K,
    value: ManualEntryItem[K]
  ) => {
    setManualFormError(null);
    setManualDraftForm((prev) => {
      const next: ManualEntryItem = { ...prev, [field]: value };
      if (field === 'isConsignment' && value === true) {
        next.unitCost = '0';
      }
      if (field === 'category') {
        const catStr = String(value);
        if (catStr === 'meat_seafood') next.storageZone = 'SUB_ZERO';
        else if (catStr === 'produce' || catStr === 'dairy_eggs') next.storageZone = 'CHILLED';
        else next.storageZone = 'AMBIENT';
      }
      return next;
    });
  };

  const handleResetManualForm = () => {
    setManualDraftForm(createEmptyManualItem());
    setEditingQueueKey(null);
    setManualFormError(null);
    setTimeout(() => manualSkuInputRef.current?.focus(), 0);
  };

  const handleRequestCloseManualModal = () => {
    if (manualQueueItems.length > 0) {
      setShowManualCloseConfirm(true);
      return;
    }
    setIsManualImportModalOpen(false);
    setManualFormError(null);
    setEditingQueueKey(null);
    setShowManualCloseConfirm(false);
  };

  const handleForceCloseManualModal = (clearQueue: boolean) => {
    setIsManualImportModalOpen(false);
    setShowManualCloseConfirm(false);
    setManualFormError(null);
    setEditingQueueKey(null);
    if (clearQueue) {
      setManualQueueItems([]);
      setManualDraftForm(createEmptyManualItem());
      setManualFormShowOptional(false);
    }
  };

  const handleAddOrSaveManualItem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const skuNorm = manualDraftForm.sku.trim().toUpperCase();
    const nameNorm = manualDraftForm.productName.trim();
    if (!skuNorm) {
      setManualFormError({
        message: isEn
          ? 'SKU is required before adding an item to the queue.'
          : 'SKU wajib diisi sebelum menambahkan item ke daftar.',
      });
      manualSkuInputRef.current?.focus();
      return;
    }
    if (!nameNorm) {
      setManualFormError({
        message: isEn ? 'Product Name is required.' : 'Nama Produk wajib diisi.',
      });
      return;
    }
    const isCatalog = manualModalIntent === 'CATALOG_ONLY';
    if (!isCatalog && Number(manualDraftForm.qty) <= 0) {
      setManualFormError({
        message: isEn
          ? 'Qty must be greater than 0 for Opening Balance / Stock Adjustment.'
          : 'Qty harus lebih dari 0 untuk mode Opening Balance / Stock Adjustment.',
      });
      return;
    }
    const imgCheck = validateManualImageUrl(manualDraftForm.imageDataUrl);
    if (!imgCheck.valid) {
      setManualFormError({ message: imgCheck.message || 'Invalid photo URL.' });
      return;
    }
    if (manualDraftForm.enableMultiUom) {
      const bulkLabel = manualDraftForm.bulkUnitLabel.trim();
      const bulkFactor = Number(manualDraftForm.unitsPerBulkPack);
      if (!bulkLabel) {
        setManualFormShowOptional(true);
        setManualFormError({
          message: isEn
            ? 'Bulk Unit Name (e.g. Carton / Crate) is required when Multi-UOM is enabled.'
            : 'Nama Satuan Grosir (mis. Carton / Crate / Dus) wajib diisi jika Multi-UOM aktif.',
        });
        return;
      }
      if (!Number.isFinite(bulkFactor) || bulkFactor <= 1) {
        setManualFormShowOptional(true);
        setManualFormError({
          message: isEn
            ? 'Multi-UOM conversion factor must be greater than 1.'
            : 'Isi per satuan grosir (konversi Multi-UOM) harus lebih dari 1.',
        });
        return;
      }
      if (manualDraftForm.bulkPackPrice.trim() !== '' && Number(manualDraftForm.bulkPackPrice) < 0) {
        setManualFormShowOptional(true);
        setManualFormError({
          message: isEn
            ? 'Bulk pack price cannot be negative.'
            : 'Harga per satuan grosir tidak boleh negatif.',
        });
        return;
      }
    }
    const duplicate = manualQueueItems.find(
      (item) => item.rowKey !== editingQueueKey && item.sku.trim().toUpperCase() === skuNorm
    );
    if (duplicate) {
      setManualFormError({
        message: isEn
          ? `SKU "${skuNorm}" is already in the queue. Edit that row or use another SKU.`
          : `SKU "${skuNorm}" sudah ada di daftar antrian. Edit baris tersebut atau gunakan SKU lain.`,
        duplicateKey: duplicate.rowKey,
      });
      return;
    }

    const sanitizedItem: ManualEntryItem = {
      ...manualDraftForm,
      rowKey: editingQueueKey || `MAN-${Math.random().toString(36).slice(2, 9)}`,
      sku: skuNorm,
      productName: nameNorm,
      unitCost: manualDraftForm.isConsignment ? '0' : manualDraftForm.unitCost,
      qty: isCatalog ? (manualDraftForm.qty || '0') : manualDraftForm.qty,
      rackLocation: manualDraftForm.rackLocation.trim().toUpperCase() || 'RACK-GEN-01',
      imageDataUrl: manualDraftForm.imageDataUrl.trim(),
      bulkUnitLabel: manualDraftForm.enableMultiUom ? manualDraftForm.bulkUnitLabel.trim() : '',
      unitsPerBulkPack: manualDraftForm.enableMultiUom ? manualDraftForm.unitsPerBulkPack.trim() : '',
      bulkPackPrice: manualDraftForm.enableMultiUom ? manualDraftForm.bulkPackPrice.trim() : '',
    };

    if (editingQueueKey) {
      setManualQueueItems((prev) =>
        prev.map((item) => (item.rowKey === editingQueueKey ? sanitizedItem : item))
      );
      onShowToast(
        isEn ? 'Row Updated' : 'Baris Diperbarui',
        isEn ? `${skuNorm} updated in the queue.` : `${skuNorm} berhasil diperbarui di daftar antrian.`
      );
    } else {
      setManualQueueItems((prev) => [...prev, sanitizedItem]);
    }

    setManualDraftForm(createEmptyManualItem());
    setEditingQueueKey(null);
    setManualFormError(null);
    setTimeout(() => manualSkuInputRef.current?.focus(), 0);
  };

  const handleEditQueuedItem = (item: ManualEntryItem) => {
    setManualDraftForm({ ...item });
    setEditingQueueKey(item.rowKey);
    setManualFormError(null);
    if (
      item.barcode ||
      item.lotNumber ||
      item.expiryDate ||
      item.itemClassification !== 'MERCHANDISE' ||
      item.salesChannel !== 'BOTH' ||
      item.enableMultiUom
    ) {
      setManualFormShowOptional(true);
    }
    setTimeout(() => manualSkuInputRef.current?.focus(), 0);
  };

  const handleDuplicateQueuedItem = (item: ManualEntryItem) => {
    setManualDraftForm({
      ...item,
      rowKey: `MAN-${Math.random().toString(36).slice(2, 9)}`,
      sku: '',
      lotNumber: '',
    });
    setEditingQueueKey(null);
    setManualFormError(null);
    setTimeout(() => manualSkuInputRef.current?.focus(), 0);
  };

  const handleDeleteQueuedItem = (rowKey: string) => {
    setManualQueueItems((prev) => prev.filter((item) => item.rowKey !== rowKey));
    if (editingQueueKey === rowKey) {
      setEditingQueueKey(null);
      setManualDraftForm(createEmptyManualItem());
    }
    if (manualFormError?.duplicateKey === rowKey) {
      setManualFormError(null);
    }
  };

  const handleStageManualQueue = async () => {
    if (manualQueueItems.length === 0) {
      setManualFormError({
        message: isEn
          ? 'Add at least 1 item to the queue first.'
          : 'Tambahkan minimal 1 item ke daftar antrian terlebih dahulu.',
      });
      return;
    }
    const isCatalog = manualModalIntent === 'CATALOG_ONLY';
    if (!isCatalog) {
      const invalidQtyRows = manualQueueItems.filter((r) => !(Number(r.qty) > 0));
      if (invalidQtyRows.length > 0) {
        setManualFormError({
          message: isEn
            ? `${invalidQtyRows.length} item(s) have Qty <= 0. Fix highlighted rows before staging.`
            : `Terdapat ${invalidQtyRows.length} item dengan Qty <= 0. Perbaiki baris bertanda merah sebelum staging.`,
          duplicateKey: invalidQtyRows[0].rowKey,
        });
        return;
      }
    }

    const todayStamp = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const payloadRows: Partial<InventoryImportDraftRow>[] = manualQueueItems.map((r, idx) => {
      const qtyNum = isCatalog ? 0 : Number(r.qty);
      const costNum = r.isConsignment ? 0 : Math.round(Number(r.unitCost) || 0);
      const sellNum = Math.round(Number(r.sellingPrice) || 0);
      const seq = String(idx + 1).padStart(2, '0');
      const fallbackExpiry =
        r.category === 'produce' || r.category === 'bakery'
          ? inferSmartExpiryDate('produce')
          : r.category === 'dairy_eggs' || r.category === 'meat_seafood'
          ? inferSmartExpiryDate('dairy_eggs')
          : new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0];

      const cleanImage = r.imageDataUrl.trim();
      const hasMultiUom =
        r.enableMultiUom &&
        r.bulkUnitLabel.trim().length > 0 &&
        Number(r.unitsPerBulkPack) > 1;
      const bulkFactor = hasMultiUom ? Number(r.unitsPerBulkPack) : undefined;
      const bulkPriceRaw = hasMultiUom && r.bulkPackPrice.trim() !== '' ? Math.round(Number(r.bulkPackPrice)) : undefined;

      return {
        sku: r.sku.trim().toUpperCase(),
        productName: r.productName.trim(),
        category: r.category,
        importIntent: manualModalIntent,
        taxCategory: r.taxCategory,
        unit: r.unit || 'pcs',
        isWeighted: r.isWeighted,
        isConsignment: r.isConsignment,
        unitCost: costNum,
        sellingPrice: sellNum,
        physicalStock: Number.isFinite(qtyNum) ? qtyNum : 0,
        rackLocation: r.rackLocation.trim().toUpperCase() || 'RACK-GEN-01',
        barcode: r.barcode.trim() || undefined,
        lotNumber: isCatalog ? r.lotNumber.trim() : r.lotNumber.trim() || `LOT-MAN-${todayStamp}-${seq}`,
        expiryDate: isCatalog ? r.expiryDate.trim() : r.expiryDate.trim() || fallbackExpiry,
        minimumThreshold: Math.max(0, Math.round(Number(r.minimumThreshold) || 10)),
        itemClassification: r.itemClassification,
        salesChannel: r.salesChannel,
        storageZone: r.storageZone,
        serialNumbers: [],
        image: cleanImage || undefined,
        b2cImageUrl: cleanImage && (r.salesChannel === 'B2C' || r.salesChannel === 'BOTH') ? cleanImage : undefined,
        b2bImageUrl: cleanImage && (r.salesChannel === 'B2B' || r.salesChannel === 'BOTH') ? cleanImage : undefined,
        bulkUnitLabel: hasMultiUom ? r.bulkUnitLabel.trim() : undefined,
        unitsPerBulkPack: bulkFactor,
        bulkPackPrice: bulkPriceRaw !== undefined && Number.isFinite(bulkPriceRaw) && bulkPriceRaw >= 0 ? bulkPriceRaw : undefined,
      };
    });

    const createdDraft = await stageRowsAsServerDraft(
      payloadRows,
      `manual_entry_${manualModalIntent.toLowerCase()}.manual`,
      importTargetStoreId,
      manualModalIntent
    );

    if (createdDraft) {
      setIsManualImportModalOpen(false);
      setShowManualCloseConfirm(false);
      setManualQueueItems([]);
      setManualDraftForm(createEmptyManualItem());
      setEditingQueueKey(null);
      setManualFormError(null);
      setManualFormShowOptional(false);
      setTimeout(() => {
        draftReviewTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  };

  const revalidateDraftRowLocal = (
    row: InventoryImportDraftRow,
    targetStoreOverride?: string
  ): InventoryImportDraftRow => {
    const todayStr = new Date().toISOString().split('T')[0];
    const rowIntent: InventoryImportIntent =
      row.importIntent || activeImportDraft?.importIntent || 'OPENING_BALANCE';
    const isCatalog = rowIntent === 'CATALOG_ONLY';
    const isConsign = Boolean(row.isConsignment);
    const errors: string[] = [];
    if (!row.sku.trim()) errors.push('SKU required');
    if (!row.productName.trim()) errors.push('Product Name required');
    if (isCatalog) {
      if (!Number.isFinite(row.physicalStock) || row.physicalStock !== 0) errors.push('Qty must be 0');
      if (!Number.isFinite(row.unitCost) || row.unitCost < 0) errors.push('Cost >= 0');
    } else {
      if (!Number.isFinite(row.physicalStock) || row.physicalStock <= 0) errors.push('Qty > 0');
      if (!isConsign && (!Number.isFinite(row.unitCost) || row.unitCost <= 0)) errors.push('Cost > 0');
      if (isConsign && (!Number.isFinite(row.unitCost) || row.unitCost < 0)) errors.push('Cost >= 0');
      if (!row.rackLocation.trim()) errors.push('Rack required');
      if (!row.lotNumber.trim()) errors.push('Lot required');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.expiryDate)) {
        errors.push('Expiry YYYY-MM-DD');
      } else if (row.expiryDate < todayStr) {
        errors.push('Expired date');
      }
    }
    if (!Number.isFinite(row.sellingPrice) || row.sellingPrice < 0) errors.push('Price >= 0');
    const normalizedSku = row.sku.trim().toUpperCase();
    const effectiveStoreId = targetStoreOverride || importTargetStoreId || activeImportDraft?.storeId;
    const existsInStore = inventoryTiers.some(
      (t) => String(t.sku || '').trim().toUpperCase() === normalizedSku && t.storeId === effectiveStoreId
    );
    const existsInMasterCatalog =
      masterSkuList.includes(normalizedSku) ||
      inventoryTiers.some((t) => String(t.sku || '').trim().toUpperCase() === normalizedSku);
    return {
      ...row,
      status: errors.length > 0 ? 'VALIDATION_ERROR' : existsInStore || existsInMasterCatalog ? 'RESTOCK' : 'NEW_SKU',
      validationError: errors.length > 0 ? errors.join('; ') : undefined,
    };
  };

  const handleDraftRowFieldChange = <K extends keyof InventoryImportDraftRow>(
    rowId: string,
    field: K,
    value: InventoryImportDraftRow[K]
  ) => {
    setDraftEditableRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const updated = { ...row, [field]: value };
        return revalidateDraftRowLocal(updated);
      })
    );
  };

  const handleDraftSnChange = (rowId: string, rawText: string) => {
    setDraftSnTextMap((prev) => ({ ...prev, [rowId]: rawText }));
    const parsedSns = Array.from(
      new Set(
        rawText
          .split(/[;,|\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    handleDraftRowFieldChange(rowId, 'serialNumbers', parsedSns);
  };

  const handleRemoveDraftRow = (rowId: string) => {
    setDraftEditableRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handleSaveDraftEdits = async () => {
    if (!activeImportDraft || activeImportDraft.status !== 'DRAFT' || isSavingDraft || isApplyingDraft) return;
    setIsSavingDraft(true);
    try {
      const res = await apiClient.updateInventoryImportDraft(activeImportDraft.id, {
        storeId: importTargetStoreId,
        rows: draftEditableRows,
      });
      if (res.success && res.draft) {
        syncActiveDraftState(res.draft);
        setImportDraftsList((prev) => prev.map((d) => (d.id === res.draft.id ? res.draft : d)));
        onShowToast('Draft Saved', res.message);
      }
    } catch (err: any) {
      const errMsg = String(err?.message || '');
      if (
        err?.code === 'DRAFT_NOT_EDITABLE' ||
        /already\s+(APPLIED|DISCARDED)/i.test(errMsg)
      ) {
        syncActiveDraftState(null);
        await loadImportDrafts();
        if (onRefreshData) await Promise.resolve(onRefreshData());
      }
      onShowToast('Save Draft Failed', errMsg || 'Could not update draft');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleDiscardImportDraft = async () => {
    if (!activeImportDraft || activeImportDraft.status !== 'DRAFT' || isDiscardingDraft || isApplyingDraft) return;
    setIsDiscardingDraft(true);
    try {
      const res = await apiClient.discardInventoryImportDraft(activeImportDraft.id);
      if (res.success) {
        setImportDraftsList((prev) => prev.map((d) => (d.id === res.draft.id ? res.draft : d)));
        syncActiveDraftState(null);
        setCsvText('');
        setParsedImportRows([]);
        onShowToast('Draft Discarded', res.message);
      }
    } catch (err: any) {
      const errMsg = String(err?.message || '');
      if (/cannot be discarded|not found|already/i.test(errMsg)) {
        syncActiveDraftState(null);
        await loadImportDrafts();
      }
      onShowToast('Discard Failed', errMsg || 'Could not discard draft');
    } finally {
      setIsDiscardingDraft(false);
    }
  };

  const handleApplyImportDraft = async () => {
    if (!activeImportDraft || activeImportDraft.status !== 'DRAFT' || isApplyingDraft) return;
    const errorRows = draftEditableRows.filter((r) => r.status === 'VALIDATION_ERROR');
    if (draftEditableRows.length === 0) {
      onShowToast('Empty Draft', 'Draft must contain at least 1 valid row before applying.');
      return;
    }
    if (errorRows.length > 0) {
      onShowToast('Validation Errors Present', `Resolve or remove ${errorRows.length} invalid row(s) before applying.`);
      return;
    }

    setIsApplyingDraft(true);
    setIsImporting(true);
    try {
      const res = await apiClient.applyInventoryImportDraft(
        activeImportDraft.id,
        draftEditableRows,
        importTargetStoreId,
        activeImportDraft.importIntent ? { importIntent: activeImportDraft.importIntent } : undefined
      );
      if (res.success && res.draft) {
        setImportDraftsList((prev) => [res.draft, ...prev.filter((d) => d.id !== res.draft.id)]);
        syncActiveDraftState(null);
        setCsvText('');
        setParsedImportRows([]);
        onShowToast('Draft Applied to Live Inventory', res.message);
        if (onRefreshData) {
          await Promise.resolve(onRefreshData());
        }
        await loadImportDrafts();
      }
    } catch (err: any) {
      const errMsg = String(err?.message || '');
      if (
        err?.code === 'DRAFT_ALREADY_APPLIED' ||
        err?.code === 'DRAFT_NOT_EDITABLE' ||
        /already\s+(APPLIED|DISCARDED)|cannot be applied again/i.test(errMsg)
      ) {
        syncActiveDraftState(null);
        await loadImportDrafts();
        if (onRefreshData) {
          await Promise.resolve(onRefreshData());
        }
      }
      const diag = buildDiagnosticFromError({
        operation: 'IMPORT',
        source: activeImportDraft.sourceFilename || activeImportDraft.id,
        error: err,
        totalRecords: draftEditableRows.length,
        actorName: activeStaffSession?.userName,
      });
      setBulkImportDiagnosticReport(diag);
      if (!err?.diagnosticReport) {
        apiClient.recordImportExportDiagnostic(diag).catch(() => {});
      }
      setDiagnosticRefreshKey((k) => k + 1);
      onShowToast('Apply Draft Failed', errMsg || 'Failed to apply draft to live inventory');
    } finally {
      setIsApplyingDraft(false);
      setIsImporting(false);
    }
  };

  // Handle Execute Stock Opname Reconcile (supports Partial Cycle Counting partition)
  const handleExecuteOpname = async () => {
    const targetStore = storeOutlets.find((s) => s.storeId === opnameStoreId);
    const storeName = targetStore?.storeName || 'Senopati Flagship';

    const storeTiers = inventoryTiers.filter((t) => t.storeId === opnameStoreId);
    const usePartition =
      isPartialCycleMode ||
      opnameCategoryFilter !== 'ALL' ||
      opnameZoneFilter !== 'ALL' ||
      opnameSearch.trim().length > 0;
    const relevantTiers = usePartition ? filteredOpnameTiers : storeTiers;

    if (relevantTiers.length === 0) {
      onShowToast('No Items', `No inventory items matched for cycle count at ${storeName}`);
      return;
    }

    const payloadItems: StockOpnameItem[] = relevantTiers.map((tier) => {
      const counted = opnameItems[tier.sku] !== undefined ? opnameItems[tier.sku] : tier.physicalStock;
      const variance = Number((counted - tier.physicalStock).toFixed(2));
      const financialVariance = Math.round(variance * tier.unitCost);

      return {
        sku: tier.sku,
        productName: tier.productName,
        category: tier.category,
        storeId: opnameStoreId,
        storeName,
        warehouseZoneId: tier.warehouseZoneId,
        systemStock: tier.physicalStock,
        countedStock: counted,
        varianceQty: variance,
        unitCost: tier.unitCost,
        financialVarianceIDR: financialVariance,
        notes: opnameNotes[tier.sku] || (variance === 0 ? 'Verified' : variance < 0 ? 'Shortage adjustment' : 'Surplus receipt'),
        status: variance === 0 ? 'matched' : variance < 0 ? 'shortage' : 'surplus',
      };
    });

    setIsReconciling(true);
    try {
      const res = await apiClient.reconcileStockOpname({
        storeId: opnameStoreId,
        storeName,
        warehouseZoneId: opnameZoneFilter !== 'ALL' ? opnameZoneFilter : relevantTiers[0]?.warehouseZoneId || 'WH-JKT-SEN-COLD',
        items: payloadItems,
        notes: usePartition
          ? `Partial Cycle Opname (${relevantTiers.length} of ${storeTiers.length} warehouse SKUs) for ${storeName}`
          : `Periodic physical stocktake cycle count for ${storeName}`,
      });

      if (res.success) {
        const isPendingReview = res.session?.status === 'PENDING_APPROVAL';
        onShowToast(
          isPendingReview ? inv.opnameSubmittedToastTitle : inv.opnameReconciledToastTitle,
          res.message
        );
        setOpnameSessions((prev) => [res.session, ...prev]);
        setOpnameItems({});
        setOpnameNotes({});
        setOpnameCameraNonce((n) => n + 1);
        if (onRefreshData) {
          await Promise.resolve(onRefreshData());
        }
      }
    } catch (err: any) {
      onShowToast('Stock Opname Error', err.message || 'Failed to reconcile stock opname');
    } finally {
      setIsReconciling(false);
    }
  };

  // Handle Inter-Store Stock Transfer (Request for WAREHOUSE, Direct Execution for Owner/Manager)
  const handleExecuteTransfer = async () => {
    const effectiveSourceStore =
      isWarehouseStaff || isBranchScoped ? lockedBranchId : transferSourceStore;

    if (effectiveSourceStore === transferDestStore) {
      onShowToast('Invalid Transfer', 'Source and destination outlet must be different.');
      return;
    }

    if (transferQty <= 0) {
      onShowToast('Invalid Quantity', 'Transfer quantity must be greater than 0.');
      return;
    }

    setIsTransferring(true);
    try {
      const hasReturnable = transferAssetType !== 'NONE' && transferAssetQty > 0;
      const res = await apiClient.transferStock({
        sku: transferSku,
        sourceStoreId: effectiveSourceStore,
        destinationStoreId: transferDestStore,
        quantity: transferQty,
        notes: transferNotes,
        ...(hasReturnable
          ? {
              returnableAsset: {
                assetType: transferAssetType,
                assetIds: transferAssetIds.trim() || undefined,
                quantity: transferAssetQty,
              },
            }
          : {}),
      });

      if (res.success) {
        const isPending = res.record?.status === 'PENDING_APPROVAL';
        onShowToast(
          isPending ? tt.requestSubmittedTitle : tt.approvalSuccessTitle,
          res.message
        );
        setTransferRecords((prev) => [res.record, ...prev]);
        setTransferAssetIds('');
        setIsTransferDrawerOpen(false);
        if (onRefreshData) onRefreshData();
      }
    } catch (err: any) {
      onShowToast('Transfer Error', err.message || 'Failed to execute stock transfer');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleApproveTransfer = async (transferId: string) => {
    setProcessingTransferId(transferId);
    try {
      const res = await apiClient.approveStockTransfer(transferId);
      if (res.success) {
        onShowToast(tt.approvalSuccessTitle, res.message);
        setTransferRecords((prev) =>
          prev.map((rec) => (rec.id === transferId ? res.record : rec))
        );
        onRefreshData?.();
      }
    } catch (err: any) {
      onShowToast('Approval Failed', err?.message || 'Failed to approve transfer');
    } finally {
      setProcessingTransferId(null);
    }
  };

  const handleRejectTransfer = async (transferId: string) => {
    setProcessingTransferId(transferId);
    try {
      const res = await apiClient.rejectStockTransfer(transferId);
      if (res.success) {
        onShowToast(tt.rejectSuccessTitle, res.message);
        setTransferRecords((prev) =>
          prev.map((rec) => (rec.id === transferId ? res.record : rec))
        );
        onRefreshData?.();
      }
    } catch (err: any) {
      onShowToast('Rejection Failed', err?.message || 'Failed to reject transfer');
    } finally {
      setProcessingTransferId(null);
    }
  };

  const opnameStoreTiers = inventoryTiers.filter((t) => t.storeId === opnameStoreId);
  const opnameAvailableZones = Array.from(new Set(opnameStoreTiers.map((t) => t.warehouseZoneId).filter(Boolean)));

  // Filtered stock opname rows
  const filteredOpnameTiers = opnameStoreTiers
    .filter((t) => (opnameZoneFilter === 'ALL' ? true : t.warehouseZoneId === opnameZoneFilter))
    .filter((t) => (opnameCategoryFilter === 'ALL' ? true : t.category === opnameCategoryFilter))
    .filter((t) =>
      opnameSearch ? t.productName.toLowerCase().includes(opnameSearch.toLowerCase()) || t.sku.toLowerCase().includes(opnameSearch.toLowerCase()) : true
    );

  // Unique SKUs for transfer selection (avoids multi-store tier SKU duplicate key warning)
  const uniqueTransferSkuTiers = React.useMemo(() => {
    const seen = new Set<string>();
    return inventoryTiers.filter((t) => {
      if (seen.has(t.sku)) return false;
      seen.add(t.sku);
      return true;
    });
  }, [inventoryTiers]);

  // Calculate live opname variance stats (Dynamic Surplus / Deficit Breakdown)
  const opnameStats = React.useMemo(() => {
    let totalSys = 0;
    let totalCounted = 0;
    let netVarianceQty = 0;
    let netFinancialIDR = 0;
    let shortageCount = 0;
    let surplusCount = 0;
    let matchedCount = 0;
    let totalSurplusQty = 0;
    let totalSurplusIDR = 0;
    let totalDeficitQty = 0;
    let totalDeficitIDR = 0;

    filteredOpnameTiers.forEach((tier) => {
      const sys = tier.physicalStock;
      const counted = opnameItems[tier.sku] !== undefined ? opnameItems[tier.sku] : sys;
      const diff = counted - sys;
      const costDiff = Math.round(diff * tier.unitCost);
      totalSys += sys;
      totalCounted += counted;
      netVarianceQty += diff;
      netFinancialIDR += costDiff;

      if (diff === 0) {
        matchedCount++;
      } else if (diff < 0) {
        shortageCount++;
        totalDeficitQty += Math.abs(diff);
        totalDeficitIDR += Math.abs(costDiff);
      } else {
        surplusCount++;
        totalSurplusQty += diff;
        totalSurplusIDR += costDiff;
      }
    });

    return {
      totalSys,
      totalCounted,
      netVarianceQty,
      netFinancialIDR,
      shortageCount,
      surplusCount,
      matchedCount,
      totalSurplusQty,
      totalSurplusIDR,
      totalDeficitQty,
      totalDeficitIDR,
    };
  }, [filteredOpnameTiers, opnameItems]);

  // Card styling tokens
  const cardClass = `rounded-xl border transition-all ${
    isLight
      ? 'bg-white border-slate-200 shadow-xs hover:border-slate-300 text-slate-900'
      : 'bg-[#0B1714] border-[#1A312A]/80 shadow-xs hover:border-slate-700/80 text-slate-100'
  }`;

  const subCardClass = `rounded-xl border p-3.5 transition-all ${
    isLight
      ? 'bg-slate-50/80 border-slate-200 text-slate-900'
      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
  }`;

  const inputClass = `w-full h-9 px-3 py-1.5 text-[12.5px] rounded-lg font-normal transition-all ${
    isLight
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600'
      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
  } focus:outline-hidden`;

  const labelClass = `block text-[12px] font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'} dark:text-slate-200`;

  // Group-scoped compact single-row underline switcher definitions
  const groupMeta: {
    title: string;
    icon: React.FC<{ className?: string }>;
    tabs: Array<{
      id: string;
      label: string;
      badge?: number;
      active: boolean;
      onClick: () => void;
    }>;
  } = (() => {
    if (resolvedGroup === 'company_branches_tax') {
      return {
        title: isEn ? 'Company, Branches & Tax' : 'Profil, Cabang & Pajak',
        icon: Building2,
        tabs: [
          ...(canViewBranchMonitor
            ? [
                {
                  id: 'branch_monitor',
                  label: isEn ? 'Branches & Profile' : 'Cabang & Profil',
                  active: activeSubTab === 'branch_monitor',
                  onClick: () => {
                    setActiveSubTab('branch_monitor');
                    loadBranchMonitorData();
                  },
                },
              ]
            : []),
          {
            id: 'tax',
            label: isEn ? 'Tax & NPWP' : 'Pajak & NPWP',
            active: activeSubTab === 'enterprise' && enterpriseQuickFilter === 'TAX',
            onClick: () => {
              setEnterpriseQuickFilter('TAX');
              setActiveSubTab('enterprise');
            },
          },
        ],
      };
    }
    if (resolvedGroup === 'inventory_erp_rules') {
      return {
        title: isEn ? 'Inventory & ERP Rules' : 'Inventaris & Aturan ERP',
        icon: Scale,
        tabs: [
          {
            id: 'valuation',
            label: isEn ? 'Valuation' : 'Valuasi',
            active: activeSubTab === 'valuation',
            onClick: () => {
              setEnterpriseQuickFilter('VALUATION');
              setActiveSubTab('valuation');
            },
          },
          {
            id: 'warehouse',
            label: isEn ? 'Warehouse' : 'Gudang',
            active: activeSubTab === 'warehouse',
            onClick: () => {
              setEnterpriseQuickFilter('WAREHOUSE');
              setActiveSubTab('warehouse');
            },
          },
          {
            id: 'analytics',
            label: isEn ? 'Cost Centers' : 'Pusat Biaya',
            active: activeSubTab === 'enterprise' && enterpriseQuickFilter === 'ANALYTICS',
            onClick: () => {
              setEnterpriseQuickFilter('ANALYTICS');
              setActiveSubTab('enterprise');
            },
          },
          {
            id: 'erp_rules',
            label: isEn ? 'ERP Rules' : 'Aturan ERP',
            active: activeSubTab === 'enterprise' && enterpriseQuickFilter === 'ERP_CONFIG',
            onClick: () => {
              setEnterpriseQuickFilter('ERP_CONFIG');
              setActiveSubTab('enterprise');
            },
          },
        ],
      };
    }
    if (resolvedGroup === 'finance_approvals') {
      return {
        title: isEn ? 'Finance & Approval Controls' : 'Keuangan & Persetujuan',
        icon: ShieldCheck,
        tabs: [
          {
            id: 'coa',
            label: isEn ? 'COA Mapping' : 'Pemetaan COA',
            active: activeSubTab === 'coa',
            onClick: () => setActiveSubTab('coa'),
          },
          {
            id: 'matching',
            label: isEn ? '3-Way Matching' : '3-Way Matching',
            active: activeSubTab === 'matching',
            onClick: () => {
              setEnterpriseQuickFilter('MATCHING');
              setActiveSubTab('matching');
            },
          },
          {
            id: 'approval_matrix',
            label: isEn ? 'Approval Matrix' : 'Matriks Persetujuan',
            active: activeSubTab === 'approval_matrix',
            onClick: () => setActiveSubTab('approval_matrix'),
          },
          {
            id: 'quotations',
            label: isEn ? 'Quotations' : 'Penawaran',
            active: activeSubTab === 'enterprise' && enterpriseQuickFilter === 'QUOTATIONS',
            onClick: () => {
              setEnterpriseQuickFilter('QUOTATIONS');
              setActiveSubTab('enterprise');
            },
          },
        ],
      };
    }
    if (resolvedGroup === 'pos_promo_loyalty') {
      return {
        title: isEn ? 'POS, Promo & Loyalty' : 'POS, Promo & Loyalitas',
        icon: CreditCard,
        tabs: [
          {
            id: 'pos',
            label: isEn ? 'POS & Checkout' : 'POS & Checkout',
            active: activeSubTab === 'pos',
            onClick: () => setActiveSubTab('pos'),
          },
          {
            id: 'promotions',
            label: isEn ? 'Promotions & Loyalty' : 'Promo & Loyalitas',
            badge: promotions.length,
            active: activeSubTab === 'promotions',
            onClick: () => setActiveSubTab('promotions'),
          },
        ],
      };
    }
    return {
      title: isEn ? 'Email (SMTP) & WhatsApp' : 'Email (SMTP) & WhatsApp',
      icon: Mail,
      tabs: [],
    };
  })();

  const GroupHeaderIcon = groupMeta.icon;
  const activeEnterprisePolicyFilter: 'VALUATION' | 'WAREHOUSE' | 'MATCHING' | null =
    activeSubTab === 'valuation'
      ? 'VALUATION'
      : activeSubTab === 'warehouse'
      ? 'WAREHOUSE'
      : activeSubTab === 'matching'
      ? 'MATCHING'
      : null;
  const showEnterpriseSection = activeSubTab === 'enterprise' || activeEnterprisePolicyFilter !== null;
  const effectiveEnterpriseFilter = activeEnterprisePolicyFilter ?? enterpriseQuickFilter;

  const userManagementSection = (
    <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
      {userViewMode === 'list' ? (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1A312A]/80">
            <div className="min-w-0 flex-1">
              <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                <Users className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                <span>{ms.usrTitle} ({systemUsersList.length} {ms.usrAccountsUnit})</span>
              </h3>
              <p className={`text-xs mt-0.5 break-words ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {ms.usrSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-500/20">
                {ms.usrQuotaActive} {userQuota ? userQuota.activeUsers : systemUsersList.filter((u) => u.isActive).length} /{' '}
                {userQuota ? userQuota.maxAllowedUsers : erpConfigDraft.maxAllowedUsers ?? 25} {ms.usrQuotaSuffix}
              </span>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={openCreateSystemUserForm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{ms.usrBtnAdd}</span>
                </button>
              )}
            </div>
          </div>

          {/* Search, Role Filter & Status Filter */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder={ms.usrSearchPlaceholder}
                className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border ${inputClass}`}
              />
            </div>
            <select
              value={userDivisionFilter}
              onChange={(e) => setUserDivisionFilter(e.target.value)}
              className={`lg:w-64 px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputClass}`}
            >
              <option value="ALL">{ms.usrAllDivisionsPrefix} ({SELECTABLE_DIVISION_ROLE_CODES.length} {ms.usrRoleUnit})</option>
              {DIVISION_ROLE_GROUPS.map((grp) => (
                <optgroup key={grp.groupId} label={rm.roleGroups[grp.groupId] || grp.label}>
                  {grp.roles.map((code) => (
                    <option key={code} value={code}>
                      {rm.presets[code]?.divisionLabel || DIVISION_ROLE_PRESETS[code].divisionLabel} ({code})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              className={`lg:w-44 px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputClass}`}
            >
              <option value="ALL">{ms.usrAllStatuses}</option>
              <option value="ACTIVE">{ms.usrActiveOnly}</option>
              <option value="INACTIVE">{ms.usrInactiveOnly}</option>
            </select>
          </div>

          {/* Unified 15-User List Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
            <table className="w-full text-left text-xs min-w-[960px]">
              <thead>
                <tr
                  className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                    isLight ? 'bg-slate-50 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                  }`}
                >
                  <th className="py-3 px-3.5">{ms.usrColFullName}</th>
                  <th className="py-3 px-3">{ms.usrColUsername}</th>
                  <th className="py-3 px-3">{ms.usrColEmail}</th>
                  <th className="py-3 px-3">{ms.usrColRole}</th>
                  <th className="py-3 px-3">{ms.usrColOutlet}</th>
                  <th className="py-3 px-3">{ms.usrColStatus}</th>
                  <th className="py-3 px-3.5 text-right">{ms.usrColActions}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {(() => {
                  const filteredUsers = systemUsersList.filter((u) => {
                    if (userDivisionFilter !== 'ALL' && u.roleCode !== userDivisionFilter) return false;
                    if (userStatusFilter === 'ACTIVE' && !u.isActive) return false;
                    if (userStatusFilter === 'INACTIVE' && u.isActive) return false;
                    const q = userSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      u.fullName.toLowerCase().includes(q) ||
                      (u.username || '').toLowerCase().includes(q) ||
                      u.email.toLowerCase().includes(q) ||
                      u.id.toLowerCase().includes(q) ||
                      u.divisionLabel.toLowerCase().includes(q) ||
                      (rm.presets[u.roleCode]?.divisionLabel || '').toLowerCase().includes(q) ||
                      u.roleCode.toLowerCase().includes(q) ||
                      (u.branchName || '').toLowerCase().includes(q)
                    );
                  });
                  if (filteredUsers.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          {systemUsersList.length === 0
                            ? ms.usrEmptyNone
                            : ms.usrEmptyNoMatch}
                        </td>
                      </tr>
                    );
                  }
                  return filteredUsers.map((u) => {
                    const activeModulesCount = MODULE_PERMISSION_META.filter(
                      (m) => u.modulePermissions?.[m.key]?.view
                    ).length;

                    return (
                      <tr
                        key={u.id}
                        onClick={() => isSuperAdmin && openEditSystemUserForm(u)}
                        className={`${
                          isSuperAdmin ? 'cursor-pointer' : ''
                        } ${isLight ? 'hover:bg-slate-50/90' : 'hover:bg-[#0B1714]/60'}`}
                      >
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{u.fullName}</div>
                          <div className="font-mono text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span>{u.id}</span>
                            {u.supervisorPin && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                PIN: {u.supervisorPin}
                              </span>
                            )}
                            <span className="text-[#0F4C3A] dark:text-emerald-400">
                              • {activeModulesCount}/{MODULE_PERMISSION_META.length} {ms.usrModulesUnit}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                          @{u.username || u.email.split('@')[0]}
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {u.email}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${
                              isOwnerRoleCode(u.roleCode)
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                : u.roleCode.includes('WAREHOUSE') || u.roleCode === 'QC_INSPECTOR'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                : u.roleCode.includes('PURCHASING')
                                ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25'
                                : u.roleCode.includes('POS') || u.roleCode === 'STORE_MANAGER'
                                ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25'
                            }`}
                          >
                            {rm.presets[u.roleCode]?.divisionLabel || u.divisionLabel}
                          </span>
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">{u.roleCode}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-xs text-slate-700 dark:text-slate-300">
                            {u.branchName || u.branchId}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {u.viewCost === false || u.hideFinancialCost ? ms.usrCostHidden : ms.usrCostVisible}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              u.isActive
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                            {u.isActive ? ms.usrStatusActive : ms.usrStatusInactive}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!isSuperAdmin}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditSystemUserForm(u);
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                              isSuperAdmin
                                ? 'bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer shadow-2xs'
                                : 'opacity-50 cursor-not-allowed bg-slate-200 dark:bg-[#0F1F1B] text-slate-400'
                            }`}
                            title={isSuperAdmin ? ms.usrTipManage : ms.usrTipOwnerOnly}
                          >
                            <Sliders className="w-3 h-3" />
                            <span>{ms.usrBtnManage}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        /* Master-Detail View: Structured ERP User Access Control Form */
        <form onSubmit={handleSaveSystemUser} className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1A312A]/80">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setUserViewMode('list');
                  setEditingSystemUser(null);
                  setUserFormError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-[#06100D] border-slate-700 text-slate-200 hover:bg-[#132822]'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{ms.usrBtnBackToList}</span>
              </button>
              <div className="min-w-0">
                <h3 className={`text-sm font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {editingSystemUser
                    ? `${ms.usrFormEditPrefix} — ${editingSystemUser.fullName}`
                    : ms.usrFormAddTitle}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {editingSystemUser
                    ? `${editingSystemUser.id} • @${editingSystemUser.username || editingSystemUser.email.split('@')[0]}`
                    : `${ms.usrFormSlotsPrefix} ${userQuota ? userQuota.remainingSlots : Math.max(0, (erpConfigDraft.maxAllowedUsers ?? 25) - systemUsersList.filter((u) => u.isActive).length)} ${ms.usrFormSlotsSuffix}`}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingSystemUser || !isSuperAdmin}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingSystemUser ? ms.usrBtnSaving : ms.usrBtnSave}</span>
            </button>
          </div>

          {userFormError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{userFormError}</span>
            </div>
          )}

          {/* Section A: Identitas & Kredensial Login */}
          <div className={`${subCardClass} space-y-4`}>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-[#1A312A]/80">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{ms.usrSecATitle}</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {ms.usrSecADesc}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className={labelClass}>{ms.usrFieldFullName}</label>
                <input
                  type="text"
                  required
                  value={userFormFullName}
                  onChange={(e) => setUserFormFullName(e.target.value)}
                  placeholder={ms.usrFieldFullNamePlaceholder}
                  className={`w-full ${inputClass} border`}
                />
              </div>

              <div>
                <label className={labelClass}>{ms.usrFieldUsername}</label>
                <input
                  type="text"
                  required
                  value={userFormUsername}
                  onChange={(e) => setUserFormUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                  placeholder="e.g. kasir.pos"
                  className={`w-full font-mono ${inputClass} border`}
                />
              </div>

              <div>
                <label className={labelClass}>{ms.usrFieldEmail}</label>
                <input
                  type="email"
                  required
                  value={userFormEmail}
                  onChange={(e) => setUserFormEmail(e.target.value)}
                  placeholder="nama@grocematrix.id"
                  className={`w-full font-mono ${inputClass} border`}
                />
              </div>

              <div>
                <label className={labelClass}>
                  {editingSystemUser ? ms.usrFieldResetPassword : ms.usrFieldInitPassword}
                </label>
                <div className="relative">
                  <input
                    type={showUserFormPassword ? 'text' : 'password'}
                    required={!editingSystemUser}
                    minLength={editingSystemUser && !userFormPassword ? undefined : 6}
                    value={userFormPassword}
                    onChange={(e) => setUserFormPassword(e.target.value)}
                    placeholder={editingSystemUser ? ms.usrPasswordKeepPlaceholder : ms.usrPasswordMinPlaceholder}
                    className={`w-full pr-9 font-mono ${inputClass} border`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowUserFormPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showUserFormPassword ? ms.usrHidePasswordAria : ms.usrShowPasswordAria}
                  >
                    {showUserFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={labelClass}>{ms.usrFieldSupervisorPin}</label>
                <input
                  type="text"
                  value={userFormSupervisorPin}
                  onChange={(e) => setUserFormSupervisorPin(e.target.value)}
                  placeholder={ms.usrFieldSupervisorPinPlaceholder}
                  maxLength={8}
                  className={`w-full font-mono ${inputClass} border`}
                />
              </div>

              <div>
                <label className={labelClass}>{ms.usrFieldBranch}</label>
                <select
                  value={userFormBranchId}
                  onChange={(e) => setUserFormBranchId(e.target.value)}
                  className={`w-full cursor-pointer ${inputClass} border`}
                >
                  <option value="ALL">{ms.usrAllOutletsConsolidated}</option>
                  {storeOutlets.map((st) => (
                    <option key={st.storeId} value={st.storeId}>
                      {st.storeName} ({st.city})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={userFormIsActive}
                  onChange={(e) => setUserFormIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-[#0F4C3A]"
                />
                <span>{ms.usrCheckActiveLogin}</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!userFormViewCost}
                  onChange={(e) => setUserFormViewCost(!e.target.checked)}
                  className="w-4 h-4 rounded text-[#0F4C3A]"
                />
                <span>{ms.usrCheckHideCost}</span>
              </label>
            </div>
          </div>

          {/* Section B: Pengaturan Hak Akses Per Divisi */}
          <div className={`${subCardClass} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-[#1A312A]/80">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{ms.usrSecBTitle} ({MODULE_PERMISSION_META.length} {ms.usrSecBModuleUnit})</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {ms.usrSecBDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetPermissionsToPreset}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                    : 'bg-[#06100D] hover:bg-[#132822] border-slate-700 text-slate-200'
                }`}
              >
                {ms.usrBtnResetPreset}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
              <div>
                <label className={labelClass}>{ms.usrFieldDivisionRole}</label>
                <select
                  value={userFormRoleCode}
                  onChange={(e) => handleSelectUserRolePreset(e.target.value as DivisionRoleCode)}
                  className={`w-full cursor-pointer ${inputClass} border`}
                >
                  {DIVISION_ROLE_GROUPS.map((grp) => (
                    <optgroup key={grp.groupId} label={rm.roleGroups[grp.groupId] || grp.label}>
                      {grp.roles.map((code) => (
                        <option key={code} value={code}>
                          {rm.presets[code]?.divisionLabel || DIVISION_ROLE_PRESETS[code].divisionLabel} ({code})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="p-3 rounded-xl border border-slate-200/80 dark:border-[#1A312A]/80 bg-white/60 dark:bg-[#0F1F1B]/60 text-xs">
                <span className="font-bold block text-slate-800 dark:text-slate-200">
                  {rm.presets[userFormRoleCode]?.divisionLabel || DIVISION_ROLE_PRESETS[userFormRoleCode]?.divisionLabel} ({userFormRoleCode})
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {rm.presets[userFormRoleCode]?.description || DIVISION_ROLE_PRESETS[userFormRoleCode]?.description}
                </span>
              </div>
            </div>

            {/* Granular 19-Module Matrix */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead>
                  <tr
                    className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                      isLight ? 'bg-slate-50 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                    }`}
                  >
                    <th className="py-3 px-3.5">{ms.usrColMatrixModule} ({MODULE_PERMISSION_META.length} {ms.usrSecBModuleUnit})</th>
                    <th className="py-3 px-3 text-center">{ms.usrColView}</th>
                    <th className="py-3 px-3 text-center">{ms.usrColCreate}</th>
                    <th className="py-3 px-3 text-center">{ms.usrColEdit}</th>
                    <th className="py-3 px-3 text-center">{ms.usrColApprove}</th>
                    <th className="py-3 px-3 text-center">{ms.usrColExport}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                  {MODULE_PERMISSION_META.map((mod) => {
                    const p = userFormPermissions[mod.key] || {
                      view: false,
                      create: false,
                      edit: false,
                      approve: false,
                      export: false,
                    };
                    const localizedMod = rm.modules[mod.key];
                    const modLabel = localizedMod?.label || mod.label;
                    const modCategory = rm.categories[mod.category] || mod.category;
                    const modHint = localizedMod?.masterDataHint || mod.masterDataHint;
                    const modDesc = localizedMod?.description || mod.description;
                    return (
                      <React.Fragment key={mod.key}>
                        <tr className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}>
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-slate-100">{modLabel}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#0F1F1B] text-slate-500 dark:text-slate-400 font-semibold">
                                {modCategory}
                              </span>
                              {modHint && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50 font-semibold">
                                  {rm.masterDataPrefix} {modHint}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">{modDesc}</div>
                          </td>
                          {(['view', 'create', 'edit', 'approve', 'export'] as ModulePermissionAction[]).map((act) => (
                            <td key={act} className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={p[act] === true}
                                onChange={() => handleToggleUserFormPermissionCell(mod.key, act)}
                                className="w-4 h-4 rounded text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer"
                                aria-label={`${modLabel} ${act}`}
                              />
                            </td>
                          ))}
                        </tr>
                        {mod.key === 'accounting' && (
                          <tr className={isLight ? 'bg-emerald-50/40' : 'bg-emerald-950/15'}>
                            <td colSpan={6} className="py-2 px-4">
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                                <span className="font-bold text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  {rm.granularFinanceSubFlags}
                                </span>
                                {ACCOUNTING_SUB_FLAGS.map((sf) => (
                                  <label
                                    key={sf.key}
                                    title={rm.subFlags[sf.key]?.description || sf.description}
                                    className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 dark:text-slate-300"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={p[sf.key] === true}
                                      onChange={() => handleToggleUserFormAccountingSubFlag(sf.key)}
                                      className="w-3.5 h-3.5 rounded text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer"
                                    />
                                    <span className="font-semibold">{rm.subFlags[sf.key]?.label || sf.label}</span>
                                  </label>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Form Footer Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#1A312A] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {ms.usrFormAuditNotice}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setUserViewMode('list');
                  setEditingSystemUser(null);
                  setUserFormError(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'bg-[#06100D] border-slate-700 text-slate-300 hover:bg-[#132822]'
                }`}
              >
                {ms.usrBtnCancel}
              </button>
              <button
                type="submit"
                disabled={isSavingSystemUser || !isSuperAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingSystemUser ? ms.usrBtnSaving : ms.usrBtnSave}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );

  const posDeviceQrisCard = (
    <div className={`${cardClass} p-5 sm:p-6 space-y-5`} data-testid="pos-device-qris-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-[#1A312A]/80">
        <div>
          <h2 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
            <Printer className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            {ms.posDevTitle}
          </h2>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
            {ms.posDevDesc}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            data-testid="pos-device-branch-select"
            disabled={isBranchScoped}
            value={selectedDeviceBranchId}
            onChange={(e) => setSelectedDeviceBranchId(e.target.value)}
            className={`${inputClass} min-w-[210px] disabled:opacity-60`}
          >
            {(storeOutlets.length > 0
              ? storeOutlets.map((o) => ({ id: o.storeId, name: o.storeName }))
              : posDevices.map((d) => ({ id: d.branchId, name: d.storeName }))
            ).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.id})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadPosRegisterDevices()}
            disabled={isLoadingPosDevices}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              isLight
                ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPosDevices ? 'animate-spin' : ''}`} />
            <span>{ms.posDevBtnRefresh}</span>
          </button>
        </div>
      </div>

      {posDeviceError && (
        <div
          role="alert"
          className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-950/40 border-rose-800/50 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{posDeviceError}</span>
        </div>
      )}

      <form onSubmit={handleSavePosDevice} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className={subCardClass}>
            <div className="flex items-center gap-2 mb-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
              <Sliders className="w-4 h-4" />
              <span>{ms.posDevRegisterCardTitle}</span>
            </div>
            <div className="space-y-3">
              <div>
                <label className={labelClass}>{ms.posDevRegisterIdLabel}</label>
                <input
                  type="text"
                  data-testid="pos-device-register-id"
                  disabled={!canModifyPosDevice}
                  value={posDeviceDraft.registerId}
                  onChange={(e) => setPosDeviceDraft({ ...posDeviceDraft, registerId: e.target.value.toUpperCase() })}
                  placeholder="e.g. REG-01"
                  className={`w-full font-mono uppercase ${inputClass} disabled:opacity-60`}
                />
              </div>
              <div>
                <label className={labelClass}>{ms.posDevLabelLane}</label>
                <input
                  type="text"
                  disabled={!canModifyPosDevice}
                  value={posDeviceDraft.deviceLabel}
                  onChange={(e) => setPosDeviceDraft({ ...posDeviceDraft, deviceLabel: e.target.value })}
                  placeholder={ms.posDevLanePlaceholder}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                />
              </div>
            </div>
          </div>

          <div className={subCardClass}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400 font-bold text-xs">
                <QrCode className="w-4 h-4" />
                <span>{ms.posDevQrisCardTitle}</span>
              </div>
              {!isOwnerRole && (
                <span
                  data-testid="pos-qris-owner-only-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50"
                >
                  <Lock className="w-2.5 h-2.5" />
                  {ms.posDevOwnerOnlyBadge}
                </span>
              )}
            </div>
            <div className="space-y-3">
              <div>
                <label className={labelClass}>{ms.posDevQrisNmidLabel}</label>
                <input
                  type="text"
                  data-testid="pos-device-qris-nmid"
                  disabled={!canModifyPosQris}
                  title={!canModifyPosQris ? ms.posDevQrisOwnerTip : undefined}
                  value={posDeviceDraft.qrisNmid}
                  onChange={(e) => setPosDeviceDraft({ ...posDeviceDraft, qrisNmid: e.target.value })}
                  placeholder="e.g. ID1020039281744"
                  className={`w-full font-mono ${inputClass} disabled:opacity-60 disabled:cursor-not-allowed`}
                />
              </div>
              <div>
                <label className={labelClass}>{ms.posDevQrisMerchantLabel}</label>
                <input
                  type="text"
                  data-testid="pos-device-qris-merchant"
                  disabled={!canModifyPosQris}
                  title={!canModifyPosQris ? ms.posDevQrisOwnerTip : undefined}
                  value={posDeviceDraft.qrisMerchantName}
                  onChange={(e) => setPosDeviceDraft({ ...posDeviceDraft, qrisMerchantName: e.target.value })}
                  placeholder={ms.posDevQrisMerchantPlaceholder}
                  className={`w-full ${inputClass} disabled:opacity-60 disabled:cursor-not-allowed`}
                />
              </div>
            </div>
          </div>

          <div className={subCardClass}>
            <div className="flex items-center gap-2 mb-2 text-amber-700 dark:text-amber-400 font-bold text-xs">
              <Printer className="w-4 h-4" />
              <span>{ms.posDevPrinterCardTitle}</span>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>{ms.posDevThermalLabel}</label>
                  <select
                    data-testid="pos-device-printer-width"
                    disabled={!canModifyPosDevice}
                    value={posDeviceDraft.printerPaperWidth}
                    onChange={(e) =>
                      setPosDeviceDraft({
                        ...posDeviceDraft,
                        printerPaperWidth: e.target.value === '58mm' ? '58mm' : '80mm',
                      })
                    }
                    className={`w-full ${inputClass} disabled:opacity-60`}
                  >
                    <option value="58mm">{ms.posDevPaper58}</option>
                    <option value="80mm">{ms.posDevPaper80}</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{ms.posDevScannerLabel}</label>
                  <select
                    data-testid="pos-device-scanner-mode"
                    disabled={!canModifyPosDevice}
                    value={posDeviceDraft.scannerMode}
                    onChange={(e) =>
                      setPosDeviceDraft({
                        ...posDeviceDraft,
                        scannerMode: e.target.value as 'USB_HID' | 'CAMERA' | 'BOTH',
                      })
                    }
                    className={`w-full ${inputClass} disabled:opacity-60`}
                  >
                    <option value="USB_HID">USB HID</option>
                    <option value="CAMERA">{ms.posDevScanCamera}</option>
                    <option value="BOTH">{ms.posDevScanBoth}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>{ms.posDevMaxFloatLabel}</label>
                <CurrencyIdrInput
                  min={100000}
                  max={50000000}
                  disabled={!canModifyPosDevice}
                  value={posDeviceDraft.maxOpeningFloatIDR}
                  onChange={(val) => setPosDeviceDraft({ ...posDeviceDraft, maxOpeningFloatIDR: val })}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-[#1A312A]/80 flex-wrap">
          <p className={`text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
            {ms.posDevFooterActiveAt} <span className="font-mono font-semibold">{selectedDeviceBranchId}</span> · {ms.posDevFooterPrinter}{' '}
            <span className="font-mono font-semibold">{posDeviceDraft.printerPaperWidth}</span> · {ms.posDevFooterScanner}{' '}
            <span className="font-mono font-semibold">{posDeviceDraft.scannerMode}</span>
          </p>
          <button
            type="submit"
            data-testid="pos-device-save-btn"
            disabled={isSavingPosDevice || !canModifyPosDevice}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            {isSavingPosDevice ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>
              {canModifyPosDevice ? ms.posDevBtnSave : ms.posDevBtnReadOnly}
            </span>
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <div className={standaloneMode === 'transfer' ? 'space-y-3' : 'space-y-3.5'}>
      {!standaloneMode && (
        <div className="gm-theme-card rounded-xl border shadow-2xs overflow-hidden">
          {/* Slim single-row settings header (~46px tall) */}
          <div className="px-4 py-2.5 flex items-center justify-between gap-3 min-h-[46px]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="gm-icon-badge w-7 h-7 rounded-lg flex items-center justify-center shrink-0">
                <GroupHeaderIcon className="w-3.5 h-3.5" />
              </span>
              <h1 className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.01em] text-[var(--theme-text-primary)] truncate">
                {groupMeta.title}
              </h1>
            </div>
            <span className="gm-theme-subcard hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 gm-icon-accent shrink-0" />
              <span>Strict Warehouse Isolation Active</span>
            </span>
          </div>

          {/* Compact single-row underline tab switcher (only when group has 2–4 panels) */}
          {groupMeta.tabs.length > 1 && (
            <div
              role="tablist"
              className="gm-theme-subcard px-4 flex items-center gap-5 border-t border-[var(--theme-border)] overflow-x-auto no-scrollbar flex-nowrap"
            >
              {groupMeta.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={tab.active}
                  onClick={tab.onClick}
                  className={`relative py-2 text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 -mb-[1px] ${
                    tab.active
                      ? 'gm-theme-tab-active font-semibold'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)] font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                        tab.active
                          ? 'gm-theme-pill'
                          : 'bg-[var(--theme-surface)] text-[var(--theme-text-muted)]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div key={`${activeSubTab}-${effectiveEnterpriseFilter}`} className="gm-tab-enter space-y-3.5">
      {/* ========================================================================= */}
      {/* 0. ENTERPRISE CONFIGURATION PANELS (SCOPED BY SIDEBAR GROUP) */}
      {/* ========================================================================= */}
      {showEnterpriseSection && (
        <div className="space-y-3.5 animate-fadeIn">
          {isReadOnlyPolicyRole && (
            <div className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2 text-xs ${
              isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/30 border-amber-800/40 text-amber-200'
            }`}>
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                <strong>Read-Only Governance Mode (Admin):</strong> You can inspect Enterprise &amp; POS policy configurations, while system-wide policy updates require COO or Super Admin clearance.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* SECTION 1: VALUATION & LANDED COST */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'VALUATION') && (
              <div className={`${cardClass} p-4 space-y-3 ${activeEnterprisePolicyFilter === 'VALUATION' ? 'lg:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                      <Scale className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Product Valuation &amp; Landed Costs
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Absorb freight, customs &amp; handling into stock assets
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={isReadOnlyPolicyRole}
                      checked={enterpriseSettings.landedCosts.enabled}
                      onChange={(e) =>
                        handleUpdateEnterpriseSettings({
                          landedCosts: { ...enterpriseSettings.landedCosts, enabled: e.target.checked },
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-gray-200 dark:bg-[#0F1F1B] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-xs peer-checked:bg-[#0F4C3A] dark:peer-checked:bg-emerald-600 peer-disabled:opacity-50"></div>
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Default Allocation Method</label>
                      <select
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.landedCosts.defaultAllocationMethod}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            landedCosts: {
                              ...enterpriseSettings.landedCosts,
                              defaultAllocationMethod: e.target.value as any,
                            },
                          })
                        }
                        className={`${inputClass} disabled:opacity-60`}
                      >
                        <option value="BY_QUANTITY" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">By Quantity (Per piece)</option>
                        <option value="BY_VALUE" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">By Value (Invoice proportion)</option>
                        <option value="EQUAL" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">Equal Line Split</option>
                        <option value="BY_WEIGHT" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">By Weight (Kilograms)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Accounting Journal</label>
                      <select
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.landedCosts.defaultJournal}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            landedCosts: {
                              ...enterpriseSettings.landedCosts,
                              defaultJournal: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} disabled:opacity-60`}
                      >
                        <option value="MISC_OPERATIONS" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">Operations &amp; Landed Costs</option>
                        <option value="GENERAL_JOURNAL" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">General Standard Journal</option>
                        <option value="PURCHASE_JOURNAL" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">Vendor Procurement Journal</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-gray-50/70 dark:bg-[#06100D] border border-gray-200 dark:border-[#1A312A]/80 text-xs space-y-2">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-500 dark:text-slate-400">Inbound Freight Account:</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-slate-100">
                        [{enterpriseSettings.landedCosts.freightExpenseAccountCode}] {enterpriseSettings.landedCosts.freightExpenseAccountName}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-gray-500 dark:text-slate-400">Clearing / Accrual Account:</span>
                      <span className="font-mono font-bold text-gray-900 dark:text-slate-100">
                        [{enterpriseSettings.landedCosts.clearingAccountCode}] {enterpriseSettings.landedCosts.clearingAccountName}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {landedCosts.length} historical entries applied
                    </span>
                    <button
                      onClick={() => setActiveSubTab('valuation')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <span>Open Full Valuation Panel</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: WAREHOUSE MULTI-STEP LOGISTICS */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'WAREHOUSE') && (
              <div className={`${cardClass} p-4 space-y-3 ${activeEnterprisePolicyFilter === 'WAREHOUSE' ? 'lg:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400">
                      <Warehouse className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Warehouse Advanced Routing &amp; Bins
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Multi-step staging, catch-weight pack, and shelf bins
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={isReadOnlyPolicyRole}
                      checked={enterpriseSettings.warehouseRouting.multiStepRoutingEnabled}
                      onChange={(e) =>
                        handleUpdateEnterpriseSettings({
                          warehouseRouting: {
                            ...enterpriseSettings.warehouseRouting,
                            multiStepRoutingEnabled: e.target.checked,
                          },
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-gray-200 dark:bg-[#0F1F1B] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-xs peer-checked:bg-[#0F4C3A] dark:peer-checked:bg-emerald-600 peer-disabled:opacity-50"></div>
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Default Fulfillment Route</label>
                      <select
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.warehouseRouting.defaultRouteSteps}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            warehouseRouting: {
                              ...enterpriseSettings.warehouseRouting,
                              defaultRouteSteps: e.target.value as any,
                            },
                          })
                        }
                        className={`${inputClass} disabled:opacity-60`}
                      >
                        <option value="THREE_STEP" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">3-Step (Intake &rarr; QC &rarr; Chilled Putaway)</option>
                        <option value="TWO_STEP" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">2-Step (Pallet Scan &rarr; Shelf Putaway)</option>
                        <option value="DIRECT" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">1-Step Direct Dock-to-Shelf</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end">
                      <div className="flex items-center justify-between p-2.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50/50 dark:bg-[#06100D]">
                        <span className="text-xs font-semibold text-gray-700 dark:text-slate-400">Auto Putaway Bins</span>
                        <input
                          type="checkbox"
                          disabled={isReadOnlyPolicyRole}
                          checked={enterpriseSettings.warehouseRouting.autoAssignPutawayBin}
                          onChange={(e) =>
                            handleUpdateEnterpriseSettings({
                              warehouseRouting: {
                                ...enterpriseSettings.warehouseRouting,
                                autoAssignPutawayBin: e.target.checked,
                              },
                            })
                          }
                          className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    {enterpriseSettings.warehouseRouting.zones.map((z) => (
                      <div key={z.zoneId} className="p-2.5 rounded-xl bg-gray-50/70 dark:bg-[#06100D] border border-gray-200 dark:border-[#1A312A]/80">
                        <span className="text-[10px] text-gray-500 dark:text-slate-400 block font-mono">{z.routeType}</span>
                        <span className="font-bold text-xs text-gray-900 dark:text-slate-100 block mt-0.5 truncate">{z.zoneName.split(' ')[0]}</span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">{z.activeBinsCount} Bins Active</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {warehouseBins.length} Storage Bins Mapped
                    </span>
                    <button
                      onClick={() => setActiveSubTab('warehouse')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                    >
                      <span>Open Storage Bins &amp; Routes</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: COST CENTERS & ANALYTIC ACCOUNTING */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'ANALYTICS') && (
              <div className={`${cardClass} p-4 space-y-3 ${effectiveEnterpriseFilter === 'ANALYTICS' ? 'lg:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
                      <BarChart3 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Cost Centers &amp; Analytic Accounting
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Departmental budget consumption and margin warning guards
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={isReadOnlyPolicyRole}
                      checked={enterpriseSettings.analyticAccounting.enabled}
                      onChange={(e) =>
                        handleUpdateEnterpriseSettings({
                          analyticAccounting: {
                            ...enterpriseSettings.analyticAccounting,
                            enabled: e.target.checked,
                          },
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-gray-200 dark:bg-[#0F1F1B] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-xs peer-checked:bg-[#0F4C3A] dark:peer-checked:bg-emerald-600 peer-disabled:opacity-50"></div>
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <label className={labelClass}>Default Department</label>
                      <select
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.analyticAccounting.defaultDepartment}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            analyticAccounting: {
                              ...enterpriseSettings.analyticAccounting,
                              defaultDepartment: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} disabled:opacity-60`}
                      >
                        {enterpriseSettings.analyticAccounting.departments.map((dept) => (
                          <option key={dept.id} value={dept.id} className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">
                            {dept.code} - {dept.name} ({dept.manager})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="w-36">
                      <label className={labelClass}>Margin Warning (%)</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="5"
                          max="50"
                          disabled={isReadOnlyPolicyRole}
                          value={enterpriseSettings.analyticAccounting.marginWarningThresholdPercent}
                          onChange={(e) =>
                            handleUpdateEnterpriseSettings({
                              analyticAccounting: {
                                ...enterpriseSettings.analyticAccounting,
                                marginWarningThresholdPercent: Number(e.target.value) || 25,
                              },
                            })
                          }
                          className={`font-mono font-bold ${inputClass} disabled:opacity-60`}
                        />
                        <span className="text-xs font-bold text-gray-500 dark:text-slate-400">%</span>
                      </div>
                    </div>
                  </div>

                  {/* Department Budgets List */}
                  <div className="space-y-2 border border-gray-200 dark:border-[#1A312A]/80 rounded-xl p-3 bg-gray-50/50 dark:bg-[#06100D] text-xs">
                    {enterpriseSettings.analyticAccounting.departments.map((dept) => {
                      const utilPct = dept.annualBudgetIDR > 0 ? Math.round((dept.actualCostIDR / dept.annualBudgetIDR) * 100) : 0;
                      return (
                        <div key={dept.id} className="space-y-1 pb-1.5 border-b border-gray-100 dark:border-[#1A312A]/80 last:border-b-0 last:pb-0">
                          <div className="flex justify-between items-center">
                            <span className="font-semibold text-gray-900 dark:text-slate-100">{dept.name}</span>
                            <span className="font-mono text-[11px] text-gray-500 dark:text-slate-400">
                              {formatIDR(dept.actualCostIDR)} / {formatIDR(dept.annualBudgetIDR)} ({utilPct}%)
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-[#0F1F1B] h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                utilPct > 85 ? 'bg-rose-500' : 'bg-purple-600 dark:bg-purple-500'
                              }`}
                              style={{ width: `${Math.min(100, utilPct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(onNavigateToAnalytic || onNavigateToMargin) && (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-[#1A312A]/80">
                      {onNavigateToAnalytic && (
                        <button
                          type="button"
                          onClick={onNavigateToAnalytic}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-400 hover:underline cursor-pointer"
                        >
                          <span>Manage Analytic Budgets</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onNavigateToMargin && (
                        <button
                          type="button"
                          onClick={onNavigateToMargin}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer ml-auto"
                        >
                          <span>Live Margin Analysis</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 4: QUOTATIONS & SALES POLICIES */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'QUOTATIONS') && (
              <div className={`${cardClass} p-4 space-y-3 ${effectiveEnterpriseFilter === 'QUOTATIONS' ? 'lg:col-span-2' : ''}`}>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Quotations &amp; Sales Policies
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Mandatory perishable packaging and payment terms
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      disabled={isReadOnlyPolicyRole}
                      checked={enterpriseSettings.quotationsAndSales.mandatoryProductsEnabled}
                      onChange={(e) =>
                        handleUpdateEnterpriseSettings({
                          quotationsAndSales: {
                            ...enterpriseSettings.quotationsAndSales,
                            mandatoryProductsEnabled: e.target.checked,
                          },
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-gray-200 dark:bg-[#0F1F1B] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-xs peer-checked:bg-[#0F4C3A] dark:peer-checked:bg-emerald-600 peer-disabled:opacity-50"></div>
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Payment Confirmation Threshold</label>
                      <select
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.quotationsAndSales.paymentConfirmationThreshold}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            quotationsAndSales: {
                              ...enterpriseSettings.quotationsAndSales,
                              paymentConfirmationThreshold: e.target.value as any,
                            },
                          })
                        }
                        className={`${inputClass} disabled:opacity-60`}
                      >
                        <option value="DEPOSIT_50" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">50% Deposit Required</option>
                        <option value="FULL_100" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">100% Full Payment Upfront</option>
                        <option value="PAY_ON_DELIVERY" className="bg-white dark:bg-[#06100D] text-gray-900 dark:text-slate-100">Pay on Delivery (COD / Net 7)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Quote Validity (Days)</label>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        disabled={isReadOnlyPolicyRole}
                        value={enterpriseSettings.quotationsAndSales.defaultValidityDays}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            quotationsAndSales: {
                              ...enterpriseSettings.quotationsAndSales,
                              defaultValidityDays: Number(e.target.value) || 14,
                            },
                          })
                        }
                        className={`font-mono font-bold ${inputClass} disabled:opacity-60`}
                      />
                    </div>
                  </div>

                  {/* Mandatory Packaging Rules */}
                  <div className="space-y-2 p-3.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50/50 dark:bg-[#06100D] text-xs">
                    <span className="font-semibold text-gray-900 dark:text-slate-100 block text-[11px]">
                      Mandatory HACCP Packaging Add-Ons:
                    </span>
                    {enterpriseSettings.quotationsAndSales.mandatoryRules.map((rule) => (
                      <div key={rule.id} className="flex justify-between items-start gap-2 pt-1 border-t border-gray-100 dark:border-[#1A312A]/80">
                        <div>
                          <span className="font-bold text-gray-900 dark:text-slate-100">{rule.mandatoryProductName}</span>
                          <span className="text-[10px] text-gray-500 dark:text-slate-400 block">{rule.reason}</span>
                        </div>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0">
                          +{formatIDR(rule.mandatoryPriceIDR)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 text-xs pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isReadOnlyPolicyRole}
                        checked={enterpriseSettings.quotationsAndSales.onlineSignaturesRequired}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            quotationsAndSales: {
                              ...enterpriseSettings.quotationsAndSales,
                              onlineSignaturesRequired: e.target.checked,
                            },
                          })
                        }
                        className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                      />
                      <span className="text-gray-700 dark:text-slate-400">Digital Signatures</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isReadOnlyPolicyRole}
                        checked={enterpriseSettings.quotationsAndSales.autoGeneratePdfQuote}
                        onChange={(e) =>
                          handleUpdateEnterpriseSettings({
                            quotationsAndSales: {
                              ...enterpriseSettings.quotationsAndSales,
                              autoGeneratePdfQuote: e.target.checked,
                            },
                          })
                        }
                        className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                      />
                      <span className="text-gray-700 dark:text-slate-400">Auto PDF Generation</span>
                    </label>
                  </div>

                  {onNavigateToQuotations && (
                    <div className="flex items-center justify-end pt-2 border-t border-gray-100 dark:border-[#1A312A]/80">
                      <button
                        type="button"
                        onClick={onNavigateToQuotations}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <span>Open Quotations &amp; Pro Forma Engine</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 5: 3-WAY MATCHING CONTROLS */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'MATCHING') && (
              <div className={`${cardClass} p-4 space-y-3 lg:col-span-2`}>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl gm-theme-pill border">
                      <ShieldCheck className="w-5 h-5 gm-icon-accent" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Procurement 3-Way Matching AP Controls
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Cross-validation of Purchase Orders, Dock Goods Receipts, and Invoices
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold gm-theme-pill border font-mono">
                    {enterpriseSettings.threeWayMatching.enforcementMode}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="text-gray-500 dark:text-slate-400">Quantity Discrepancy Buffer:</span>
                    <div className="font-mono font-bold text-base text-gray-900 dark:text-slate-100">
                      &plusmn;{enterpriseSettings.threeWayMatching.quantityTolerancePercent}%
                    </div>
                    <span className="text-[10px] text-gray-500 dark:text-slate-400">Moisture transpiration &amp; scales</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-500 dark:text-slate-400">Price Variance Discrepancy:</span>
                    <div className="font-mono font-bold text-base text-gray-900 dark:text-slate-100">
                      &plusmn;{enterpriseSettings.threeWayMatching.priceTolerancePercent}%
                    </div>
                    <span className="text-[10px] text-gray-500 dark:text-slate-400">Unit rate deviation limit</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-gray-500 dark:text-slate-400">Payment Freezes:</span>
                    <div className="font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 mt-0.5">
                      <Lock className="w-4 h-4" />
                      <span>{enterpriseSettings.threeWayMatching.blockPaymentOnMismatch ? 'Automatic Block Active' : 'Unblocked'}</span>
                    </div>
                    <span className="text-[10px] text-gray-500 dark:text-slate-400">Treasury wire lock on variance</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-[#1A312A]/80">
                  <span className="text-xs text-gray-500 dark:text-slate-400">
                    {vendorBills.length} AP Bills evaluated
                  </span>
                  <button
                    onClick={() => setActiveSubTab('matching')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold gm-theme-link hover:underline cursor-pointer"
                  >
                    <span>Launch Live 3-Way Matching Simulator</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* SECTION 6: INDONESIAN TAXATION, PPN 11%/12% & NPWP/NIK VALIDATOR */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'TAX') && (
              <div className="lg:col-span-2">
                <IndonesianTaxRulesPanel
                  theme={theme}
                  canEdit={isSuperAdmin}
                  enableB2BFeatures={
                    erpConfigDraft.enableB2BFeatures === true ||
                    erpConfigDraft.enableB2BAndStorefrontPortal === true
                  }
                  onShowToast={onShowToast}
                />
              </div>
            )}

            {/* SECTION 7: RETAIL & WHOLESALE ERP PARAMETERS (TAX, TREASURY, COLD-CHAIN, LOYALTY & PERIOD LOCK) */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'ERP_CONFIG') && (
              <div className={`${cardClass} p-4 space-y-4 lg:col-span-2`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                      <Sliders className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">
                        Retail &amp; Wholesale ERP Policy Parameters
                      </h3>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Dynamic Coretax rates, POS Safe Drop &amp; MDR fees, Ojol markups, Halal/shrinkage tolerances, Loyalty ratios &amp; Accounting Period Lock
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isReadOnlyPolicyRole || isSavingErpConfig}
                    onClick={handleSaveErpConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingErpConfig ? 'Saving Parameters...' : 'Save ERP Parameters'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Group 1: Indonesian Tax & Coretax */}
                  <div className={`${subCardClass} space-y-3.5 p-5`}>
                    <div className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
                      1. Indonesian Tax &amp; Coretax
                    </div>
                    <div className="grid grid-cols-3 gap-3.5">
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>Active PPN (%)</span>
                          <span
                            title="Standard Indonesian VAT/PPN rate applied to BKP Standard SKUs across POS & B2B Invoices"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="25"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.activeVatRatePct}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, activeVatRatePct: Number(e.target.value) || 0 }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>PPh 22 (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="15"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.pph22RatePct}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, pph22RatePct: Number(e.target.value) || 0 }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>PPh 23 (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="15"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.pph23RatePct}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, pph23RatePct: Number(e.target.value) || 0 }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className={labelClass}>Company NPWP (16-Digit)</label>
                        <input
                          type="text"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.companyNpwp}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, companyNpwp: e.target.value }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>e-Faktur Signer</label>
                        <input
                          type="text"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.efakturSignerName}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, efakturSignerName: e.target.value }))}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Group 2: POS Treasury, MDR & Quick-Commerce */}
                  <div className={`${subCardClass} space-y-3.5 p-5`}>
                    <div className="text-[13px] font-semibold text-amber-700 dark:text-amber-400">
                      2. POS Treasury, MDR &amp; Quick-Commerce
                    </div>
                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>Safe Drop Threshold (IDR)</span>
                          <span
                            title="Triggers mandatory Brankas Safe Drop cash transfer alert when POS cash drawer exceeds this limit"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.safeDropThresholdIDR}
                          onChange={(val) => setErpConfigDraft((p) => ({ ...p, safeDropThresholdIDR: Math.max(0, val) }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Paid-Out Max No PIN (IDR)</label>
                        <CurrencyIdrInput
                          min={0}
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.pettyCashMaxWithoutPinIDR}
                          onChange={(val) => setErpConfigDraft((p) => ({ ...p, pettyCashMaxWithoutPinIDR: Math.max(0, val) }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelClass}>QRIS MDR (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.qrisMdrPct}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, qrisMdrPct: Math.max(0, Number(e.target.value) || 0) }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>EDC Card MDR (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.edcCardMdrPct}
                          onChange={(e) => setErpConfigDraft((p) => ({ ...p, edcCardMdrPct: Math.max(0, Number(e.target.value) || 0) }))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5">
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>Dynamic Margin Floor Min (%) Above WAC</span>
                          <span
                            title="Blocks manual POS or B2B price discounts that fall below Weighted Average Cost plus this margin floor"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="50"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.minMarginFloorPct ?? 2.0}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              minMarginFloorPct: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <label className={labelClass}>GrabMart Mkp/Comm %</label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.grabMart.markupPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  grabMart: { ...p.ojolChannelRates.grabMart, markupPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="GrabMart Markup %"
                          />
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.grabMart.commissionPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  grabMart: { ...p.ojolChannelRates.grabMart, commissionPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="GrabMart Commission %"
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>GoMart Mkp/Comm %</label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.goMart.markupPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  goMart: { ...p.ojolChannelRates.goMart, markupPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="GoMart Markup %"
                          />
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.goMart.commissionPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  goMart: { ...p.ojolChannelRates.goMart, commissionPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="GoMart Commission %"
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>ShopeeFood Mkp/Comm %</label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.shopeeFood.markupPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  shopeeFood: { ...p.ojolChannelRates.shopeeFood, markupPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="ShopeeFood Markup %"
                          />
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="50"
                            disabled={isReadOnlyPolicyRole}
                            value={erpConfigDraft.ojolChannelRates.shopeeFood.commissionPct}
                            onChange={(e) =>
                              setErpConfigDraft((p) => ({
                                ...p,
                                ojolChannelRates: {
                                  ...p.ojolChannelRates,
                                  shopeeFood: { ...p.ojolChannelRates.shopeeFood, commissionPct: Number(e.target.value) || 0 },
                                },
                              }))
                            }
                            className={`${inputClass} border font-mono px-2`}
                            title="ShopeeFood Commission %"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Group 3: Warehouse, Cold-Chain & Halal Compliance */}
                  <div className={`${subCardClass} space-y-3.5 p-5`}>
                    <div className="text-[13px] font-semibold text-cyan-700 dark:text-cyan-400">
                      3. Warehouse, Cold-Chain &amp; Halal Compliance
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>Susut Timbang Cap (%)</span>
                          <span
                            title="Maximum natural moisture shrinkage allowed on fresh produce stocktake without triggering supervisor approval"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          max="15"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.naturalMoistureShrinkageTolerancePct}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              naturalMoistureShrinkageTolerancePct: Math.max(0.1, Number(e.target.value) || 2.5),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>BPJPH Alert (Days)</label>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="365"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.halalCertExpiryWarningDays}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              halalCertExpiryWarningDays: Math.max(1, Number(e.target.value) || 30),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>3-Way Tolerance (%)</span>
                          <span
                            title="Allowed PO vs GR vs Vendor Bill price/qty variance tolerance before automatic payment lock"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.threeWayMatchTolerancePct}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              threeWayMatchTolerancePct: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Group 4: CRM Loyalty & Accounting Period Lock */}
                  <div className={`${subCardClass} space-y-3.5 p-5`}>
                    <div className="text-[13px] font-semibold text-indigo-700 dark:text-indigo-400">
                      4. CRM Loyalty &amp; Accounting Period Lock
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelClass}>Spend / 1 Pt (IDR)</label>
                        <input
                          type="number"
                          step="1000"
                          min="1000"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.loyaltySpendPerPointIDR}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              loyaltySpendPerPointIDR: Math.max(100, Number(e.target.value) || 10000),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Redeem / Pt (IDR)</label>
                        <input
                          type="number"
                          step="10"
                          min="1"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.loyaltyPointRedeemValueIDR}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              loyaltyPointRedeemValueIDR: Math.max(1, Number(e.target.value) || 100),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={`${labelClass} flex items-center gap-1.5`}>
                          <span>Period Lock Before</span>
                          <span
                            title="Blocks backdated journal postings or reversals prior to this closed accounting period cutoff"
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                          >
                            ?
                          </span>
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.accountingLockBeforeDate || ''}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              accountingLockBeforeDate: e.target.value,
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className={labelClass}>GOLD Tier Threshold (IDR)</label>
                        <CurrencyIdrInput
                          min={0}
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.goldTierThresholdIDR}
                          onChange={(val) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              goldTierThresholdIDR: Math.max(0, val),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>PLATINUM Tier Threshold (IDR)</label>
                        <CurrencyIdrInput
                          min={0}
                          disabled={isReadOnlyPolicyRole}
                          value={erpConfigDraft.platinumTierThresholdIDR}
                          onChange={(val) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              platinumTierThresholdIDR: Math.max(0, val),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Max Allowed Outlets (Quota)</label>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="500"
                          disabled={!isSuperAdmin}
                          title={!isSuperAdmin ? 'Hanya Super Admin yang dapat mengubah kuota outlet' : 'Batas maksimal outlet aktif'}
                          value={erpConfigDraft.maxAllowedOutlets ?? 10}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              maxAllowedOutlets: Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 1))),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Max Allowed Users (Quota)</label>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="500"
                          disabled={!isSuperAdmin}
                          title={!isSuperAdmin ? 'Hanya Super Admin yang dapat mengubah kuota user aktif' : 'Batas maksimal user aktif ERP'}
                          value={erpConfigDraft.maxAllowedUsers ?? 25}
                          onChange={(e) =>
                            setErpConfigDraft((p) => ({
                              ...p,
                              maxAllowedUsers: Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 1))),
                            }))
                          }
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Indonesia-Only Localization Lock */}
                <div className={`${subCardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-gray-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Indonesia-Only Localization Lock (Nasional)</span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">
                      Seluruh konfigurasi mata uang, zona waktu, dan kepatuhan pajak dikunci khusus untuk Indonesia. Pengaturan Europe, Australia &amp; America dinonaktifkan di UI.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono font-bold shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-500/25">
                      IDR (Rp)
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300">
                      WIB · WITA · WIT
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300">
                      PPN · PPh · Coretax
                    </span>
                  </div>
                </div>

                {/* Global B2B & Portal Feature Visibility Control */}
                <div className={`${subCardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-gray-900 dark:text-slate-100">
                      Global B2B Visibility &amp; Portal Control
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">
                      Saat nonaktif (default), seluruh modul B2B (CRM B2B Pipeline, Quotations &amp; Pro Forma, B2B AR &amp; Giro, Katalog B2B, dan Storefront Portal) disembunyikan otomatis.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-gray-800 dark:text-slate-200 cursor-pointer shrink-0 select-none">
                    <input
                      type="checkbox"
                      disabled={isReadOnlyPolicyRole}
                      checked={
                        erpConfigDraft.enableB2BFeatures === true ||
                        erpConfigDraft.enableB2BAndStorefrontPortal === true
                      }
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setErpConfigDraft((p) => ({
                          ...p,
                          enableB2BFeatures: checked,
                          enableB2BAndStorefrontPortal: checked,
                        }));
                      }}
                      className="w-4 h-4 text-[#0F4C3A] rounded border-gray-300 dark:border-[#1A312A] disabled:opacity-50"
                    />
                    <span>Enable B2B Module &amp; Portal (CRM B2B, Corporate Quotations &amp; Storefront)</span>
                  </label>
                </div>
              </div>
            )}

            {/* Off-Site Backup, Restore & Store Mode Initialization (Super Admin) */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'ERP_CONFIG') && (
              <div className={`${cardClass} p-4 lg:col-span-2`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-slate-100 text-slate-700 dark:bg-[#0F1F1B]/80 dark:text-slate-200">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        System Snapshot Backup, Restore &amp; Store Lifecycle
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Export full ERP state snapshots (.JSON), restore validated backups, or initialize a clean production store.
                      </p>
                    </div>
                  </div>
                  {!isSuperAdmin && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 dark:bg-[#0F1F1B] dark:text-slate-300">
                      <Lock className="w-3.5 h-3.5" /> Super Admin Only
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  {/* Off-Site Backup & Restore Card */}
                  <div className={`${subCardClass} space-y-3`}>
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                      Off-Site Snapshot Backup &amp; Restore
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Download a timestamped snapshot of all ledgers, batches, COA, and ERP settings, or restore a previously exported `.json` backup with schema validation.
                    </p>
                    <input
                      ref={restoreFileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setIsRestoringSnapshot(true);
                        setSnapshotDiagnosticReport(null);
                        try {
                          const rawText = await file.text();
                          const { parsed, report } = analyzeSnapshotRestorePayload(
                            rawText,
                            file.name,
                            activeStaffSession?.userName
                          );
                          if (!parsed || report.errorCount > 0) {
                            setSnapshotDiagnosticReport(report);
                            apiClient.recordImportExportDiagnostic(report).catch(() => {});
                            setDiagnosticRefreshKey((k) => k + 1);
                            throw new Error(report.issues[0]?.rootCause || 'Selected file failed snapshot schema validation.');
                          }
                          const res = await apiClient.restoreSystemSnapshot(parsed);
                          if (report.warningCount > 0) {
                            setSnapshotDiagnosticReport(report);
                            apiClient.recordImportExportDiagnostic(report).catch(() => {});
                            setDiagnosticRefreshKey((k) => k + 1);
                          }
                          onShowToast('Snapshot Restored', res.message);
                          onRefreshData?.();
                        } catch (err: any) {
                          const diag = buildDiagnosticFromError({
                            operation: 'IMPORT',
                            source: file.name,
                            error: err,
                            actorName: activeStaffSession?.userName,
                          });
                          setSnapshotDiagnosticReport((prev) => prev || diag);
                          if (!err?.diagnosticReport) {
                            apiClient.recordImportExportDiagnostic(diag).catch(() => {});
                          }
                          setDiagnosticRefreshKey((k) => k + 1);
                          onShowToast('Restore Failed', err?.message || 'Failed to validate or restore snapshot.');
                        } finally {
                          setIsRestoringSnapshot(false);
                        }
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!isSuperAdmin || isDownloadingBackup}
                        onClick={async () => {
                          setIsDownloadingBackup(true);
                          setSnapshotDiagnosticReport(null);
                          try {
                            const { blob, filename } = await apiClient.downloadSystemBackup();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = filename;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                            onShowToast('Backup Downloaded', `Saved ${filename} cleanly.`);
                          } catch (err: any) {
                            const diag = buildDiagnosticFromError({
                              operation: 'EXPORT',
                              source: 'system_backup.json',
                              error: err,
                              actorName: activeStaffSession?.userName,
                            });
                            setSnapshotDiagnosticReport(diag);
                            if (!err?.diagnosticReport) {
                              apiClient.recordImportExportDiagnostic(diag).catch(() => {});
                            }
                            setDiagnosticRefreshKey((k) => k + 1);
                            onShowToast('Backup Failed', err?.message || 'Failed to download backup snapshot.');
                          } finally {
                            setIsDownloadingBackup(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b3a2c] text-white disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isDownloadingBackup ? 'Exporting...' : 'Download Backup (.JSON)'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isSuperAdmin || isRestoringSnapshot}
                        onClick={() => restoreFileInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#132822] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-all"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isRestoringSnapshot ? 'Validating & Restoring...' : 'Restore Snapshot (.JSON)'}</span>
                      </button>
                    </div>
                    {snapshotDiagnosticReport && (snapshotDiagnosticReport.errorCount > 0 || snapshotDiagnosticReport.warningCount > 0) && (
                      <div className="mt-2 p-3 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/25 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2 font-bold text-rose-700 dark:text-rose-300">
                          <span>
                            Diagnostic Report ({snapshotDiagnosticReport.errorCount} error / {snapshotDiagnosticReport.warningCount} warning)
                          </span>
                          <button
                            type="button"
                            onClick={() => setSnapshotDiagnosticReport(null)}
                            className="text-[10px] underline cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                        {snapshotDiagnosticReport.issues.slice(0, 4).map((iss, idx) => (
                          <div key={idx} className="space-y-0.5 text-slate-700 dark:text-slate-200">
                            <div>
                              <span className="font-mono font-bold text-rose-700 dark:text-rose-300">[{iss.errorType}]</span>{' '}
                              <span className="font-semibold">{iss.reference}:</span> {iss.rootCause}
                            </div>
                            <div className="text-emerald-800 dark:text-emerald-300">
                              Fix: {iss.remediationHint}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Store Lifecycle: Initialize Clean Production Store & Reset Demo Data */}
                  <div className={`${subCardClass} space-y-3`}>
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                      Store Lifecycle Initialization
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Start a live store with zeroed balances (preserving Indonesian COA, Coretax/PPN settings &amp; RBAC roles) or restore the fresh demo seed baseline.
                    </p>
                    {confirmSystemAction ? (
                      <div className="p-2.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {confirmSystemAction === 'init_production'
                            ? 'Confirm wiping demo transactions & zeroing COA balances for live production?'
                            : 'Confirm resetting all records back to the demo seed baseline?'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmSystemAction(null)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isInitializingProduction || isResettingDemo}
                            onClick={async () => {
                              const action = confirmSystemAction;
                              setConfirmSystemAction(null);
                              if (action === 'init_production') {
                                setIsInitializingProduction(true);
                                try {
                                  const res = await apiClient.initProductionStore();
                                  setDiagnosticRefreshKey((k) => k + 1);
                                  apiClient.getTrialGovernance().then((g) => g?.governance && onTrialGovernanceUpdated?.(g.governance)).catch(() => {});
                                  onShowToast('Clean Production Store Ready', res.message);
                                  onRefreshData?.();
                                } catch (err: any) {
                                  onShowToast('Initialization Failed', err?.message || 'Failed to initialize production store.');
                                } finally {
                                  setIsInitializingProduction(false);
                                }
                              } else {
                                setIsResettingDemo(true);
                                try {
                                  const res = await apiClient.resetDemoData();
                                  setDiagnosticRefreshKey((k) => k + 1);
                                  apiClient.getTrialGovernance().then((g) => g?.governance && onTrialGovernanceUpdated?.(g.governance)).catch(() => {});
                                  onShowToast('Demo Data Restored', res.message);
                                  onRefreshData?.();
                                } catch (err: any) {
                                  onShowToast('Reset Failed', err?.message || 'Failed to reset demo data.');
                                } finally {
                                  setIsResettingDemo(false);
                                }
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!isSuperAdmin || isInitializingProduction}
                          onClick={() => setConfirmSystemAction('init_production')}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-all"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{isInitializingProduction ? 'Initializing...' : 'Initialize Clean Production Store'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={!isSuperAdmin || isResettingDemo}
                          onClick={() => setConfirmSystemAction('reset_demo')}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#132822] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-all"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isResettingDemo ? 'animate-spin' : ''}`} />
                          <span>{isResettingDemo ? 'Resetting...' : 'Reset Demo Data'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 8 (ADDITIVE): TRIAL / DEMO GOVERNANCE, GRANULAR SUB-ROLE RESTRICTIONS & IMPORT/EXPORT DIAGNOSTICS */}
            {(effectiveEnterpriseFilter === 'ALL' || effectiveEnterpriseFilter === 'TRIAL_GOV') && (
              <TrialGovernancePanel
                isLight={isLight}
                isSuperAdmin={isSuperAdmin}
                cardClass={cardClass}
                subCardClass={subCardClass}
                inputClass={inputClass}
                labelClass={labelClass}
                onShowToast={onShowToast}
                onGovernanceUpdated={onTrialGovernanceUpdated}
                externalDiagnosticRefreshKey={diagnosticRefreshKey}
              />
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 0B. MULTI-BRANCH MONITOR (CABANG, OMZET & BARANG DATANG) + OPERATOR ASSIGNMENTS */}
      {/* ========================================================================= */}
      {activeSubTab === 'branch_monitor' && (canViewBranchMonitor || isMasterCompanies) && (
        <div className="space-y-4 animate-fadeIn">
          {/* Header & Refresh Bar */}
          {!isMasterCompanies && (
          <div className={`${cardClass} p-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1A312A]/80">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#0F4C3A] text-white">
                    {ms.bmBadge}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {branchMonitorData?.totals.openBranches ?? storeOutlets.length} / {branchMonitorData?.totals.totalBranches ?? storeOutlets.length} {ms.bmHubsOpen}
                  </span>
                </div>
                <h2 className={`text-base sm:text-lg font-bold mt-1 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {ms.bmTitle}
                </h2>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {erpConfigDraft.enableB2BFeatures === true
                    ? ms.bmDescB2b
                    : ms.bmDescRetail}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
                  {ms.bmQuotaActive} {branchMonitorData?.quota?.activeOutlets ?? storeOutlets.filter((s) => s.isActive !== false).length} / {branchMonitorData?.quota?.maxAllowedOutlets ?? erpConfigDraft.maxAllowedOutlets ?? 10} {ms.bmQuotaSuffix}
                </span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={
                      (branchMonitorData?.quota?.activeOutlets ?? storeOutlets.filter((s) => s.isActive !== false).length) >=
                      (branchMonitorData?.quota?.maxAllowedOutlets ?? erpConfigDraft.maxAllowedOutlets ?? 10)
                    }
                    onClick={openCreateOutletModal}
                    title={
                      (branchMonitorData?.quota?.activeOutlets ?? storeOutlets.filter((s) => s.isActive !== false).length) >=
                      (branchMonitorData?.quota?.maxAllowedOutlets ?? erpConfigDraft.maxAllowedOutlets ?? 10)
                        ? ms.bmQuotaFullTip
                        : ms.bmAddOutletTip
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{ms.bmBtnAddOutlet}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadBranchMonitorData}
                  disabled={isLoadingMonitor}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMonitor ? 'animate-spin' : ''}`} />
                  <span>{ms.bmBtnRefresh}</span>
                </button>
              </div>
            </div>

            {/* 4 Network KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-4">
              <div className={subCardClass}>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  {ms.bmKpiActiveHubs}
                </span>
                <span className="text-lg font-bold font-mono tabular-nums mt-1 block">
                  {branchMonitorData?.totals.openBranches ?? 0} / {branchMonitorData?.totals.totalBranches ?? 6} {ms.bmKpiOpenUnit}
                </span>
              </div>
              <div className={subCardClass}>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  {erpConfigDraft.enableB2BFeatures === true
                    ? ms.bmKpiLiveOmzetB2b
                    : ms.bmKpiLiveOmzetRetail}
                </span>
                <span className="text-lg font-bold font-mono tabular-nums text-[#0F4C3A] dark:text-emerald-400 mt-1 block">
                  {formatIDR(branchMonitorData?.totals.totalLiveOmzetIDR ?? 0)}
                </span>
              </div>
              <div className={subCardClass}>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  {ms.bmKpiStockVal}
                </span>
                <span className="text-lg font-bold font-mono tabular-nums mt-1 block">
                  {formatIDR(branchMonitorData?.totals.totalStockValuationIDR ?? 0)}
                </span>
              </div>
              <div className={subCardClass}>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  {ms.bmKpiPendingArrivals}
                </span>
                <span className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1 block">
                  {(branchMonitorData?.totals.openPoCount ?? 0)} {ms.bmKpiPoUnit} · {(branchMonitorData?.totals.inTransitCount ?? 0)} {ms.bmKpiTransitUnit}
                </span>
              </div>
            </div>
          </div>
          )}

          {/* 0. Master Company Profiles (Multi-Company Hierarchy & Branding) */}
          <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  <Building2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                  <span>{ms.compTitle}</span>
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {ms.compSubtitle}
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={openCreateCompanyModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{ms.compBtnAdd}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {companiesList.map((comp) => {
                const safeLogo = isSafeLogoUrl(comp.logoUrl);
                const tzLabel =
                  comp.timezone === 'Asia/Makassar'
                    ? 'WITA (Asia/Makassar)'
                    : comp.timezone === 'Asia/Jayapura'
                    ? 'WIT (Asia/Jayapura)'
                    : 'WIB (Asia/Jakarta)';
                return (
                  <div
                    key={comp.id}
                    className={`${subCardClass} p-4 flex flex-col justify-between gap-3 border ${
                      comp.isPrimary
                        ? 'border-emerald-500/40 dark:border-emerald-500/30'
                        : 'border-slate-200 dark:border-[#1A312A]/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl border border-slate-200 dark:border-[#1A312A] bg-white dark:bg-[#0B1714] flex items-center justify-center overflow-hidden shrink-0">
                          {safeLogo ? (
                            <img
                              src={safeLogo}
                              alt={comp.companyName}
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <span className="text-xs font-extrabold font-mono text-[#0F4C3A] dark:text-emerald-400">
                              {getCompanyMonogram(comp.companyName)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-sm font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                              {comp.companyName}
                            </span>
                            {comp.isPrimary && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0F4C3A] text-white">
                                {ms.compBadgePrimary}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {ms.compPartnerPrefix} <strong>{comp.partnerName || '-'}</strong>
                            {comp.npwp ? ` · NPWP ${comp.npwp}` : ''}
                          </div>
                        </div>
                      </div>

                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => openEditCompanyModal(comp)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'bg-[#0B1714] border-slate-700 text-slate-200 hover:bg-[#132822]'
                          }`}
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{ms.compBtnEdit}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-200/80 dark:border-[#1A312A]/80">
                      <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          {[comp.street, comp.city, comp.province, comp.postalCode, comp.country]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </div>
                      <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{comp.companyEmail || '-'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="font-mono">{comp.phoneNumber || '-'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {comp.emailDomain ? `@${comp.emailDomain}` : ''}
                            {comp.website ? ` · ${comp.website}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 font-bold">
                          {comp.currency} (Rp)
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300">
                          {tzLabel}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {[
                          comp.socialMedia?.instagram && `IG: ${comp.socialMedia.instagram}`,
                          comp.socialMedia?.whatsappBusiness && `WA: ${comp.socialMedia.whatsappBusiness}`,
                          comp.socialMedia?.tiktok && `TT: ${comp.socialMedia.tiktok}`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || ms.compDefaultEntity}
                      </div>
                    </div>
                  </div>
                );
              })}
              {companiesList.length === 0 && (
                <div className="col-span-full py-8 px-4 rounded-xl border border-dashed border-slate-200 dark:border-[#1A312A] text-center text-xs text-slate-400">
                  {isLoadingMonitor
                    ? ms.compLoading
                    : ms.compEmpty}
                </div>
              )}
            </div>
          </div>

          {/* 1. Branch Directory & Live Omzet Table */}
          <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  <Building2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                  <span>{ms.netTitle}</span>
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {erpConfigDraft.enableB2BFeatures === true
                    ? ms.netDescB2b
                    : ms.netDescRetail}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={branchSearch}
                    onChange={(e) => setBranchSearch(e.target.value)}
                    placeholder={ms.netSearchPlaceholder}
                    className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border w-56 sm:w-64 ${inputClass}`}
                  />
                </div>
                {isMasterCompanies && isSuperAdmin && (
                  <button
                    type="button"
                    disabled={
                      (branchMonitorData?.quota?.activeOutlets ?? storeOutlets.filter((s) => s.isActive !== false).length) >=
                      (branchMonitorData?.quota?.maxAllowedOutlets ?? erpConfigDraft.maxAllowedOutlets ?? 10)
                    }
                    onClick={openCreateOutletModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{ms.bmBtnAddOutlet}</span>
                  </button>
                )}
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {branchMonitorData?.totals.totalOrders ?? 0} {ms.netSettledOrdersSuffix}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead>
                  <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                    isLight ? 'bg-slate-50 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                  }`}>
                    <th className="py-3 px-3.5">{ms.netColBranchCodeName}</th>
                    <th className="py-3 px-3">{ms.netColHubType}</th>
                    <th className="py-3 px-3">{ms.netColStatus}</th>
                    <th className="py-3 px-3 text-center">{ms.netColOrders}</th>
                    <th className="py-3 px-3 text-right">{ms.netColLiveOmzet}</th>
                    <th className="py-3 px-3 text-right">{ms.netColStockVal}</th>
                    <th className="py-3 px-3 text-center">{ms.netColIncoming}</th>
                    {isSuperAdmin && <th className="py-3 px-3 text-right">{ms.netColProfile}</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                  {(() => {
                    const baseBranches: BranchMonitorHubSummary[] =
                      branchMonitorData?.branches && branchMonitorData.branches.length > 0
                        ? branchMonitorData.branches
                        : storeOutlets.map((st) => {
                            const ot = st.outletType || 'FLAGSHIP_STORE';
                            const hubType: BranchMonitorHubSummary['hubType'] =
                              ot === 'DARK_STORE'
                                ? 'Dark Store'
                                : ot === 'CENTRAL_HUB'
                                ? 'Central CDC'
                                : ot === 'EXPRESS_MART'
                                ? 'Express Mart'
                                : 'Retail Flagship';
                            return {
                              storeId: st.storeId,
                              branchCode: st.branchCode || st.storeId.replace(/^store-/i, '').toUpperCase().slice(0, 12),
                              storeName: st.storeName || st.name || st.storeId,
                              city: st.city,
                              district: st.district || st.city,
                              hubType,
                              outletType: ot,
                              address: st.address,
                              phone: st.phone || st.contactPhone,
                              receiptHeaderNote: st.receiptHeaderNote,
                              targetDailyOmzetIDR: st.targetDailyOmzetIDR,
                              isActive: st.isActive,
                              openTime: st.openTime,
                              closeTime: st.closeTime,
                              timezone: st.timezone,
                              status:
                                st.isActive === false
                                  ? 'Inactive'
                                  : st.isHolidayMode
                                  ? 'Holiday Mode'
                                  : st.isEmergencyClosed
                                  ? 'Emergency Closed'
                                  : 'Open',
                              isEmergencyClosed: Boolean(st.isEmergencyClosed),
                              orderCount: 0,
                              liveOmzetIDR: 0,
                              posOmzetIDR: 0,
                              b2cOmzetIDR: 0,
                              b2bOmzetIDR: 0,
                              stockValuationIDR: 0,
                              totalStockUnits: 0,
                              incomingPoCount: 0,
                              inTransitTransferCount: 0,
                              parentCompanyId: st.parentCompanyId,
                              parentCompanyName:
                                st.parentCompanyName ||
                                companiesList.find((c) => c.id === st.parentCompanyId)?.companyName,
                              branchPartnerName: st.branchPartnerName,
                            };
                          });
                    const q = branchSearch.trim().toLowerCase();
                    const filteredBranches = q
                      ? baseBranches.filter(
                          (b) =>
                            b.storeName.toLowerCase().includes(q) ||
                            b.branchCode.toLowerCase().includes(q) ||
                            b.city.toLowerCase().includes(q) ||
                            b.district.toLowerCase().includes(q) ||
                            (b.parentCompanyName || '').toLowerCase().includes(q) ||
                            (b.branchPartnerName || '').toLowerCase().includes(q)
                        )
                      : baseBranches;

                    if (filteredBranches.length === 0) {
                      return (
                        <tr>
                          <td colSpan={isSuperAdmin ? 8 : 7} className="py-10 text-center text-xs text-slate-400">
                            {isLoadingMonitor
                              ? ms.netLoading
                              : baseBranches.length === 0
                              ? ms.netEmptyNone
                              : ms.netEmptyNoMatch}
                          </td>
                        </tr>
                      );
                    }

                    return filteredBranches.map((branch) => (
                      <tr key={branch.storeId} className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}>
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0B1714]/90 text-slate-700 dark:text-slate-300">
                              {branch.branchCode}
                            </span>
                            <span className="font-bold">{branch.storeName}</span>
                          </div>
                          <div className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {branch.district}, {branch.city}
                            {branch.targetDailyOmzetIDR ? ` · ${ms.netTargetPrefix} ${formatIDR(branch.targetDailyOmzetIDR)}${ms.netPerDaySuffix}` : ''}
                          </div>
                          {(branch.parentCompanyName || branch.branchPartnerName) && (
                            <div className="text-[10px] mt-0.5 text-[#0F4C3A] dark:text-emerald-400 font-medium">
                              {branch.parentCompanyName || ms.netParentFallback}
                              {branch.branchPartnerName ? ` · ${ms.compPartnerPrefix} ${branch.branchPartnerName}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 whitespace-nowrap">
                            {branch.hubType === 'Dark Store'
                              ? ms.hubTypeDarkStore
                              : branch.hubType === 'Central CDC'
                              ? ms.hubTypeCentralCdc
                              : branch.hubType === 'Express Mart'
                              ? ms.hubTypeExpressMart
                              : ms.hubTypeFlagship}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              branch.status === 'Open'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : branch.status === 'Holiday Mode'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                            }`}
                          >
                            {branch.status === 'Open'
                              ? ms.branchStatusOpen
                              : branch.status === 'Holiday Mode'
                              ? ms.branchStatusHoliday
                              : branch.status === 'Emergency Closed'
                              ? ms.branchStatusClosed
                              : ms.branchStatusInactive}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold tabular-nums">
                          {branch.orderCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div className="font-bold text-[#0F4C3A] dark:text-emerald-400">
                            {formatIDR(branch.liveOmzetIDR)}
                          </div>
                          <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {erpConfigDraft.enableB2BFeatures === true
                              ? `POS ${formatIDR(branch.posOmzetIDR)} · B2C ${formatIDR(branch.b2cOmzetIDR)} · B2B ${formatIDR(branch.b2bOmzetIDR)}`
                              : `POS ${formatIDR(branch.posOmzetIDR)} · ${ms.netRetailLabel} ${formatIDR(branch.b2cOmzetIDR)}`}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div className="font-bold">{formatIDR(branch.stockValuationIDR)}</div>
                          <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {branch.totalStockUnits.toLocaleString('id-ID')} {ms.netUnitsSuffix}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-[11px]">
                          <span className="text-amber-600 dark:text-amber-400 font-bold">{branch.incomingPoCount} PO</span>
                          <span className="mx-1 text-slate-400">·</span>
                          <span className="text-sky-600 dark:text-sky-400 font-bold">{branch.inTransitTransferCount} {ms.netTrfUnit}</span>
                        </td>
                        {isSuperAdmin && (
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => openEditOutletModal(branch)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                  isLight
                                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                    : 'bg-[#06100D] border-slate-700 text-slate-200 hover:bg-[#132822]'
                                }`}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{ms.netBtnEditOutlet}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openDeleteOutletModal(branch)}
                                title={ms.netDeleteTitle}
                                aria-label={`${ms.netDeleteAriaPrefix} ${branch.storeName}`}
                                className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition-all cursor-pointer ${
                                  isLight
                                    ? 'bg-white border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50'
                                    : 'bg-[#06100D] border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10'
                                }`}
                              >
                                {branch.isActive === false ? (
                                  <Trash2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Archive className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Incoming Goods & In-Transit Deliveries (Barang Datang) */}
          {!isMasterCompanies && canViewBranchMonitor && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Open Purchase Orders */}
            <div className={`${cardClass} p-5 space-y-4`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    <PackageCheck className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                    <span>{ms.netIncomingPoTitle}</span>
                  </h3>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {ms.netIncomingPoDesc}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  {branchMonitorData?.openPurchaseOrders.length ?? 0} {ms.netOpenUnit}
                </span>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {(branchMonitorData?.openPurchaseOrders || []).map((po) => (
                  <div key={po.poId} className={`${subCardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-[#0F4C3A] dark:text-emerald-400">{po.poId}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          {po.status}
                        </span>
                        <span className="text-[11px] font-semibold">{po.destinationBranchName}</span>
                      </div>
                      <div className="text-xs font-semibold truncate">{po.supplierName}</div>
                      <div className={`text-[11px] line-clamp-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {po.itemsSummary}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {ms.netBackorderLabel} <strong>{po.remainingBackorderQty}</strong> / {po.expectedUnitsQty} {ms.netUnitsSuffix} · {ms.netValueLabel} <strong>{formatIDR(po.incomingValueIDR)}</strong>
                      </div>
                    </div>

                    {canConfirmArrivals ? (
                      <button
                        type="button"
                        disabled={confirmingArrivalId === `PO:${po.poId}`}
                        onClick={() => handleConfirmArrival('PO', po.poId)}
                        className="px-3 py-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {confirmingArrivalId === `PO:${po.poId}` ? ms.netBtnReceiving : ms.netBtnConfirmArrival}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-slate-200/70 dark:bg-[#0B1714]/90 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                        {ms.netReadOnlyBadge}
                      </span>
                    )}
                  </div>
                ))}
                {(branchMonitorData?.openPurchaseOrders.length ?? 0) === 0 && (
                  <p className="text-xs text-slate-400 py-6 text-center italic">
                    {ms.netIncomingPoEmpty}
                  </p>
                )}
              </div>
            </div>

            {/* In-Transit Inter-Warehouse Transfers */}
            <div className={`${cardClass} p-5 space-y-4`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    <Truck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>{ms.netInTransitTitle}</span>
                  </h3>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {ms.netInTransitDesc}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  {branchMonitorData?.inTransitTransfers.length ?? 0} {ms.netInTransitUnit}
                </span>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {(branchMonitorData?.inTransitTransfers || []).map((tr) => (
                  <div key={tr.transferId} className={`${subCardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-sky-700 dark:text-sky-400">{tr.transferId}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#0B1714]/90">
                          {tr.waybillNumber}
                        </span>
                      </div>
                      <div className="text-xs font-bold truncate">
                        {tr.quantity}x {tr.productName} ({tr.sku})
                      </div>
                      <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        {tr.originBranchName} <ArrowRight className="w-3 h-3 inline mx-1" /> <strong>{tr.destinationBranchName}</strong>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {ms.netTransferValueLabel} <strong>{formatIDR(tr.totalTransferValueIDR)}</strong>
                      </div>
                    </div>

                    {canConfirmArrivals ? (
                      <button
                        type="button"
                        disabled={confirmingArrivalId === `TRANSFER:${tr.transferId}`}
                        onClick={() => handleConfirmArrival('TRANSFER', tr.transferId)}
                        className="px-3 py-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {confirmingArrivalId === `TRANSFER:${tr.transferId}` ? ms.netBtnStocking : ms.netBtnConfirmArrival}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-slate-200/70 dark:bg-[#0B1714]/90 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                        {ms.netReadOnlyBadge}
                      </span>
                    )}
                  </div>
                ))}
                {(branchMonitorData?.inTransitTransfers.length ?? 0) === 0 && (
                  <p className="text-xs text-slate-400 py-6 text-center italic">
                    {ms.netInTransitEmpty}
                  </p>
                )}
              </div>
            </div>
          </div>
          )}

          {/* 3. Unified 15-User Database & Master-Detail ERP User Access Control Form */}
          {!isMasterCompanies && (
          <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
            {userViewMode === 'list' ? (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1A312A]/80">
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-sm font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                      <Users className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                      <span>{ms.usrTitle} ({systemUsersList.length} {ms.usrAccountsUnit})</span>
                    </h3>
                    <p className={`text-xs mt-0.5 break-words ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {ms.usrSubtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-500/20">
                      {ms.usrQuotaActive} {userQuota ? userQuota.activeUsers : systemUsersList.filter((u) => u.isActive).length} /{' '}
                      {userQuota ? userQuota.maxAllowedUsers : erpConfigDraft.maxAllowedUsers ?? 25} {ms.usrQuotaSuffix}
                    </span>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={openCreateSystemUserForm}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{ms.usrBtnAdd}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Search, Role Filter & Status Filter */}
                <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      placeholder={ms.usrSearchPlaceholder}
                      className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border ${inputClass}`}
                    />
                  </div>
                  <select
                    value={userDivisionFilter}
                    onChange={(e) => setUserDivisionFilter(e.target.value)}
                    className={`lg:w-64 px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputClass}`}
                  >
                    <option value="ALL">{ms.usrAllDivisionsPrefix} ({SELECTABLE_DIVISION_ROLE_CODES.length} {ms.usrRoleUnit})</option>
                    {DIVISION_ROLE_GROUPS.map((grp) => (
                      <optgroup key={grp.groupId} label={rm.roleGroups[grp.groupId] || grp.label}>
                        {grp.roles.map((code) => (
                          <option key={code} value={code}>
                            {rm.presets[code]?.divisionLabel || DIVISION_ROLE_PRESETS[code].divisionLabel} ({code})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
                    className={`lg:w-44 px-3 py-2 text-xs rounded-xl border cursor-pointer ${inputClass}`}
                  >
                    <option value="ALL">{ms.usrAllStatuses}</option>
                    <option value="ACTIVE">{ms.usrActiveOnly}</option>
                    <option value="INACTIVE">{ms.usrInactiveOnly}</option>
                  </select>
                </div>

                {/* Unified 15-User List Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
                  <table className="w-full text-left text-xs min-w-[960px]">
                    <thead>
                      <tr
                        className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                          isLight ? 'bg-slate-50 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                        }`}
                      >
                        <th className="py-3 px-3.5">{ms.usrColFullName}</th>
                        <th className="py-3 px-3">{ms.usrColUsername}</th>
                        <th className="py-3 px-3">{ms.usrColEmail}</th>
                        <th className="py-3 px-3">{ms.usrColRole}</th>
                        <th className="py-3 px-3">{ms.usrColOutlet}</th>
                        <th className="py-3 px-3">{ms.usrColStatus}</th>
                        <th className="py-3 px-3.5 text-right">{ms.usrColActions}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                      {systemUsersList
                        .filter((u) => {
                          if (userDivisionFilter !== 'ALL' && u.roleCode !== userDivisionFilter) return false;
                          if (userStatusFilter === 'ACTIVE' && !u.isActive) return false;
                          if (userStatusFilter === 'INACTIVE' && u.isActive) return false;
                          const q = userSearchQuery.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            u.fullName.toLowerCase().includes(q) ||
                            (u.username || '').toLowerCase().includes(q) ||
                            u.email.toLowerCase().includes(q) ||
                            u.id.toLowerCase().includes(q) ||
                            u.divisionLabel.toLowerCase().includes(q) ||
                            (rm.presets[u.roleCode]?.divisionLabel || '').toLowerCase().includes(q) ||
                            u.roleCode.toLowerCase().includes(q) ||
                            (u.branchName || '').toLowerCase().includes(q)
                          );
                        })
                        .map((u) => {
                          const activeModulesCount = MODULE_PERMISSION_META.filter(
                            (m) => u.modulePermissions?.[m.key]?.view
                          ).length;

                          return (
                            <tr
                              key={u.id}
                              onClick={() => isSuperAdmin && openEditSystemUserForm(u)}
                              className={`${
                                isSuperAdmin ? 'cursor-pointer' : ''
                              } ${isLight ? 'hover:bg-slate-50/90' : 'hover:bg-[#0B1714]/60'}`}
                            >
                              <td className="py-3 px-3.5">
                                <div className="font-bold text-slate-900 dark:text-slate-100">{u.fullName}</div>
                                <div className="font-mono text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                  <span>{u.id}</span>
                                  {u.supervisorPin && (
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                      PIN: {u.supervisorPin}
                                    </span>
                                  )}
                                  <span className="text-[#0F4C3A] dark:text-emerald-400">
                                    • {activeModulesCount}/{MODULE_PERMISSION_META.length} {ms.usrModulesUnit}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                                @{u.username || u.email.split('@')[0]}
                              </td>
                              <td className="py-3 px-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                                {u.email}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${
                                    isOwnerRoleCode(u.roleCode)
                                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                      : u.roleCode.includes('WAREHOUSE') || u.roleCode === 'QC_INSPECTOR'
                                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                      : u.roleCode.includes('PURCHASING')
                                      ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25'
                                      : u.roleCode.includes('POS') || u.roleCode === 'STORE_MANAGER'
                                      ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                      : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25'
                                  }`}
                                >
                                  {rm.presets[u.roleCode]?.divisionLabel || u.divisionLabel}
                                </span>
                                <div className="font-mono text-[10px] text-slate-400 mt-0.5">{u.roleCode}</div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-medium text-xs text-slate-700 dark:text-slate-300">
                                  {u.branchName || u.branchId}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  {u.viewCost === false || u.hideFinancialCost ? ms.usrCostHidden : ms.usrCostVisible}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                    u.isActive
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                  {u.isActive ? ms.usrStatusActive : ms.usrStatusInactive}
                                </span>
                              </td>
                              <td className="py-3 px-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={!isSuperAdmin}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditSystemUserForm(u);
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                                    isSuperAdmin
                                      ? 'bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer shadow-2xs'
                                      : 'opacity-50 cursor-not-allowed bg-slate-200 dark:bg-[#0F1F1B] text-slate-400'
                                  }`}
                                  title={isSuperAdmin ? ms.usrTipManage : ms.usrTipOwnerOnly}
                                >
                                  <Sliders className="w-3 h-3" />
                                  <span>{ms.usrBtnManage}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              /* Master-Detail View: Structured ERP User Access Control Form */
              <form onSubmit={handleSaveSystemUser} className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setUserViewMode('list');
                        setEditingSystemUser(null);
                        setUserFormError(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer shrink-0 ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          : 'bg-[#06100D] border-slate-700 text-slate-200 hover:bg-[#132822]'
                      }`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{ms.usrBtnBackToList}</span>
                    </button>
                    <div className="min-w-0">
                      <h3 className={`text-sm font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                        {editingSystemUser
                          ? `${ms.usrFormEditPrefix} — ${editingSystemUser.fullName}`
                          : ms.usrFormAddTitle}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {editingSystemUser
                          ? `${editingSystemUser.id} • @${editingSystemUser.username || editingSystemUser.email.split('@')[0]}`
                          : `${ms.usrFormSlotsPrefix} ${userQuota ? userQuota.remainingSlots : Math.max(0, (erpConfigDraft.maxAllowedUsers ?? 25) - systemUsersList.filter((u) => u.isActive).length)} ${ms.usrFormSlotsSuffix}`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSystemUser || !isSuperAdmin}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingSystemUser ? ms.usrBtnSaving : ms.usrBtnSave}</span>
                  </button>
                </div>

                {userFormError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <span>{userFormError}</span>
                  </div>
                )}

                {/* Section A: Identitas & Kredensial Login */}
                <div className={`${subCardClass} space-y-4`}>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-[#1A312A]/80">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{ms.usrSecATitle}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {ms.usrSecADesc}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className={labelClass}>{ms.usrFieldFullName}</label>
                      <input
                        type="text"
                        required
                        value={userFormFullName}
                        onChange={(e) => setUserFormFullName(e.target.value)}
                        placeholder={ms.usrFieldFullNamePlaceholder}
                        className={`w-full ${inputClass} border`}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>{ms.usrFieldUsername}</label>
                      <input
                        type="text"
                        required
                        value={userFormUsername}
                        onChange={(e) => setUserFormUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                        placeholder="e.g. kasir.pos"
                        className={`w-full font-mono ${inputClass} border`}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>{ms.usrFieldEmail}</label>
                      <input
                        type="email"
                        required
                        value={userFormEmail}
                        onChange={(e) => setUserFormEmail(e.target.value)}
                        placeholder="nama@grocematrix.id"
                        className={`w-full font-mono ${inputClass} border`}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        {editingSystemUser ? ms.usrFieldResetPassword : ms.usrFieldInitPassword}
                      </label>
                      <div className="relative">
                        <input
                          type={showUserFormPassword ? 'text' : 'password'}
                          required={!editingSystemUser}
                          minLength={editingSystemUser && !userFormPassword ? undefined : 6}
                          value={userFormPassword}
                          onChange={(e) => setUserFormPassword(e.target.value)}
                          placeholder={editingSystemUser ? ms.usrPasswordKeepPlaceholder : ms.usrPasswordMinPlaceholder}
                          className={`w-full pr-9 font-mono ${inputClass} border`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowUserFormPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showUserFormPassword ? ms.usrHidePasswordAria : ms.usrShowPasswordAria}
                        >
                          {showUserFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>{ms.usrFieldSupervisorPin}</label>
                      <input
                        type="text"
                        value={userFormSupervisorPin}
                        onChange={(e) => setUserFormSupervisorPin(e.target.value)}
                        placeholder={ms.usrFieldSupervisorPinPlaceholder}
                        maxLength={8}
                        className={`w-full font-mono ${inputClass} border`}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>{ms.usrFieldBranch}</label>
                      <select
                        value={userFormBranchId}
                        onChange={(e) => setUserFormBranchId(e.target.value)}
                        className={`w-full cursor-pointer ${inputClass} border`}
                      >
                        <option value="ALL">{ms.usrAllOutletsConsolidated}</option>
                        {storeOutlets.map((st) => (
                          <option key={st.storeId} value={st.storeId}>
                            {st.storeName} ({st.city})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={userFormIsActive}
                        onChange={(e) => setUserFormIsActive(e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{ms.usrCheckActiveLogin}</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!userFormViewCost}
                        onChange={(e) => setUserFormViewCost(!e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{ms.usrCheckHideCost}</span>
                    </label>
                  </div>
                </div>

                {/* Section B: Pengaturan Hak Akses Per Divisi */}
                <div className={`${subCardClass} space-y-4`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-[#1A312A]/80">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{ms.usrSecBTitle} ({MODULE_PERMISSION_META.length} {ms.usrSecBModuleUnit})</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {ms.usrSecBDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetPermissionsToPreset}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer shrink-0 ${
                        isLight
                          ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                          : 'bg-[#06100D] hover:bg-[#132822] border-slate-700 text-slate-200'
                      }`}
                    >
                      {ms.usrBtnResetPreset}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
                    <div>
                      <label className={labelClass}>{ms.usrFieldDivisionRole}</label>
                      <select
                        value={userFormRoleCode}
                        onChange={(e) => handleSelectUserRolePreset(e.target.value as DivisionRoleCode)}
                        className={`w-full cursor-pointer ${inputClass} border`}
                      >
                        {DIVISION_ROLE_GROUPS.map((grp) => (
                          <optgroup key={grp.groupId} label={rm.roleGroups[grp.groupId] || grp.label}>
                            {grp.roles.map((code) => (
                              <option key={code} value={code}>
                                {rm.presets[code]?.divisionLabel || DIVISION_ROLE_PRESETS[code].divisionLabel} ({code})
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/80 dark:border-[#1A312A]/80 bg-white/60 dark:bg-[#0F1F1B]/60 text-xs">
                      <span className="font-bold block text-slate-800 dark:text-slate-200">
                        {rm.presets[userFormRoleCode]?.divisionLabel || DIVISION_ROLE_PRESETS[userFormRoleCode]?.divisionLabel} ({userFormRoleCode})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rm.presets[userFormRoleCode]?.description || DIVISION_ROLE_PRESETS[userFormRoleCode]?.description}
                      </span>
                    </div>
                  </div>

                  {/* Granular 19-Module Matrix */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1A312A]/80">
                    <table className="w-full text-left text-xs min-w-[700px]">
                      <thead>
                        <tr
                          className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                            isLight ? 'bg-slate-50 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                          }`}
                        >
                          <th className="py-3 px-3.5">{ms.usrColMatrixModule} ({MODULE_PERMISSION_META.length} {ms.usrSecBModuleUnit})</th>
                          <th className="py-3 px-3 text-center">{ms.usrColView}</th>
                          <th className="py-3 px-3 text-center">{ms.usrColCreate}</th>
                          <th className="py-3 px-3 text-center">{ms.usrColEdit}</th>
                          <th className="py-3 px-3 text-center">{ms.usrColApprove}</th>
                          <th className="py-3 px-3 text-center">{ms.usrColExport}</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                        {MODULE_PERMISSION_META.map((mod) => {
                          const p = userFormPermissions[mod.key] || {
                            view: false,
                            create: false,
                            edit: false,
                            approve: false,
                            export: false,
                          };
                          const localizedMod = rm.modules[mod.key];
                          const modLabel = localizedMod?.label || mod.label;
                          const modCategory = rm.categories[mod.category] || mod.category;
                          const modHint = localizedMod?.masterDataHint || mod.masterDataHint;
                          const modDesc = localizedMod?.description || mod.description;
                          return (
                            <React.Fragment key={mod.key}>
                              <tr className={isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}>
                                <td className="py-2.5 px-3.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-slate-900 dark:text-slate-100">{modLabel}</span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#0F1F1B] text-slate-500 dark:text-slate-400 font-semibold">
                                      {modCategory}
                                    </span>
                                    {modHint && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50 font-semibold">
                                        {rm.masterDataPrefix} {modHint}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{modDesc}</div>
                                </td>
                                {(['view', 'create', 'edit', 'approve', 'export'] as ModulePermissionAction[]).map((act) => (
                                  <td key={act} className="py-2.5 px-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={p[act] === true}
                                      onChange={() => handleToggleUserFormPermissionCell(mod.key, act)}
                                      className="w-4 h-4 rounded text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer"
                                      aria-label={`${modLabel} ${act}`}
                                    />
                                  </td>
                                ))}
                              </tr>
                              {mod.key === 'accounting' && (
                                <tr className={isLight ? 'bg-emerald-50/40' : 'bg-emerald-950/15'}>
                                  <td colSpan={6} className="py-2 px-4">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                                      <span className="font-bold text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                        {rm.granularFinanceSubFlags}
                                      </span>
                                      {ACCOUNTING_SUB_FLAGS.map((sf) => (
                                        <label
                                          key={sf.key}
                                          title={rm.subFlags[sf.key]?.description || sf.description}
                                          className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 dark:text-slate-300"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={p[sf.key] === true}
                                            onChange={() => handleToggleUserFormAccountingSubFlag(sf.key)}
                                            className="w-3.5 h-3.5 rounded text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer"
                                          />
                                          <span className="font-semibold">{rm.subFlags[sf.key]?.label || sf.label}</span>
                                        </label>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Form Footer Actions */}
                <div className="pt-3 border-t border-slate-200 dark:border-[#1A312A] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {ms.usrFormAuditNotice}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUserViewMode('list');
                        setEditingSystemUser(null);
                        setUserFormError(null);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          : 'bg-[#06100D] border-slate-700 text-slate-300 hover:bg-[#132822]'
                      }`}
                    >
                      {ms.usrBtnCancel}
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingSystemUser || !isSuperAdmin}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingSystemUser ? ms.usrBtnSaving : ms.usrBtnSave}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
          )}

          {/* Modal 3: Create / Edit Outlet Profile (Super Admin) */}
          {isOutletModalOpen &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                <div
                  className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                    isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                  }`}
                >
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                        <span>
                          {editingOutletProfile
                            ? `${ms.outletModalEditPrefix} — ${editingOutletProfile.storeName}`
                            : ms.outletModalAddTitle}
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ms.outletModalSubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsOutletModalOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveOutletProfile} className="p-5 space-y-4 overflow-y-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>{ms.outletFieldCompany}</label>
                        <select
                          value={outletFormParentCompanyId}
                          onChange={(e) => setOutletFormParentCompanyId(e.target.value)}
                          className={`${inputClass} border`}
                        >
                          {companiesList.map((comp) => (
                            <option key={comp.id} value={comp.id}>
                              {comp.companyName}
                            </option>
                          ))}
                          {companiesList.length === 0 && (
                            <option value="COMP-001">PT GroceMart Ritel Nusantara</option>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldPartner}</label>
                        <input
                          type="text"
                          placeholder={ms.outletFieldPartnerPlaceholder}
                          value={outletFormBranchPartnerName}
                          onChange={(e) => setOutletFormBranchPartnerName(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelClass}>{ms.outletFieldCode}</label>
                        <input
                          type="text"
                          required
                          placeholder="JKT-KMG-01"
                          value={outletFormBranchCode}
                          onChange={(e) => setOutletFormBranchCode(e.target.value.toUpperCase())}
                          className={`${inputClass} border font-mono uppercase`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>{ms.outletFieldName}</label>
                        <input
                          type="text"
                          required
                          placeholder="GroceMart Kemang Raya"
                          value={outletFormName}
                          onChange={(e) => setOutletFormName(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelClass}>{ms.outletFieldType}</label>
                        <select
                          value={outletFormType}
                          onChange={(e) => setOutletFormType(e.target.value as OutletType)}
                          className={`${inputClass} border`}
                        >
                          <option value="FLAGSHIP_STORE">{ms.outletTypeFlagship}</option>
                          <option value="DARK_STORE">{ms.outletTypeDarkStore}</option>
                          <option value="CENTRAL_HUB">{ms.outletTypeCentralHub}</option>
                          <option value="EXPRESS_MART">{ms.outletTypeExpressMart}</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldCity}</label>
                        <input
                          type="text"
                          required
                          value={outletFormCity}
                          onChange={(e) => setOutletFormCity(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldDistrict}</label>
                        <input
                          type="text"
                          value={outletFormDistrict}
                          onChange={(e) => setOutletFormDistrict(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>{ms.outletFieldPhone}</label>
                        <input
                          type="text"
                          value={outletFormPhone}
                          onChange={(e) => setOutletFormPhone(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldTarget}</label>
                        <CurrencyIdrInput
                          min={0}
                          value={outletFormTargetOmzetIDR}
                          onChange={(val) => setOutletFormTargetOmzetIDR(Math.max(0, val))}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>{ms.outletFieldAddress}</label>
                      <input
                        type="text"
                        required
                        placeholder="Jl. Kemang Raya No. 45, Jakarta Selatan"
                        value={outletFormAddress}
                        onChange={(e) => setOutletFormAddress(e.target.value)}
                        className={`${inputClass} border`}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>{ms.outletFieldReceiptNote}</label>
                      <input
                        type="text"
                        value={outletFormReceiptNote}
                        onChange={(e) => setOutletFormReceiptNote(e.target.value)}
                        className={`${inputClass} border`}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelClass}>{ms.outletFieldOpenTime}</label>
                        <input
                          type="text"
                          value={outletFormOpenTime}
                          onChange={(e) => setOutletFormOpenTime(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldCloseTime}</label>
                        <input
                          type="text"
                          value={outletFormCloseTime}
                          onChange={(e) => setOutletFormCloseTime(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.outletFieldTimezone}</label>
                        <select
                          value={outletFormTimezone}
                          onChange={(e) => setOutletFormTimezone(e.target.value as 'WIB' | 'WITA' | 'WIT')}
                          className={`${inputClass} border`}
                        >
                          <option value="WIB">WIB</option>
                          <option value="WITA">WITA</option>
                          <option value="WIT">WIT</option>
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={outletFormIsActive}
                        onChange={(e) => setOutletFormIsActive(e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{ms.outletCheckActive}</span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]">
                      <button
                        type="button"
                        onClick={() => setIsOutletModalOpen(false)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-[#06100D] border-slate-700 text-slate-300 hover:bg-[#132822]'
                        }`}
                      >
                        {ms.outletBtnCancel}
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingOutletProfile}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingOutletProfile ? ms.outletBtnSaving : ms.outletBtnSave}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
            )}

          {/* Modal 3B: Delete / Safe Archive Branch Confirmation */}
          {deleteOutletTarget &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                <div
                  className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
                    isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                  }`}
                >
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {deleteOutletConflict ? (
                        <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      )}
                      <h3 className="text-sm font-bold">
                        {deleteOutletConflict
                          ? isEn
                            ? 'Historical Branch — Archive Required'
                            : 'Cabang Historis — Wajib Diarsipkan'
                          : isEn
                          ? 'Delete Branch Confirmation'
                          : 'Konfirmasi Hapus Cabang'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteOutletTarget(null);
                        setDeleteOutletConflict(null);
                        setDeleteOutletError(null);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4 text-xs">
                    <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          {deleteOutletTarget.branchCode}
                        </span>
                        <span className="font-bold text-sm">{deleteOutletTarget.storeName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {deleteOutletTarget.district}, {deleteOutletTarget.city} ·{' '}
                        {deleteOutletTarget.hubType === 'Dark Store'
                          ? ms.hubTypeDarkStore
                          : deleteOutletTarget.hubType === 'Central CDC'
                          ? ms.hubTypeCentralCdc
                          : deleteOutletTarget.hubType === 'Express Mart'
                          ? ms.hubTypeExpressMart
                          : ms.hubTypeFlagship}
                      </div>
                    </div>

                    {deleteOutletConflict ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <div className="space-y-1">
                            <div className="font-bold">
                              {isEn
                                ? `${deleteOutletConflict.totalTransactions} recorded transaction(s) protect this branch from hard delete.`
                                : `${deleteOutletConflict.totalTransactions} transaksi tercatat melindungi cabang ini dari penghapusan permanen.`}
                            </div>
                            <p className="text-[11px] leading-relaxed opacity-90">
                              {isEn
                                ? 'To preserve double-entry General Ledger and audit integrity, archive this branch instead. Archived branches are hidden from active POS/PO/Schedule selectors while keeping historical reports intact.'
                                : 'Untuk menjaga integritas Buku Besar (GL) & jejak audit, arsipkan cabang ini. Cabang arsip disembunyikan dari pilihan POS/PO/Jadwal aktif sementara laporan historis tetap utuh.'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {Object.entries(deleteOutletConflict.transactionCounts)
                            .filter(([, count]) => count > 0)
                            .map(([key, count]) => (
                              <div
                                key={key}
                                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border font-mono text-[11px] ${
                                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                                }`}
                              >
                                <span className="text-slate-500 dark:text-slate-400 truncate pr-2">{key}</span>
                                <span className="font-bold tabular-nums">{count}</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    ) : (
                      <p className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                        {isEn
                          ? 'If this branch has 0 recorded transactions, it will be permanently removed along with its empty racks and zero-stock tiers. Branches with history will safely prompt for archival instead.'
                          : 'Jika cabang ini memiliki 0 transaksi tercatat, cabang akan dihapus permanen beserta rak kosong dan stok nol. Cabang yang memiliki riwayat akan otomatis diarahkan ke opsi Arsip yang aman.'}
                      </p>
                    )}

                    {deleteOutletError && (
                      <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-medium">
                        {deleteOutletError}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#1A312A]">
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteOutletTarget(null);
                          setDeleteOutletConflict(null);
                          setDeleteOutletError(null);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-[#06100D] border-slate-700 text-slate-200 hover:bg-[#132822]'
                        }`}
                      >
                        {isEn ? 'Cancel' : 'Batal'}
                      </button>

                      {deleteOutletConflict ? (
                        <button
                          type="button"
                          disabled={isArchivingOutlet || deleteOutletTarget.isActive === false}
                          onClick={handleArchiveOutlet}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>
                            {isArchivingOutlet
                              ? isEn
                                ? 'Archiving...'
                                : 'Mengarsipkan...'
                              : deleteOutletTarget.isActive === false
                              ? isEn
                                ? 'Already Archived'
                                : 'Sudah Diarsipkan'
                              : isEn
                              ? 'Archive / Deactivate Branch'
                              : 'Arsipkan / Nonaktifkan Cabang'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isDeletingOutlet}
                          onClick={handleConfirmDeleteOutlet}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {isDeletingOutlet
                              ? isEn
                                ? 'Checking & Deleting...'
                                : 'Memeriksa & Menghapus...'
                              : isEn
                              ? 'Confirm Delete'
                              : 'Konfirmasi Hapus'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>,
              document.body
            )}

          {/* Modal 4: Create / Edit Master Company (Super Admin) */}
          {isCompanyModalOpen &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                <div
                  className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                    isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                  }`}
                >
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                        <span>
                          {editingCompany
                            ? `${ms.compModalEditPrefix} — ${editingCompany.companyName}`
                            : ms.compModalAddTitle}
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ms.compModalSubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCompanyModalOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveCompany} className="p-5 space-y-4 overflow-y-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>{ms.compFieldName}</label>
                        <input
                          type="text"
                          required
                          placeholder="PT GroceMart Ritel Nusantara"
                          value={compFormName}
                          onChange={(e) => setCompFormName(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldPartner}</label>
                        <input
                          type="text"
                          placeholder={ms.compFieldPartnerPlaceholder}
                          value={compFormPartnerName}
                          onChange={(e) => setCompFormPartnerName(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <div>
                        <label className={labelClass}>{ms.compFieldLogoUrl}</label>
                        <input
                          type="text"
                          placeholder={ms.compFieldLogoPlaceholder}
                          value={compFormLogoUrl}
                          onChange={(e) => setCompFormLogoUrl(e.target.value)}
                          className={`${inputClass} border font-mono text-[11px]`}
                        />
                        <div className="mt-2 flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#1A312A] text-[11px] font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-[#132822]">
                            <Upload className="w-3 h-3" />
                            <span>{ms.compBtnUploadLogo}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={handleCompanyLogoFileChange}
                              className="hidden"
                            />
                          </label>
                          {compFormLogoUrl && (
                            <button
                              type="button"
                              onClick={() => setCompFormLogoUrl('')}
                              className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                            >
                              {ms.compBtnRemoveLogo}
                            </button>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldLogoNpwp}</label>
                        <div className="flex items-center gap-2.5">
                          <div className="w-11 h-11 rounded-xl border border-slate-200 dark:border-[#1A312A] bg-slate-50 dark:bg-[#06100D] flex items-center justify-center overflow-hidden shrink-0">
                            {isSafeLogoUrl(compFormLogoUrl) ? (
                              <img
                                src={isSafeLogoUrl(compFormLogoUrl)!}
                                alt="Preview"
                                className="w-full h-full object-contain p-1"
                              />
                            ) : (
                              <span className="text-xs font-extrabold font-mono text-[#0F4C3A] dark:text-emerald-400">
                                {getCompanyMonogram(compFormName || 'GM')}
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="01.308.449.2-007.000"
                            value={compFormNpwp}
                            onChange={(e) => setCompFormNpwp(e.target.value)}
                            className={`${inputClass} border font-mono`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className={labelClass}>{ms.compFieldStreet}</label>
                        <input
                          type="text"
                          placeholder="Jl. Senopati No. 42, Kebayoran Baru"
                          value={compFormStreet}
                          onChange={(e) => setCompFormStreet(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldCity}</label>
                        <input
                          type="text"
                          value={compFormCity}
                          onChange={(e) => setCompFormCity(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldProvince}</label>
                        <input
                          type="text"
                          value={compFormProvince}
                          onChange={(e) => setCompFormProvince(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelClass}>{ms.compFieldPostal}</label>
                        <input
                          type="text"
                          value={compFormPostalCode}
                          onChange={(e) => setCompFormPostalCode(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldCountryCurrency}</label>
                        <input
                          type="text"
                          readOnly
                          value={ms.compFieldCountryCurrencyValue}
                          className={`${inputClass} border font-mono opacity-75 cursor-not-allowed`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldTimezone}</label>
                        <select
                          value={compFormTimezone}
                          onChange={(e) => setCompFormTimezone(e.target.value as IndonesiaTimezone)}
                          className={`${inputClass} border`}
                        >
                          <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                          <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                          <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>{ms.compFieldEmailDomain}</label>
                        <input
                          type="text"
                          placeholder="grocemart.co.id"
                          value={compFormEmailDomain}
                          onChange={(e) => setCompFormEmailDomain(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldEmail}</label>
                        <input
                          type="email"
                          placeholder="hq@grocemart.co.id"
                          value={compFormEmail}
                          onChange={(e) => setCompFormEmail(e.target.value)}
                          className={`${inputClass} border`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldPhone}</label>
                        <input
                          type="text"
                          placeholder="+62 21 5550-1990"
                          value={compFormPhone}
                          onChange={(e) => setCompFormPhone(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{ms.compFieldWebsite}</label>
                        <input
                          type="text"
                          placeholder="https://grocemart.co.id"
                          value={compFormWebsite}
                          onChange={(e) => setCompFormWebsite(e.target.value)}
                          className={`${inputClass} border font-mono`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className={labelClass}>Instagram</label>
                        <input
                          type="text"
                          placeholder="@grocemart.id"
                          value={compFormInstagram}
                          onChange={(e) => setCompFormInstagram(e.target.value)}
                          className={`${inputClass} border text-xs`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>WhatsApp Business</label>
                        <input
                          type="text"
                          placeholder="+62 811..."
                          value={compFormWhatsapp}
                          onChange={(e) => setCompFormWhatsapp(e.target.value)}
                          className={`${inputClass} border text-xs font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>TikTok</label>
                        <input
                          type="text"
                          placeholder="@grocemart.id"
                          value={compFormTiktok}
                          onChange={(e) => setCompFormTiktok(e.target.value)}
                          className={`${inputClass} border text-xs`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>LinkedIn</label>
                        <input
                          type="text"
                          placeholder="grocemart-id"
                          value={compFormLinkedin}
                          onChange={(e) => setCompFormLinkedin(e.target.value)}
                          className={`${inputClass} border text-xs`}
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compFormIsPrimary}
                        onChange={(e) => setCompFormIsPrimary(e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{ms.compCheckPrimary}</span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]">
                      <button
                        type="button"
                        onClick={() => setIsCompanyModalOpen(false)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-[#06100D] border-slate-700 text-slate-300 hover:bg-[#132822]'
                        }`}
                      >
                        {ms.compBtnCancel}
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingCompany}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingCompany ? ms.compBtnSaving : ms.compBtnSave}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
            )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 0B. DEDICATED VALUATION & COSTING TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'valuation' && (
        <ValuationCostingSettingsTab
          theme={theme}
          settings={enterpriseSettings}
          landedCosts={landedCosts}
          inventoryTiers={inventoryTiers}
          chartOfAccounts={chartOfAccounts}
          purchaseOrders={purchaseOrders}
          isReadOnly={isReadOnlyPolicyRole}
          onUpdateSettings={handleUpdateEnterpriseSettings}
          onRefreshLandedCosts={handleRefreshLandedCosts}
          onShowToast={onShowToast}
        />
      )}

      {/* ========================================================================= */}
      {/* 0C. DEDICATED WAREHOUSE ROUTING & BINS TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'warehouse' && (
        <WarehouseRoutingSettingsTab
          theme={theme}
          settings={enterpriseSettings}
          bins={warehouseBins}
          routes={warehouseRoutes}
          inventoryTiers={inventoryTiers}
          isReadOnly={isReadOnlyPolicyRole}
          onUpdateSettings={handleUpdateEnterpriseSettings}
          onRefreshBins={handleRefreshBins}
          onRefreshRoutes={handleRefreshRoutes}
          onShowToast={onShowToast}
        />
      )}

      {/* ========================================================================= */}
      {/* 0D. DEDICATED 3-WAY MATCHING AP CONTROLS TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'matching' && (
        <ThreeWayMatchingSettingsTab
          theme={theme}
          settings={enterpriseSettings}
          vendorBills={vendorBills}
          purchaseOrders={purchaseOrders}
          goodsReceipts={goodsReceipts}
          isReadOnly={isReadOnlyPolicyRole}
          onUpdateSettings={handleUpdateEnterpriseSettings}
          onRefreshData={fetchAllSettings}
          onOpenVendorBillsModal={onNavigateToVendorBills}
          onShowToast={onShowToast}
        />
      )}

      {/* ========================================================================= */}
      {/* 1. CHART OF ACCOUNTS (COA) DIRECTORY & MAPPING TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'coa' && (
        <div className="space-y-4 animate-fadeIn">
          {/* View Mode Switcher Header */}
          <div className={`${cardClass} p-4 space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-[#1A312A]/80">
              <div>
                <h2 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                  <Building2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  {ms.coaTitle}
                </h2>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.coaDesc}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                <div className="gm-theme-subcard p-1 rounded-xl border flex items-center gap-1">
                  <button
                    onClick={() => setCoaViewMode('directory')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      coaViewMode === 'directory'
                        ? 'gm-btn-primary shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                    }`}
                  >
                    {ms.coaTabDirectory}
                  </button>
                  <button
                    onClick={() => setCoaViewMode('mapping')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      coaViewMode === 'mapping'
                        ? 'gm-btn-primary shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                    }`}
                  >
                    {ms.coaTabMapping}
                  </button>
                </div>

                {coaViewMode === 'directory' ? (
                  <button
                    onClick={openCreateAccountModal}
                    disabled={!canMutateCoa}
                    title={!canMutateCoa ? ms.coaMutateOnlyTip : undefined}
                    className="gm-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border shadow-xs disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{ms.coaBtnCreateAccount}</span>
                  </button>
                ) : (
                  <button
                    onClick={handleSaveCoa}
                    disabled={isSavingCoa || isReadOnlyPolicyRole}
                    className="gm-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSavingCoa ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{isReadOnlyPolicyRole ? ms.coaReadOnlyMapping : ms.coaBtnSaveMapping}</span>
                  </button>
                )}
              </div>
            </div>

            {/* DIRECTORY VIEW: Manual COA Management */}
            {coaViewMode === 'directory' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                      {ms.coaDirMasterTitle} ({chartOfAccounts.length} {ms.coaDirTotalAccountsSuffix})
                    </span>
                    <span className={`text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                      · {ms.coaDirPsakCompliant}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={coaSearch}
                        onChange={(e) => setCoaSearch(e.target.value)}
                        placeholder={ms.coaSearchPlaceholder}
                        className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border w-56 ${inputClass}`}
                      />
                    </div>
                    <select
                      value={coaCategoryFilter}
                      onChange={(e) => setCoaCategoryFilter(e.target.value)}
                      className={`px-3 py-1.5 text-xs rounded-xl border cursor-pointer ${inputClass}`}
                    >
                      <option value="ALL">{ms.coaAllCategories}</option>
                      <option value="Asset">{ms.coaCatAsset}</option>
                      <option value="Liability">{ms.coaCatLiability}</option>
                      <option value="Equity">{ms.coaCatEquity}</option>
                      <option value="Revenue">{ms.coaCatRevenue}</option>
                      <option value="Expense">{ms.coaCatExpense}</option>
                    </select>
                  </div>
                </div>

                {coaActionError && (
                  <div
                    role="alert"
                    data-testid="coa-action-error"
                    className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-950/40 border-rose-800/50 text-rose-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <span>{coaActionError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoaActionError(null)}
                      className="p-0.5 rounded hover:bg-rose-500/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-gray-200/90 dark:border-[#1A312A]/80">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] font-bold tracking-wider uppercase ${
                        isLight ? 'bg-gray-50/80 text-gray-500 border-gray-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                      }`}>
                        <th className="py-3 px-3.5">{ms.coaColCode}</th>
                        <th className="py-3 px-3.5">{ms.coaColAccountName}</th>
                        <th className="py-3 px-3 text-center">{ms.coaColCategory}</th>
                        <th className="py-3 px-3 text-center">{ms.coaColNormalBal}</th>
                        <th className="py-3 px-3 text-right">{ms.coaColBalance}</th>
                        <th className="py-3 px-3">{ms.coaColDescription}</th>
                        <th className="py-3 px-3 text-right">{ms.coaColActions}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
                      {(() => {
                        const q = coaSearch.trim().toLowerCase();
                        const filteredAccounts = chartOfAccounts.filter((acc) => {
                          if (coaCategoryFilter !== 'ALL' && acc.category !== coaCategoryFilter) return false;
                          if (!q) return true;
                          return (
                            acc.accountCode.toLowerCase().includes(q) ||
                            acc.accountName.toLowerCase().includes(q) ||
                            (acc.description || '').toLowerCase().includes(q)
                          );
                        });
                        if (filteredAccounts.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                                {chartOfAccounts.length === 0
                                  ? ms.coaEmptyNone
                                  : ms.coaEmptyNoMatch}
                              </td>
                            </tr>
                          );
                        }
                        return filteredAccounts.map((acc) => (
                        <tr
                          key={acc.accountCode}
                          className={`transition-colors ${
                            isLight ? 'hover:bg-gray-50/80' : 'hover:bg-[#0B1714]/60'
                          }`}
                        >
                          <td className="py-3 px-3.5 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                            {acc.accountCode}
                          </td>
                          <td className={`py-3 px-3.5 font-semibold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                            {acc.accountName}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                              acc.category === 'Asset'
                                ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                                : acc.category === 'Liability'
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                : acc.category === 'Equity'
                                ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300'
                                : acc.category === 'Revenue'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            }`}>
                              {acc.category === 'Asset'
                                ? ms.coaCatAsset
                                : acc.category === 'Liability'
                                ? ms.coaCatLiability
                                : acc.category === 'Equity'
                                ? ms.coaCatEquity
                                : acc.category === 'Revenue'
                                ? ms.coaCatRevenue
                                : acc.category === 'Expense'
                                ? ms.coaCatExpense
                                : acc.category}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-[11px] text-gray-500 dark:text-slate-400">
                            {acc.normalBalance === 'Debit' ? ms.coaModalDebit : acc.normalBalance === 'Credit' ? ms.coaModalCredit : acc.normalBalance}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold">
                            {formatIDR(acc.balance)}
                          </td>
                          <td className={`py-3 px-3 text-[11px] truncate max-w-xs ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                            {acc.description}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openEditAccountModal(acc)}
                                disabled={!canMutateCoa}
                                title={!canMutateCoa ? ms.coaMutateOnlyTip : undefined}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                                  isLight
                                    ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                                    : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                                }`}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{ms.coaBtnEdit}</span>
                              </button>
                              {confirmDeleteCoaCode === acc.accountCode ? (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`coa-confirm-delete-${acc.accountCode}`}
                                    disabled={!isOwnerRole || deletingCoaCode === acc.accountCode}
                                    onClick={() => handleDeleteCoaAccount(acc.accountCode)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
                                  >
                                    {deletingCoaCode === acc.accountCode ? (
                                      <RefreshCw className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3 h-3" />
                                    )}
                                    <span>{ms.coaBtnConfirmDelete}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCoaCode(null)}
                                    className={`px-2 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                                      isLight
                                        ? 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'
                                        : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300'
                                    }`}
                                  >
                                    {ms.coaBtnCancel}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  title={!isOwnerRole ? ms.coaDeleteOwnerTip : `${ms.coaDeleteTitlePrefix} ${acc.accountCode}`}
                                  data-testid={`coa-delete-btn-${acc.accountCode}`}
                                  disabled={!isOwnerRole || deletingCoaCode === acc.accountCode}
                                  onClick={() => {
                                    setCoaActionError(null);
                                    setConfirmDeleteCoaCode(acc.accountCode);
                                  }}
                                  className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                                    isLight
                                      ? 'bg-white border-gray-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200'
                                      : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-rose-400 hover:bg-rose-950/40'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* MAPPING VIEW: Dynamic Automated Accounting Rules */}
            {coaViewMode === 'mapping' && (
              <div className="space-y-6">
                {/* Core Revenue, Asset & Expense Mapping Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* POS Revenue Account */}
              <div className={subCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    {ms.coaMapPosRevTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-bold">
                    {ms.coaCatRevenue}
                  </span>
                </div>
                <label className={labelClass}>{ms.coaMapTargetRevLabel}</label>
                <select
                  disabled={isReadOnlyPolicyRole}
                  value={coaConfig.posRevenueAccountCode}
                  onChange={(e) => {
                    const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                    setCoaConfig({
                      ...coaConfig,
                      posRevenueAccountCode: e.target.value,
                      posRevenueAccountName: found?.accountName || 'Sales Revenue',
                    });
                  }}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                >
                  {chartOfAccounts
                    .filter((c) => c.category === 'Revenue')
                    .map((coa) => (
                      <option key={coa.accountCode} value={coa.accountCode}>
                        [{coa.accountCode}] {coa.accountName} • {ms.coaMapBalShort} {formatIDR(coa.balance)}
                      </option>
                    ))}
                </select>
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.coaMapPosRevDesc}
                </p>
              </div>

              {/* Merchandise Inventory Asset Account */}
              <div className={subCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                    <Boxes className="w-4 h-4" />
                    {ms.coaMapInvAssetTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-800 dark:text-blue-300 font-bold">
                    {ms.coaCatAsset}
                  </span>
                </div>
                <label className={labelClass}>{ms.coaMapTargetInvLabel}</label>
                <select
                  disabled={isReadOnlyPolicyRole}
                  value={coaConfig.inventoryAssetAccountCode}
                  onChange={(e) => {
                    const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                    setCoaConfig({
                      ...coaConfig,
                      inventoryAssetAccountCode: e.target.value,
                      inventoryAssetAccountName: found?.accountName || 'Inventory Asset',
                    });
                  }}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                >
                  {chartOfAccounts
                    .filter((c) => c.category === 'Asset')
                    .map((coa) => (
                      <option key={coa.accountCode} value={coa.accountCode}>
                        [{coa.accountCode}] {coa.accountName} • {ms.coaMapBalShort} {formatIDR(coa.balance)}
                      </option>
                    ))}
                </select>
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.coaMapInvAssetDesc}
                </p>
              </div>

              {/* Cost of Goods Sold (COGS / HPP) Account */}
              <div className={subCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <ReceiptText className="w-4 h-4" />
                    {ms.coaMapCogsTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold">
                    {ms.coaCatExpense}
                  </span>
                </div>
                <label className={labelClass}>{ms.coaMapTargetCogsLabel}</label>
                <select
                  disabled={isReadOnlyPolicyRole}
                  value={coaConfig.cogsAccountCode}
                  onChange={(e) => {
                    const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                    setCoaConfig({
                      ...coaConfig,
                      cogsAccountCode: e.target.value,
                      cogsAccountName: found?.accountName || 'Cost of Goods Sold',
                    });
                  }}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                >
                  {chartOfAccounts
                    .filter((c) => c.category === 'Expense')
                    .map((coa) => (
                      <option key={coa.accountCode} value={coa.accountCode}>
                        [{coa.accountCode}] {coa.accountName} • {ms.coaMapBalShort} {formatIDR(coa.balance)}
                      </option>
                    ))}
                </select>
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.coaMapCogsDesc}
                </p>
              </div>

              {/* Shrinkage & Spoilage Write-Off Account */}
              <div className={subCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <TrendingDown className="w-4 h-4" />
                    {ms.coaMapShrinkTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/10 text-rose-800 dark:text-rose-300 font-bold">
                    {ms.coaCatExpense}
                  </span>
                </div>
                <label className={labelClass}>{ms.coaMapTargetShrinkLabel}</label>
                <select
                  disabled={isReadOnlyPolicyRole}
                  value={coaConfig.shrinkageExpenseAccountCode}
                  onChange={(e) => {
                    const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                    setCoaConfig({
                      ...coaConfig,
                      shrinkageExpenseAccountCode: e.target.value,
                      shrinkageExpenseAccountName: found?.accountName || 'Shrinkage Expense',
                    });
                  }}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                >
                  {chartOfAccounts
                    .filter((c) => c.category === 'Expense')
                    .map((coa) => (
                      <option key={coa.accountCode} value={coa.accountCode}>
                        [{coa.accountCode}] {coa.accountName} • {ms.coaMapBalShort} {formatIDR(coa.balance)}
                      </option>
                    ))}
                </select>
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.coaMapShrinkDesc}
                </p>
              </div>
            </div>

            {/* Clearing Accounts for Payment Channels */}
            <div className="pt-4 border-t border-gray-100 dark:border-[#1A312A]/80">
              <h3 className={`text-sm font-bold mb-3 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                {ms.coaMapClearingTitle}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Cash Drawer Clearing */}
                <div className={subCardClass}>
                  <label className={labelClass}>{ms.coaMapCashClearing}</label>
                  <select
                    disabled={isReadOnlyPolicyRole}
                    value={coaConfig.cashClearingAccountCode}
                    onChange={(e) => {
                      const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                      setCoaConfig({
                        ...coaConfig,
                        cashClearingAccountCode: e.target.value,
                        cashClearingAccountName: found?.accountName || 'Cash Clearing',
                      });
                    }}
                    className={`w-full ${inputClass} disabled:opacity-60`}
                  >
                    {chartOfAccounts
                      .filter((c) => c.category === 'Asset')
                      .map((coa) => (
                        <option key={coa.accountCode} value={coa.accountCode}>
                          [{coa.accountCode}] {coa.accountName}
                        </option>
                      ))}
                  </select>
                </div>

                {/* QRIS Receivable */}
                <div className={subCardClass}>
                  <label className={labelClass}>{ms.coaMapQrisClearing}</label>
                  <select
                    disabled={isReadOnlyPolicyRole}
                    value={coaConfig.qrisClearingAccountCode}
                    onChange={(e) => {
                      const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                      setCoaConfig({
                        ...coaConfig,
                        qrisClearingAccountCode: e.target.value,
                        qrisClearingAccountName: found?.accountName || 'QRIS Clearing',
                      });
                    }}
                    className={`w-full ${inputClass} disabled:opacity-60`}
                  >
                    {chartOfAccounts
                      .filter((c) => c.category === 'Asset')
                      .map((coa) => (
                        <option key={coa.accountCode} value={coa.accountCode}>
                          [{coa.accountCode}] {coa.accountName}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Card / EDC Clearing */}
                <div className={subCardClass}>
                  <label className={labelClass}>{ms.coaMapEdcClearing}</label>
                  <select
                    disabled={isReadOnlyPolicyRole}
                    value={coaConfig.edcClearingAccountCode}
                    onChange={(e) => {
                      const found = chartOfAccounts.find((c) => c.accountCode === e.target.value);
                      setCoaConfig({
                        ...coaConfig,
                        edcClearingAccountCode: e.target.value,
                        edcClearingAccountName: found?.accountName || 'EDC Card Clearing',
                      });
                    }}
                    className={`w-full ${inputClass} disabled:opacity-60`}
                  >
                    {chartOfAccounts
                      .filter((c) => c.category === 'Asset')
                      .map((coa) => (
                        <option key={coa.accountCode} value={coa.accountCode}>
                          [{coa.accountCode}] {coa.accountName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Live Double-Entry Preview Box */}
            <div className="p-4 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-accent-soft)]">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 gm-icon-accent" />
                <span className={`text-xs font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {ms.coaMapPreviewTitle}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="p-3 bg-white dark:bg-[#06100D] rounded-lg border border-gray-200 dark:border-[#1A312A]/80 space-y-1">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">{ms.coaMapPreviewRevHeading}</div>
                  <div className="text-emerald-700 dark:text-emerald-400">{ms.coaMapDebit} [{coaConfig.cashClearingAccountCode}] {coaConfig.cashClearingAccountName}: Rp 100.000</div>
                  <div className="text-teal-700 dark:text-teal-400 pl-4">{ms.coaMapCredit} [{coaConfig.posRevenueAccountCode}] {coaConfig.posRevenueAccountName}: Rp 100.000</div>
                </div>
                <div className="p-3 bg-white dark:bg-[#06100D] rounded-lg border border-gray-200 dark:border-[#1A312A]/80 space-y-1">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">{ms.coaMapPreviewCogsHeading}</div>
                  <div className="text-amber-700 dark:text-amber-400">{ms.coaMapDebit} [{coaConfig.cogsAccountCode}] {coaConfig.cogsAccountName}: Rp 62.000</div>
                  <div className="text-blue-700 dark:text-blue-400 pl-4">{ms.coaMapCredit} [{coaConfig.inventoryAssetAccountCode}] {coaConfig.inventoryAssetAccountName}: Rp 62.000</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Manual COA Create / Edit Modal */}
      {isAddingCoa && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
          onClick={() => {
            setIsAddingCoa(false);
            setEditingCoa(null);
          }}
        >
          <div 
            className={`${cardClass} max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto gm-modal-pop`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {editingCoa ? ms.coaModalEditTitle : ms.coaModalCreateTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddingCoa(false);
                  setEditingCoa(null);
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isLight ? 'hover:bg-gray-100 text-gray-500' : 'hover:bg-[#132822] text-slate-400'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCoaAccount} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{ms.coaModalCodeLabel}</label>
                  <input
                    type="text"
                    required
                    disabled={!!editingCoa}
                    value={newCoaCode}
                    onChange={(e) => setNewCoaCode(e.target.value)}
                    placeholder={ms.coaModalCodePlaceholder}
                    className={`w-full ${inputClass} font-mono disabled:opacity-60`}
                  />
                </div>
                <div>
                  <label className={labelClass}>{ms.coaModalCatLabel}</label>
                  <select
                    value={newCoaCategory}
                    onChange={(e) => setNewCoaCategory(e.target.value as any)}
                    className={`w-full ${inputClass}`}
                  >
                    <option value="Asset">{ms.coaCatAsset}</option>
                    <option value="Liability">{ms.coaCatLiability}</option>
                    <option value="Equity">{ms.coaCatEquity}</option>
                    <option value="Revenue">{ms.coaCatRevenue}</option>
                    <option value="Expense">{ms.coaCatExpense}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={labelClass}>{ms.coaModalNameLabel}</label>
                <input
                  type="text"
                  required
                  value={newCoaName}
                  onChange={(e) => setNewCoaName(e.target.value)}
                  placeholder={ms.coaModalNamePlaceholder}
                  className={`w-full ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{ms.coaModalNormalBalLabel}</label>
                  <select
                    value={newCoaNormalBal}
                    onChange={(e) => setNewCoaNormalBal(e.target.value as any)}
                    className={`w-full ${inputClass}`}
                  >
                    <option value="Debit">{ms.coaModalDebit}</option>
                    <option value="Credit">{ms.coaModalCredit}</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{ms.coaModalBalLabel}</label>
                  <CurrencyIdrInput
                    min={0}
                    value={newCoaBalance}
                    onChange={(val) => setNewCoaBalance(val)}
                    className={`w-full ${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>{ms.coaModalScopeLabel}</label>
                <select
                  value={newCoaStore}
                  onChange={(e) => setNewCoaStore(e.target.value)}
                  className={`w-full ${inputClass}`}
                >
                  <option value="CONSOLIDATED">{ms.coaModalScopeConsolidated}</option>
                  {storeOutlets.map((st) => (
                    <option key={st.storeId} value={st.storeId}>
                      {st.storeName} ({st.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>{ms.coaModalDescLabel}</label>
                <textarea
                  rows={2}
                  value={newCoaDesc}
                  onChange={(e) => setNewCoaDesc(e.target.value)}
                  placeholder={ms.coaModalDescPlaceholder}
                  className={`w-full ${inputClass}`}
                />
              </div>

              <div className={`flex justify-end gap-2 pt-3 border-t ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingCoa(false);
                    setEditingCoa(null);
                  }}
                  className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isLight ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100' : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                  }`}
                >
                  {ms.coaModalCancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isSavingAccount}
                  className="px-4 py-2 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSavingAccount ? ms.coaModalSavingBtn : editingCoa ? ms.coaModalUpdateBtn : ms.coaModalCreateBtn}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  )}

      {/* ========================================================================= */}
      {/* 2. POS & CHECKOUT RULES CONFIGURATION TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'pos' && (
        <div className="space-y-6 animate-fadeIn">
          {isMasterUsersPos && (
            <>
              {canViewBranchMonitor ? (
                userManagementSection
              ) : (
                <div
                  className={`${cardClass} p-5 flex items-start gap-3 text-xs ${
                    isLight ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      {ms.usrOwnerOnlyBannerTitle}
                    </p>
                    <p className="text-[11px] mt-0.5">
                      {ms.usrOwnerOnlyBannerDesc}
                    </p>
                  </div>
                </div>
              )}
              {posDeviceQrisCard}
            </>
          )}
          {!isMasterUsersPos && (
            <>
              {isReadOnlyPolicyRole && (
                <div className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs ${
                  isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/30 border-amber-800/40 text-amber-200'
                }`}>
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>{ms.posRulesReadOnlyBannerStrong}</strong> {ms.posRulesReadOnlyBannerDesc}
                  </span>
                </div>
              )}
              <div className={`${cardClass} p-5 sm:p-6 space-y-6`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-[#1A312A]/80">
              <div>
                <h2 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                  <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  {ms.posRulesTitle}
                </h2>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {ms.posRulesDesc}
                </p>
              </div>

              <button
                onClick={handleSavePosConfig}
                disabled={isSavingPos || isReadOnlyPolicyRole}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer self-start sm:self-auto"
              >
                {isSavingPos ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isReadOnlyPolicyRole ? ms.coaReadOnlyMapping : isEn ? 'Save POS Configuration' : 'Simpan Konfigurasi POS'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* Cash Rounding Rule */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-indigo-700 dark:text-indigo-400 font-bold text-xs">
                  <Sliders className="w-4 h-4" />
                  <span>Cash Currency Rounding Engine</span>
                </div>
                <label className={labelClass}>Rounding Method</label>
                <select
                  disabled={isReadOnlyPolicyRole}
                  value={posConfig.roundingRule}
                  onChange={(e) => setPosConfig({ ...posConfig, roundingRule: e.target.value as PosRoundingRule })}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                >
                  <option value="none">No Rounding (Exact to Rp 1)</option>
                  <option value="nearest_100">Round to Nearest Rp 100 (Standard Retail)</option>
                  <option value="nearest_500">Round to Nearest Rp 500 (Indonesian Coin standard)</option>
                  <option value="nearest_1000">Round to Nearest Rp 1.000</option>
                  <option value="ceil_1000">Ceiling Up to Next Rp 1.000</option>
                </select>
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  Eliminates cashier coin shortage friction during high-volume physical checkout.
                </p>
              </div>

              {/* PPN / Value-Added Tax Rate */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-teal-700 dark:text-teal-400 font-bold text-xs">
                  <Percent className="w-4 h-4" />
                  <span>Value-Added Tax (PPN / VAT)</span>
                </div>
                <label className={labelClass}>Tax Rate (%)</label>
                <div className="flex items-center gap-2">
                  <QuantityInput
                    allowDecimal
                    min={0}
                    max={30}
                    disabled={isReadOnlyPolicyRole}
                    value={posConfig.ppnTaxPercent}
                    onChange={(val) => setPosConfig({ ...posConfig, ppnTaxPercent: Math.max(0, val) })}
                    className={`w-28 ${inputClass} disabled:opacity-60`}
                  />
                  <span className="text-xs font-bold text-gray-500">% Standard PPN</span>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="taxInclusiveCheck"
                    disabled={isReadOnlyPolicyRole}
                    checked={posConfig.isTaxInclusive}
                    onChange={(e) => setPosConfig({ ...posConfig, isTaxInclusive: e.target.checked })}
                    className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                  />
                  <label htmlFor="taxInclusiveCheck" className={`text-xs ${isLight ? 'text-gray-700' : 'text-slate-400'}`}>
                    Prices displayed are tax-inclusive
                  </label>
                </div>
              </div>

              {/* Cashier Manual Discount Limit */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-amber-700 dark:text-amber-400 font-bold text-xs">
                  <DollarSign className="w-4 h-4" />
                  <span>Cashier Discount Governance</span>
                </div>
                <label className={labelClass}>Max Cashier Manual Discount</label>
                <div className="flex items-center gap-2">
                  <QuantityInput
                    allowDecimal
                    min={0}
                    max={50}
                    disabled={isReadOnlyPolicyRole}
                    value={posConfig.maxCashierDiscountPercent}
                    onChange={(val) => setPosConfig({ ...posConfig, maxCashierDiscountPercent: Math.max(0, val) })}
                    className={`w-28 ${inputClass} disabled:opacity-60`}
                  />
                  <span className="text-xs font-bold text-gray-500">% without Manager PIN</span>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="managerPinCheck"
                    disabled={isReadOnlyPolicyRole}
                    checked={posConfig.requireManagerPinForVoid}
                    onChange={(e) => setPosConfig({ ...posConfig, requireManagerPinForVoid: e.target.checked })}
                    className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                  />
                  <label htmlFor="managerPinCheck" className={`text-xs ${isLight ? 'text-gray-700' : 'text-slate-400'}`}>
                    Require Manager PIN for item void
                  </label>
                </div>
              </div>

              {/* Near-Expiry Vivo Markdown Automation */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-rose-700 dark:text-rose-400 font-bold text-xs">
                  <Clock className="w-4 h-4" />
                  <span>Near-Expiry (Vivo Batch) Discount</span>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="checkbox"
                    id="enableVivoCheck"
                    disabled={isReadOnlyPolicyRole}
                    checked={posConfig.enableVivoNearExpiryDiscount}
                    onChange={(e) => setPosConfig({ ...posConfig, enableVivoNearExpiryDiscount: e.target.checked })}
                    className="w-4 h-4 text-[#0F4C3A] rounded disabled:opacity-50"
                  />
                  <label htmlFor="enableVivoCheck" className={`text-xs font-semibold ${isLight ? 'text-gray-800' : 'text-slate-200'}`}>
                    Enable Automatic Vivo Clearance
                  </label>
                </div>
                <label className={labelClass}>Clearance Discount Rate (%)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={5}
                    max={75}
                    disabled={isReadOnlyPolicyRole || !posConfig.enableVivoNearExpiryDiscount}
                    value={posConfig.vivoNearExpiryDiscountPercent}
                    onChange={(e) => setPosConfig({ ...posConfig, vivoNearExpiryDiscountPercent: Math.max(5, Number(e.target.value) || 25) })}
                    className={`w-28 ${inputClass} disabled:opacity-50`}
                  />
                  <span className="text-xs text-gray-500">applied to ≤3 day batches</span>
                </div>
              </div>

              {/* Cash Drawer Opening Float */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
                  <Boxes className="w-4 h-4" />
                  <span>Shift Cash Drawer Float</span>
                </div>
                <label className={labelClass}>Morning Starting Float (IDR)</label>
                <CurrencyIdrInput
                  min={0}
                  disabled={isReadOnlyPolicyRole}
                  value={posConfig.cashDrawerFloatIDR}
                  onChange={(val) => setPosConfig({ ...posConfig, cashDrawerFloatIDR: Math.max(0, val) })}
                  className={`w-full ${inputClass} disabled:opacity-60`}
                />
                <p className={`text-[11px] mt-2 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  Formatted: {formatIDR(posConfig.cashDrawerFloatIDR)} per register.
                </p>
              </div>

              {/* Customer Loyalty Points Multiplier */}
              <div className={subCardClass}>
                <div className="flex items-center gap-2 mb-2 text-violet-700 dark:text-violet-400 font-bold text-xs">
                  <Sparkles className="w-4 h-4" />
                  <span>Customer Loyalty Rewards</span>
                </div>
                <label className={labelClass}>Points Earning Rate</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    disabled={isReadOnlyPolicyRole}
                    value={posConfig.loyaltyPointsPer1000IDR}
                    onChange={(e) => setPosConfig({ ...posConfig, loyaltyPointsPer1000IDR: Math.max(1, Number(e.target.value) || 1) })}
                    className={`w-28 ${inputClass} disabled:opacity-60`}
                  />
                  <span className="text-xs text-gray-500">GrocePoint per Rp 1.000 spent</span>
                </div>
              </div>
            </div>

            {/* Receipt Footer Customizer */}
            <div className={subCardClass}>
              <label className={labelClass}>Custom Store Receipt Footer Notice</label>
              <input
                type="text"
                disabled={isReadOnlyPolicyRole}
                value={posConfig.storeReceiptFooterText}
                onChange={(e) => setPosConfig({ ...posConfig, storeReceiptFooterText: e.target.value })}
                placeholder="e.g. Thank you for shopping with GroceMart! Follow @grocemart for farm updates."
                className={`w-full ${inputClass} disabled:opacity-60`}
              />
            </div>
          </div>
          {posDeviceQrisCard}
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2B. ADVANCED PROMOTION & LOYALTY ENGINE TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'promotions' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header Card */}
          <div className={`${cardClass} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-[#1A312A]/80">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 uppercase tracking-wide">
                    <Sparkles className="w-3.5 h-3.5" />
                    Central Rule Engine
                  </span>
                  <span className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                    Dynamic Cart &amp; POS Evaluation
                  </span>
                </div>
                <h2 className={`text-lg font-bold mt-1.5 ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                  Promotion &amp; Member Loyalty Rule Engine
                </h2>
                <p className={`text-xs mt-0.5 max-w-2xl ${isLight ? 'text-gray-600' : 'text-slate-400'}`}>
                  Manage centralized retail discounts including BOGO (Buy 2 Get 1 Free), seasonal coupons, member tier perks, and category bundles. Rules evaluate dynamically at checkout without altering master inventory prices.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {canManagePromotions && (
                  <button
                    type="button"
                    onClick={() => setIsCreatingPromo(true)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0c3e2f] text-white flex items-center gap-2 cursor-pointer shadow-xs transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Promotion Rule</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick KPI Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-amber-50/40 border-amber-200/80' : 'bg-amber-950/20 border-amber-800/50'}`}>
                <div className={`text-xs font-medium ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>Active Rules</div>
                <div className="text-2xl font-black mt-1 text-amber-700 dark:text-amber-300">
                  {promotions.filter((r) => r.active).length}
                </div>
                <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>Live across outlets</div>
              </div>

              <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-emerald-50/40 border-emerald-200/80' : 'bg-emerald-950/20 border-emerald-800/50'}`}>
                <div className={`text-xs font-medium ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>BOGO Deals</div>
                <div className="text-2xl font-black mt-1 text-emerald-700 dark:text-emerald-300">
                  {promotions.filter((r) => r.type === 'BOGO' && r.active).length}
                </div>
                <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>Buy X Get Y Bundles</div>
              </div>

              <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-blue-50/40 border-blue-200/80' : 'bg-blue-950/20 border-blue-800/50'}`}>
                <div className={`text-xs font-medium ${isLight ? 'text-blue-800' : 'text-blue-300'}`}>VIP Loyalty Tiers</div>
                <div className="text-2xl font-black mt-1 text-blue-700 dark:text-blue-300">
                  {promotions.filter((r) => r.type === 'MEMBER_TIER' && r.active).length}
                </div>
                <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>Silver, Gold, Platinum</div>
              </div>

              <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-violet-50/40 border-violet-200/80' : 'bg-violet-950/20 border-violet-800/50'}`}>
                <div className={`text-xs font-medium ${isLight ? 'text-violet-800' : 'text-violet-300'}`}>Redemptions</div>
                <div className="text-2xl font-black mt-1 text-violet-700 dark:text-violet-300">
                  {promotions.reduce((sum, r) => sum + (r.usageCount || 0), 0).toLocaleString('id-ID')}
                </div>
                <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>Customer claims logged</div>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                {(['ALL', 'BOGO', 'PERCENTAGE_DISCOUNT', 'FIXED_DISCOUNT', 'MEMBER_TIER', 'CATEGORY_BUNDLE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPromoTypeFilter(t)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      promoTypeFilter === t
                        ? 'bg-[#0F4C3A] text-white shadow-xs'
                        : isLight
                        ? 'text-gray-600 hover:bg-gray-100'
                        : 'text-slate-400 hover:bg-[#0B1714]/90'
                    }`}
                  >
                    {t === 'ALL'
                      ? 'All Rules'
                      : t === 'PERCENTAGE_DISCOUNT'
                      ? 'Coupons (%)'
                      : t === 'FIXED_DISCOUNT'
                      ? 'Coupons (IDR)'
                      : t === 'MEMBER_TIER'
                      ? 'VIP Loyalty'
                      : t === 'CATEGORY_BUNDLE'
                      ? 'Category Bundles'
                      : 'BOGO'}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-slate-400'}`} />
                <input
                  type="text"
                  value={promoSearch}
                  onChange={(e) => setPromoSearch(e.target.value)}
                  placeholder="Search code, name, SKU..."
                  className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-xl ${inputClass}`}
                />
              </div>
            </div>
          </div>

          {/* Promotion Rules Table */}
          <div className={`${cardClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b text-[10px] uppercase font-bold tracking-wider ${
                    isLight ? 'bg-gray-50 border-gray-200 text-gray-500' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-400'
                  }`}>
                    <th className="py-3 px-4">Coupon Code &amp; Rule</th>
                    <th className="py-3 px-4">Rule Type</th>
                    <th className="py-3 px-4">Target Scope</th>
                    <th className="py-3 px-4">Benefit / Discount</th>
                    <th className="py-3 px-4">Spend Condition</th>
                    <th className="py-3 px-4 text-center">Usage Count</th>
                    <th className="py-3 px-4 text-center">Live Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#1A312A]/80">
                  {promotions
                    .filter((r) => (promoTypeFilter === 'ALL' ? true : r.type === promoTypeFilter))
                    .filter((r) =>
                      promoSearch
                        ? r.name.toLowerCase().includes(promoSearch.toLowerCase()) ||
                          r.code.toLowerCase().includes(promoSearch.toLowerCase()) ||
                          r.targetValue.toLowerCase().includes(promoSearch.toLowerCase())
                        : true
                    )
                    .map((rule) => {
                      return (
                        <tr key={rule.id} className={`hover:bg-gray-50/50 dark:hover:bg-[#0B1714]/60 transition-colors ${!rule.active ? 'opacity-60' : ''}`}>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center whitespace-nowrap font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0B1714]/90 border border-slate-200 dark:border-[#1A312A]/80 text-[#0F4C3A] dark:text-emerald-400">
                                {rule.code}
                              </span>
                              <div className="font-semibold text-gray-900 dark:text-slate-100">
                                {rule.name}
                              </div>
                            </div>
                            <div className={`text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>
                              {rule.description}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              rule.type === 'BOGO'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                : rule.type === 'MEMBER_TIER'
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                                : rule.type === 'CATEGORY_BUNDLE'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                : 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                            }`}>
                              {rule.type.replace(/_/g, ' ')}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-mono text-xs text-gray-800 dark:text-slate-200">
                              {rule.targetType}: <strong className="text-[#0F4C3A] dark:text-emerald-400">{rule.targetValue}</strong>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-xs text-emerald-600 dark:text-emerald-400">
                              {rule.type === 'BOGO'
                                ? `Buy ${rule.buyQty} Get ${rule.getQty} Free`
                                : rule.discountPercent
                                ? `${rule.discountPercent}% Off`
                                : rule.discountAmountIDR
                                ? `-${formatIDR(rule.discountAmountIDR)}`
                                : '-'}
                            </div>
                            {rule.memberTier && (
                              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                {rule.memberTier} VIP Tier Only
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 font-mono text-[11px] text-gray-700 dark:text-slate-300">
                            {rule.minOrderSubtotalIDR ? `Min ${formatIDR(rule.minOrderSubtotalIDR)}` : 'No Min Spend'}
                          </td>

                          <td className="py-3.5 px-4 text-center font-bold font-mono text-xs text-gray-900 dark:text-slate-100">
                            {rule.usageCount || 0}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              disabled={!canManagePromotions}
                              onClick={() => handleTogglePromoActive(rule)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                                rule.active
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-200 dark:bg-[#0B1714]/90 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {rule.active ? 'ACTIVE' : 'PAUSED'}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              disabled={!canManagePromotions}
                              onClick={() => handleDeletePromo(rule.id)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              title={canManagePromotions ? 'Deactivate rule' : 'Read-Only for your role'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Create Promotion Rule Modal */}
          {isCreatingPromo && typeof document !== 'undefined' && createPortal(
            <div 
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
              onClick={() => setIsCreatingPromo(false)}
            >
              <div 
                className={`${cardClass} max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto gm-modal-pop`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#1A312A]/80 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>New Promotion Rule</h3>
                      <p className={`text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>GroceMart Retail Discount &amp; Loyalty Engine</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreatingPromo(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSavePromo} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                        Promotion Name *
                      </label>
                      <input
                        type="text"
                        value={newPromoName}
                        onChange={(e) => setNewPromoName(e.target.value)}
                        placeholder="e.g. Organic Salad 25% Off"
                        required
                        className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                        Coupon Code *
                      </label>
                      <input
                        type="text"
                        value={newPromoCode}
                        onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                        placeholder="e.g. SALAD25"
                        required
                        className={`w-full px-3 py-2 rounded-xl font-mono uppercase ${inputClass}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                        Rule Type
                      </label>
                      <select
                        value={newPromoType}
                        onChange={(e) => setNewPromoType(e.target.value as PromotionType)}
                        className={`w-full px-3 py-2 rounded-xl font-semibold cursor-pointer ${inputClass}`}
                      >
                        <option value="PERCENTAGE_DISCOUNT">Percentage Discount (%)</option>
                        <option value="FIXED_DISCOUNT">Fixed Spend Discount (IDR)</option>
                        <option value="BOGO">BOGO (Buy X Get Y Free)</option>
                        <option value="MEMBER_TIER">Member Loyalty Tier Discount</option>
                        <option value="CATEGORY_BUNDLE">Category Bundle Discount</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                        Target Type
                      </label>
                      <select
                        value={newPromoTargetType}
                        onChange={(e) => setNewPromoTargetType(e.target.value as any)}
                        className={`w-full px-3 py-2 rounded-xl font-semibold cursor-pointer ${inputClass}`}
                      >
                        <option value="ALL">Entire Basket (ALL)</option>
                        <option value="CATEGORY">Specific Category</option>
                        <option value="SKU">Specific Product SKU</option>
                      </select>
                    </div>
                  </div>

                  {newPromoTargetType !== 'ALL' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                        Target Value ({newPromoTargetType === 'CATEGORY' ? 'Category Name' : 'Product SKU'})
                      </label>
                      {newPromoTargetType === 'CATEGORY' ? (
                        <select
                          value={newPromoTargetValue}
                          onChange={(e) => setNewPromoTargetValue(e.target.value)}
                          className={`w-full px-3 py-2 rounded-xl font-semibold cursor-pointer ${inputClass}`}
                        >
                          <option value="produce">produce (Fresh Organic Produce)</option>
                          <option value="meat_seafood">meat_seafood (Butchery &amp; Prime Seafood)</option>
                          <option value="dairy_eggs">dairy_eggs (Artisan Dairy &amp; Poultry Eggs)</option>
                          <option value="bakery">bakery (Fresh Hearth Bakery)</option>
                          <option value="pantry_coffee">pantry_coffee (Organic Pantry &amp; Coffee)</option>
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={newPromoTargetValue}
                          onChange={(e) => setNewPromoTargetValue(e.target.value)}
                          placeholder="e.g. SKU-PRD-002"
                          className={`w-full px-3 py-2 rounded-xl font-mono ${inputClass}`}
                        />
                      )}
                    </div>
                  )}

                  {/* Dynamic Benefit Fields based on Type */}
                  {newPromoType === 'PERCENTAGE_DISCOUNT' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Discount %</label>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={newPromoDiscountPercent}
                          onChange={(e) => setNewPromoDiscountPercent(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Min Spend (IDR)</label>
                        <input
                          type="number"
                          step={10000}
                          value={newPromoMinSpend}
                          onChange={(e) => setNewPromoMinSpend(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                        />
                      </div>
                    </div>
                  )}

                  {newPromoType === 'BOGO' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Buy Quantity</label>
                        <input
                          type="number"
                          min={1}
                          value={newPromoBuyQty}
                          onChange={(e) => setNewPromoBuyQty(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Get Free Units</label>
                        <input
                          type="number"
                          min={1}
                          value={newPromoGetQty}
                          onChange={(e) => setNewPromoGetQty(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                        />
                      </div>
                    </div>
                  )}

                  {newPromoType === 'MEMBER_TIER' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Required VIP Tier</label>
                        <select
                          value={newPromoMemberTier}
                          onChange={(e) => setNewPromoMemberTier(e.target.value as MemberLoyaltyTier)}
                          className={`w-full px-3 py-2 rounded-xl font-semibold cursor-pointer ${inputClass}`}
                        >
                          <option value="SILVER">SILVER (5% Default)</option>
                          <option value="GOLD">GOLD (10% Default)</option>
                          <option value="PLATINUM">PLATINUM (15% Default)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Tier Discount %</label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={newPromoDiscountPercent}
                          onChange={(e) => setNewPromoDiscountPercent(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={newPromoDesc}
                      onChange={(e) => setNewPromoDesc(e.target.value)}
                      placeholder="Public terms or details displayed on receipt/storefront"
                      className={`w-full px-3 py-2 rounded-xl ${inputClass}`}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-[#1A312A]/80">
                    <button
                      type="button"
                      onClick={() => setIsCreatingPromo(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-[#132822] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingPromo}
                      className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0c3e2f] text-white flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      {isSavingPromo && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                      <span>Activate Promotion Rule</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. INVENTORY BULK IMPORT & STOCK OPNAME TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'import_opname' && (
        <div className="space-y-3 animate-fadeIn">
          {/* Inner Tab Pill Toggle (hidden when rendered via direct opnameSectionMode to prevent nested tab bloat) */}
          {!opnameSectionMode && (
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 dark:border-[#1A312A]/80 pb-3">
            <button
              onClick={() => setOpnameSubTab('stocktake')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                opnameSubTab === 'stocktake'
                  ? 'bg-[#0F4C3A] text-white shadow-2xs'
                  : isLight
                  ? 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                  : 'bg-[#0B1714]/90 text-slate-300 border border-[#1A312A]/80 hover:bg-[#132822]'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>{inv.opnameTabStocktake}</span>
            </button>

            {canBulkImportStock && (
              <button
                data-testid="opname-bulk-import-tab"
                onClick={() => setOpnameSubTab('bulk_import')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                  opnameSubTab === 'bulk_import'
                    ? 'bg-[#0F4C3A] text-white shadow-2xs'
                    : isLight
                    ? 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                    : 'bg-[#0B1714]/90 text-slate-300 border border-[#1A312A]/80 hover:bg-[#132822]'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{inv.opnameTabBulkImport}</span>
              </button>
            )}
          </div>
          )}

          {/* 3A: PHYSICAL STOCK OPNAME (STOCKTAKE) */}
          {opnameSubTab === 'stocktake' && (
            <div className="space-y-6">
              {/* Audit Mode Switcher: Standard Reconciliation vs Blind Cycle Count (Anti-Fraud) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
                <div className={`inline-flex items-center gap-1 p-1 rounded-xl border w-fit ${isLight ? 'bg-gray-100/80 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                  {!isWarehouseStaff && (
                    <button
                      type="button"
                      data-testid="opname-mode-standard-btn"
                      onClick={() => setOpnameAuditMode('standard')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                        opnameAuditMode === 'standard'
                          ? 'bg-[#0F4C3A] text-white shadow-xs'
                          : isLight
                          ? 'text-gray-700 hover:text-gray-900'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      <Boxes className="w-3.5 h-3.5" />
                      <span>{inv.opnameModeStandard}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="opname-mode-blind-btn"
                    onClick={() => setOpnameAuditMode('blind')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                      opnameAuditMode === 'blind'
                        ? 'bg-[#0F4C3A] text-white shadow-xs'
                        : isLight
                        ? 'text-gray-700 hover:text-gray-900'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{inv.opnameModeBlind}</span>
                  </button>
                </div>

                {opnameAuditMode === 'blind' && (() => {
                  const lockedOutlet =
                    storeOutlets.find((st) => st.storeId === lockedBranchId) ||
                    storeOutlets.find((st) => st.storeId === opnameStoreId);
                  return (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-semibold whitespace-nowrap ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                        {inv.opnameTargetOutlet}
                      </span>
                      {isOpnameStoreLocked ? (
                        <span
                          data-testid="opname-store-locked-pill"
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl font-bold border whitespace-nowrap ${
                            isLight
                              ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A]'
                              : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                          }`}
                        >
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>{lockedOutlet ? `${lockedOutlet.storeName} (${lockedOutlet.city})` : lockedBranchId}</span>
                        </span>
                      ) : (
                        <select
                          value={opnameStoreId}
                          onChange={(e) => setOpnameStoreId(e.target.value)}
                          className={`px-3 py-1.5 text-xs rounded-xl font-bold min-w-[260px] ${inputClass}`}
                        >
                          {storeOutlets.map((st) => (
                            <option key={st.storeId} value={st.storeId}>
                              {st.storeName} ({st.city})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })()}
              </div>

              {opnameAuditMode === 'blind' ? (
                <BlindOpnamePanel
                  theme={theme}
                  selectedStoreId={isOpnameStoreLocked ? lockedBranchId : opnameStoreId}
                  storeOutlets={storeOutlets}
                  activeStaffSession={activeStaffSession}
                  onRefreshData={onRefreshData}
                  onShowToast={onShowToast}
                />
              ) : (
                <>
                  <div className={`${cardClass} p-5 sm:p-6 space-y-5`}>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                    <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                      <Boxes className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      {inv.opnameTitle}
                    </h3>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                      {isWarehouseStaff ? inv.opnameSubtitleOps : inv.opnameSubtitleGl}
                    </p>
                  </div>

                  {/* Store Outlet Selector */}
                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    <span className={`text-xs font-semibold whitespace-nowrap ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                      {inv.opnameSelectStore}
                    </span>
                    {isOpnameStoreLocked ? (
                      <span
                        data-testid="opname-store-locked-pill"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl font-bold border whitespace-nowrap ${
                          isLight
                            ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A]'
                            : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                        }`}
                      >
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>
                          {(() => {
                            const lockedOutlet = storeOutlets.find((st) => st.storeId === lockedBranchId);
                            return lockedOutlet ? `${lockedOutlet.storeName} (${lockedOutlet.city})` : lockedBranchId;
                          })()}
                        </span>
                      </span>
                    ) : (
                      <select
                        value={opnameStoreId}
                        onChange={(e) => setOpnameStoreId(e.target.value)}
                        className={`px-3 py-1.5 text-xs rounded-xl font-bold min-w-[260px] ${inputClass}`}
                      >
                        {storeOutlets.map((st) => (
                          <option key={st.storeId} value={st.storeId}>
                            {st.storeName} ({st.city})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Stocktake Metric Stat Cards (Dynamic Surplus & Deficit Breakdown) */}
                {(() => {
                  const safeSurplusQty = safeZero(Number(opnameStats.totalSurplusQty.toFixed(2)));
                  const safeDeficitQty = safeZero(Number(opnameStats.totalDeficitQty.toFixed(2)));
                  const safeNetQty = safeZero(Number(opnameStats.netVarianceQty.toFixed(2)));
                  const pendingApprovalCount = opnameSessions.filter(
                    (s) => s.status === 'PENDING_APPROVAL'
                  ).length;

                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
                      <div className={subCardClass}>
                        <span className="text-[11px] text-gray-500 font-semibold block">{inv.opnameSystemBookCount}</span>
                        <span className={`text-base sm:text-lg font-bold font-mono mt-1 block ${isLight ? 'text-gray-900' : 'text-white'}`}>
                          {safeZero(opnameStats.totalSys)} {inv.opnameUnitsLabel}
                        </span>
                        <span className="text-[10px] text-gray-400">{inv.opnameTotalRegistered}</span>
                      </div>

                      <div className={subCardClass}>
                        <span className="text-[11px] text-gray-500 font-semibold block">{inv.opnamePhysicalCounted}</span>
                        <span className="text-base sm:text-lg font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 block">
                          {safeZero(opnameStats.totalCounted)} {inv.opnameUnitsLabel}
                        </span>
                        <span className="text-[10px] text-gray-400">{inv.opnameAuditorVerified}</span>
                      </div>

                      <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-emerald-50/60 border-emerald-200' : 'bg-emerald-950/20 border-emerald-800/40'}`}>
                        <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold block flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                          {inv.opnameSurplusLabel}
                        </span>
                        <span className="text-base sm:text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1 block">
                          {safeSurplusQty > 0 ? `+${safeSurplusQty}` : '0'} {inv.opnameUnitsLabel}
                        </span>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium block">
                          {opnameStats.surplusCount} {inv.opnameSkusLabel}
                          {!isWarehouseStaff ? ` (+${formatIDR(safeZero(opnameStats.totalSurplusIDR))})` : ''}
                        </span>
                      </div>

                      <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-rose-50/60 border-rose-200' : 'bg-rose-950/20 border-rose-800/40'}`}>
                        <span className="text-[11px] text-rose-800 dark:text-rose-300 font-bold block flex items-center gap-1">
                          <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
                          {inv.opnameDeficitLabel}
                        </span>
                        <span className="text-base sm:text-lg font-bold font-mono text-rose-600 dark:text-rose-400 mt-1 block">
                          {safeDeficitQty > 0 ? `-${safeDeficitQty}` : '0'} {inv.opnameUnitsLabel}
                        </span>
                        <span className="text-[10px] text-rose-700 dark:text-rose-300 font-medium block">
                          {opnameStats.shortageCount} {inv.opnameSkusLabel}
                          {!isWarehouseStaff
                            ? ` (${safeZero(opnameStats.totalDeficitIDR) > 0 ? `-${formatIDR(safeZero(opnameStats.totalDeficitIDR))}` : formatIDR(0)})`
                            : ''}
                        </span>
                      </div>

                      {isWarehouseStaff ? (
                        <div className={subCardClass} data-testid="opname-pending-approval-card">
                          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold block">
                            {inv.opnamePendingApproval}
                          </span>
                          <span className="text-base sm:text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 block">
                            {pendingApprovalCount}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {inv.opnamePendingApprovalHint}
                          </span>
                        </div>
                      ) : (
                        <div className={subCardClass} data-testid="opname-net-gl-card">
                          <span className="text-[11px] text-gray-500 font-semibold block">{inv.opnameNetGlVariance}</span>
                          <span
                            className={`text-base sm:text-lg font-bold font-mono mt-1 block ${
                              opnameStats.netFinancialIDR < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : opnameStats.netFinancialIDR > 0
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatIDR(safeZero(opnameStats.netFinancialIDR))}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {safeNetQty > 0 ? `+${safeNetQty}` : safeNetQty} {inv.opnameNetUnitsLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Search, Zone/Category Partition & Barcode Scanner Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-[#1A312A]/80">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={opnameSearch}
                        onChange={(e) => setOpnameSearch(e.target.value)}
                        placeholder={inv.opnameSearchPlaceholder}
                        className={`pl-8 pr-3 py-1.5 text-xs rounded-xl w-44 ${inputClass}`}
                      />
                    </div>

                    <select
                      value={opnameCategoryFilter}
                      onChange={(e) => setOpnameCategoryFilter(e.target.value)}
                      className={`px-3 py-1.5 text-xs rounded-xl ${inputClass}`}
                    >
                      <option value="ALL">{inv.opnameAllCategories}</option>
                      <option value="produce">Fresh Produce</option>
                      <option value="meat_seafood">Meat &amp; Seafood</option>
                      <option value="dairy_eggs">Dairy &amp; Eggs</option>
                      <option value="bakery">Bakery</option>
                      <option value="pantry_coffee">Pantry &amp; Coffee</option>
                    </select>

                    <select
                      value={opnameZoneFilter}
                      onChange={(e) => setOpnameZoneFilter(e.target.value)}
                      className={`px-3 py-1.5 text-xs rounded-xl font-mono ${inputClass}`}
                    >
                      <option value="ALL">{inv.opnameAllZones}</option>
                      {opnameAvailableZones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 text-[11px] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPartialCycleMode}
                        onChange={(e) => setIsPartialCycleMode(e.target.checked)}
                        className="rounded border-gray-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
                      />
                      <span>{inv.opnamePartialCyclePrefix} ({filteredOpnameTiers.length}/{opnameStoreTiers.length} {inv.opnameSkusLabel})</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowOpnameCameraScanner(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        isLight
                          ? 'bg-white border-[#0F4C3A] text-[#0F4C3A] hover:bg-emerald-50'
                          : 'bg-[#0B1714]/90 border-emerald-700/70 text-emerald-300 hover:bg-[#132822]'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{inv.opnameCameraScanBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowOpnameBarcodeScanner((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        showOpnameBarcodeScanner
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : isLight
                          ? 'bg-white border-emerald-300 text-[#0F4C3A] hover:bg-emerald-50'
                          : 'bg-[#0B1714]/90 border-emerald-700 text-emerald-300 hover:bg-[#132822]'
                      }`}
                    >
                      <Barcode className="w-3.5 h-3.5" />
                      <span>{showOpnameBarcodeScanner ? inv.opnameHideScannerBtn : inv.opnameQuickScanBtn}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const resetCounts: Record<string, number> = {};
                        filteredOpnameTiers.forEach((t) => {
                          resetCounts[t.sku] = t.physicalStock;
                        });
                        setOpnameItems(resetCounts);
                        onShowToast('Counts Matched', 'All physical inputs set to match system book levels.');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        isLight
                          ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                          : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                      }`}
                    >
                      {inv.opnameMatchAllBtn}
                    </button>

                    <button
                      onClick={handleExecuteOpname}
                      disabled={isReconciling || !canMutateStock}
                      className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isReconciling ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
                      <span>
                        {!canMutateStock
                          ? inv.opnameReadOnlyBtn
                          : isWarehouseStaff
                          ? inv.opnameSubmitPendingBtn
                          : isPartialCycleMode || opnameCategoryFilter !== 'ALL' || opnameZoneFilter !== 'ALL' || opnameSearch.trim().length > 0
                          ? `${inv.opnameSubmitPartialBtnPrefix} (${filteredOpnameTiers.length} ${inv.opnameSkusLabel})`
                          : inv.opnameSubmitPostBtn}
                      </span>
                    </button>
                  </div>
                </div>

                {showOpnameBarcodeScanner && (
                  <QuickBarcodeScannerBar
                    theme={theme}
                    title="Stock Opname Quick Barcode / QR Scanner Mode"
                    sampleCodes={filteredOpnameTiers.slice(0, 4).map((t) => {
                      const invMatch = INITIAL_INVENTORY.find((i) => i.sku === t.sku);
                      return {
                        label: t.productName.split(' ').slice(0, 2).join(' '),
                        code: invMatch?.barcode || t.sku,
                      };
                    })}
                    onScan={(code, mode) => {
                      const q = code.toLowerCase();
                      const matchedTier = filteredOpnameTiers.find((t) => {
                        const invMatch = INITIAL_INVENTORY.find((i) => i.sku === t.sku);
                        return (
                          t.sku.toLowerCase() === q ||
                          (invMatch?.barcode && invMatch.barcode.toLowerCase() === q)
                        );
                      });
                      if (!matchedTier) {
                        return { matched: false, detail: `No SKU in active partition matched "${code}"` };
                      }
                      const cur =
                        opnameItems[matchedTier.sku] !== undefined
                          ? opnameItems[matchedTier.sku]
                          : matchedTier.physicalStock;
                      const nextVal = Math.max(0, Number((mode === 'increment' ? cur + 1 : cur - 1).toFixed(2)));
                      setOpnameItems((prev) => ({ ...prev, [matchedTier.sku]: nextVal }));
                      return {
                        matched: true,
                        label: `${matchedTier.productName} (${matchedTier.sku})`,
                        detail: `Physical Count = ${nextVal} ${matchedTier.unit}`,
                      };
                    }}
                  />
                )}

                {/* Stocktake Itemized Table with Live Surplus/Deficit Calculations */}
                <div className="overflow-x-auto rounded-xl border border-gray-200/90 dark:border-[#1A312A]/80">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] font-bold tracking-wider uppercase ${
                        isLight ? 'bg-gray-50/80 text-gray-500 border-gray-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                      }`}>
                        <th className="py-3 px-3.5">{inv.opnameColSkuProduct}</th>
                        <th className="py-3 px-3">{inv.opnameColZone}</th>
                        <th className="py-3 px-3 text-center">{inv.opnameColSystemBook}</th>
                        <th className="py-3 px-3 text-center">{inv.opnameColPhysicalCount}</th>
                        <th className="py-3 px-3 text-center">{inv.opnameColVarianceUnits}</th>
                        <th className="py-3 px-3 text-center">{inv.opnameColStatus}</th>
                        {!isWarehouseStaff && (
                          <th className="py-3 px-3 text-right">{inv.opnameColCostVariance}</th>
                        )}
                        <th className="py-3 px-3">{inv.opnameColNotes}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
                      {filteredOpnameTiers.map((tier) => {
                        const counted = opnameItems[tier.sku] !== undefined ? opnameItems[tier.sku] : tier.physicalStock;
                        const variance = safeZero(Number((counted - tier.physicalStock).toFixed(2)));
                        const varianceCost = safeZero(Math.round(variance * tier.unitCost));
                        const isSurplus = variance > 0;
                        const isShortage = variance < 0;

                        return (
                          <tr
                            key={tier.id || `${tier.storeId}-${tier.sku}`}
                            className={`transition-colors ${
                              isShortage
                                ? 'bg-rose-500/5'
                                : isSurplus
                                ? 'bg-blue-500/5'
                                : isLight
                                ? 'hover:bg-gray-50/60'
                                : 'hover:bg-[#0B1714]/60'
                            }`}
                          >
                            <td className="py-3 px-3.5">
                              <span className="font-mono text-[10px] text-gray-400 block">{tier.sku}</span>
                              <span className={`font-semibold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                                {tier.productName}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                              {tier.warehouseZoneId}
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-bold">
                              {tier.physicalStock} {tier.unit}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <QuantityInput
                                min={0}
                                max={9999}
                                value={counted}
                                onChange={(val) => {
                                  setOpnameItems((prev) => ({ ...prev, [tier.sku]: Math.max(0, val) }));
                                }}
                                className={`w-20 px-2.5 py-1 text-center font-mono font-bold text-xs rounded-lg border ${inputClass}`}
                              />
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                                  isShortage
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : isSurplus
                                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {variance > 0 ? `+${variance}` : variance}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {isSurplus && (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                                  <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  {inv.opnameStatusSurplus} (+{variance} {tier.unit})
                                </span>
                              )}
                              {isShortage && (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30">
                                  <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                                  {inv.opnameStatusDeficit} ({variance} {tier.unit})
                                </span>
                              )}
                              {!isSurplus && !isShortage && (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-700 dark:bg-[#0B1714]/90 dark:text-slate-300 border border-gray-200 dark:border-[#1A312A]/80">
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  {inv.opnameStatusMatched}
                                </span>
                              )}
                            </td>
                            {!isWarehouseStaff && (
                              <td className="py-3 px-3 text-right font-mono font-bold">
                                <span className={isShortage ? 'text-rose-600 dark:text-rose-400' : isSurplus ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500'}>
                                  {isSurplus ? `+${formatIDR(varianceCost)} (${inv.opnameSurplusTag})` : isShortage ? `${formatIDR(varianceCost)} (${inv.opnameDeficitTag})` : 'Rp 0'}
                                </span>
                              </td>
                            )}
                            <td className="py-3 px-3">
                              <input
                                type="text"
                                value={opnameNotes[tier.sku] || ''}
                                onChange={(e) => setOpnameNotes({ ...opnameNotes, [tier.sku]: e.target.value })}
                                placeholder={inv.opnameAuditNotePlaceholder}
                                className={`w-full px-2 py-1 text-[11px] rounded-lg ${inputClass}`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* History of Past Stock Opname Sessions */}
              {opnameSessions.length > 0 && (
                <div className={`${cardClass} p-5 space-y-4`}>
                  <h4 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <FileCheck2 className="w-4 h-4 text-emerald-600" />
                    {inv.opnamePastLogsTitle}
                  </h4>
                  <div className="space-y-3">
                    {opnameSessions.map((session) => {
                      const isPending = session.status === 'PENDING_APPROVAL';
                      const safeSessionVar = safeZero(session.totalVarianceUnits ?? 0);
                      return (
                        <div key={session.id} className={`${subCardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-xs">{session.id}</span>
                              <span className="text-xs font-semibold">{session.storeName}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isPending
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {isPending ? inv.opnameStatusPendingBadge : inv.opnameStatusReconciledBadge}
                              </span>
                            </div>
                            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                              {inv.opnameAuditedByPrefix} {session.auditorName || 'System'} • {session.items?.length || 0} {inv.opnameItemsCountedSuffix} • {inv.opnameVariancePrefix} {safeSessionVar} {inv.opnameUnitsLabel}
                              {!isWarehouseStaff ? ` (${formatIDR(safeZero(session.netFinancialVarianceIDR ?? 0))})` : ''}
                            </p>
                          </div>
                          {!isWarehouseStaff && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono text-gray-500">
                                GL: {session.glEntryIds?.length ? session.glEntryIds.join(', ') : 'N/A'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    </div>
                  </div>
                )}
                </>
              )}
            </div>
          )}

          {/* 3B: DRAFT-FIRST BULK INVENTORY IMPORT (CSV / EXCEL -> REVIEW & EDIT -> APPLY) */}
          {canBulkImportStock && opnameSubTab === 'bulk_import' && (
            <div className="space-y-3">
              <div className={`${cardClass} p-3.5 sm:p-4 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-100 dark:border-[#1A312A]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h3 className={`text-sm font-bold truncate ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                      {inv.opnameBulkTitle}
                    </h3>
                    <InfoTooltip text={inv.opnameBulkSubtitle} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="open-manual-import-modal-btn"
                      onClick={() => {
                        setShowManualCloseConfirm(false);
                        setManualFormError(null);
                        setIsManualImportModalOpen(true);
                        setTimeout(() => manualSkuInputRef.current?.focus(), 80);
                      }}
                      disabled={isStagingDraft || !canMutateStock}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-all duration-150 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-primary)',
                        color: 'var(--theme-primary-contrast)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>{isEn ? 'Manual Item Entry' : 'Input Barang Manual'}</span>
                      {manualQueueItems.length > 0 && (
                        <span
                          className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: 'var(--theme-card-bg)',
                            color: 'var(--theme-text-primary)',
                          }}
                        >
                          {manualQueueItems.length}
                        </span>
                      )}
                    </button>

                    <input
                      ref={bulkImportFileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                      onChange={handleBulkImportFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      data-testid="bulk-import-upload-btn"
                      onClick={() => bulkImportFileInputRef.current?.click()}
                      disabled={isStagingDraft || !canMutateStock}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-card-elevated)',
                        borderColor: 'var(--theme-border)',
                        color: 'var(--theme-text-primary)',
                      }}
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{inv.opnameUploadFileBtn}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="bulk-import-sample-btn"
                      onClick={handleLoadSampleCsv}
                      disabled={isStagingDraft}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-card-elevated)',
                        borderColor: 'var(--theme-border)',
                        color: 'var(--theme-text-primary)',
                      }}
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{inv.opnameLoadSampleBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Outlet Target Selector + Staged Drafts */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className="text-[11px] font-bold uppercase tracking-wider whitespace-nowrap"
                      style={{ color: 'var(--theme-text-muted)' }}
                    >
                      {inv.opnameTargetReceivingOutlet}
                    </label>
                    <select
                      disabled={isBranchScoped}
                      value={isBranchScoped ? lockedBranchId : importTargetStoreId}
                      onChange={(e) => {
                        if (isBranchScoped) return;
                        const nextStoreId = e.target.value;
                        setImportTargetStoreId(nextStoreId);
                        if (csvText) handleParseCsv(csvText);
                        if (draftEditableRows.length > 0) {
                          setDraftEditableRows((prev) =>
                            prev.map((row) => revalidateDraftRowLocal(row, nextStoreId))
                          );
                        }
                      }}
                      className={`h-8 px-2.5 text-xs rounded-lg font-bold ${inputClass} ${
                        isBranchScoped ? 'opacity-75 cursor-not-allowed' : ''
                      }`}
                    >
                      {storeOutlets
                        .filter((st) => !isBranchScoped || st.storeId === lockedBranchId)
                        .map((st) => (
                          <option key={st.storeId} value={st.storeId}>
                            {st.storeName} ({st.city})
                          </option>
                        ))}
                    </select>
                  </div>

                  {importDraftsList.some((d) => d.status === 'DRAFT') && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--theme-text-muted)' }}>
                        {inv.opnameStagedDraftsLabel}
                      </span>
                      <select
                        value={activeImportDraft?.id || ''}
                        onChange={(e) => {
                          const found = importDraftsList.find((d) => d.id === e.target.value) || null;
                          syncActiveDraftState(found);
                          if (found) setImportTargetStoreId(found.storeId);
                        }}
                        className={`h-8 px-2.5 text-xs rounded-lg font-mono ${inputClass}`}
                      >
                        <option value="">-- Select Draft --</option>
                        {importDraftsList
                          .filter((d) => d.status === 'DRAFT')
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.id} ({d.summary.totalRows} rows · {d.storeName})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* BULK UPLOAD (CSV / XLSX) — 100% PRESERVED */}
                {pendingImportMatrix.length >= 2 && (
                  <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                          Map Columns — {pendingImportFilename} ({pendingImportMatrix.length - 1} rows)
                        </p>
                        <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                          Auto-mapped from file headers. Adjust any field below before staging draft.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingImportMatrix([]);
                            setPendingImportFilename('');
                            setImportColumnMapping({});
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmMappedImportDraft}
                          disabled={isStagingDraft || !canMutateStock}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                          {isStagingDraft ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
                          <span>Confirm Mapping & Stage Draft</span>
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {[
                        { key: 'sku', label: 'SKU *' },
                        { key: 'productName', label: 'Product Name' },
                        { key: 'category', label: 'Category' },
                        { key: 'physicalStock', label: 'Physical Stock' },
                        { key: 'unitCost', label: 'Unit Cost' },
                        { key: 'sellingPrice', label: 'Selling Price' },
                        { key: 'unit', label: 'Base Unit' },
                        { key: 'supplierName', label: 'Supplier' },
                        { key: 'rackLocation', label: 'Rack / Bin' },
                        { key: 'lotNumber', label: 'Lot / Batch' },
                        { key: 'expiryDate', label: 'Expiry Date' },
                        { key: 'bulkUnitLabel', label: 'Bulk Unit Label' },
                        { key: 'unitsPerBulkPack', label: 'Units Per Pack' },
                        { key: 'taxCategory', label: 'Tax Category' },
                        { key: 'rotationStrategy', label: 'Rotation (FEFO/FIFO)' },
                      ].map((field) => (
                        <label key={field.key} className="block text-[10px] font-semibold space-y-0.5">
                          <span className="text-slate-700 dark:text-slate-300">{field.label}</span>
                          <select
                            value={importColumnMapping[field.key] ?? -1}
                            onChange={(e) =>
                              setImportColumnMapping((prev) => ({
                                ...prev,
                                [field.key]: Number(e.target.value),
                              }))
                            }
                            className={`w-full text-[11px] px-1.5 py-1 rounded ${inputClass}`}
                          >
                            <option value={-1}>— Skip / Default —</option>
                            {pendingImportMatrix[0].map((header, idx) => (
                              <option key={`${field.key}-${idx}`} value={idx}>
                                {header || `Column ${idx + 1}`}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label
                        className="text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--theme-text-muted)' }}
                      >
                        Paste CSV Content
                      </label>
                      <InfoTooltip text="Columns: SKU, Product Name, Category, Stock, Unit Cost, Selling Price, Min Threshold, Unit, Supplier, Rack Location, Lot Number, Expiry Date, Serial Numbers" />
                    </div>
                    {parsedImportRows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleStagePastedCsvAsDraft}
                        disabled={isStagingDraft || !canMutateStock}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {isStagingDraft ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
                        <span>Stage {parsedImportRows.length} Row(s) as Draft</span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={csvText}
                    onChange={(e) => handleParseCsv(e.target.value)}
                    placeholder="SKU,Product Name,Category,Physical Stock,Unit Cost,Selling Price,Min Threshold,Unit,Supplier,Rack Location,Lot Number,Expiry Date,Serial Numbers (SN)&#10;SKU-PRD-001,Organic Lettuce,produce,50,11000,18500,20,head,Kebun Lembang,CHILL-A1,LOT-IMP-20261120-01,2026-12-04,SN-001;SN-002"
                    className={`w-full h-20 font-mono text-xs p-2.5 rounded-lg resize-y placeholder:opacity-45 ${inputClass}`}
                  />
                </div>

                {/* MANUAL INVENTORY ENTRY MODAL POP-UP (UNLIMITED ITEMS · 2-ZONE LAYOUT · PHOTO & MULTI-UOM) */}
                {isManualImportModalOpen && typeof document !== 'undefined' && (() => {

                  const activeStoreId = isBranchScoped ? lockedBranchId : importTargetStoreId;
                  const activeOutletLabel =
                    storeOutlets.find((st) => st.storeId === activeStoreId)?.storeName ||
                    storeOutlets[0]?.storeName ||
                    'HQ - Main Store';

                  const modalInputClass =
                    'rounded-lg border transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--theme-primary)] disabled:opacity-50 placeholder:opacity-45';
                  const modalInputStyle: React.CSSProperties = {
                    backgroundColor: 'var(--theme-card-bg)',
                    borderColor: 'var(--theme-border)',
                    color: 'var(--theme-text-primary)',
                  };
                  const modalOptionStyle: React.CSSProperties = {
                    backgroundColor: 'var(--theme-card-bg)',
                    color: 'var(--theme-text-primary)',
                  };

                  const mt = isEn
                    ? {
                        title: 'Manual Item Entry (No Template)',
                        outlet: 'Outlet',
                        closeAria: 'Close modal',
                        unsavedPrefix: 'You have',
                        unsavedSuffix: 'item(s) queued and not staged yet. Close and clear the queue?',
                        keepEditing: 'Keep Editing',
                        closeAndClear: 'Close & Clear',
                        catalogTitle: 'Master SKU Only (Qty 0)',
                        catalogDesc: 'Register catalog & Purchasing without initial stock.',
                        openingTitle: 'Opening Balance',
                        openingDesc: 'Initial store stock / migration.',
                        adjTitle: 'Manual Stock Adjustment',
                        adjDesc: 'Non-supplier stock in adjustment.',
                        guardrailPrefix: 'Purchasing Control:',
                        guardrailMid: 'Routine supplier purchases must go through',
                        guardrailEnd: 'so supplier bills & receiving remain properly tracked.',
                        editBadge: 'Editing Row',
                        newBadge: 'Add New Item',
                        existingSku: 'EXISTING SKU (UPDATE)',
                        newSku: 'NEW SKU',
                        enterHint: 'Press Enter to add & continue',
                        editThisRow: 'Edit This Row',
                        sku: 'SKU *',
                        productName: 'Product Name *',
                        category: 'Category',
                        tax: 'Tax',
                        unit: 'Base Unit',
                        rack: 'Rack',
                        cost: 'Unit Cost (Rp)',
                        price: 'Selling Price (Rp)',
                        qty: 'Qty',
                        lockedZero: '(Locked 0)',
                        weighted: 'Weighted?',
                        consign: 'Consign?',
                        optionalBtn: 'Multi-UOM & Optional',
                        photoLabel: 'Product Photo',
                        photoHint: 'JPG/PNG/WebP auto-compressed ≤ 60 KB or paste https:// URL',
                        uploadPhoto: 'Upload Photo',
                        compressing: 'Compressing...',
                        photoUrlPlaceholder: 'Or paste https:// image URL (optional)',
                        removePhoto: 'Remove',
                        barcode: 'Barcode',
                        lotNumber: 'Lot Number',
                        lotPlaceholder: 'Auto if empty',
                        expiryDate: 'Expiry Date',
                        minThreshold: 'Min Threshold',
                        classification: 'Item Type',
                        channel: 'Sales Channel',
                        zone: 'Storage Zone',
                        multiUomToggle: 'Enable Multi-UOM (Wholesale / Bulk Purchasing Unit)',
                        multiUomNote: 'Stock, WAC & GL remain strictly anchored in Base Unit.',
                        bulkUnitLabel: 'Bulk Unit Name',
                        bulkUnitPlaceholder: 'e.g. Carton, Crate, Box',
                        unitsPerBulk: 'Units per Bulk Pack',
                        bulkPriceLabel: 'Bulk Pack Price (Rp, Optional)',
                        bulkPriceHint: 'Auto-hint',
                        resetForm: 'Reset Form',
                        cancelEdit: 'Cancel Edit',
                        saveChanges: 'Save Changes',
                        addToQueue: 'Add to Queue',
                        queueTitle: 'Item Queue',
                        queueHint: 'No row limit · Scroll table to view all',
                        bulkTipPrefix: 'Queue has',
                        bulkTipSuffix: 'items. No limit on manual entry — for hundreds of SKUs you can also use CSV/XLSX Upload.',
                        emptyTitle: 'No items in the queue yet',
                        emptyDesc: 'Fill the form above and click + Add to Queue (add 1, 10, 25, or more).',
                        colCatTax: 'Category & Tax',
                        colCostPrice: 'Cost / Price',
                        colRack: 'Rack / Channel',
                        colActions: 'Actions',
                        mustBePos: 'Must >0',
                        editTip: 'Edit row',
                        dupTip: 'Duplicate to form',
                        delTip: 'Delete row',
                        totalLabel: 'Total',
                        unitsLabel: 'units',
                        fixQtySuffix: 'item(s) Qty <= 0 to fix',
                        closeBtn: 'Close / Cancel',
                        stageBtnPrefix: 'Stage',
                        stageBtnSuffix: 'Item(s) to Draft Review',
                        glZero: 'Catalog Only',
                      }
                    : {
                        title: 'Input Barang Manual (Tanpa Template)',
                        outlet: 'Outlet',
                        closeAria: 'Tutup modal',
                        unsavedPrefix: 'Ada',
                        unsavedSuffix: 'item di antrian yang belum di-stage. Tutup dan kosongkan antrian?',
                        keepEditing: 'Tetap Edit',
                        closeAndClear: 'Tutup & Kosongkan',
                        catalogTitle: 'Master SKU Only (Qty 0)',
                        catalogDesc: 'Daftar katalog & Purchasing tanpa stok awal.',
                        openingTitle: 'Opening Balance (Saldo Awal)',
                        openingDesc: 'Stok awal toko baru / migrasi.',
                        adjTitle: 'Manual Stock Adjustment',
                        adjDesc: 'Penyesuaian stok masuk non-supplier.',
                        guardrailPrefix: 'Kontrol Purchasing:',
                        guardrailMid: 'Pembelian rutin supplier wajib via',
                        guardrailEnd: 'agar pencatatan penerimaan & tagihan supplier tetap tertib.',
                        editBadge: 'Mode Edit Baris',
                        newBadge: 'Tambah Item Baru',
                        existingSku: 'EXISTING SKU (UPDATE)',
                        newSku: 'NEW SKU',
                        enterHint: 'Tekan Enter untuk menambahkan & lanjut item berikutnya',
                        editThisRow: 'Edit Baris Ini',
                        sku: 'SKU *',
                        productName: 'Nama Produk *',
                        category: 'Kategori',
                        tax: 'Pajak',
                        unit: 'Satuan Dasar',
                        rack: 'Rak',
                        cost: 'HPP / Cost (Rp)',
                        price: 'Harga Jual (Rp)',
                        qty: 'Qty',
                        lockedZero: '(Terkunci 0)',
                        weighted: 'Weighted?',
                        consign: 'Consign?',
                        optionalBtn: 'Multi-UOM & Detail Opsional',
                        photoLabel: 'Foto Produk',
                        photoHint: 'JPG/PNG/WebP otomatis ≤ 60 KB atau tempel URL https://',
                        uploadPhoto: 'Upload Foto',
                        compressing: 'Mengompresi...',
                        photoUrlPlaceholder: 'Atau tempel URL foto https:// (opsional)',
                        removePhoto: 'Hapus',
                        barcode: 'Barcode',
                        lotNumber: 'Lot Number',
                        lotPlaceholder: 'Auto jika kosong',
                        expiryDate: 'Expiry Date',
                        minThreshold: 'Min Threshold',
                        classification: 'Jenis Barang',
                        channel: 'Channel Penjualan',
                        zone: 'Zona Simpan',
                        multiUomToggle: 'Aktifkan Multi-UOM (Grosir / Pembelian Karton)',
                        multiUomNote: 'Stok, WAC & GL tetap dihitung murni dalam Satuan Dasar.',
                        bulkUnitLabel: 'Nama Satuan Grosir',
                        bulkUnitPlaceholder: 'mis. Carton, Crate, Dus',
                        unitsPerBulk: 'Isi per Satuan Grosir',
                        bulkPriceLabel: 'Harga per Pack Grosir (Rp, Opsional)',
                        bulkPriceHint: 'Saran otomatis',
                        resetForm: 'Reset Form',
                        cancelEdit: 'Batal Edit',
                        saveChanges: 'Simpan Perubahan',
                        addToQueue: 'Tambah ke Daftar',
                        queueTitle: 'Daftar Antrian Barang',
                        queueHint: 'Tanpa batas jumlah baris · Gulir tabel untuk melihat semua',
                        bulkTipPrefix: 'Antrian berisi',
                        bulkTipSuffix: 'item. Tidak ada batasan untuk input manual — untuk ratusan SKU sekaligus, Anda juga dapat memakai Upload CSV/XLSX.',
                        emptyTitle: 'Belum ada item di daftar antrian',
                        emptyDesc: 'Isi form di atas lalu klik + Tambah ke Daftar (bisa tambah 1, 10, 25, atau lebih).',
                        colCatTax: 'Kategori & Pajak',
                        colCostPrice: 'HPP / Jual',
                        colRack: 'Rak / Channel',
                        colActions: 'Aksi',
                        mustBePos: 'Wajib >0',
                        editTip: 'Edit baris',
                        dupTip: 'Duplikat ke form (varian SKU baru)',
                        delTip: 'Hapus baris',
                        totalLabel: 'Total',
                        unitsLabel: 'unit',
                        fixQtySuffix: 'item Qty <= 0 perlu diperbaiki',
                        closeBtn: 'Tutup / Batal',
                        stageBtnPrefix: 'Stage',
                        stageBtnSuffix: 'Item ke Draft Review',
                        glZero: 'Katalog Saja',
                      };

                  return createPortal(
                    <div
                      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 gm-backdrop-fade"
                      onClick={handleRequestCloseManualModal}
                    >
                      <div
                        data-testid="manual-import-modal"
                        className="max-w-6xl w-[95vw] max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden gm-modal-pop"
                        style={{
                          backgroundColor: 'var(--theme-card-bg)',
                          borderColor: 'var(--theme-border)',
                          color: 'var(--theme-text-primary)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* STICKY HEADER (Compact ~104–118px) */}
                        <div
                          className="shrink-0 px-3.5 sm:px-4 py-2.5 border-b space-y-2"
                          style={{
                            backgroundColor: 'var(--theme-card-bg)',
                            borderColor: 'var(--theme-border)',
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <h3
                                className="text-sm sm:text-base font-extrabold tracking-tight"
                                style={{ color: 'var(--theme-text-primary)' }}
                              >
                                {mt.title}
                              </h3>
                              <span
                                data-testid="manual-modal-outlet-badge"
                                className="px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap"
                                style={{
                                  backgroundColor: 'var(--theme-accent-soft)',
                                  borderColor: 'var(--theme-border)',
                                  color: 'var(--theme-text-primary)',
                                }}
                              >
                                {mt.outlet}: {activeOutletLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={handleRequestCloseManualModal}
                              aria-label={mt.closeAria}
                              className="p-1.5 rounded-lg border transition-all cursor-pointer hover:opacity-80 shrink-0"
                              style={{
                                backgroundColor: 'var(--theme-card-elevated)',
                                borderColor: 'var(--theme-border)',
                                color: 'var(--theme-text-muted)',
                              }}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Inline Unsaved Close Confirmation (no window.confirm) */}
                          {showManualCloseConfirm && (
                            <div
                              data-testid="manual-close-confirm"
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs"
                              style={{
                                backgroundColor: 'var(--theme-card-elevated)',
                                borderColor: '#D97706',
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#D97706' }} />
                                <span>
                                  {mt.unsavedPrefix} <strong>{manualQueueItems.length}</strong> {mt.unsavedSuffix}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setShowManualCloseConfirm(false)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--theme-card-bg)',
                                    borderColor: 'var(--theme-border)',
                                    color: 'var(--theme-text-primary)',
                                  }}
                                >
                                  {mt.keepEditing}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleForceCloseManualModal(true)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer"
                                  style={{ backgroundColor: '#DC2626' }}
                                >
                                  {mt.closeAndClear}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Single-Row Segmented Business Intent Control (replaces 3 tall cards) */}
                          {(() => {
                            const intentOpts = [
                              {
                                id: 'CATALOG_ONLY' as InventoryImportIntent,
                                title: mt.catalogTitle,
                                desc: mt.catalogDesc,
                              },
                              {
                                id: 'OPENING_BALANCE' as InventoryImportIntent,
                                title: mt.openingTitle,
                                desc: mt.openingDesc,
                              },
                              {
                                id: 'STOCK_ADJUSTMENT' as InventoryImportIntent,
                                title: mt.adjTitle,
                                desc: mt.adjDesc,
                              },
                            ] as const;
                            const activeIntent = intentOpts.find((o) => o.id === manualModalIntent) || intentOpts[0];
                            return (
                              <div className="space-y-1.5">
                                <div
                                  className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 rounded-xl border"
                                  role="tablist"
                                  style={{
                                    backgroundColor: 'var(--theme-card-elevated)',
                                    borderColor: 'var(--theme-border)',
                                  }}
                                >
                                  {intentOpts.map((opt) => {
                                    const active = manualModalIntent === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        data-testid={`manual-intent-${opt.id.toLowerCase()}`}
                                        title={opt.desc}
                                        onClick={() => handleManualIntentChange(opt.id)}
                                        className={`h-9 px-2.5 rounded-lg text-[11px] font-bold transition-all duration-150 cursor-pointer truncate flex items-center justify-center border ${
                                          active ? 'gm-pill-active text-white' : ''
                                        }`}
                                        style={
                                          active
                                            ? {
                                                backgroundColor: 'var(--theme-primary)',
                                                color: 'var(--theme-primary-contrast, #FFFFFF)',
                                                borderColor: 'var(--theme-primary)',
                                              }
                                            : {
                                                backgroundColor: 'transparent',
                                                color: 'var(--theme-text-muted)',
                                                borderColor: 'transparent',
                                              }
                                        }
                                      >
                                        <span className="truncate">{opt.title}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <div
                                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-1 text-[10.5px]"
                                  style={{ color: 'var(--theme-text-muted)' }}
                                >
                                  <span className="truncate">{activeIntent.desc}</span>
                                  <span className="inline-flex items-center gap-1 shrink-0" style={{ color: 'var(--theme-text-primary)' }}>
                                    <Info className="w-3 h-3 shrink-0" style={{ color: 'var(--theme-primary)' }} />
                                    <span className="whitespace-nowrap">
                                      <strong>{mt.guardrailPrefix}</strong>{' '}
                                      <strong>PO → GR → Vendor Bill</strong>
                                    </span>
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* SCROLLABLE BODY (RESPONSIVE 2-COLUMN SPLIT ON XL+: FORM col-span-7 | QUEUE col-span-5) */}
                        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
                          <datalist id="manual-entry-existing-skus">
                            {masterSkuList.map((sku) => (
                              <option key={sku} value={sku} />
                            ))}
                          </datalist>
                          <datalist id="manual-entry-bulk-units">
                            <option value="Carton" />
                            <option value="Crate" />
                            <option value="Box" />
                            <option value="Pack" />
                            <option value="Dus" />
                          </datalist>

                          {/* ZONE A: SINGLE COMPACT ENTRY FORM */}
                          {(() => {
                            const normalizedSku = manualDraftForm.sku.trim().toUpperCase();
                            const existsInMaster =
                              Boolean(normalizedSku) &&
                              (masterSkuList.includes(normalizedSku) ||
                                inventoryTiers.some((t) => String(t.sku || '').trim().toUpperCase() === normalizedSku));
                            const isCatalog = manualModalIntent === 'CATALOG_ONLY';
                            const bulkFactorNum = Number(manualDraftForm.unitsPerBulkPack);
                            const autoBulkHintPrice =
                              Number(manualDraftForm.sellingPrice) > 0 && bulkFactorNum > 1
                                ? Math.round(Number(manualDraftForm.sellingPrice) * bulkFactorNum)
                                : 0;
                            const hasPreviewImg = Boolean(manualDraftForm.imageDataUrl.trim());
                            const previewBytes = manualDraftForm.imageDataUrl.startsWith('data:')
                              ? estimateDataUrlBytes(manualDraftForm.imageDataUrl)
                              : 0;
                            return (
                              <form
                                onSubmit={handleAddOrSaveManualItem}
                                className="xl:col-span-7 min-w-0 p-3 rounded-xl border space-y-2.5"
                                style={{
                                  backgroundColor: 'var(--theme-card-elevated)',
                                  borderColor: editingQueueKey ? 'var(--theme-primary)' : 'var(--theme-border)',
                                }}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase"
                                      style={{
                                        backgroundColor: 'var(--theme-primary)',
                                        color: 'var(--theme-primary-contrast)',
                                      }}
                                    >
                                      {editingQueueKey ? mt.editBadge : mt.newBadge}
                                    </span>
                                    {normalizedSku && (
                                      <span
                                        className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border"
                                        style={{
                                          backgroundColor: 'var(--theme-card-bg)',
                                          borderColor: 'var(--theme-border)',
                                          color: existsInMaster ? '#D97706' : '#16A34A',
                                        }}
                                      >
                                        {existsInMaster ? mt.existingSku : mt.newSku}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px]" style={{ color: 'var(--theme-text-muted)' }}>
                                    {mt.enterHint}
                                  </span>
                                </div>

                                {/* Duplicate / Validation Warning Banner */}
                                {manualFormError && (
                                  <div
                                    data-testid="manual-form-error"
                                    className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                                    style={{
                                      backgroundColor: 'var(--theme-card-bg)',
                                      borderColor: '#DC2626',
                                      color: '#DC2626',
                                    }}
                                  >
                                    <span className="font-semibold flex items-center gap-1.5">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      {manualFormError.message}
                                    </span>
                                    {manualFormError.duplicateKey && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const found = manualQueueItems.find(
                                            (q) => q.rowKey === manualFormError.duplicateKey
                                          );
                                          if (found) handleEditQueuedItem(found);
                                        }}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white cursor-pointer"
                                        style={{ backgroundColor: '#D97706' }}
                                      >
                                        {mt.editThisRow}
                                      </button>
                                    )}
                                  </div>
                                )}

                                {/* Row 1: Identity & Classification (ergonomic sub-rows inside xl:col-span-7) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2">
                                  <div className="lg:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.sku}
                                    </label>
                                    <input
                                      ref={manualSkuInputRef}
                                      data-testid="manual-form-sku"
                                      type="text"
                                      list="manual-entry-existing-skus"
                                      value={manualDraftForm.sku}
                                      onChange={(e) => handleManualFormFieldChange('sku', e.target.value.toUpperCase())}
                                      placeholder="cth. SKU-001"
                                      className={`w-full h-8 px-2.5 text-xs font-mono ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                  <div className="lg:col-span-8">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.productName}
                                    </label>
                                    <input
                                      data-testid="manual-form-name"
                                      type="text"
                                      value={manualDraftForm.productName}
                                      onChange={(e) => handleManualFormFieldChange('productName', e.target.value)}
                                      placeholder={isEn ? 'e.g. Organic Whole Milk 1L' : 'cth. Susu Segar Organik 1L'}
                                      className={`w-full h-8 px-2.5 text-xs ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                  <div className="lg:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.category}
                                    </label>
                                    <select
                                      value={manualDraftForm.category}
                                      onChange={(e) => handleManualFormFieldChange('category', e.target.value)}
                                      className={`w-full h-8 px-2 text-xs ${modalInputClass}`}
                                      style={modalInputStyle}
                                    >
                                      <option value="dry_pantry" style={modalOptionStyle}>Dry Pantry</option>
                                      <option value="produce" style={modalOptionStyle}>Produce</option>
                                      <option value="dairy_eggs" style={modalOptionStyle}>Dairy &amp; Eggs</option>
                                      <option value="meat_seafood" style={modalOptionStyle}>Meat &amp; Seafood</option>
                                      <option value="bakery" style={modalOptionStyle}>Bakery</option>
                                      <option value="beverage" style={modalOptionStyle}>Beverage</option>
                                      <option value="consumable" style={modalOptionStyle}>Consumable</option>
                                    </select>
                                  </div>
                                  <div className="lg:col-span-3">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.tax}
                                    </label>
                                    <select
                                      value={manualDraftForm.taxCategory}
                                      onChange={(e) =>
                                        handleManualFormFieldChange(
                                          'taxCategory',
                                          e.target.value as 'PPN_BKP_11' | 'PPN_EXEMPT_STAPLE' | 'PB1_10'
                                        )
                                      }
                                      className={`w-full h-8 px-2 text-xs ${modalInputClass}`}
                                      style={modalInputStyle}
                                    >
                                      <option value="PPN_BKP_11" style={modalOptionStyle}>BKP PPN 11%</option>
                                      <option value="PPN_EXEMPT_STAPLE" style={modalOptionStyle}>Sembako 0%</option>
                                      <option value="PB1_10" style={modalOptionStyle}>PB1 10%</option>
                                    </select>
                                  </div>
                                  <div className="lg:col-span-2">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.unit}
                                    </label>
                                    <select
                                      value={manualDraftForm.unit}
                                      onChange={(e) => handleManualFormFieldChange('unit', e.target.value)}
                                      className={`w-full h-8 px-1.5 text-xs ${modalInputClass}`}
                                      style={modalInputStyle}
                                    >
                                      <option value="pcs" style={modalOptionStyle}>pcs</option>
                                      <option value="pack" style={modalOptionStyle}>pack</option>
                                      <option value="kg" style={modalOptionStyle}>kg</option>
                                      <option value="head" style={modalOptionStyle}>head</option>
                                      <option value="carton" style={modalOptionStyle}>carton</option>
                                    </select>
                                  </div>
                                  <div className="lg:col-span-3">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.rack}
                                    </label>
                                    <input
                                      data-testid="manual-form-rack"
                                      type="text"
                                      value={manualDraftForm.rackLocation}
                                      onChange={(e) =>
                                        handleManualFormFieldChange('rackLocation', e.target.value.toUpperCase())
                                      }
                                      placeholder="RACK-GEN-01"
                                      className={`w-full h-8 px-2.5 text-xs font-mono ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                </div>

                                {/* Row 2: Pricing, Qty, Toggles */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-2 items-end">
                                  <div className="lg:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.cost} {manualDraftForm.isConsignment ? '(0)' : ''}
                                    </label>
                                    <CurrencyIdrInput
                                      data-testid="manual-form-cost"
                                      min={0}
                                      allowEmpty
                                      disabled={manualDraftForm.isConsignment}
                                      value={manualDraftForm.isConsignment ? 0 : (manualDraftForm.unitCost.trim() !== '' ? Number(manualDraftForm.unitCost) || 0 : 0)}
                                      onChange={(val) => handleManualFormFieldChange('unitCost', val > 0 ? String(val) : '')}
                                      placeholder="0"
                                      className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                  <div className="lg:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.price}
                                    </label>
                                    <CurrencyIdrInput
                                      data-testid="manual-form-price"
                                      min={0}
                                      allowEmpty
                                      value={manualDraftForm.sellingPrice.trim() !== '' ? Number(manualDraftForm.sellingPrice) || 0 : 0}
                                      onChange={(val) => handleManualFormFieldChange('sellingPrice', val > 0 ? String(val) : '')}
                                      placeholder="0"
                                      className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                  <div className="lg:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                      {mt.qty} {isCatalog ? mt.lockedZero : '*'}
                                    </label>
                                    <QuantityInput
                                      data-testid="manual-form-qty"
                                      allowDecimal={Boolean(manualDraftForm.isWeighted)}
                                      min={isCatalog ? 0 : 0}
                                      allowEmpty={!isCatalog}
                                      disabled={isCatalog}
                                      value={isCatalog ? 0 : (manualDraftForm.qty.trim() !== '' ? Number(manualDraftForm.qty) || 0 : 0)}
                                      onChange={(val) => handleManualFormFieldChange('qty', val > 0 ? String(val) : '')}
                                      placeholder="0"
                                      className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                      style={modalInputStyle}
                                    />
                                  </div>
                                  <label
                                    className="lg:col-span-3 h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-semibold cursor-pointer select-none whitespace-nowrap"
                                    style={{
                                      backgroundColor: manualDraftForm.isWeighted ? 'var(--theme-accent-soft)' : 'var(--theme-card-bg)',
                                      borderColor: manualDraftForm.isWeighted ? 'var(--theme-primary)' : 'var(--theme-border)',
                                      color: 'var(--theme-text-primary)',
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={manualDraftForm.isWeighted}
                                      onChange={(e) => handleManualFormFieldChange('isWeighted', e.target.checked)}
                                      className="rounded"
                                    />
                                    <span>{mt.weighted}</span>
                                  </label>
                                  <label
                                    className="lg:col-span-3 h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer select-none whitespace-nowrap"
                                    style={{
                                      backgroundColor: manualDraftForm.isConsignment ? 'var(--theme-accent-soft)' : 'var(--theme-card-bg)',
                                      borderColor: manualDraftForm.isConsignment ? 'var(--theme-primary)' : 'var(--theme-border)',
                                      color: 'var(--theme-text-primary)',
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={manualDraftForm.isConsignment}
                                      onChange={(e) => handleManualFormFieldChange('isConsignment', e.target.checked)}
                                      className="rounded"
                                    />
                                    <span>{isEn ? 'Consign' : 'Kons.'}</span>
                                  </label>
                                  <button
                                    type="button"
                                    data-testid="manual-form-toggle-optional"
                                    onClick={() => setManualFormShowOptional((v) => !v)}
                                    className="col-span-2 sm:col-span-3 lg:col-span-6 h-8 px-2.5 rounded-lg border flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                                    style={{
                                      backgroundColor: manualFormShowOptional ? 'var(--theme-accent-soft)' : 'var(--theme-card-bg)',
                                      borderColor: manualFormShowOptional ? 'var(--theme-primary)' : 'var(--theme-border)',
                                      color: 'var(--theme-text-primary)',
                                    }}
                                  >
                                    {manualFormShowOptional ? (
                                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    <span className="truncate">{mt.optionalBtn}</span>
                                  </button>
                                </div>

                                {/* Compact Product Photo Upload + URL Strip */}
                                <div
                                  className="flex flex-wrap items-center gap-2.5 p-2 rounded-lg border"
                                  style={{
                                    backgroundColor: 'var(--theme-card-bg)',
                                    borderColor: 'var(--theme-border)',
                                  }}
                                >
                                  <div
                                    className="w-12 h-12 rounded-lg border overflow-hidden flex items-center justify-center shrink-0"
                                    style={{
                                      backgroundColor: 'var(--theme-card-elevated)',
                                      borderColor: 'var(--theme-border)',
                                    }}
                                  >
                                    {hasPreviewImg ? (
                                      <img
                                        src={manualDraftForm.imageDataUrl}
                                        alt={manualDraftForm.productName || 'Preview'}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                                        }}
                                      />
                                    ) : (
                                      <Camera className="w-4 h-4 opacity-50" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-[200px] space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--theme-text-muted)' }}>
                                        {mt.photoLabel}
                                      </span>
                                      <span className="text-[10px]" style={{ color: 'var(--theme-text-muted)' }}>
                                        {previewBytes > 0
                                          ? `${(previewBytes / 1024).toFixed(1)} KB`
                                          : mt.photoHint}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <input
                                        ref={manualPhotoInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleManualPhotoUpload}
                                        className="hidden"
                                      />
                                      <button
                                        type="button"
                                        data-testid="manual-photo-upload-btn"
                                        disabled={isCompressingPhoto}
                                        onClick={() => manualPhotoInputRef.current?.click()}
                                        className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md text-[11px] font-semibold border cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                        style={{
                                          backgroundColor: 'var(--theme-card-elevated)',
                                          borderColor: 'var(--theme-border)',
                                          color: 'var(--theme-text-primary)',
                                        }}
                                      >
                                        <Upload className="w-3 h-3 shrink-0" />
                                        <span>{isCompressingPhoto ? mt.compressing : mt.uploadPhoto}</span>
                                      </button>
                                      <input
                                        data-testid="manual-photo-url-input"
                                        type="url"
                                        value={
                                          manualDraftForm.imageDataUrl.startsWith('data:')
                                            ? ''
                                            : manualDraftForm.imageDataUrl
                                        }
                                        onChange={(e) => handleManualFormFieldChange('imageDataUrl', e.target.value)}
                                        placeholder={
                                          manualDraftForm.imageDataUrl.startsWith('data:')
                                            ? isEn
                                              ? 'Compressed image attached'
                                              : 'Foto terkompresi terlampir'
                                            : mt.photoUrlPlaceholder
                                        }
                                        className={`flex-1 min-w-[160px] h-7 px-2 text-[11px] ${modalInputClass}`}
                                        style={modalInputStyle}
                                      />
                                      {hasPreviewImg && (
                                        <button
                                          type="button"
                                          onClick={() => handleManualFormFieldChange('imageDataUrl', '')}
                                          className="px-2 h-7 rounded-md text-[11px] font-semibold border cursor-pointer whitespace-nowrap"
                                          style={{
                                            backgroundColor: 'var(--theme-card-elevated)',
                                            borderColor: '#DC2626',
                                            color: '#DC2626',
                                          }}
                                        >
                                          {mt.removePhoto}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Collapsible Multi-UOM & Optional Fields */}
                                {manualFormShowOptional && (
                                  <div
                                    className="space-y-2.5 pt-2.5 border-t"
                                    style={{ borderColor: 'var(--theme-border)' }}
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.barcode}
                                        </label>
                                        <input
                                          type="text"
                                          value={manualDraftForm.barcode}
                                          onChange={(e) => handleManualFormFieldChange('barcode', e.target.value)}
                                          placeholder="cth. 899..."
                                          className={`w-full h-8 px-2.5 text-xs font-mono ${modalInputClass}`}
                                          style={modalInputStyle}
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.lotNumber}
                                        </label>
                                        <input
                                          type="text"
                                          value={manualDraftForm.lotNumber}
                                          onChange={(e) => handleManualFormFieldChange('lotNumber', e.target.value)}
                                          placeholder={mt.lotPlaceholder}
                                          className={`w-full h-8 px-2.5 text-xs font-mono ${modalInputClass}`}
                                          style={modalInputStyle}
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.expiryDate}
                                        </label>
                                        <input
                                          type="date"
                                          value={manualDraftForm.expiryDate}
                                          onChange={(e) => handleManualFormFieldChange('expiryDate', e.target.value)}
                                          className={`w-full h-8 px-2 text-xs font-mono ${modalInputClass}`}
                                          style={modalInputStyle}
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.minThreshold}
                                        </label>
                                        <QuantityInput
                                          min={0}
                                          allowEmpty
                                          value={manualDraftForm.minimumThreshold.trim() !== '' ? Number(manualDraftForm.minimumThreshold) || 0 : 0}
                                          onChange={(val) => handleManualFormFieldChange('minimumThreshold', val > 0 ? String(val) : '')}
                                          placeholder="0"
                                          className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                          style={modalInputStyle}
                                        />
                                      </div>
                                      <div className="sm:col-span-2 lg:col-span-2">
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.classification}
                                        </label>
                                        <select
                                          value={manualDraftForm.itemClassification}
                                          onChange={(e) =>
                                            handleManualFormFieldChange(
                                              'itemClassification',
                                              e.target.value as ItemClassification
                                            )
                                          }
                                          className={`w-full h-8 px-2 text-xs ${modalInputClass}`}
                                          style={modalInputStyle}
                                        >
                                          <option value="MERCHANDISE" style={modalOptionStyle}>
                                            {isEn ? 'Merchandise' : 'Barang Dagang'}
                                          </option>
                                          <option value="FIXED_ASSET" style={modalOptionStyle}>
                                            {isEn ? 'Fixed Asset' : 'Aset Tetap'}
                                          </option>
                                          <option value="CONSUMABLE" style={modalOptionStyle}>
                                            {isEn ? 'Consumable / Supplies' : 'Perlengkapan Toko'}
                                          </option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.channel}
                                        </label>
                                        <select
                                          data-testid="manual-form-channel"
                                          value={manualDraftForm.salesChannel}
                                          onChange={(e) =>
                                            handleManualFormFieldChange(
                                              'salesChannel',
                                              e.target.value as 'BOTH' | 'B2C' | 'B2B'
                                            )
                                          }
                                          className={`w-full h-8 px-2 text-xs ${modalInputClass}`}
                                          style={modalInputStyle}
                                        >
                                          <option value="BOTH" style={modalOptionStyle}>BOTH (B2C &amp; B2B)</option>
                                          <option value="B2C" style={modalOptionStyle}>B2C (Retail / POS)</option>
                                          <option value="B2B" style={modalOptionStyle}>B2B (Wholesale)</option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.zone}
                                        </label>
                                        <select
                                          data-testid="manual-form-zone"
                                          value={manualDraftForm.storageZone}
                                          onChange={(e) =>
                                            handleManualFormFieldChange(
                                              'storageZone',
                                              e.target.value as 'AMBIENT' | 'CHILLED' | 'SUB_ZERO'
                                            )
                                          }
                                          className={`w-full h-8 px-2 text-xs ${modalInputClass}`}
                                          style={modalInputStyle}
                                        >
                                          <option value="AMBIENT" style={modalOptionStyle}>Ambient (Dry)</option>
                                          <option value="CHILLED" style={modalOptionStyle}>Chilled (0-4°C)</option>
                                          <option value="SUB_ZERO" style={modalOptionStyle}>Sub-Zero (Frozen)</option>
                                        </select>
                                      </div>
                                    </div>

                                    {/* Optional Multi-UOM Configurator */}
                                    <div
                                      className="p-2.5 rounded-lg border space-y-2"
                                      style={{
                                        backgroundColor: 'var(--theme-card-bg)',
                                        borderColor: manualDraftForm.enableMultiUom
                                          ? 'var(--theme-primary)'
                                          : 'var(--theme-border)',
                                      }}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                                          <input
                                            data-testid="manual-form-multi-uom-toggle"
                                            type="checkbox"
                                            checked={manualDraftForm.enableMultiUom}
                                            onChange={(e) =>
                                              handleManualFormFieldChange('enableMultiUom', e.target.checked)
                                            }
                                            className="rounded"
                                          />
                                          <span>{mt.multiUomToggle}</span>
                                        </label>
                                        <span className="text-[10px]" style={{ color: 'var(--theme-text-muted)' }}>
                                          {mt.multiUomNote}
                                        </span>
                                      </div>

                                      {manualDraftForm.enableMultiUom && (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                                          <div>
                                            <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                              {mt.bulkUnitLabel} *
                                            </label>
                                            <input
                                              data-testid="manual-form-bulk-unit"
                                              type="text"
                                              list="manual-entry-bulk-units"
                                              value={manualDraftForm.bulkUnitLabel}
                                              onChange={(e) =>
                                                handleManualFormFieldChange('bulkUnitLabel', e.target.value)
                                              }
                                              placeholder={mt.bulkUnitPlaceholder}
                                              className={`w-full h-8 px-2.5 text-xs ${modalInputClass}`}
                                              style={modalInputStyle}
                                            />
                                          </div>
                                          <div>
                                            <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                              {mt.unitsPerBulk} *
                                            </label>
                                            <QuantityInput
                                              data-testid="manual-form-bulk-factor"
                                              min={2}
                                              allowEmpty
                                              value={manualDraftForm.unitsPerBulkPack.trim() !== '' ? Number(manualDraftForm.unitsPerBulkPack) || 0 : 0}
                                              onChange={(val) =>
                                                handleManualFormFieldChange('unitsPerBulkPack', val > 0 ? String(val) : '')
                                              }
                                              placeholder="12"
                                              className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                              style={modalInputStyle}
                                            />
                                            {manualDraftForm.bulkUnitLabel.trim() && bulkFactorNum > 1 && (
                                              <p className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--theme-primary)' }}>
                                                1 {manualDraftForm.bulkUnitLabel.trim()} = {bulkFactorNum} {manualDraftForm.unit}
                                              </p>
                                            )}
                                          </div>
                                          <div>
                                            <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--theme-text-muted)' }}>
                                              {mt.bulkPriceLabel}
                                            </label>
                                            <CurrencyIdrInput
                                              data-testid="manual-form-bulk-price"
                                              min={0}
                                              allowEmpty
                                              value={manualDraftForm.bulkPackPrice.trim() !== '' ? Number(manualDraftForm.bulkPackPrice) || 0 : 0}
                                              onChange={(val) =>
                                                handleManualFormFieldChange('bulkPackPrice', val > 0 ? String(val) : '')
                                              }
                                              placeholder={autoBulkHintPrice > 0 ? autoBulkHintPrice.toLocaleString('id-ID') : '0'}
                                              className={`w-full h-8 px-2.5 text-xs font-mono text-right ${modalInputClass}`}
                                              style={modalInputStyle}
                                            />
                                            {autoBulkHintPrice > 0 && !manualDraftForm.bulkPackPrice.trim() && (
                                              <p className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--theme-text-muted)' }}>
                                                {mt.bulkPriceHint}: {formatIDR(autoBulkHintPrice)}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Form Action Buttons */}
                                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={handleResetManualForm}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--theme-card-bg)',
                                      borderColor: 'var(--theme-border)',
                                      color: 'var(--theme-text-muted)',
                                    }}
                                  >
                                    {editingQueueKey ? mt.cancelEdit : mt.resetForm}
                                  </button>
                                  <button
                                    type="submit"
                                    data-testid="manual-form-add-btn"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--theme-primary)',
                                      color: 'var(--theme-primary-contrast)',
                                    }}
                                  >
                                    {editingQueueKey ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>{mt.saveChanges}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>{mt.addToQueue}</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </form>
                            );
                          })()}

                          {/* ZONE B: LIVE SCROLLABLE QUEUE TABLE (NO ROW LIMIT) */}
                          <div className="xl:col-span-5 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--theme-text-muted)' }}>
                                {mt.queueTitle} ({manualQueueItems.length} item)
                              </h4>
                              {manualQueueItems.length > 0 && (
                                <span className="text-[11px]" style={{ color: 'var(--theme-text-muted)' }}>
                                  {mt.queueHint}
                                </span>
                              )}
                            </div>

                            {manualQueueItems.length >= 20 && (
                              <div
                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px]"
                                style={{
                                  backgroundColor: 'var(--theme-accent-soft)',
                                  borderColor: 'var(--theme-border)',
                                  color: 'var(--theme-text-primary)',
                                }}
                              >
                                <Info className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--theme-primary)' }} />
                                <span>
                                  {mt.bulkTipPrefix} <strong>{manualQueueItems.length}</strong> {mt.bulkTipSuffix}
                                </span>
                              </div>
                            )}

                            <div
                              className="overflow-x-auto xl:max-h-[calc(92vh-225px)] xl:overflow-y-auto rounded-xl border"
                              style={{
                                backgroundColor: 'var(--theme-card-elevated)',
                                borderColor: 'var(--theme-border)',
                              }}
                            >
                              {manualQueueItems.length === 0 ? (
                                <div className="py-8 px-4 text-center space-y-1">
                                  <p className="text-xs font-semibold" style={{ color: 'var(--theme-text-primary)' }}>
                                    {mt.emptyTitle}
                                  </p>
                                  <p className="text-[11px]" style={{ color: 'var(--theme-text-muted)' }}>
                                    {mt.emptyDesc}
                                  </p>
                                </div>
                              ) : (
                                <table className="w-full text-left text-xs">
                                  <thead
                                    className="sticky top-0 z-10 border-b text-[10px] uppercase font-bold"
                                    style={{
                                      backgroundColor: 'var(--theme-card-bg)',
                                      borderColor: 'var(--theme-border)',
                                      color: 'var(--theme-text-muted)',
                                    }}
                                  >
                                    <tr>
                                      <th className="py-2 px-2.5 w-8 text-center">#</th>
                                      <th className="py-2 px-2.5">SKU</th>
                                      <th className="py-2 px-2.5">{mt.productName.replace(' *', '')}</th>
                                      <th className="py-2 px-2.5">{mt.colCatTax}</th>
                                      <th className="py-2 px-2.5 text-right">{mt.colCostPrice}</th>
                                      <th className="py-2 px-2.5 text-right">Qty</th>
                                      <th className="py-2 px-2.5">{mt.colRack}</th>
                                      <th className="py-2 px-2.5 text-center w-24">{mt.colActions}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {manualQueueItems.map((item, idx) => {
                                      const isCatalog = manualModalIntent === 'CATALOG_ONLY';
                                      const displayQty = isCatalog ? 0 : Number(item.qty) || 0;
                                      const hasQtyError = !isCatalog && !(Number(item.qty) > 0);
                                      const isEditingRow = editingQueueKey === item.rowKey;
                                      const hasUomBadge =
                                        item.enableMultiUom &&
                                        item.bulkUnitLabel.trim() &&
                                        Number(item.unitsPerBulkPack) > 1;
                                      return (
                                        <tr
                                          key={item.rowKey}
                                          className="border-b last:border-b-0 transition-colors"
                                          style={{
                                            borderColor: 'var(--theme-border)',
                                            backgroundColor: isEditingRow
                                              ? 'var(--theme-accent-soft)'
                                              : 'transparent',
                                            borderLeft: hasQtyError
                                              ? '3px solid #DC2626'
                                              : isEditingRow
                                              ? '3px solid var(--theme-primary)'
                                              : '3px solid transparent',
                                          }}
                                        >
                                          <td className="py-2 px-2.5 text-center font-mono text-[11px]" style={{ color: 'var(--theme-text-muted)' }}>
                                            {idx + 1}
                                          </td>
                                          <td className="py-2 px-2.5 font-mono font-bold whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                              {item.imageDataUrl && (
                                                <img
                                                  src={item.imageDataUrl}
                                                  alt={item.sku}
                                                  className="w-7 h-7 rounded-md object-cover border shrink-0"
                                                  style={{ borderColor: 'var(--theme-border)' }}
                                                />
                                              )}
                                              <div>
                                                <span>{item.sku}</span>
                                                {item.isConsignment && (
                                                  <span
                                                    className="ml-1 px-1 py-0.5 rounded text-[9px] font-sans font-bold border"
                                                    style={{ borderColor: '#D97706', color: '#D97706' }}
                                                  >
                                                    KONS
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                          </td>
                                          <td className="py-2 px-2.5 max-w-[210px]" title={item.productName}>
                                            <div className="truncate font-medium">{item.productName}</div>
                                            {hasUomBadge && (
                                              <span
                                                className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-mono border"
                                                style={{
                                                  backgroundColor: 'var(--theme-card-bg)',
                                                  borderColor: 'var(--theme-border)',
                                                  color: 'var(--theme-primary)',
                                                }}
                                              >
                                                1 {item.bulkUnitLabel.trim()} = {item.unitsPerBulkPack} {item.unit}
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2 px-2.5 whitespace-nowrap text-[11px]" style={{ color: 'var(--theme-text-muted)' }}>
                                            {item.category} ·{' '}
                                            {item.taxCategory === 'PPN_EXEMPT_STAPLE'
                                              ? 'Sembako 0%'
                                              : item.taxCategory === 'PB1_10'
                                              ? 'PB1 10%'
                                              : 'PPN 11%'}
                                          </td>
                                          <td className="py-2 px-2.5 text-right font-mono text-[11px] whitespace-nowrap">
                                            {formatIDR(item.isConsignment ? 0 : Number(item.unitCost) || 0)}
                                            <span className="mx-1" style={{ color: 'var(--theme-text-muted)' }}>/</span>
                                            {formatIDR(Number(item.sellingPrice) || 0)}
                                          </td>
                                          <td className="py-2 px-2.5 text-right font-mono font-bold whitespace-nowrap">
                                            {hasQtyError ? (
                                              <span
                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold"
                                                style={{ color: '#DC2626' }}
                                              >
                                                {displayQty} · {mt.mustBePos}
                                              </span>
                                            ) : (
                                              <span>
                                                {displayQty} {item.unit}
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2 px-2.5 font-mono text-[11px] whitespace-nowrap" style={{ color: 'var(--theme-text-muted)' }}>
                                            <div>{item.rackLocation}</div>
                                            <div className="text-[10px] font-sans font-semibold opacity-80">
                                              {item.salesChannel}
                                            </div>
                                          </td>
                                          <td className="py-2 px-2.5">
                                            <div className="flex items-center justify-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleEditQueuedItem(item)}
                                                title={mt.editTip}
                                                className="p-1 rounded-md border cursor-pointer hover:opacity-80"
                                                style={{
                                                  backgroundColor: 'var(--theme-card-bg)',
                                                  borderColor: 'var(--theme-border)',
                                                  color: 'var(--theme-text-primary)',
                                                }}
                                              >
                                                <Edit3 className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDuplicateQueuedItem(item)}
                                                title={mt.dupTip}
                                                className="p-1 rounded-md border cursor-pointer hover:opacity-80"
                                                style={{
                                                  backgroundColor: 'var(--theme-card-bg)',
                                                  borderColor: 'var(--theme-border)',
                                                  color: 'var(--theme-text-muted)',
                                                }}
                                              >
                                                <Copy className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteQueuedItem(item.rowKey)}
                                                title={mt.delTip}
                                                className="p-1 rounded-md border cursor-pointer hover:opacity-80"
                                                style={{
                                                  backgroundColor: 'var(--theme-card-bg)',
                                                  borderColor: 'var(--theme-border)',
                                                  color: '#DC2626',
                                                }}
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* STICKY FOOTER */}
                        {(() => {
                          const isCatalog = manualModalIntent === 'CATALOG_ONLY';
                          const invalidQtyCount = isCatalog
                            ? 0
                            : manualQueueItems.filter((r) => !(Number(r.qty) > 0)).length;
                          const totalEstUnits = isCatalog
                            ? 0
                            : manualQueueItems.reduce((acc, r) => acc + Math.max(0, Number(r.qty) || 0), 0);
                          const totalEstValuation = isCatalog
                            ? 0
                            : manualQueueItems.reduce(
                                (acc, r) =>
                                  acc +
                                  (r.isConsignment
                                    ? 0
                                    : Math.round((Number(r.qty) || 0) * (Number(r.unitCost) || 0))),
                                0
                              );
                          const glLabel = isCatalog
                            ? mt.glZero
                            : manualModalIntent === 'STOCK_ADJUSTMENT'
                            ? (isEn ? 'Stock Adjustment' : 'Penyesuaian Stok')
                            : (isEn ? 'Opening Stock' : 'Stok Awal');
                          return (
                            <div
                              className="shrink-0 p-3 sm:p-4 border-t flex flex-wrap items-center justify-between gap-2.5"
                              style={{
                                backgroundColor: 'var(--theme-card-bg)',
                                borderColor: 'var(--theme-border)',
                              }}
                            >
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                <span className="font-bold">
                                  {mt.totalLabel}: {manualQueueItems.length} item
                                </span>
                                <span className="font-mono" style={{ color: 'var(--theme-text-muted)' }}>
                                  {totalEstUnits.toLocaleString('id-ID')} {mt.unitsLabel} · {formatIDR(totalEstValuation)}
                                  {glLabel ? ` · ${glLabel}` : ''}
                                </span>
                                {invalidQtyCount > 0 && (
                                  <span className="text-[11px] font-bold" style={{ color: '#DC2626' }}>
                                    ({invalidQtyCount} {mt.fixQtySuffix})
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleRequestCloseManualModal}
                                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--theme-card-elevated)',
                                    borderColor: 'var(--theme-border)',
                                    color: 'var(--theme-text-primary)',
                                  }}
                                >
                                  {mt.closeBtn}
                                </button>
                                <button
                                  type="button"
                                  data-testid="manual-modal-stage-btn"
                                  onClick={handleStageManualQueue}
                                  disabled={
                                    isStagingDraft ||
                                    !canMutateStock ||
                                    manualQueueItems.length === 0 ||
                                    invalidQtyCount > 0
                                  }
                                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--theme-primary)',
                                    color: 'var(--theme-primary-contrast)',
                                  }}
                                >
                                  {isStagingDraft ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <FileCheck2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {mt.stageBtnPrefix} {manualQueueItems.length} {mt.stageBtnSuffix}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>,
                    document.body
                  );
                })()}

                {/* DRAFT STAGING & INLINE REVIEW TABLE */}
                {activeImportDraft && activeImportDraft.status === 'DRAFT' && (() => {
                  const activeIntent: InventoryImportIntent = activeImportDraft.importIntent || 'OPENING_BALANCE';
                  const contraPreviewLabel =
                    activeIntent === 'CATALOG_ONLY'
                      ? (isEn ? 'Catalog Only' : 'Katalog Saja')
                      : activeIntent === 'STOCK_ADJUSTMENT'
                      ? (isEn ? 'Stock Adjustment' : 'Penyesuaian Stok')
                      : (isEn ? 'Opening Stock' : 'Stok Awal');
                  const newCount = draftEditableRows.filter((r) => r.status === 'NEW_SKU').length;
                  const restockCount = draftEditableRows.filter((r) => r.status === 'RESTOCK').length;
                  const errorCount = draftEditableRows.filter((r) => r.status === 'VALIDATION_ERROR').length;
                  const totalUnits = draftEditableRows.reduce((s, r) => s + Math.max(0, Number(r.physicalStock) || 0), 0);
                  const rowGlVal = (r: InventoryImportDraftRow) =>
                    r.status === 'VALIDATION_ERROR' ||
                    r.isConsignment ||
                    (r.importIntent || activeIntent) === 'CATALOG_ONLY'
                      ? 0
                      : Math.round((Number(r.physicalStock) || 0) * (Number(r.unitCost) || 0));
                  const totalValIDR = draftEditableRows.reduce((s, r) => s + rowGlVal(r), 0);
                  const est1040IDR = draftEditableRows.reduce(
                    (s, r) => s + (r.itemClassification && r.itemClassification !== 'MERCHANDISE' ? 0 : rowGlVal(r)),
                    0
                  );
                  const est1510IDR = draftEditableRows.reduce(
                    (s, r) => s + (r.itemClassification !== 'FIXED_ASSET' ? 0 : rowGlVal(r)),
                    0
                  );
                  const est1050IDR = draftEditableRows.reduce(
                    (s, r) => s + (r.itemClassification !== 'CONSUMABLE' ? 0 : rowGlVal(r)),
                    0
                  );

                  return (
                    <div ref={draftReviewTableRef} className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--theme-border)' }}>
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-500/15 text-[#D97706] border border-amber-500/30">
                            DRAFT STAGING · {activeIntent}
                          </span>
                          <span className="text-xs font-mono font-bold" style={{ color: 'var(--theme-text-primary)' }}>
                            {activeImportDraft.id}
                          </span>
                          {activeImportDraft.sourceFilename && (
                            <span className="text-[11px] font-mono" style={{ color: 'var(--theme-text-muted)' }}>
                              ({activeImportDraft.sourceFilename})
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-[#16A34A]">
                            {newCount} New SKU
                          </span>
                          <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            {restockCount} Restock
                          </span>
                          {errorCount > 0 && (
                            <span className="text-[11px] font-bold text-[#DC2626]">
                              {errorCount} Error(s)
                            </span>
                          )}
                          <span className="text-[11px] font-mono" style={{ color: 'var(--theme-text-muted)' }}>
                            · {totalUnits.toLocaleString('id-ID')} units · Total {formatIDR(totalValIDR)}
                            {est1040IDR > 0 ? ` · ${isEn ? 'Merch' : 'Dagang'}: ${formatIDR(est1040IDR)}` : ''}
                            {est1510IDR > 0 ? ` · ${isEn ? 'Fixed Asset' : 'Aset Tetap'}: ${formatIDR(est1510IDR)}` : ''}
                            {est1050IDR > 0 ? ` · ${isEn ? 'Supplies' : 'Perlengkapan'}: ${formatIDR(est1050IDR)}` : ''}
                            {totalValIDR > 0 ? ` · ${contraPreviewLabel}` : ` · ${isEn ? 'Catalog Only' : 'Katalog Saja'}`}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSaveDraftEdits}
                            disabled={isSavingDraft || isApplyingDraft || !canMutateStock}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all disabled:opacity-50 cursor-pointer ${
                              isLight
                                ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
                            }`}
                          >
                            {isSavingDraft ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            <span>Save Draft</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleDiscardImportDraft}
                            disabled={isDiscardingDraft || isApplyingDraft}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Discard Draft</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleApplyImportDraft}
                            disabled={
                              isApplyingDraft ||
                              isImporting ||
                              !canMutateStock ||
                              errorCount > 0 ||
                              draftEditableRows.length === 0
                            }
                            className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {isApplyingDraft ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{canMutateStock ? 'Apply Draft to Live Inventory' : 'Read-Only Mode'}</span>
                          </button>
                        </div>
                      </div>

                      {bulkImportDiagnosticReport && (bulkImportDiagnosticReport.errorCount > 0 || bulkImportDiagnosticReport.warningCount > 0) && (
                        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2 font-bold text-amber-900 dark:text-amber-300">
                            <span>
                              Import Diagnostic Analysis ({bulkImportDiagnosticReport.errorCount} error / {bulkImportDiagnosticReport.warningCount} warning)
                            </span>
                            <button
                              type="button"
                              onClick={() => setBulkImportDiagnosticReport(null)}
                              className="text-[10px] underline cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                          {bulkImportDiagnosticReport.issues.slice(0, 6).map((iss, idx) => (
                            <div key={idx} className="space-y-0.5 text-slate-700 dark:text-slate-200">
                              <div>
                                <span className="font-mono font-bold text-rose-700 dark:text-rose-300">[{iss.errorType}]</span>{' '}
                                <span className="font-semibold">{iss.reference}:</span> {iss.rootCause}
                              </div>
                              <div className="text-emerald-800 dark:text-emerald-300">
                                Remediation: {iss.remediationHint}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-[#1A312A]/80">
                        <table className="w-full text-left text-xs">
                          <thead className={`border-b text-[10px] uppercase font-bold ${
                            isLight ? 'bg-gray-50 text-gray-500' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                          }`}>
                            <tr>
                              <th className="py-2.5 px-2.5">Status</th>
                              <th className="py-2.5 px-2.5">SKU &amp; Product</th>
                              <th className="py-2.5 px-2.5">{isEn ? 'Item Type' : 'Jenis'}</th>
                              <th className="py-2.5 px-2.5">Rack / Bin</th>
                              <th className="py-2.5 px-2.5">Qty</th>
                              <th className="py-2.5 px-2.5">Lot / Batch</th>
                              <th className="py-2.5 px-2.5">Expiry Date</th>
                              <th className="py-2.5 px-2.5">Serial Numbers (SN)</th>
                              <th className="py-2.5 px-2.5">Unit Cost</th>
                              <th className="py-2.5 px-2.5">Selling Price</th>
                              <th className="py-2.5 px-2.5 text-center">Del</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
                            {draftEditableRows.map((row) => (
                              <tr
                                key={row.rowId}
                                className={
                                  row.status === 'VALIDATION_ERROR'
                                    ? 'bg-rose-50/60 dark:bg-rose-950/20'
                                    : isLight
                                    ? 'hover:bg-gray-50'
                                    : 'hover:bg-[#0B1714]/60'
                                }
                              >
                                <td className="py-2 px-2.5 align-top whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                      row.status === 'NEW_SKU'
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                        : row.status === 'RESTOCK'
                                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                    }`}
                                  >
                                    {row.status === 'NEW_SKU'
                                      ? 'NEW SKU'
                                      : row.status === 'RESTOCK'
                                      ? 'RESTOCK'
                                      : 'VALIDATION ERROR'}
                                  </span>
                                  {row.validationError && (
                                    <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[140px] leading-tight">
                                      {row.validationError}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2 px-2.5 align-top min-w-[170px]">
                                  <div className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{row.sku}</div>
                                  <div className={`text-[11px] font-medium truncate max-w-[190px] ${isLight ? 'text-gray-800' : 'text-slate-200'}`}>
                                    {row.productName}
                                  </div>
                                  <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                                    {row.category} · {row.unit}
                                  </div>
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <select
                                    value={row.itemClassification || 'MERCHANDISE'}
                                    onChange={(e) =>
                                      handleDraftRowFieldChange(
                                        row.rowId,
                                        'itemClassification',
                                        e.target.value as ItemClassification
                                      )
                                    }
                                    className={`w-32 px-2 py-1 text-[11px] font-semibold rounded-lg ${inputClass}`}
                                  >
                                    <option value="MERCHANDISE">{isEn ? 'Merchandise' : 'Barang Dagang'}</option>
                                    <option value="FIXED_ASSET">{isEn ? 'Fixed Asset' : 'Aset Tetap'}</option>
                                    <option value="CONSUMABLE">{isEn ? 'Consumable' : 'Perlengkapan'}</option>
                                  </select>
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <input
                                    type="text"
                                    value={row.rackLocation}
                                    onChange={(e) =>
                                      handleDraftRowFieldChange(row.rowId, 'rackLocation', e.target.value.toUpperCase())
                                    }
                                    className={`w-24 px-2 py-1 text-[11px] font-mono rounded-lg ${inputClass}`}
                                    placeholder="RACK-GEN-01"
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <input
                                    type="number"
                                    min={(row.importIntent || activeIntent) === 'CATALOG_ONLY' ? 0 : 1}
                                    step="1"
                                    disabled={(row.importIntent || activeIntent) === 'CATALOG_ONLY'}
                                    value={row.physicalStock}
                                    onChange={(e) =>
                                      handleDraftRowFieldChange(row.rowId, 'physicalStock', Number(e.target.value))
                                    }
                                    className={`w-16 px-2 py-1 text-[11px] font-mono text-right rounded-lg disabled:opacity-50 ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <input
                                    type="text"
                                    value={row.lotNumber}
                                    disabled={(row.importIntent || activeIntent) === 'CATALOG_ONLY'}
                                    onChange={(e) =>
                                      handleDraftRowFieldChange(row.rowId, 'lotNumber', e.target.value)
                                    }
                                    placeholder={(row.importIntent || activeIntent) === 'CATALOG_ONLY' ? '—' : 'LOT-...'}
                                    className={`w-36 px-2 py-1 text-[11px] font-mono rounded-lg disabled:opacity-50 ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <input
                                    type="date"
                                    value={row.expiryDate}
                                    disabled={(row.importIntent || activeIntent) === 'CATALOG_ONLY'}
                                    onChange={(e) =>
                                      handleDraftRowFieldChange(row.rowId, 'expiryDate', e.target.value)
                                    }
                                    className={`w-32 px-2 py-1 text-[11px] font-mono rounded-lg disabled:opacity-50 ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <input
                                    type="text"
                                    value={draftSnTextMap[row.rowId] ?? row.serialNumbers.join(', ')}
                                    onChange={(e) => handleDraftSnChange(row.rowId, e.target.value)}
                                    placeholder="Optional: SN-01, SN-02"
                                    className={`w-36 px-2 py-1 text-[11px] font-mono rounded-lg ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <CurrencyIdrInput
                                    min={0}
                                    disabled={Boolean(row.isConsignment)}
                                    value={row.isConsignment ? 0 : row.unitCost}
                                    onChange={(val) =>
                                      handleDraftRowFieldChange(row.rowId, 'unitCost', Math.round(val))
                                    }
                                    className={`w-28 px-2 py-1 text-[11px] font-mono text-right rounded-lg disabled:opacity-50 ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top">
                                  <CurrencyIdrInput
                                    min={0}
                                    value={row.sellingPrice}
                                    onChange={(val) =>
                                      handleDraftRowFieldChange(row.rowId, 'sellingPrice', Math.round(val))
                                    }
                                    className={`w-28 px-2 py-1 text-[11px] font-mono text-right rounded-lg ${inputClass}`}
                                  />
                                </td>
                                <td className="py-2 px-2 align-top text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDraftRow(row.rowId)}
                                    title="Remove row from draft"
                                    className="p-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}

                {/* Recent Applied Drafts History (Compact 1-Line Chips) */}
                {importDraftsList.some((d) => d.status === 'APPLIED') && (
                  <div className="pt-2.5 border-t border-gray-100 dark:border-[#1A312A] flex flex-wrap items-center gap-1.5">
                    <span className={`text-[10.5px] font-bold uppercase tracking-wider mr-1 ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                      Recently Applied:
                    </span>
                    {importDraftsList
                      .filter((d) => d.status === 'APPLIED')
                      .slice(0, 4)
                      .map((d) => (
                        <div
                          key={d.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] max-w-full ${
                            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0F1F1B] border-[#1A312A]'
                          }`}
                        >
                          <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 truncate max-w-[160px]">
                            {d.id}
                          </span>
                          <span className={`truncate max-w-[150px] ${isLight ? 'text-gray-600' : 'text-slate-400'}`}>
                            {d.storeName} · {d.summary.totalRows}r · {formatIDR(d.appliedMeta?.totalValuationIDR ?? d.summary.totalValuationIDR)}
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0">
                            APPLIED
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. INTER-WAREHOUSE STOCK TRANSFERS (ODOO COMPACT WORKSPACE + DRAWER)      */}
      {/* ========================================================================= */}
      {activeSubTab === 'transfer' && (() => {
        const pendingApprovalCount = transferRecords.filter((t) => t.status === 'PENDING_APPROVAL').length;
        const inTransitCount = transferRecords.filter((t) => t.status === 'in_transit').length;
        const totalUnitsMoved = transferRecords.reduce((sum, t) => sum + (t.quantity || 0), 0);
        const totalReallocatedIDR = transferRecords.reduce((sum, t) => sum + (t.totalTransferValue || 0), 0);
        const totalAssetsOut = transferRecords.reduce((s, t) => s + (t.returnableAssetOutstanding || 0), 0);
        const totalAssetsReturned = transferRecords.reduce(
          (s, t) => s + Math.max(0, (t.returnableAssetQty || 0) - (t.returnableAssetOutstanding || 0)),
          0
        );

        const filteredTransfers = transferRecords.filter((t) => {
          const normStatus = (t.status || 'completed').toUpperCase();
          if (transferFilterStatus !== 'ALL' && normStatus !== transferFilterStatus) return false;
          if (transferSearchQuery.trim()) {
            const q = transferSearchQuery.toLowerCase();
            return (
              (t.id || '').toLowerCase().includes(q) ||
              (t.sku || '').toLowerCase().includes(q) ||
              (t.productName || '').toLowerCase().includes(q) ||
              (t.sourceStoreName || '').toLowerCase().includes(q) ||
              (t.destinationStoreName || '').toLowerCase().includes(q)
            );
          }
          return true;
        });

        const renderTransferStatusBadge = (status?: string) => {
          const norm = (status || 'completed').toUpperCase();
          if (norm === 'PENDING_APPROVAL') {
            return (
              <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                <Clock className="w-3 h-3 shrink-0" />
                {tt.statusPendingApproval}
              </span>
            );
          }
          if (norm === 'IN_TRANSIT') {
            return (
              <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-500/30">
                <Truck className="w-3 h-3 shrink-0" />
                {tt.statusInTransit}
              </span>
            );
          }
          if (norm === 'REJECTED') {
            return (
              <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                <X className="w-3 h-3 shrink-0" />
                {tt.statusRejected}
              </span>
            );
          }
          return (
            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              {tt.statusCompleted}
            </span>
          );
        };

        return (
          <div data-testid="transfer-workspace" className="space-y-3 animate-fadeIn">
            {/* 1. Compact Odoo Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="gm-icon-badge w-7 h-7 rounded-lg flex items-center justify-center shrink-0">
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                </div>
                <h2 className={`text-sm sm:text-base font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {isWarehouseStaff ? tt.warehouseTitle : tt.title}
                </h2>
                <InfoTooltip text={tt.tooltip} />
                {(isWarehouseStaff || isBranchScoped) && (
                  <span className="gm-theme-pill hidden sm:inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold border">
                    <Lock className="w-3 h-3 shrink-0" />
                    {tt.branchLockedBadge}
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="open-transfer-drawer-btn"
                disabled={!canMutateStock}
                onClick={() => setIsTransferDrawerOpen(true)}
                className="gm-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{isWarehouseStaff ? tt.btnSubmitRequest : tt.btnCreateTransfer}</span>
              </button>
            </div>

            {/* 2. Single-Row Interactive KPI Strip (Role-Aware 3rd Slot) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setTransferFilterStatus('ALL')}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  transferFilterStatus === 'ALL'
                    ? 'gm-selected-card'
                    : isLight
                    ? 'bg-white border-slate-200 hover:border-slate-300'
                    : 'bg-[#0B1714] border-[#1A312A]/80 hover:border-slate-700'
                }`}
              >
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block truncate">
                  {tt.kpiTotalTransfers}
                </span>
                <span className={`text-base font-bold font-mono tabular-nums mt-0.5 block ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {transferRecords.length} <span className="text-[11px] font-normal text-slate-400">{tt.recordsSuffix}</span>
                </span>
              </button>

              <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]/80'}`}>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block truncate">
                  {tt.kpiTotalUnits}
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-[#164E29] dark:text-emerald-400 mt-0.5 block">
                  {totalUnitsMoved} <span className="text-[11px] font-normal text-slate-400">{tt.unitsSuffix}</span>
                </span>
              </div>

              {isWarehouseStaff ? (
                <button
                  type="button"
                  data-testid="kpi-pending-approval"
                  onClick={() => setTransferFilterStatus('PENDING_APPROVAL')}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    transferFilterStatus === 'PENDING_APPROVAL'
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/25'
                      : isLight
                      ? 'bg-white border-slate-200 hover:border-amber-300'
                      : 'bg-[#0B1714] border-[#1A312A]/80 hover:border-amber-700/60'
                  }`}
                >
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block truncate">
                    {tt.kpiPendingApproval}
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5 block">
                    {pendingApprovalCount} <span className="text-[11px] font-normal text-slate-400">{tt.recordsSuffix}</span>
                  </span>
                </button>
              ) : (
                <div
                  data-testid="kpi-reallocated-value"
                  className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]/80'}`}
                >
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block truncate">
                    {tt.kpiReallocatedValue}
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 block truncate">
                    {formatIDR(totalReallocatedIDR)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setTransferFilterStatus('IN_TRANSIT')}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  transferFilterStatus === 'IN_TRANSIT'
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/25'
                    : isLight
                    ? 'bg-white border-slate-200 hover:border-slate-300'
                    : 'bg-[#0B1714] border-[#1A312A]/80 hover:border-slate-700'
                }`}
              >
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block truncate">
                  {tt.kpiInTransitPool}
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-0.5 block">
                  {inTransitCount} <span className="text-[11px] font-normal">{tt.inTransitSuffix}</span>
                </span>
                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 block truncate">
                  {totalAssetsOut} {tt.assetsOutSuffix} · {totalAssetsReturned} {tt.assetsReturnedSuffix}
                </span>
              </button>
            </div>

            {/* 3. Compact Omni-Search + Status Filter Strip + Tracking Table (Above the Fold) */}
            <div className={`${cardClass} overflow-hidden`}>
              <div
                className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                  isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-[#0F1F1B]/60 border-[#1A312A]/80'
                }`}
              >
                <div className="relative flex-1 min-w-[210px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={transferSearchQuery}
                    onChange={(e) => setTransferSearchQuery(e.target.value)}
                    placeholder={tt.searchPlaceholder}
                    className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-[#164E29] ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-[#0B1714] border-[#1A312A] text-slate-100 placeholder:text-slate-500'
                    }`}
                  />
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { key: 'ALL', label: tt.statusAll },
                      { key: 'PENDING_APPROVAL', label: `${tt.statusPendingApproval} (${pendingApprovalCount})` },
                      { key: 'IN_TRANSIT', label: tt.statusInTransit },
                      { key: 'COMPLETED', label: tt.statusCompleted },
                      { key: 'REJECTED', label: tt.statusRejected },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setTransferFilterStatus(st.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        transferFilterStatus === st.key
                          ? 'bg-[#164E29] text-white shadow-2xs'
                          : isLight
                          ? 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          : 'bg-[#0B1714] border border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTransfers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium py-10 text-center">
                  {tt.emptyState}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr
                        className={`border-b text-[11px] font-bold tracking-wider uppercase ${
                          isLight ? 'bg-slate-50/80 text-slate-500 border-slate-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                        }`}
                      >
                        <th className="py-2.5 px-3.5">{tt.colRef}</th>
                        <th className="py-2.5 px-3">{tt.colDateTime}</th>
                        <th className="py-2.5 px-3">{tt.colSkuProduct}</th>
                        <th className="py-2.5 px-3">{tt.colFromOutlet}</th>
                        <th className="py-2.5 px-3">{tt.colToOutlet}</th>
                        <th className="py-2.5 px-3 text-center">{tt.colQuantity}</th>
                        {!isWarehouseStaff && (
                          <th className="py-2.5 px-3 text-right">{tt.colValuation}</th>
                        )}
                        <th className="py-2.5 px-3 text-center">{tt.colStatusAction}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                      {filteredTransfers.map((t) => (
                        <tr
                          key={t.id}
                          className={`transition-colors ${isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}`}
                        >
                          <td className="py-2.5 px-3.5 font-mono font-bold text-[#164E29] dark:text-emerald-400 whitespace-nowrap">
                            {t.id}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(t.timestamp).toLocaleDateString()}{' '}
                            {new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-[10px] text-slate-400 block">{t.sku}</span>
                            <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                              {t.productName}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium gm-theme-link">
                              {t.sourceStoreName}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                              {t.destinationStoreName}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className="gm-theme-pill inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border">
                              {t.quantity} {tt.unitsSuffix}
                            </span>
                          </td>
                          {!isWarehouseStaff && (
                            <td className="py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap">
                              {formatIDR(t.totalTransferValue)}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex flex-col items-center gap-1">
                              <div className="inline-flex items-center gap-1.5">
                                {renderTransferStatusBadge(t.status)}

                                {t.status === 'PENDING_APPROVAL' && canApproveTransfers && (
                                  <>
                                    <button
                                      type="button"
                                      data-testid="approve-transfer-btn"
                                      disabled={processingTransferId === t.id}
                                      onClick={() => handleApproveTransfer(t.id)}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                    >
                                      {tt.btnApprove}
                                    </button>
                                    <button
                                      type="button"
                                      data-testid="reject-transfer-btn"
                                      disabled={processingTransferId === t.id}
                                      onClick={() => handleRejectTransfer(t.id)}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                    >
                                      {tt.btnReject}
                                    </button>
                                  </>
                                )}

                                {t.status === 'in_transit' && canConfirmArrivals && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await apiClient.receiveStockTransfer(t.id);
                                        onShowToast(tt.approvalSuccessTitle, res.message);
                                        fetchAllSettings();
                                        onRefreshData?.();
                                      } catch (err: any) {
                                        onShowToast('Receive Failed', err?.message || 'Error confirming transfer receipt');
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    {tt.btnConfirmReceipt}
                                  </button>
                                )}
                              </div>

                              {(t.returnableAssetQty || 0) > 0 && (
                                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                                      (t.returnableAssetOutstanding || 0) > 0
                                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                        : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
                                    }`}
                                    title={t.returnableAssetIds ? `Asset IDs: ${t.returnableAssetIds}` : t.returnableAssetType}
                                  >
                                    {(t.returnableAssetOutstanding || 0) > 0
                                      ? `${t.returnableAssetOutstanding}/${t.returnableAssetQty} ${t.returnableAssetType || 'Assets'}`
                                      : `${t.returnableAssetQty} ${tt.assetsReturnedSuffix}`}
                                  </span>
                                  {(t.returnableAssetOutstanding || 0) > 0 && canMutateStock && (
                                    <button
                                      type="button"
                                      disabled={returningAssetTransferId === t.id}
                                      onClick={async () => {
                                        setReturningAssetTransferId(t.id);
                                        try {
                                          const res = await apiClient.confirmTransferReturnableReturn(t.id);
                                          onShowToast(tt.approvalSuccessTitle, res.message);
                                          fetchAllSettings();
                                          onRefreshData?.();
                                        } catch (err: any) {
                                          onShowToast('Return Failed', err?.message || 'Could not confirm asset return');
                                        } finally {
                                          setReturningAssetTransferId(null);
                                        }
                                      }}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap cursor-pointer"
                                    >
                                      {tt.btnReturnConfirm}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 4. Portaled Slide-Over Drawer for Creating / Requesting Stock Transfer */}
            {isTransferDrawerOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[105] flex justify-end bg-black/60 backdrop-blur-xs gm-backdrop-fade`}
                  onClick={() => setIsTransferDrawerOpen(false)}
                >
                  <aside
                    data-testid="transfer-create-drawer"
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full max-w-lg h-full flex flex-col border-l shadow-2xl overflow-hidden ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                    }`}
                  >
                    <div
                      className={`px-5 py-3.5 border-b flex items-center justify-between ${
                        isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-[#164E29] text-white flex items-center justify-center shrink-0">
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        </div>
                        <h3 className="text-sm font-bold truncate">
                          {isWarehouseStaff ? tt.drawerRequestTitle : tt.drawerCreateTitle}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsTransferDrawerOpen(false)}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          isLight ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-[#132822] text-slate-400'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5 space-y-4">
                      {isWarehouseStaff && (
                        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{tt.drawerApprovalHint}</span>
                        </div>
                      )}

                      <div>
                        <label className={labelClass}>{tt.fieldSku}</label>
                        <select
                          value={transferSku}
                          onChange={(e) => setTransferSku(e.target.value)}
                          className={`w-full border ${inputClass}`}
                        >
                          {uniqueTransferSkuTiers.map((t, idx) => (
                            <option key={`${t.sku}-${idx}`} value={t.sku}>
                              {t.sku} - {t.productName} ({t.category})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className={`text-[13px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                              {tt.fieldSourceOutlet}
                            </label>
                            {(isWarehouseStaff || isBranchScoped) && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#164E29] dark:text-emerald-400">
                                <Lock className="w-2.5 h-2.5" />
                                Locked
                              </span>
                            )}
                          </div>
                          <select
                            data-testid="transfer-source-select"
                            disabled={isWarehouseStaff || isBranchScoped}
                            value={isWarehouseStaff || isBranchScoped ? lockedBranchId : transferSourceStore}
                            onChange={(e) => setTransferSourceStore(e.target.value)}
                            className={`w-full border ${inputClass} disabled:opacity-70 disabled:cursor-not-allowed`}
                          >
                            {storeOutlets.map((st) => (
                              <option key={st.storeId} value={st.storeId}>
                                {st.storeName} ({st.city})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className={labelClass}>{tt.fieldDestOutlet}</label>
                          <select
                            data-testid="transfer-dest-select"
                            value={transferDestStore}
                            onChange={(e) => setTransferDestStore(e.target.value)}
                            className={`w-full border ${inputClass}`}
                          >
                            {storeOutlets
                              .filter((st) =>
                                isWarehouseStaff || isBranchScoped ? st.storeId !== lockedBranchId : true
                              )
                              .map((st) => (
                                <option key={st.storeId} value={st.storeId}>
                                  {st.storeName} ({st.city})
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>{tt.fieldQuantity}</label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={transferQty}
                          onChange={(e) => setTransferQty(Math.max(1, Number(e.target.value) || 1))}
                          className={`w-full border font-mono ${inputClass}`}
                        />
                      </div>

                      <div className="pt-3 border-t border-slate-200 dark:border-[#1A312A] space-y-3">
                        <div>
                          <label className={labelClass}>{tt.fieldAssetType}</label>
                          <select
                            value={transferAssetType}
                            onChange={(e) => setTransferAssetType(e.target.value)}
                            className={`w-full border ${inputClass}`}
                          >
                            <option value="NONE">{tt.assetNone}</option>
                            <option value="KRAT_PLASTIK_BUAH">{tt.assetCrate}</option>
                            <option value="PALLET_KAYU_B2B">{tt.assetPallet}</option>
                            <option value="COLD_CHAIN_THERMAL_BOX">{tt.assetColdBox}</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className={labelClass}>{tt.fieldAssetIds}</label>
                            <input
                              type="text"
                              disabled={transferAssetType === 'NONE'}
                              value={transferAssetIds}
                              onChange={(e) => setTransferAssetIds(e.target.value)}
                              placeholder={
                                transferAssetType === 'NONE'
                                  ? tt.assetIdsPlaceholderDisabled
                                  : tt.assetIdsPlaceholderActive
                              }
                              className={`w-full border font-mono text-xs ${inputClass} disabled:opacity-50`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>{tt.fieldAssetQty}</label>
                            <input
                              type="number"
                              min={1}
                              max={200}
                              disabled={transferAssetType === 'NONE'}
                              value={transferAssetQty}
                              onChange={(e) => setTransferAssetQty(Math.max(1, Number(e.target.value) || 1))}
                              className={`w-full border font-mono ${inputClass} disabled:opacity-50`}
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>{tt.fieldNotes}</label>
                        <input
                          type="text"
                          value={transferNotes}
                          onChange={(e) => setTransferNotes(e.target.value)}
                          placeholder={tt.notesPlaceholder}
                          className={`w-full border text-xs ${inputClass}`}
                        />
                      </div>
                    </div>

                    <div
                      className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
                        isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setIsTransferDrawerOpen(false)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-[#0B1714] border-slate-700 text-slate-300 hover:bg-[#132822]'
                        }`}
                      >
                        {dict.common.cancel}
                      </button>
                      <button
                        type="button"
                        data-testid="submit-transfer-btn"
                        onClick={handleExecuteTransfer}
                        disabled={isTransferring || !canMutateStock}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#164E29] hover:bg-[#0F4C3A] text-white text-xs font-bold rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {isTransferring ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" />
                        )}
                        <span>{isWarehouseStaff ? tt.ctaSubmitRequest : tt.ctaExecuteTransfer}</span>
                      </button>
                    </div>
                  </aside>
                </div>,
                document.body
              )}
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* 5. APPROVAL WORKFLOW & MATRIX CONFIGURATION TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'approval_matrix' && (
        <ApprovalMatrixModule
          theme={theme}
          activeStaffSession={activeStaffSession}
          selectedStore="CONSOLIDATED"
          approvalRules={approvalRules}
          approvalQueue={approvalQueue}
          onShowToast={onShowToast}
          onRefreshData={() => {
            fetchAllSettings();
            if (onRefreshData) onRefreshData();
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* 6. EMAIL (SMTP) & WHATSAPP BUSINESS API GATEWAY TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'communication_gateway' && (
        <CommunicationGatewaySettingsTab
          theme={theme}
          canEditConfig={isSuperAdmin || isCoo}
          onShowToast={onShowToast}
        />
      )}

      {/* ========================================================================= */}
      {/* 7. IMMUTABLE AUDIT TRAIL & OPERATOR PRODUCTIVITY KPIs (COO / SUPER ADMIN) */}
      {/* ========================================================================= */}
      {activeSubTab === 'audit_kpis' && canViewAuditAndKpis && (
        <AuditTrailKpiTab theme={theme} onShowToast={onShowToast} />
      )}
      </div>

      {showOpnameCameraScanner && (
        <Suspense fallback={null}>
          <MobileBarcodeScannerModal
            isOpen={showOpnameCameraScanner}
            onClose={() => setShowOpnameCameraScanner(false)}
            theme={theme}
            mode="stocktake"
            title={`Scan Kamera HP — Stock Opname (${opnameStoreId})`}
            subtitle="Scan barcode produk untuk mencatat hitungan fisik. Stok sistem & GL belum berubah sebelum Post GL Reconciliations."
            catalogItems={filteredOpnameTiers.map((t) => {
              const invMatch = INITIAL_INVENTORY.find((i) => i.sku === t.sku);
              const profile = getEnterpriseSkuProfile(t.sku, t.category, t.unit);
              return {
                sku: t.sku,
                productName: t.productName,
                unit: t.unit,
                barcode: invMatch?.barcode,
                outerBoxBarcode: profile.outerBoxBarcode,
                binLocation: t.warehouseZoneId || profile.defaultBinLocation,
                currentCount: opnameItems[t.sku] !== undefined ? opnameItems[t.sku] : 0,
              };
            })}
            hideSystemStock={false}
            onCaptureScan={async ({ code, matchedItem, qty, applyMode }) => {
              const res = await apiClient.scanIncrementStocktake(
                `STD-SETTINGS-${opnameStoreId}-${opnameCameraNonce}`,
                {
                  barcode: code,
                  sku: matchedItem?.sku,
                  deltaQty: qty ?? 1,
                  mode: applyMode ?? 'add',
                  storeId: opnameStoreId,
                }
              );
              setOpnameItems((prev) => ({
                ...prev,
                [res.sku]: res.countedQty,
              }));
              onShowToast('Scan Opname Tercatat', res.message);
              return {
                ok: true,
                title: res.message,
                detail: `Hitungan draft: ${res.countedQty} ${res.unit}`,
                totalCount: res.countedQty,
              };
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
