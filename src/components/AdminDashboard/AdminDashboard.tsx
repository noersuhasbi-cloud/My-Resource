import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useDarkMode } from '../../context/DarkModeContext';
import { useTheme } from '../../context/ThemeContext';
import { useThemeChartColors } from '../../styles/themeChartColors';
import { usePrint } from '../../context/PrintContext';
import { ThemeSwitcherDropdown } from '../ThemeSwitcherDropdown';
import { QuantityInput } from '../common/NumericInputs';
import type {
  StoreOperationalStatus,
  StoreOutletSchedule,
  WarehouseZone,
  StoreInventoryStock,
  InventoryItem,
  PurchaseRequest,
  PurchaseOrder,
  GoodsReceiptRecord,
  ChartOfAccount,
  GeneralLedgerEntry,
  ProfitAndLossReport,
  BalanceSheetReport,
  CashFlowStatementReport,
  OmzetAnalyticsReport,
  TransactionAuditRecord,
  StaffShiftSession,
  ClimateAdaptiveThresholdConfig,
  InventoryBatch,
  WarehouseBinLocation,
  QCInspectionRecord,
  StockTransferRecord,
  PickerOrder,
  B2BWholesaleOrder,
  WholesaleProduct,
  WasteRecord,
  RemovalStrategyConfig,
  VendorBill,
  EnterpriseSettingsConfig,
  ErpConfigurationSettings,
  EnterpriseNotification,
  TrialGovernanceStatusSnapshot,
  ProcurementFocusTarget,
  VendorBillBridgeTarget,
  CompanyPublicBranding,
  SystemSettingsSnapshot,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import {
  LayoutDashboard,
  Store,
  Boxes,
  Truck,
  ReceiptText,
  FileCode2,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Search,
  ExternalLink,
  DollarSign,
  ShieldAlert,
  ArrowUpRight,
  SlidersHorizontal,
  ChevronRight,
  Package,
  Layers,
  Sparkles,
  Thermometer,
  FileCheck2,
  Calendar,
  Building2,
  Scale,
  ArrowDownRight,
  QrCode,
  Info,
  Check,
  X,
  Edit3,
  Sun,
  Moon,
  Trash2,
  Scan,
  Database,
  BookOpen,
  PanelLeftClose,
  PanelLeft,
  Menu,
  ChevronDown,
  ChevronUp,
  Settings,
  Users,
  Globe2,
  Droplets,
  Wind,
  LogOut,
  Printer,
  Lock,
  ShieldCheck,
} from 'lucide-react';

import { FefoModule } from './FefoModule';
import { WasteModule } from './WasteModule';
import { PickerModule } from './PickerModule';
import { ErdSpecsModule } from './ErdSpecsModule';
import { ProcurementModule } from './ProcurementModule';
import { AccountingModule } from './AccountingModule';
import { RbacModule } from './RbacModule';
import { SecurityAuditModule } from './SecurityAuditModule';
import { AdminSidebar, AdminDashboardTab, AccountingSubTab, SettingsNavGroupId, isDashboardTabAllowed } from './AdminSidebar';
import { PosModule } from './PosModule';
import { InventoryQCModule } from './InventoryQCModule';
import { LogisticsDocsModal } from './LogisticsDocsModal';
import { ApprovalMatrixModule } from './ApprovalMatrixModule';
import { GroceryReportsModule } from './GroceryReportsModule';
import { SettingsModule } from './SettingsModule';
import { MasterDataHubModule } from './MasterDataHubModule';
import { SystemSettingsModule } from './SystemSettingsModule';
import { TrialGovernancePanel } from './TrialGovernancePanel';
import { AuditTrailKpiTab } from './AuditTrailKpiTab';
import { InfoTooltip } from '../InfoTooltip';
import { EnterpriseInventoryView } from './EnterpriseInventoryView';
import { QuotationsModule } from './QuotationsModule';
import { CrmLoyaltyModule } from './CrmLoyaltyModule';
import { NotificationCenterPopover } from './NotificationCenterPopover';
import { ExecutiveStockTicker } from './ExecutiveStockTicker';
import { useTranslation } from '../../i18n/I18nContext';
import type { AppLanguage } from '../../i18n/types';
import {
  normalizeEnterpriseRole,
  isBranchScopedRole,
  getSessionAssignedBranchId,
  isSessionBranchScoped,
  getDefaultTabForRole,
  getDefaultTabForSession,
  getDefaultAccountingSubTabForSession,
  isAccountingSubTabAllowed,
  hasModuleAccess,
  canSessionViewValuation,
  isRoleTabAllowed,
  isOwnerRoleCode,
  isPlatformOwnerSession,
  isSuperAdminSession,
  canViewExecutiveTicker,
  canSelectAllOutlets,
  DEFAULT_ACTIVE_MODULES_FLAGS,
  mergeInventorySubModules,
} from '../../utils/rbac';
import { isSubRoleAllowedByGovernance } from '../../utils/trialGovernance';

interface AdminDashboardProps {
  initialStaffSession?: StaffShiftSession | null;
  onCloseToStorefront: () => void;
  onLogout?: () => void;
  onShowToast: (title: string, message: string) => void;
  enableB2BAndStorefrontPortal?: boolean;
  companyBranding?: CompanyPublicBranding | null;
  onErpSettingsUpdated?: (erpSettings: ErpConfigurationSettings) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  initialStaffSession,
  onCloseToStorefront,
  onLogout,
  onShowToast,
  enableB2BAndStorefrontPortal: propEnableB2BPortal = false,
  companyBranding,
  onErpSettingsUpdated,
}) => {
  // Theme Toggle: Synchronized with global DarkModeContext + Multi-Theme Engine
  const { theme, toggleDarkMode: toggleTheme } = useDarkMode();
  const { hydrateUserTheme } = useTheme();
  const chartColors = useThemeChartColors();
  const { triggerPrint } = usePrint();

  const isLight = theme === 'light';

  const initialLockedBranch = isSessionBranchScoped(initialStaffSession)
    ? getSessionAssignedBranchId(initialStaffSession) || 'store-jkt-senopati'
    : null;

  // Global Store Outlet Filter Selector
  const [selectedGlobalStore, setSelectedGlobalStore] = useState<string>(
    initialLockedBranch || 'CONSOLIDATED'
  );

  // Sidebar Layout State (Responsive Desktop Collapse & Mobile Drawer)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('grocemart_admin_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isFinanceMenuOpen, setIsFinanceMenuOpen] = useState<boolean>(true);
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState<boolean>(true);
  const [isTrialBannerDismissed, setIsTrialBannerDismissed] = useState<boolean>(false);
  const [settingsModulesFocusNonce, setSettingsModulesFocusNonce] = useState<number>(0);

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('grocemart_admin_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [activeTab, setActiveTab] = useState<AdminDashboardTab>(() => {
    if (initialStaffSession) {
      return getDefaultTabForSession(initialStaffSession);
    }
    return 'overview';
  });

  // RBAC Staff Session State (Module 3)
  const [activeStaffSession, setActiveStaffSession] = useState<StaffShiftSession | null>(
    initialStaffSession || null
  );

  const isCurrentRoleBranchScoped = isSessionBranchScoped(activeStaffSession);
  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canMutateOperations = ['store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canMutateClimateThresholds = ['warehouse', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const lockedBranchId =
    getSessionAssignedBranchId(activeStaffSession) || 'store-jkt-senopati';
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const canViewFinancialModules = (() => {
    if (!activeStaffSession) return true;
    if (activeStaffSession.modulePermissions) {
      return (
        isOwnerRoleCode(activeStaffSession.roleCode) ||
        activeStaffSession.modulePermissions.accounting?.view === true
      );
    }
    return canonicalRole === 'store_manager' || canonicalRole === 'admin' || canonicalRole === 'coo' || canonicalRole === 'super_admin';
  })();

  // Cold-Chain State & Manual Temperature Logs
  const [climateConfigs, setClimateConfigs] = useState<ClimateAdaptiveThresholdConfig[]>([]);
  const [manualColdLogs, setManualColdLogs] = useState<Array<{
    id: string;
    zone: string;
    tempCelsius: number;
    recordedBy: string;
    recordedAt: string;
    note: string;
  }>>([
    {
      id: 'LOG-COLD-01',
      zone: 'Chiller Sayur & Susu (2–6°C)',
      tempCelsius: 4.1,
      recordedBy: 'Staf Gudang',
      recordedAt: new Date(Date.now() - 3600000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      note: 'Kondisi normal',
    },
    {
      id: 'LOG-COLD-02',
      zone: 'Freezer Daging & Beku (-18°C)',
      tempCelsius: -18.2,
      recordedBy: 'Staf Gudang',
      recordedAt: new Date(Date.now() - 3600000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      note: 'Suhu stabil',
    },
  ]);
  const [manualColdZone, setManualColdZone] = useState('Chiller Sayur & Susu (2–6°C)');
  const [manualColdTemp, setManualColdTemp] = useState('4.0');
  const [manualColdNote, setManualColdNote] = useState('');

  // Active sub-item for Accounting deep-linking
  const [accountingDeepSubTab, setAccountingDeepSubTab] = useState<AccountingSubTab>(() =>
    getDefaultAccountingSubTabForSession(initialStaffSession)
  );
  const [settingsNavGroup, setSettingsNavGroup] = useState<SettingsNavGroupId>('company_branches_tax');
  const [modulesSubTab, setModulesSubTab] = useState<'modules' | 'trial_governance'>('modules');
  const [auditSubTab, setAuditSubTab] = useState<'audit_log' | 'audit_kpis'>('audit_log');
  const [activePromotionsCount, setActivePromotionsCount] = useState<number>(0);

  useEffect(() => {
    if (!activeStaffSession) return;
    let active = true;
    apiClient
      .getPromotions()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setActivePromotionsCount(list.filter((p) => p.active !== false).length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeStaffSession?.userId]);

  // Cross-module bidirectional traceability jump targets
  const [procurementFocusTarget, setProcurementFocusTarget] = useState<ProcurementFocusTarget | null>(null);
  const [vendorBillBridgeTarget, setVendorBillBridgeTarget] = useState<VendorBillBridgeTarget | null>(null);

  // Additive Trial / Demo Governance snapshot (server-authoritative clock)
  const [trialGovernance, setTrialGovernance] = useState<TrialGovernanceStatusSnapshot | null>(null);

  const handleTrialGovernanceUpdated = useCallback((snap: TrialGovernanceStatusSnapshot) => {
    setTrialGovernance((prev) => {
      if (
        prev &&
        prev.effectiveStatus === snap.effectiveStatus &&
        prev.isOperationalLocked === snap.isOperationalLocked &&
        prev.isExpiringSoon === snap.isExpiringSoon &&
        prev.daysRemaining === snap.daysRemaining &&
        prev.expiresAtIso === snap.expiresAtIso &&
        prev.rbacSummary?.restrictedSubRolesCount === snap.rbacSummary?.restrictedSubRolesCount &&
        prev.rbacSummary?.restrictedModulesCount === snap.rbacSummary?.restrictedModulesCount &&
        JSON.stringify(prev.config) === JSON.stringify(snap.config)
      ) {
        return prev;
      }
      return snap;
    });
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .getTrialGovernance()
      .then((res) => {
        if (active && res?.governance) handleTrialGovernanceUpdated(res.governance);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeStaffSession?.userId, handleTrialGovernanceUpdated]);

  const { language, setLanguage, dict, t, syncSystemDefaultLanguage } = useTranslation();
  const [blockedRouteGuard, setBlockedRouteGuard] = useState<'ACCESS_DENIED' | 'MODULE_DISABLED' | null>(null);
  const [headerLangToast, setHeaderLangToast] = useState<{ id: number; text: string } | null>(null);
  const headerLangToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (headerLangToastTimerRef.current) {
        clearTimeout(headerLangToastTimerRef.current);
      }
    };
  }, []);

  const handleHeaderLanguageSwitch = useCallback(
    (nextLang: AppLanguage) => {
      if (nextLang === language) return;
      setLanguage(nextLang);
      if (headerLangToastTimerRef.current) {
        clearTimeout(headerLangToastTimerRef.current);
      }
      const message =
        nextLang === 'en' ? dict.header.languageSwitchedToEn : dict.header.languageSwitchedToId;
      setHeaderLangToast({ id: Date.now(), text: message });
      headerLangToastTimerRef.current = setTimeout(() => {
        setHeaderLangToast(null);
        headerLangToastTimerRef.current = null;
      }, 2000);
    },
    [language, setLanguage, dict.header.languageSwitchedToEn, dict.header.languageSwitchedToId]
  );

  // Enterprise & System Settings (Feature Flags, RBAC, COA Mapping, Business Rules)
  const [enterpriseSettings, setEnterpriseSettings] = useState<EnterpriseSettingsConfig | null>(null);
  const [systemSettings, setSystemSettings] = useState<SystemSettingsSnapshot | null>(null);
  const activeModulesFlags = systemSettings?.activeModules || DEFAULT_ACTIVE_MODULES_FLAGS;
  const coldStorageMode = systemSettings?.coldStorageMode || 'manual_log';
  const [isColdStoragePanelOpen, setIsColdStoragePanelOpen] = useState(false);
  const showExecutiveTicker = canViewExecutiveTicker(activeStaffSession);
  const allowAllOutletsSelector = canSelectAllOutlets(activeStaffSession);

  // Non-disruptive sync of persisted tenant default language into I18nContext
  useEffect(() => {
    if (systemSettings?.language === 'id' || systemSettings?.language === 'en') {
      syncSystemDefaultLanguage(systemSettings.language);
    }
  }, [systemSettings?.language, syncSystemDefaultLanguage]);

  // Direct URL path route guard (/settings, /crm, /logistics, /pos, /inventory, /fefo, /waste, /purchasing, /accounting)
  useEffect(() => {
    const evaluateUrlRoute = () => {
      if (typeof window === 'undefined' || !activeStaffSession) return;
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      const routeMap: Record<string, AdminDashboardTab> = {
        '/master-data': 'master_data',
        '/settings': 'system_settings',
        '/system-settings': 'system_settings',
        '/crm': 'crm',
        '/logistics': 'logistics',
        '/fleet': 'logistics',
        '/pos': 'pos',
        '/inventory': 'inventory',
        '/fefo': 'fefo',
        '/waste': 'waste',
        '/purchasing': 'procurement',
        '/accounting': 'accounting',
        '/overview': 'overview',
      };
      const requestedTab = routeMap[pathname];
      if (!requestedTab) {
        setBlockedRouteGuard(null);
        return;
      }
      const portalEnabled = Boolean(
        enterpriseSettings?.erpSettings?.enableB2BFeatures ??
          enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
          propEnableB2BPortal
      );
      if (requestedTab === 'system_settings' && !isDashboardTabAllowed(activeStaffSession, 'system_settings', trialGovernance, portalEnabled, activeModulesFlags)) {
        setBlockedRouteGuard('ACCESS_DENIED');
        return;
      }
      if (!isDashboardTabAllowed(activeStaffSession, requestedTab, trialGovernance, portalEnabled, activeModulesFlags)) {
        const disabledByFlag =
          (requestedTab === 'crm' && activeModulesFlags.crm === false) ||
          (requestedTab === 'logistics' && activeModulesFlags.fleetLogistik === false) ||
          (requestedTab === 'pos' && activeModulesFlags.posKasir === false) ||
          (requestedTab === 'waste' && activeModulesFlags.wasteShrinkage === false) ||
          (requestedTab === 'procurement' && activeModulesFlags.purchasing === false) ||
          (requestedTab === 'accounting' && activeModulesFlags.akuntansiCoa === false) ||
          ((requestedTab === 'inventory' || requestedTab === 'fefo') && activeModulesFlags.inventoryFefo === false);
        setBlockedRouteGuard(disabledByFlag ? 'MODULE_DISABLED' : 'ACCESS_DENIED');
        return;
      }
      setBlockedRouteGuard(null);
      setActiveTab(requestedTab);
    };

    evaluateUrlRoute();
    window.addEventListener('popstate', evaluateUrlRoute);
    return () => window.removeEventListener('popstate', evaluateUrlRoute);
  }, [activeStaffSession, activeModulesFlags, trialGovernance, enterpriseSettings, propEnableB2BPortal]);

  // Synchronize API operator context & strictly guard activeTab/subTab redirects
  useEffect(() => {
    apiClient.setOperatorContext(activeStaffSession);
  }, [activeStaffSession]);

  // Hydrate per-user persisted ERP palette on session load or role switch
  useEffect(() => {
    if (activeStaffSession?.themePreference) {
      hydrateUserTheme(activeStaffSession.themePreference);
    }
  }, [activeStaffSession?.userId, activeStaffSession?.themePreference, hydrateUserTheme]);

  useEffect(() => {
    if (!activeStaffSession) return;
    const portalEnabled = Boolean(
      enterpriseSettings?.erpSettings?.enableB2BFeatures ??
        enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
        propEnableB2BPortal
    );

    if (!isDashboardTabAllowed(activeStaffSession, activeTab, trialGovernance, portalEnabled, activeModulesFlags)) {
      const preferredDefault = getDefaultTabForSession(activeStaffSession);
      const fallbackCandidates: AdminDashboardTab[] = [
        preferredDefault,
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
        'master_data',
        'settings',
        'system_settings',
      ];
      const nextAllowedTab = fallbackCandidates.find((tab) =>
        isDashboardTabAllowed(activeStaffSession, tab, trialGovernance, portalEnabled, activeModulesFlags)
      );
      if (nextAllowedTab && nextAllowedTab !== activeTab) {
        setActiveTab(nextAllowedTab);
      }
    }

    if (!isAccountingSubTabAllowed(activeStaffSession, accountingDeepSubTab) || (!portalEnabled && accountingDeepSubTab === 'b2b_ar')) {
      const nextSubTab = getDefaultAccountingSubTabForSession(activeStaffSession);
      if (nextSubTab !== accountingDeepSubTab && (portalEnabled || nextSubTab !== 'b2b_ar')) {
        setAccountingDeepSubTab(nextSubTab);
      } else if (!portalEnabled && accountingDeepSubTab === 'b2b_ar') {
        setAccountingDeepSubTab('pnl');
      }
    }
  }, [activeStaffSession, activeTab, accountingDeepSubTab, trialGovernance, activeModulesFlags, enterpriseSettings?.erpSettings?.enableB2BFeatures, enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal, propEnableB2BPortal]);

  useEffect(() => {
    if (!activeStaffSession) return;
    if (isSessionBranchScoped(activeStaffSession)) {
      const assigned = getSessionAssignedBranchId(activeStaffSession) || 'store-jkt-senopati';
      setSelectedGlobalStore((prev) => (prev === assigned ? prev : assigned));
      setSelectedOutletFilter((prev) => (prev === assigned ? prev : assigned));
      setSelectedFinanceStore((prev) => (prev === assigned ? prev : assigned));
    }
  }, [activeStaffSession]);

  const navigateToProcurementDoc = useCallback(
    (subTab: 'pr' | 'po' | 'gr', docId: string) => {
      const portalEnabled = Boolean(
        enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ?? propEnableB2BPortal
      );
      if (!isDashboardTabAllowed(activeStaffSession, 'procurement', trialGovernance, portalEnabled)) {
        onShowToast('Access Restricted', 'Role aktif tidak memiliki izin akses ke modul Procurement.');
        return;
      }
      setActiveTab('procurement');
      setProcurementFocusTarget({
        subTab,
        docId,
        triggerNonce: Date.now() + Math.random(),
      });
    },
    [activeStaffSession, enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal, propEnableB2BPortal, trialGovernance, onShowToast]
  );

  const navigateToVendorBillBridge = useCallback(
    (bridge: Omit<VendorBillBridgeTarget, 'triggerNonce'>) => {
      const portalEnabled = Boolean(
        enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ?? propEnableB2BPortal
      );
      const payload: VendorBillBridgeTarget = {
        ...bridge,
        triggerNonce: Date.now() + Math.random(),
      };
      const canRouteToAccountingAP =
        isDashboardTabAllowed(activeStaffSession, 'accounting', trialGovernance, portalEnabled) &&
        isAccountingSubTabAllowed(activeStaffSession, 'vendor_bills');
      if (canRouteToAccountingAP) {
        setActiveTab('accounting');
        setAccountingDeepSubTab('vendor_bills');
        setVendorBillBridgeTarget(payload);
        return;
      }
      if (isDashboardTabAllowed(activeStaffSession, 'procurement', trialGovernance, portalEnabled)) {
        setActiveTab('procurement');
        setVendorBillBridgeTarget(payload);
        setProcurementFocusTarget({
          subTab: 'vendor_bills',
          docId: bridge.billId || bridge.poId || '',
          triggerNonce: payload.triggerNonce,
        });
        return;
      }
      onShowToast('Access Restricted', 'Role aktif tidak memiliki izin akses ke modul Vendor Bills (AP).');
    },
    [activeStaffSession, enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal, propEnableB2BPortal, trialGovernance, onShowToast]
  );

  // Loading & refresh
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isHeaderSpinning, setIsHeaderSpinning] = useState<boolean>(true);
  useEffect(() => {
    if (isLoading) {
      setIsHeaderSpinning(true);
      return;
    }
    if (!isHeaderSpinning) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setIsHeaderSpinning(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsHeaderSpinning(false);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [isLoading, isHeaderSpinning]);
  const handleHeaderSpinIteration = useCallback(() => {
    if (!isLoading) {
      setIsHeaderSpinning(false);
    }
  }, [isLoading]);
  const [notifications, setNotifications] = useState<EnterpriseNotification[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);

  // Executive Omzet Analytics
  const [omzetData, setOmzetData] = useState<OmzetAnalyticsReport | null>(null);

  // Store Operations & Outlets
  const [storeStatus, setStoreStatus] = useState<StoreOperationalStatus | null>(null);
  const [storeOutlets, setStoreOutlets] = useState<StoreOutletSchedule[]>([]);
  const [bannerInput, setBannerInput] = useState<string>('');
  const [reopenInput, setReopenInput] = useState<string>('');
  const [editingOutlet, setEditingOutlet] = useState<StoreOutletSchedule | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);

  // State Machine Guard Y.4: Store Closure Override Warning Modal
  const [closureWarningModal, setClosureWarningModal] = useState<{
    outlet: StoreOutletSchedule;
    warningMessage: string;
    activeOrdersCount: number;
  } | null>(null);

  // Multi-Warehouse & Inventory
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [warehouseZones, setWarehouseZones] = useState<WarehouseZone[]>([]);
  const [inventoryTiers, setInventoryTiers] = useState<StoreInventoryStock[]>([]);
  const [selectedOutletFilter, setSelectedOutletFilter] = useState<string>(initialLockedBranch || 'ALL');
  const [selectedStorageZoneFilter, setSelectedStorageZoneFilter] = useState<string>('ALL');
  const [inventorySearch, setInventorySearch] = useState<string>('');
  const [editingTier, setEditingTier] = useState<StoreInventoryStock | null>(null);
  const [inventoryMetrics, setInventoryMetrics] = useState({
    totalStockCount: 0,
    totalValuationWAC: 0,
    lowStockCount: 0,
    totalSkus: 0,
  });
  const [inventoryBatches, setInventoryBatches] = useState<InventoryBatch[]>([]);
  const [warehouseBins, setWarehouseBins] = useState<WarehouseBinLocation[]>([]);
  const [qcInspections, setQcInspections] = useState<QCInspectionRecord[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransferRecord[]>([]);
  const [pickerOrders, setPickerOrders] = useState<PickerOrder[]>([]);
  const [b2bOrders, setB2bOrders] = useState<B2BWholesaleOrder[]>([]);
  const [wholesaleProducts, setWholesaleProducts] = useState<WholesaleProduct[]>([]);
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>([]);
  const [removalStrategies, setRemovalStrategies] = useState<RemovalStrategyConfig | null>(null);

  // Stock Adjustment Modal
  const [adjustingSku, setAdjustingSku] = useState<string | null>(null);
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('Stocktake physical audit');

  // Procurement, Vendor Bills & Enterprise Settings
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [vendorBills, setVendorBills] = useState<VendorBill[]>([]);
  const [isCreatingPR, setIsCreatingPR] = useState<boolean>(false);
  const [selectedPrSku, setSelectedPrSku] = useState<string>('');
  const [prQuantity, setPrQuantity] = useState<number>(50);
  const [prStoreId, setPrStoreId] = useState<string>('');

  // Partial Goods Receipt Modal
  const [activeReceivingPO, setActiveReceivingPO] = useState<PurchaseOrder | null>(null);
  const [deliveryNoteInput, setDeliveryNoteInput] = useState<string>('');
  const [receivedByInput, setReceivedByInput] = useState<string>('Receiving Officer');
  const [receiverNotesInput, setReceiverNotesInput] = useState<string>('');
  const [receivingItemsState, setReceivingItemsState] = useState<{
    [sku: string]: {
      quantityReceived: number;
      batchNumber: string;
      expiryDate: string;
      qualityCondition: string;
      tempCheckCelsius: number;
    };
  }>({});
  const [isSubmittingGR, setIsSubmittingGR] = useState<boolean>(false);

  // Financial Accounting & Multi-Store COA
  const [selectedFinanceStore, setSelectedFinanceStore] = useState<string>(initialLockedBranch || 'CONSOLIDATED');
  const [financeSubTab, setFinanceSubTab] = useState<'pnl' | 'balance_sheet' | 'trial_balance' | 'cash_flow' | 'gl' | 'coa'>('pnl');
  const [chartOfAccounts, setChartOfAccounts] = useState<ChartOfAccount[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<GeneralLedgerEntry[]>([]);
  const [pnlReport, setPnlReport] = useState<ProfitAndLossReport | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReport | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlowStatementReport | null>(null);
  const [auditRecords, setAuditRecords] = useState<TransactionAuditRecord[]>([]);
  const [glSearch, setGlSearch] = useState<string>('');

  const activeStaffSessionRef = useRef(activeStaffSession);
  activeStaffSessionRef.current = activeStaffSession;
  const selectedFinanceStoreRef = useRef(selectedFinanceStore);
  selectedFinanceStoreRef.current = selectedFinanceStore;
  const onShowToastRef = useRef(onShowToast);
  onShowToastRef.current = onShowToast;
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  // Load all backend data
  const refreshAllData = useCallback(async (overrideSession?: StaffShiftSession | null) => {
    const currentSession = activeStaffSessionRef.current;
    const effectiveSession = overrideSession !== undefined ? overrideSession : currentSession;
    if (effectiveSession) {
      apiClient.setOperatorContext(effectiveSession);
    }
    const effectiveRole = effectiveSession ? normalizeEnterpriseRole(effectiveSession.userRole) : 'super_admin';
    const hasMod = (key: Parameters<typeof hasModuleAccess>[1]) =>
      !effectiveSession || hasModuleAccess(effectiveSession, key, 'view') === true;
    const allowAccountingReads = effectiveSession?.modulePermissions
      ? isOwnerRoleCode(effectiveSession.roleCode) || effectiveSession.modulePermissions.accounting?.view === true
      : effectiveRole === 'store_manager' ||
        effectiveRole === 'admin' ||
        effectiveRole === 'coo' ||
        effectiveRole === 'super_admin';
    const allowOmzetReads = hasMod('dashboard') || hasMod('analytics') || allowAccountingReads;
    const allowAuditReads = allowAccountingReads;
    const allowInventoryReads = hasMod('inventory');
    const allowFefoReads = hasMod('fefoBatches') || hasMod('inventory');
    const isB2bFeatureEnabled = Boolean(
      enterpriseSettings?.erpSettings?.enableB2BFeatures ??
        enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
        propEnableB2BPortal
    );
    const allowB2bOrderReads =
      isB2bFeatureEnabled &&
      (hasMod('crm') ||
        hasMod('quotations') ||
        Boolean(
          !effectiveSession?.modulePermissions ||
            isOwnerRoleCode(effectiveSession.roleCode) ||
            (effectiveSession.modulePermissions.accounting?.view &&
              effectiveSession.modulePermissions.accounting?.canAccessAR)
        ));
    const allowProcurementReads =
      hasMod('procurement') ||
      Boolean(effectiveSession?.modulePermissions?.accounting?.view && effectiveSession?.modulePermissions?.accounting?.canAccessAP);
    const allowVendorBillReads =
      allowAccountingReads &&
      (!effectiveSession?.modulePermissions ||
        isOwnerRoleCode(effectiveSession.roleCode) ||
        effectiveSession.modulePermissions.accounting?.canAccessAP === true)
        ? true
        : Boolean(effectiveSession?.modulePermissions?.procurement?.approve === true);
    const allowQcReads = hasMod('qualityControl') || hasMod('inventory');
    const allowTransferReads = hasMod('warehouseTransfers');
    const allowPickerReads = hasMod('fulfillment');
    const allowWasteReads = hasMod('wasteShrinkage');
    const targetFinStore =
      effectiveSession && isBranchScopedRole(effectiveSession.userRole)
        ? effectiveSession.assignedBranchId ||
          (effectiveSession.storeId !== 'ALL' ? effectiveSession.storeId : 'store-jkt-senopati')
        : selectedFinanceStoreRef.current;

    setIsLoading(true);
    try {
      const [
        omzetRes,
        statusRes,
        outletsRes,
        invRes,
        matrixRes,
        prRes,
        poRes,
        grRes,
        coaRes,
        glRes,
        pnlRes,
        bsRes,
        cfRes,
        auditRes,
        rbacRes,
        climateRes,
        batchesRes,
        binsRes,
        qcRes,
        transfersRes,
        pickerRes,
        b2bOrdersRes,
        b2bProdsRes,
        wasteRes,
        strategyRes,
        vendorBillsRes,
        enterpriseSettingsRes,
        notifRes,
        systemSettingsRes,
      ] = await Promise.all([
        allowOmzetReads ? apiClient.getOmzetAnalytics().catch(() => null) : Promise.resolve(null),
        apiClient.getStoreStatus().catch(() => null),
        apiClient.getStoreOutlets().catch(() => []),
        allowInventoryReads
          ? apiClient.getInventory().catch(() => ({ items: [], metrics: { totalStockCount: 0, totalValuationWAC: 0, lowStockCount: 0, totalSkus: 0 } }))
          : Promise.resolve({ items: [], metrics: { totalStockCount: 0, totalValuationWAC: 0, lowStockCount: 0, totalSkus: 0 } }),
        allowInventoryReads
          ? apiClient.getInventoryMatrix().catch(() => ({ warehouseZones: [], storeInventoryTiers: [], outlets: [] }))
          : Promise.resolve({ warehouseZones: [], storeInventoryTiers: [], outlets: [] }),
        allowProcurementReads ? apiClient.getPurchaseRequests().catch(() => []) : Promise.resolve([]),
        allowProcurementReads ? apiClient.getPurchaseOrders().catch(() => []) : Promise.resolve([]),
        allowProcurementReads || allowInventoryReads ? apiClient.getGoodsReceipts().catch(() => []) : Promise.resolve([]),
        allowAccountingReads ? apiClient.getChartOfAccounts().catch(() => []) : Promise.resolve([]),
        allowAccountingReads ? apiClient.getGeneralLedger(targetFinStore).catch(() => []) : Promise.resolve([]),
        allowAccountingReads ? apiClient.getPnLReport(targetFinStore).catch(() => null) : Promise.resolve(null),
        allowAccountingReads ? apiClient.getBalanceSheet(targetFinStore).catch(() => null) : Promise.resolve(null),
        allowAccountingReads ? apiClient.getCashFlow(targetFinStore).catch(() => null) : Promise.resolve(null),
        allowAuditReads ? apiClient.getAuditTrail().catch(() => []) : Promise.resolve([]),
        apiClient.getRbacSession().catch(() => null),
        allowInventoryReads && (systemSettings?.activeModules?.iotColdChain === true)
          ? apiClient.getClimateThresholds().catch(() => [])
          : Promise.resolve([]),
        allowFefoReads ? apiClient.getInventoryBatches().catch(() => []) : Promise.resolve([]),
        allowInventoryReads ? apiClient.getWarehouseBins().catch(() => []) : Promise.resolve([]),
        allowQcReads ? apiClient.getQCInspections().catch(() => []) : Promise.resolve([]),
        allowTransferReads ? apiClient.getStockTransfers().catch(() => []) : Promise.resolve([]),
        allowPickerReads ? apiClient.getPickerOrders().catch(() => []) : Promise.resolve([]),
        allowB2bOrderReads ? apiClient.getB2BOrders().catch(() => []) : Promise.resolve([]),
        isB2bFeatureEnabled ? apiClient.getB2BProducts().catch(() => []) : Promise.resolve([]),
        allowWasteReads ? apiClient.getWasteRecords().catch(() => ({ records: [] })) : Promise.resolve({ records: [] }),
        allowInventoryReads ? apiClient.getRemovalStrategies().catch(() => null) : Promise.resolve(null),
        allowVendorBillReads ? apiClient.getVendorBills().catch(() => []) : Promise.resolve([]),
        apiClient.getEnterpriseSettings().catch(() => null),
        apiClient.getAdminNotifications().catch(() => ({ notifications: [], unreadCount: 0 })),
        apiClient.getSystemSettings().catch(() => null),
      ]);
      if (systemSettingsRes?.settings) {
        setSystemSettings(systemSettingsRes.settings);
        if (systemSettingsRes.settings.activeModules?.iotColdChain && allowInventoryReads && climateRes.length === 0) {
          apiClient.getClimateThresholds().then((cfg) => {
            if (Array.isArray(cfg)) setClimateConfigs(cfg);
          }).catch(() => {});
        }
      }

      if (rbacRes) {
        const currentTarget = effectiveSession || rbacRes.currentSession;
        const matchedProfile = currentTarget?.userId
          ? rbacRes.availableProfiles?.find((p) => p.userId === currentTarget.userId)
          : undefined;

        if (matchedProfile) {
          if (matchedProfile.isActive === false) {
            apiClient.setOperatorContext(null);
            onShowToastRef.current(
              'Account Suspended',
              `${matchedProfile.userName}'s operator access was suspended by Super Admin.`
            );
            onLogoutRef.current?.();
            return;
          }

          const hasAssignmentChanged =
            !activeStaffSessionRef.current ||
            matchedProfile.userRole !== currentTarget.userRole ||
            matchedProfile.storeId !== currentTarget.storeId ||
            matchedProfile.assignedBranchId !== currentTarget.assignedBranchId ||
            matchedProfile.storeName !== currentTarget.storeName;

          if (hasAssignmentChanged) {
            const syncedSession: StaffShiftSession = {
              ...matchedProfile,
              shiftName: currentTarget.shiftName || matchedProfile.shiftName,
              loginTimestamp: currentTarget.loginTimestamp || matchedProfile.loginTimestamp,
              themePreference: matchedProfile.themePreference || currentTarget.themePreference,
            };
            setActiveStaffSession(syncedSession);
            apiClient.setOperatorContext(syncedSession);
          }
        } else if (!initialStaffSession && !overrideSession && !activeStaffSessionRef.current && rbacRes.currentSession) {
          setActiveStaffSession(rbacRes.currentSession);
          apiClient.setOperatorContext(rbacRes.currentSession);
        }
      }
      setClimateConfigs(Array.isArray(climateRes) ? climateRes : []);

      setOmzetData(omzetRes);
      if (statusRes) {
        setStoreStatus(statusRes);
        setBannerInput(statusRes.noticeBanner || '');
        setReopenInput(statusRes.reopenEstimated || '07:00 - 22:00 Daily');
      }
      setStoreOutlets(Array.isArray(outletsRes) ? outletsRes : []);

      setInventory(Array.isArray(invRes?.items) ? invRes.items : []);
      setInventoryMetrics(
        invRes?.metrics || { totalStockCount: 0, totalValuationWAC: 0, lowStockCount: 0, totalSkus: 0 }
      );
      setWarehouseZones(Array.isArray(matrixRes?.warehouseZones) ? matrixRes.warehouseZones : []);
      setInventoryTiers(Array.isArray(matrixRes?.storeInventoryTiers) ? matrixRes.storeInventoryTiers : []);

      setPurchaseRequests(Array.isArray(prRes) ? prRes : []);
      setPurchaseOrders(Array.isArray(poRes) ? poRes : []);
      setGoodsReceipts(Array.isArray(grRes) ? grRes : []);
      setVendorBills(Array.isArray(vendorBillsRes) ? vendorBillsRes : []);
      if (enterpriseSettingsRes) {
        setEnterpriseSettings(enterpriseSettingsRes);
      }

      setChartOfAccounts(Array.isArray(coaRes) ? coaRes : []);
      setLedgerEntries(Array.isArray(glRes) ? glRes : []);
      setPnlReport(pnlRes);
      setBalanceSheet(bsRes);
      setCashFlow(cfRes);
      setAuditRecords(Array.isArray(auditRes) ? auditRes : []);

      setInventoryBatches(Array.isArray(batchesRes) ? batchesRes : []);
      setWarehouseBins(Array.isArray(binsRes) ? binsRes : []);
      setQcInspections(Array.isArray(qcRes) ? qcRes : []);
      setStockTransfers(Array.isArray(transfersRes) ? transfersRes : []);
      setPickerOrders(Array.isArray(pickerRes) ? pickerRes : []);
      setB2bOrders(Array.isArray(b2bOrdersRes) ? b2bOrdersRes : []);
      setWholesaleProducts(Array.isArray(b2bProdsRes) ? b2bProdsRes : []);
      setWasteRecords(Array.isArray((wasteRes as { records?: WasteRecord[] })?.records) ? (wasteRes as { records: WasteRecord[] }).records : []);
      if (strategyRes) {
        setRemovalStrategies(strategyRes);
      }
      if (notifRes) {
        setNotifications(Array.isArray(notifRes.notifications) ? notifRes.notifications : []);
        setUnreadNotificationsCount(Number(notifRes.unreadCount) || 0);
      }
    } catch (err) {
      console.error('Failed to load dashboard data from backend:', err);
    } finally {
      setIsLoading(false);
    }
  }, [initialStaffSession, propEnableB2BPortal, enterpriseSettings?.erpSettings?.enableB2BFeatures, enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal]);

  const handleRefreshData = useCallback(() => {
    return refreshAllData();
  }, [refreshAllData]);

  useEffect(() => {
    refreshAllData(initialStaffSession || activeStaffSession);
    const timer = window.setInterval(() => {
      apiClient
        .getAdminNotifications()
        .then((res) => {
          const nextList = res.notifications || [];
          const nextUnread = res.unreadCount || 0;
          setNotifications((prev) => (JSON.stringify(prev) === JSON.stringify(nextList) ? prev : nextList));
          setUnreadNotificationsCount((prev) => (prev === nextUnread ? prev : nextUnread));
        })
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Reload financials when store filter changes (only for roles authorized to view financial statements)
  useEffect(() => {
    if (!canViewFinancialModules) return;
    const loadStoreFinancials = async () => {
      try {
        const [glRes, pnlRes, bsRes, cfRes] = await Promise.all([
          apiClient.getGeneralLedger(selectedFinanceStore).catch(() => []),
          apiClient.getPnLReport(selectedFinanceStore).catch(() => null),
          apiClient.getBalanceSheet(selectedFinanceStore).catch(() => null),
          apiClient.getCashFlow(selectedFinanceStore).catch(() => null),
        ]);
        setLedgerEntries(glRes);
        setPnlReport(pnlRes);
        setBalanceSheet(bsRes);
        setCashFlow(cfRes);
      } catch (e) {
        console.error('Failed to load store-specific financial data:', e);
      }
    };
    loadStoreFinancials();
  }, [selectedFinanceStore, canViewFinancialModules]);

  // Handlers for Store Operations
  const handleToggleStoreOpen = async () => {
    if (!storeStatus) return;
    setIsUpdatingStatus(true);
    try {
      const newOpen = !storeStatus.isOpen;
      const res = await apiClient.updateStoreStatus({
        isOpen: newOpen,
        isHolidayMode: !newOpen,
        noticeBanner: !newOpen ? (bannerInput || 'Notice: All GroceMart outlets are temporarily closed for scheduled cold-chain inventory audit. Catalog browsing remains available.') : '',
      });
      if (res.storeStatus) {
        setStoreStatus(res.storeStatus);
      }
      onShowToast(
        newOpen ? 'Store Network Opened' : 'Network Closure Mode Activated',
        newOpen ? 'Customer checkouts are live and accepting QRIS payments.' : 'Customer checkouts locked across all outlets.'
      );
    } catch (err) {
      onShowToast('Update Failed', String(err));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSaveBanner = async () => {
    if (!storeStatus) return;
    setIsUpdatingStatus(true);
    try {
      const res = await apiClient.updateStoreStatus({
        noticeBanner: bannerInput,
        reopenEstimated: reopenInput,
      });
      if (res.storeStatus) {
        setStoreStatus(res.storeStatus);
      }
      onShowToast('Notice Banner Updated', 'Custom announcement published to storefront header.');
    } catch (err) {
      onShowToast('Update Failed', String(err));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleToggleOutletEmergency = async (outlet: StoreOutletSchedule, forceOverride = false) => {
    try {
      const updatedEmergency = forceOverride ? true : !outlet.isEmergencyClosed;
      const res = await apiClient.updateStoreOutlet(outlet.storeId, {
        isEmergencyClosed: updatedEmergency,
        closureReason: updatedEmergency ? 'Emergency refrigeration maintenance' : '',
        forceOverride,
      });

      if (res.requiresConfirmation || res.warning === 'ACTIVE_DELIVERIES_IN_PROGRESS') {
        setClosureWarningModal({
          outlet,
          warningMessage: res.message || `${res.activeOrdersCount || 'Active'} orders currently in transit.`,
          activeOrdersCount: res.activeOrdersCount || 1,
        });
        return;
      }

      if (res.outlet) {
        const updatedOutlet = res.outlet;
        setStoreOutlets((prev) => prev.map((o) => (o.storeId === outlet.storeId ? updatedOutlet : o)));
      }
      onShowToast(
        updatedEmergency ? `${outlet.storeName} Closed` : `${outlet.storeName} Reopened`,
        updatedEmergency ? 'Checkout restricted for this specific outlet; catalog view retained.' : 'Operating schedule restored.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Outlet Update Failed', msg);
    }
  };

  const handleSaveOutletHours = async () => {
    if (!editingOutlet) return;
    try {
      const res = await apiClient.updateStoreOutlet(editingOutlet.storeId, {
        openTime: editingOutlet.openTime,
        closeTime: editingOutlet.closeTime,
        daysOpen: editingOutlet.daysOpen,
        isHolidayMode: editingOutlet.isHolidayMode,
        holidayNotice: editingOutlet.holidayNotice,
        closureReason: editingOutlet.closureReason,
      });
      if (res.outlet) {
        const updatedOutlet = res.outlet;
        setStoreOutlets((prev) => prev.map((o) => (o.storeId === editingOutlet.storeId ? updatedOutlet : o)));
        onShowToast('Operating Hours Updated', `${res.outlet.storeName} schedule synchronized.`);
      }
      setEditingOutlet(null);
    } catch (err) {
      onShowToast('Update Failed', String(err));
    }
  };

  // Stock Adjustment
  const handlePerformStockAdjust = async () => {
    if (!adjustingSku || adjustQty === 0) return;
    try {
      const res = await apiClient.adjustStock(adjustingSku, adjustQty, adjustReason, selectedOutletFilter !== 'ALL' ? selectedOutletFilter : 'store-jkt-senopati');
      onShowToast('Inventory Adjusted', `Variance adjusted by ${adjustQty > 0 ? '+' : ''}${adjustQty} units. Journal entry logged.`);
      setAdjustingSku(null);
      setAdjustQty(0);
      refreshAllData();
    } catch (err) {
      onShowToast('Adjustment Error', String(err));
    }
  };

  // Procurement Handlers
  const handleCreatePR = async () => {
    if (!selectedPrSku) return;
    try {
      const res = await apiClient.createPurchaseRequest({
        sku: selectedPrSku,
        suggestedQuantity: prQuantity,
        reason: 'manual_request',
        priority: 'high',
        requestedBy: 'Store Operations Admin',
        storeId:
          prStoreId ||
          (selectedGlobalStore !== 'CONSOLIDATED'
            ? selectedGlobalStore
            : storeOutlets.find((o) => o.isActive !== false)?.storeId || storeOutlets[0]?.storeId || undefined),
      });
      setPurchaseRequests((prev) => [res.purchaseRequest, ...prev]);
      setIsCreatingPR(false);
      onShowToast('Purchase Request Created', `${res.purchaseRequest.id} created for ${res.purchaseRequest.productName}.`);
    } catch (err) {
      onShowToast('PR Failed', String(err));
    }
  };

  const handleApprovePR = async (prId: string) => {
    try {
      const res = await apiClient.approvePurchaseRequest(prId);
      setPurchaseRequests((prev) => prev.map((p) => (p.id === prId ? res.purchaseRequest : p)));
      setPurchaseOrders((prev) => [res.purchaseOrder, ...prev]);
      onShowToast('PR Approved & PO Generated', `Converted to Purchase Order ${res.purchaseOrder.id}.`);
    } catch (err) {
      onShowToast('Approval Failed', String(err));
    }
  };

  // Partial Goods Receipt Setup
  const openReceivingModal = (po: PurchaseOrder) => {
    setActiveReceivingPO(po);
    setDeliveryNoteInput(`SJ-VND-${Date.now().toString().slice(-5)}`);
    setReceivedByInput('Siti Rahmawati (Receiving Clerk)');
    setReceiverNotesInput('');

    // Prepopulate items with remaining backorder as suggested quantity
    const initialMap: typeof receivingItemsState = {};
    po.items.forEach((item) => {
      initialMap[item.sku] = {
        quantityReceived: item.remainingBackorder > 0 ? item.remainingBackorder : item.orderedQuantity,
        batchNumber: `BAT-${Date.now().toString().slice(-6)}`,
        expiryDate: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().split('T')[0],
        qualityCondition: 'Cold-Chain Verified',
        tempCheckCelsius: 3.8,
      };
    });
    setReceivingItemsState(initialMap);
  };

  const handleSubmitPartialGR = async () => {
    if (!activeReceivingPO) return;
    setIsSubmittingGR(true);
    try {
      const itemsPayload = Object.entries(receivingItemsState).map(([sku, data]) => ({
        sku,
        quantityReceived: data.quantityReceived,
        batchNumber: data.batchNumber,
        expiryDate: data.expiryDate,
        qualityCondition: data.qualityCondition,
        tempCheckCelsius: data.tempCheckCelsius,
      }));

      const res = await apiClient.receivePartialGoods({
        poId: activeReceivingPO.id,
        deliveryNoteNumber: deliveryNoteInput,
        receivedBy: receivedByInput,
        receiverNotes: receiverNotesInput,
        warehouseZoneId: activeReceivingPO.warehouseZoneId || 'WH-JKT-SEN-COLD',
        items: itemsPayload,
      });

      onShowToast(
        res.isPartial ? 'Partial Goods Receipt Recorded' : 'PO 100% Fulfilled',
        `GR #${res.goodsReceipt.id} processed. ${res.remainingBackorder} units backorder remaining. GL #${res.journalEntryIds[0]} auto-posted.`
      );

      setActiveReceivingPO(null);
      refreshAllData();
    } catch (err) {
      onShowToast('Goods Receipt Failed', String(err));
    } finally {
      setIsSubmittingGR(false);
    }
  };

  // Filtered inventory matrix
  const filteredTiers = inventoryTiers.filter((tier) => {
    if (selectedOutletFilter !== 'ALL' && selectedOutletFilter !== 'CONSOLIDATED' && tier.storeId !== selectedOutletFilter) return false;
    if (selectedStorageZoneFilter !== 'ALL' && tier.storageType !== selectedStorageZoneFilter) return false;
    if (inventorySearch) {
      const q = inventorySearch.toLowerCase();
      return (
        tier.productName.toLowerCase().includes(q) ||
        tier.sku.toLowerCase().includes(q) ||
        tier.storeName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const cardClass =
    'gm-surface-card gm-theme-card border shadow-sm rounded-2xl';
  const subCardClass =
    'gm-surface-muted gm-theme-subcard border rounded-xl shadow-xs';
  const textTitle = 'text-[var(--theme-text-primary)]';
  const textMuted = 'text-[var(--theme-text-muted)]';
  const tableHeaderClass =
    'gm-theme-thead gm-table-head border-b font-semibold uppercase text-[10px]';
  const inputClass =
    'gm-input border focus:outline-none';
  const modalClass =
    'gm-surface-card gm-theme-card border shadow-2xl rounded-2xl';
  const overviewCardClass =
    'gm-theme-card border border-slate-200/80! dark:border-white/10! shadow-sm rounded-xl transition-all duration-200 ease-out';
  const overviewKpiCardClass =
    `${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md px-3.5 py-3 flex flex-col justify-between`;
  const overviewSubCardClass =
    'gm-theme-subcard border border-slate-200/80! dark:border-white/10! rounded-xl shadow-2xs transition-all duration-200 ease-out hover:border-slate-300/90! dark:hover:border-white/20!';

  const currentModuleTitle = (() => {
    const s = dict.sidebar;
    switch (activeTab) {
      case 'overview':
        return s.overview;
      case 'pos':
        return s.pos;
      case 'crm':
        return s.crm;
      case 'operations':
        return s.operations;
      case 'inventory':
        return s.inventory;
      case 'fefo':
        return s.fefo;
      case 'waste':
        return s.waste;
      case 'picker':
        return s.picker;
      case 'procurement':
        return canonicalRole === 'warehouse' ? dict.procurement.warehouseTitle : s.procurement;
      case 'quotations':
        return s.quotations;
      case 'qc':
        return s.qc;
      case 'logistics':
        return s.logistics;
      case 'transfers':
        return s.transfers;
      case 'approvals':
        return s.approvals;
      case 'reports':
        return s.reports;
      case 'settings': {
        if (settingsNavGroup === 'inventory_erp_rules') return s.settingsInventoryErpRules;
        if (settingsNavGroup === 'finance_approvals') return s.settingsFinanceApprovals;
        if (settingsNavGroup === 'pos_promo_loyalty') return s.settingsPosPromoLoyalty;
        if (settingsNavGroup === 'communication_gateway') return s.settingsEmailWhatsApp;
        return s.settingsCompanyBranchesTax;
      }
      case 'master_data':
        return dict.sidebar.masterData;
      case 'system_settings':
        return s.systemSettings;
      case 'accounting':
        return s.accounting;
      case 'openapi':
        return s.openapi;
      case 'erd':
        return s.erd;
      case 'rbac':
        return s.rbac;
      case 'audit':
        return s.settingsAuditLogKpis;
      default:
        return dict.header.storeOperationsFallback;
    }
  })();

  const lockedBranchName =
    storeOutlets.find((o) => o.storeId === lockedBranchId)?.storeName ||
    activeStaffSession?.storeName ||
    lockedBranchId;

  return (
    <div className={`min-h-screen ${theme === 'dark' ? 'dark' : ''} gm-erp-shell gm-shell-canvas gm-surface gm-daylight-canvas bg-[var(--theme-surface)] dark:bg-[#06100D] text-[var(--theme-text-primary)] dark:text-slate-100 flex font-sans overflow-x-hidden`}>
      {/* 1. Left Vertical Sidebar Component */}
      <AdminSidebar
        theme={theme}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        accountingSubTab={accountingDeepSubTab}
        onSelectAccountingSubTab={(sub) => setAccountingDeepSubTab(sub)}
        settingsNavGroup={settingsNavGroup}
        onSelectSettingsNavGroup={(group) => {
          setSettingsNavGroup(group);
          if (group === 'modules_governance') {
            setModulesSubTab('modules');
          } else if (group === 'audit_log_kpis') {
            setAuditSubTab('audit_log');
          }
        }}
        activePromotionsCount={activePromotionsCount}
        isFinanceMenuOpen={isFinanceMenuOpen}
        onToggleFinanceMenu={() => setIsFinanceMenuOpen((prev) => !prev)}
        isSettingsMenuOpen={isSettingsMenuOpen}
        onToggleSettingsMenu={() => setIsSettingsMenuOpen((prev) => !prev)}
        emergencyClosedCount={storeOutlets.filter((o) => o.isEmergencyClosed).length}
        lowStockCount={inventoryMetrics.lowStockCount}
        partialPoCount={purchaseOrders.filter((p) => p.status === 'Partially Received').length}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onCloseToStorefront={onCloseToStorefront}
        onLogout={onLogout}
        activeStaffSession={activeStaffSession}
        trialGovernance={trialGovernance}
        enableB2BAndStorefrontPortal={Boolean(
          enterpriseSettings?.erpSettings?.enableB2BFeatures ??
            enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
            propEnableB2BPortal
        )}
        companyBranding={companyBranding}
        activeModules={activeModulesFlags}
      />

      {/* 2. Main Content Wrapper with Dynamic Left Margin corresponding to Sidebar */}
      <div
        className={`flex-1 flex flex-col min-w-0 overflow-x-hidden gm-sidebar-main ${
          isSidebarCollapsed ? 'lg:pl-[64px] print:pl-0' : 'lg:pl-[264px] print:pl-0'
        }`}
      >
        {/* Top Utility Header Bar — Strictly Single-Row (50px), Zero Right-Edge Clipping down to 1200px */}
        <header
          data-testid="erp-top-header"
          className="print:hidden gm-chrome-surface gm-shell-header bg-[var(--theme-card-bg)]/95 border-[var(--theme-border)] text-[var(--theme-text-primary)] dark:text-slate-100 shadow-2xs backdrop-blur-md border-b sticky top-0 z-30 h-[50px] px-2.5 sm:px-3.5 flex items-center overflow-x-clip transition-colors"
        >
          <div className="flex items-center justify-between gap-1.5 flex-nowrap w-full min-w-0">
            {/* Left: Mobile Hamburger Toggle + Current Module Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <button
                onClick={() => setIsMobileSidebarOpen(true)}
                className="gm-shell-control lg:hidden p-1.5 rounded-lg border text-xs transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                aria-label={dict.sidebar.openNavMenu}
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 min-w-0 flex-nowrap overflow-hidden">
                <span className="text-xs font-medium whitespace-nowrap shrink-0 hidden lg:inline text-[var(--theme-text-muted)] dark:text-slate-400">
                  GroceMart ERP
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--theme-text-muted)] dark:text-slate-500 shrink-0 hidden lg:inline" />
                <h1
                  title={currentModuleTitle}
                  className="gm-shell-breadcrumb-active text-[13.5px] sm:text-[14.5px] font-semibold tracking-[-0.01em] whitespace-nowrap truncate"
                >
                  {currentModuleTitle}
                </h1>
              </div>
            </div>

            {/* Right: Theme Switcher + Active Staff Session + Branch Scope + Controls — Single Row */}
            <div className="flex items-center gap-1 xl:gap-1.5 flex-nowrap shrink-0">
              {/* Curated 5-Palette Workspace Theme Switcher Dropdown — clean slot left of User Pill */}
              <ThemeSwitcherDropdown />

              {activeStaffSession && (() => {
                const roleCodeKey = String(activeStaffSession.roleCode || '').toUpperCase();
                const userRoleKey = `${String(activeStaffSession.userRole || '').toUpperCase()}_ROLE`;
                const rawRoleKey = String(activeStaffSession.userRole || '').toUpperCase();
                const roleBadgeText =
                  dict.header.roleBadges[roleCodeKey] ||
                  dict.header.roleBadges[userRoleKey] ||
                  dict.header.roleBadges[rawRoleKey] ||
                  activeStaffSession.divisionLabel ||
                  activeStaffSession.userRole.replace(/_/g, ' ');
                const cleanUserName =
                  activeStaffSession.userName.replace(/\s*\([^)]+\)\s*$/, '').trim() ||
                  activeStaffSession.userName;
                const userInitials = cleanUserName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('') || 'U';
                return (
                  <>
                    <div
                      data-testid="header-user-pill-compact"
                      className="hidden md:inline-flex 2xl:hidden items-center justify-center w-8 h-8 rounded-lg border text-[10.5px] font-bold font-mono shrink-0"
                      title={`${cleanUserName} • ${roleBadgeText}`}
                    >
                      {userInitials}
                    </div>
                    <div
                      data-testid="header-user-pill"
                      className="hidden 2xl:flex items-center gap-1.5 h-8 px-2 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 max-w-[148px] 2xl:max-w-[210px] overflow-hidden transition-colors"
                      title={`${cleanUserName} • ${roleBadgeText}`}
                    >
                      <span className="font-bold truncate min-w-0">
                        {cleanUserName}
                      </span>
                      <span
                        data-testid="header-user-role-chip"
                        className="inline-flex items-center whitespace-nowrap shrink-0 text-[9.5px] leading-none px-1.5 py-0.5 rounded uppercase font-mono tracking-tight max-w-[96px] truncate"
                      >
                        {roleBadgeText}
                      </span>
                    </div>
                  </>
                );
              })()}

              {/* Global Outlet Selector: ONLY visible for Owner & Finance; Branch Staff strictly locked to single branch */}
              {allowAllOutletsSelector ? (
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[11px] font-medium hidden 2xl:inline whitespace-nowrap text-[var(--theme-text-muted)] dark:text-slate-400">
                    {dict.header.branchLabel}
                  </span>
                  <select
                    value={selectedGlobalStore}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedGlobalStore(val);
                      setSelectedOutletFilter(val);
                      setSelectedFinanceStore(val);
                      onShowToast(
                        dict.header.branchFilterActive,
                        val === 'CONSOLIDATED' ? dict.header.showingAllBranches : `${dict.header.filteredToBranch} ${val}`
                      );
                    }}
                    title={selectedGlobalStore === 'CONSOLIDATED' ? dict.common.allBranches : selectedGlobalStore}
                    className="gm-shell-control h-8 px-2 rounded-lg text-[11.5px] font-semibold border transition-all max-w-[106px] xl:max-w-[120px] 2xl:max-w-[148px] truncate"
                  >
                    <option value="CONSOLIDATED">{dict.common.allBranches}</option>
                    {storeOutlets.length > 0 ? (
                      storeOutlets
                        .filter((st) => st.isActive !== false)
                        .map((st) => (
                          <option key={st.storeId} value={st.storeId}>
                            {st.storeName} ({st.city})
                          </option>
                        ))
                    ) : (
                      <>
                        <option value="store-jkt-senopati">Senopati Flagship (Jakarta)</option>
                        <option value="store-jkt-pik">PIK 2 The Avenue (Jakarta)</option>
                        <option value="store-jkt-menteng">Menteng Heritage (Jakarta)</option>
                        <option value="store-bdg-dago">Dago Green Market (Bandung)</option>
                        <option value="store-sby-gubeng">Gubeng Central Hub (Surabaya)</option>
                        <option value="store-bali-canggu">Batu Bolong Organic (Bali)</option>
                      </>
                    )}
                    <option value="WH-CDC-01">{dict.common.centralWarehouse}</option>
                  </select>
                </div>
              ) : (
                <div
                  data-testid="header-branch-pill"
                  className="gm-shell-control inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11.5px] font-semibold border whitespace-nowrap shrink-0 max-w-[106px] xl:max-w-[120px] 2xl:max-w-[148px] overflow-hidden"
                  title={`${dict.header.lockedBranchTooltip} ${lockedBranchName}`}
                >
                  <Lock className="w-3 h-3 gm-shell-accent-text shrink-0" />
                  <span className="truncate min-w-0">
                    {lockedBranchName}
                  </span>
                </div>
              )}

              {/* Universal Self-Service Bilingual Language Switcher [ ID | EN ] — Visible to ALL roles */}
              <div
                role="group"
                data-testid="header-lang-switcher"
                aria-label={dict.header.switchLanguageTooltip}
                title={dict.header.switchLanguageTooltip}
                className="gm-shell-control relative inline-grid grid-cols-2 w-[64px] h-8 p-0.5 rounded-lg border select-none shrink-0"
              >
                <span
                  aria-hidden="true"
                  data-testid="header-lang-pill"
                  className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-[var(--theme-primary)] shadow-2xs transition-transform duration-200 ease-out ${
                    language === 'en' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  data-testid="header-lang-id"
                  aria-pressed={language === 'id'}
                  onClick={() => handleHeaderLanguageSwitch('id')}
                  className={`relative z-10 flex items-center justify-center text-[10.5px] font-bold rounded-md transition-colors duration-200 ease-out active:scale-95 cursor-pointer ${
                    language === 'id'
                      ? 'text-[var(--theme-primary-contrast)]'
                      : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-primary)] dark:text-slate-300 dark:hover:text-[var(--theme-accent)]'
                  }`}
                >
                  ID
                </button>
                <button
                  type="button"
                  data-testid="header-lang-en"
                  aria-pressed={language === 'en'}
                  onClick={() => handleHeaderLanguageSwitch('en')}
                  className={`relative z-10 flex items-center justify-center text-[10.5px] font-bold rounded-md transition-colors duration-200 ease-out active:scale-95 cursor-pointer ${
                    language === 'en'
                      ? 'text-[var(--theme-primary-contrast)]'
                      : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-primary)] dark:text-slate-300 dark:hover:text-[var(--theme-accent)]'
                  }`}
                >
                  EN
                </button>
              </div>

              {/* Dark / Light Mode Instant Toggle Switch (Compact 32x32px) */}
              <button
                onClick={toggleTheme}
                className={`gm-shell-control w-8 h-8 rounded-lg border text-xs font-medium transition-all flex items-center justify-center shrink-0 cursor-pointer ${
                  isLight ? '' : 'text-amber-400!'
                }`}
                title={isLight ? t('header.switchToDark') : t('header.switchToLight')}
                aria-label={t('header.toggleThemeAria')}
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
              </button>

              {/* Real-Time Enterprise Notification Center */}
              <div className="shrink-0">
                <NotificationCenterPopover
                  theme={theme}
                  notifications={notifications}
                  unreadCount={unreadNotificationsCount}
                  onMarkRead={async (id) => {
                    try {
                      const res = await apiClient.markNotificationsRead({ id });
                      setNotifications(res.notifications || []);
                      setUnreadNotificationsCount(res.unreadCount || 0);
                    } catch {}
                  }}
                  onMarkAllRead={async () => {
                    try {
                      const res = await apiClient.markNotificationsRead({ markAll: true });
                      setNotifications(res.notifications || []);
                      setUnreadNotificationsCount(res.unreadCount || 0);
                    } catch {}
                  }}
                  onClearRead={async () => {
                    try {
                      const res = await apiClient.clearAdminNotifications({ onlyRead: true });
                      setNotifications(res.notifications || []);
                      setUnreadNotificationsCount(res.unreadCount || 0);
                    } catch {}
                  }}
                  onNavigate={(targetTab, targetSubTab) => {
                    const nextTab = targetTab as AdminDashboardTab;
                    const portalEnabled = Boolean(
                      enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ?? propEnableB2BPortal
                    );
                    if (activeStaffSession && !isDashboardTabAllowed(activeStaffSession, nextTab, trialGovernance, portalEnabled, activeModulesFlags)) {
                      onShowToast(
                        t('routeGuard.accessDeniedTitle'),
                        t('routeGuard.accessDeniedDesc')
                      );
                      return;
                    }
                    if (targetSubTab && nextTab === 'accounting') {
                      setAccountingDeepSubTab(targetSubTab as AccountingSubTab);
                    }
                    setActiveTab(nextTab);
                  }}
                />
              </div>

              {/* Executive Dashboard PDF Report Export Button */}
              {activeTab === 'overview' && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      type: 'executive_report',
                      format: 'a4',
                      selectedGlobalStore,
                      preparedBy: activeStaffSession?.userName,
                      omzetData,
                      inventoryMetrics,
                    })
                  }
                  className="gm-shell-primary-btn inline-flex items-center justify-center gap-1 h-8 w-8 2xl:w-auto 2xl:px-2.5 text-xs font-semibold rounded-lg border shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                  title={t('header.printPdfTitle')}
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">{t('header.printPdf')}</span>
                </button>
              )}

              {/* Refresh Sync Button — strictly icon-only 32x32px square so Sign Out never clips */}
              <button
                onClick={() => refreshAllData()}
                disabled={isLoading}
                data-testid="header-refresh-btn"
                className="gm-shell-control inline-flex items-center justify-center h-8 w-8 text-xs font-medium rounded-lg border transition-all duration-200 ease-out active:scale-[0.98] disabled:opacity-50 cursor-pointer shrink-0"
                title={t('header.refreshTitle')}
                aria-label={t('common.refresh')}
              >
                <RefreshCw
                  onAnimationIteration={handleHeaderSpinIteration}
                  className={`w-3.5 h-3.5 shrink-0 ${isHeaderSpinning ? 'gm-spin-smooth' : ''}`}
                />
              </button>

              {/* Lock / Sign Out Button — compact h-8 strictly inside viewport down to 1200px */}
              {onLogout && (
                <button
                  onClick={onLogout}
                  data-testid="header-signout-btn"
                  className={`inline-flex items-center justify-center gap-1.5 h-8 px-2 xl:px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isLight
                      ? 'bg-red-50/95 hover:bg-red-100 border-red-200/95 text-[#DC2626]'
                      : 'bg-red-950/45 hover:bg-red-900/55 border-red-800/50 text-red-300'
                  }`}
                  title={t('header.signOutTitle')}
                >
                  <LogOut className="w-3.5 h-3.5 text-[#DC2626] dark:text-red-400 shrink-0" />
                  <span className="hidden sm:inline">{t('sidebar.signOut')}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Passive Dismissible Subscription / Trial Governance Banner Slot (Strictly hidden unless real expiry/lockout threshold is active) */}
        {trialGovernance &&
          (trialGovernance.isOperationalLocked ||
            (trialGovernance.isExpiringSoon && !isTrialBannerDismissed)) && (
            <div
              data-testid="passive-trial-banner"
              className={`print:hidden px-4 sm:px-6 py-2 text-xs border-b flex flex-wrap items-center justify-between gap-2 ${
                trialGovernance.isOperationalLocked
                  ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-900/60 dark:text-rose-200'
                  : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-semibold">
                  [{trialGovernance.effectiveStatus.replace(/_/g, ' ')}] {trialGovernance.statusMessage}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canonicalRole === 'super_admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsNavGroup('modules_governance');
                      setModulesSubTab('trial_governance');
                      setActiveTab('system_settings');
                    }}
                    className="gm-shell-primary-btn px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {dict.trialBanner.manageButton}
                  </button>
                )}
                {!trialGovernance.isOperationalLocked && (
                  <button
                    type="button"
                    data-testid="trial-banner-dismiss-btn"
                    onClick={() => setIsTrialBannerDismissed(true)}
                    aria-label={dict.trialBanner.dismissLabel}
                    title={dict.trialBanner.dismissLabel}
                    className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

        {/* Non-Destructive Operational Lock Gate for Non-Owner Sessions when Trial Expired/Suspended or Sub-Role Restricted */}
        {(() => {
          const isSubRoleGovernanceLocked = Boolean(
            trialGovernance &&
              activeStaffSession?.roleCode &&
              !isOwnerRoleCode(activeStaffSession.roleCode) &&
              !isSubRoleAllowedByGovernance(trialGovernance, activeStaffSession.roleCode)
          );
          const isOperationalGateBlocked =
            (trialGovernance?.isOperationalLocked || isSubRoleGovernanceLocked) &&
            canonicalRole !== 'super_admin' &&
            !isOwnerRoleCode(activeStaffSession?.roleCode);
          return isOperationalGateBlocked && trialGovernance ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0B1714] p-6 sm:p-8 shadow-lg text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {trialGovernance.isOperationalLocked
                    ? `Trial / Demo Access Locked (${trialGovernance.effectiveStatus.replace(/_/g, ' ')})`
                    : `Sub-Role Access Restricted (${activeStaffSession?.divisionLabel || activeStaffSession?.roleCode})`}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {trialGovernance.isOperationalLocked
                    ? trialGovernance.statusMessage
                    : `Akses untuk sub-peran '${activeStaffSession?.divisionLabel || activeStaffSession?.roleCode}' sedang dinonaktifkan sementara oleh kebijakan Trial/Demo Governance. Seluruh data operasional tetap tersimpan aman.`}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                {dict.header.serverVerificationUtc} {trialGovernance.serverTimestampIso.replace('T', ' ').slice(0, 19)}
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="gm-shell-primary-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{dict.header.signOutSwitchSuperAdmin}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
        <>
        {/* Executive Stock Ticker — strictly Owner & Finance only */}
        {showExecutiveTicker && (
          <ExecutiveStockTicker
            selectedStore={selectedGlobalStore}
            omzetData={omzetData}
            batches={inventoryBatches}
            storeOutlets={storeOutlets}
            lowStockCount={inventoryMetrics.lowStockCount}
            totalStockCount={inventoryMetrics.totalStockCount}
            isCompact={['inventory', 'procurement', 'vendor_bills'].includes(activeTab)}
            onNavigateTab={(tab) => {
              const portalEnabled = Boolean(
                enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ?? propEnableB2BPortal
              );
              if (isDashboardTabAllowed(activeStaffSession, tab, trialGovernance, portalEnabled, activeModulesFlags)) {
                setActiveTab(tab);
              }
            }}
          />
        )}

        {/* 3. Main Content Area */}
        <main
          className={`flex-1 w-full min-w-0 overflow-x-hidden max-w-[1600px] mx-auto ${
            ['inventory', 'fefo', 'waste', 'procurement', 'picker', 'logistics', 'transfers'].includes(activeTab)
              ? 'px-3.5 sm:px-5 lg:px-6 py-2.5'
              : ['overview', 'master_data', 'settings', 'system_settings', 'audit', 'rbac'].includes(activeTab)
              ? 'px-3.5 sm:px-5 lg:px-6 py-3'
              : 'px-3.5 sm:px-5 lg:px-6 py-3.5'
          }`}
        >
          {blockedRouteGuard ? (
            <div className="bg-[var(--theme-card-bg)] dark:bg-[#0B1714] border border-[var(--theme-border)] dark:border-[#1A312A] rounded-2xl p-8 text-center max-w-xl mx-auto mt-8 space-y-3">
              <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[var(--theme-text-primary)] dark:text-[#F9FAFB]">
                {blockedRouteGuard === 'MODULE_DISABLED'
                  ? dict.routeGuard.moduleDisabledTitle
                  : dict.routeGuard.accessDeniedTitle}
              </h2>
              <p className="text-sm text-[var(--theme-text-muted)] dark:text-[#9CA3AF]">
                {blockedRouteGuard === 'MODULE_DISABLED'
                  ? dict.routeGuard.moduleDisabledDesc
                  : dict.routeGuard.accessDeniedDesc}
              </p>
              <button
                type="button"
                onClick={() => {
                  setBlockedRouteGuard(null);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', '/');
                  }
                  const fallbackTab = getDefaultTabForSession(activeStaffSession);
                  setActiveTab(fallbackTab);
                }}
                className="gm-shell-primary-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
              >
                {dict.routeGuard.backToOverview}
              </button>
            </div>
          ) : (
          <div key={activeTab} className="gm-view-enter">
          {/* ========================================================================= */}
          {/* TAB: POS (POINT OF SALE) / KASIR */}
          {/* ========================================================================= */}
          {activeTab === 'pos' && (
            <PosModule
              theme={theme}
              selectedStore={selectedGlobalStore}
              storeOutlets={storeOutlets}
              activeStaffSession={activeStaffSession}
              posBlindClose={systemSettings?.businessRules?.pos_blind_close ?? true}
              onShowToast={onShowToast}
              onInventoryUpdated={refreshAllData}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 1: RINGKASAN OPERASIONAL (Synchronized Live Data — Zero Dummy Fallbacks) */}
          {/* ========================================================================= */}
        {activeTab === 'overview' && (() => {
          const isConsolidatedScope = !selectedGlobalStore || selectedGlobalStore === 'CONSOLIDATED' || selectedGlobalStore === 'ALL';
          const scopedStoreRow = !isConsolidatedScope
            ? omzetData?.storeBreakdown?.find((s) => s.storeId === selectedGlobalStore)
            : undefined;
          const liveOmzetMTD = scopedStoreRow ? scopedStoreRow.omzet : omzetData?.totalRevenueMTD ?? 0;
          const liveDailyTurnover = Math.round(liveOmzetMTD / 30);
          const liveOrders = scopedStoreRow ? scopedStoreRow.orderCount : omzetData?.totalOrders ?? 0;
          const liveAvgBasket = liveOrders > 0 ? Math.round(liveOmzetMTD / liveOrders) : omzetData?.averageBasketValue ?? 0;
          const liveMom = omzetData?.momGrowthPercent ?? 0;
          const liveWow = omzetData?.wowGrowthPercent ?? 0;
          const liveQrisRate = omzetData?.qrisMetrics?.conversionRatePercent ?? 0;
          const liveQrisPaid = omzetData?.qrisMetrics?.settledCount ?? 0;
          const liveQrisAttempts = omzetData?.qrisMetrics?.totalAttempts ?? 0;
          const liveQrisAvgSec = omzetData?.qrisMetrics?.averageSettlementSeconds ?? 0;
          const scopedBreakdown = isConsolidatedScope
            ? omzetData?.storeBreakdown || []
            : (omzetData?.storeBreakdown || []).filter((s) => s.storeId === selectedGlobalStore);
          const openOutletsCount = scopedBreakdown.filter((s) => s.status !== 'Closed').length;
          const isPosModuleActive = activeModulesFlags.posKasir !== false;

          if (!isPosModuleActive) {
            const scopedBatches = isConsolidatedScope
              ? inventoryBatches
              : inventoryBatches.filter((b) => b.storeId === selectedGlobalStore);
            const activeBatches = scopedBatches.filter((b) => (Number(b.currentStock) || 0) > 0);
            const expiring7dBatches = activeBatches.filter((b) => {
              if (!b.expiryDate) return false;
              const diffDays = Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400000);
              return Number.isFinite(diffDays) && diffDays <= 7;
            });
            const critical2dCount = expiring7dBatches.filter((b) => {
              const diffDays = Math.ceil((new Date(b.expiryDate!).getTime() - Date.now()) / 86400000);
              return diffDays <= 2;
            }).length;

            const scopedPos = isConsolidatedScope
              ? purchaseOrders
              : purchaseOrders.filter((p) => p.storeId === selectedGlobalStore);
            const openPoCount = scopedPos.filter((p) => {
              const st = String(p.status || '').toUpperCase();
              return st !== 'COMPLETED' && st !== 'CANCELLED' && st !== 'REJECTED';
            }).length;
            const scopedGrs = isConsolidatedScope
              ? goodsReceipts
              : goodsReceipts.filter((g) => g.storeId === selectedGlobalStore);

            const scopedWaste = isConsolidatedScope
              ? wasteRecords
              : wasteRecords.filter((w) => w.storeId === selectedGlobalStore);
            const pendingWasteList = scopedWaste.filter(
              (w) => String(w.approvalStatus || '').toUpperCase() === 'PENDING' || String(w.approvalStatus || '').toUpperCase() === 'PENDING_APPROVAL'
            );
            const pendingWasteLossIDR = pendingWasteList.reduce(
              (sum, w) => sum + (Number((w as any).estimatedLossIDR ?? (w as any).lossValueIDR ?? 0) || 0),
              0
            );
            const visibleOutlets = isConsolidatedScope
              ? storeOutlets
              : storeOutlets.filter((o) => o.storeId === selectedGlobalStore);

            return (
              <div
                className={`space-y-3.5 transition-opacity duration-200 ${isLoading && omzetData ? 'opacity-75' : 'opacity-100'}`}
                data-testid="overview-backoffice-mode"
              >
                {/* Subtle Back-Office Mode Banner */}
                <div className={`${overviewCardClass} p-3.5 flex flex-wrap items-center justify-between gap-3`}>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0F4C3A] dark:bg-emerald-600 text-white whitespace-nowrap">
                        {dict.overview.backOfficeModeBadge}
                      </span>
                      <h2 className={`text-sm font-bold ${textTitle}`}>
                        {dict.overview.backOfficeBannerTitle}
                      </h2>
                    </div>
                    <p className={`text-xs ${textMuted}`}>
                      {dict.overview.backOfficeBannerDesc}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeModulesFlags.inventoryFefo !== false && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('fefo')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#0F4C3A]/25 dark:border-emerald-500/30 text-[#0F4C3A] dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors duration-200 ease-out cursor-pointer whitespace-nowrap"
                      >
                        {dict.overview.viewFefo}
                      </button>
                    )}
                    {activeModulesFlags.purchasing !== false && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('procurement')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white transition-colors duration-200 ease-out cursor-pointer whitespace-nowrap"
                      >
                        {dict.overview.viewPurchasing}
                      </button>
                    )}
                  </div>
                </div>

                {/* Back-Office Operational KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className={overviewKpiCardClass}>
                    <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                      <span>{dict.overview.stockHealth}</span>
                      <span className="p-1.5 bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-400 rounded-lg shrink-0">
                        <Package className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className={`mt-1.5 text-lg xl:text-xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
                      {canViewValuation
                        ? formatIDR(inventoryMetrics.totalValuationWAC)
                        : `${inventoryMetrics.totalStockCount.toLocaleString('id-ID')} ${dict.common.units}`}
                    </div>
                    <div className={`mt-1 flex items-center gap-2 text-[11px] leading-tight ${textMuted}`}>
                      <span>{inventoryMetrics.totalStockCount.toLocaleString('id-ID')} {dict.common.units}</span>
                      <span>•</span>
                      <span className={inventoryMetrics.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-emerald-600 font-semibold'}>
                        {inventoryMetrics.lowStockCount} {dict.overview.lowStockCount}
                      </span>
                    </div>
                  </div>

                  <div className={overviewKpiCardClass}>
                    <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                      <span className="inline-flex items-center gap-1.5">
                        {dict.overview.expiringLotsLabel}
                        <InfoTooltip text={dict.overview.expiringLotsTip} />
                      </span>
                      <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className={`mt-1.5 text-lg xl:text-xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
                      {expiring7dBatches.length.toLocaleString('id-ID')}
                    </div>
                    <div className={`mt-1 flex items-center gap-2 text-[11px] leading-tight ${textMuted}`}>
                      <span className={critical2dCount > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-600 font-semibold'}>
                        {critical2dCount} {dict.overview.criticalExpiringUnit}
                      </span>
                    </div>
                  </div>

                  <div className={overviewKpiCardClass}>
                    <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                      <span className="inline-flex items-center gap-1.5">
                        {dict.overview.openPosLabel}
                        <InfoTooltip text={dict.overview.openPosTip} />
                      </span>
                      <span className="p-1.5 bg-sky-500/10 text-sky-600 dark:text-sky-400 rounded-lg shrink-0">
                        <TrendingUp className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className={`mt-1.5 text-lg xl:text-xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
                      {openPoCount.toLocaleString('id-ID')}
                    </div>
                    <div className={`mt-1 flex items-center gap-2 text-[11px] leading-tight ${textMuted}`}>
                      <span>{scopedGrs.length} {dict.overview.pendingGrUnit}</span>
                    </div>
                  </div>

                  <div className={overviewKpiCardClass}>
                    <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                      <span className="inline-flex items-center gap-1.5">
                        {dict.overview.shrinkageRiskLabel}
                        <InfoTooltip text={dict.overview.shrinkageRiskTip} />
                      </span>
                      <span className="p-1.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-lg shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className={`mt-1.5 text-lg xl:text-xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
                      {canViewValuation
                        ? formatIDR(pendingWasteLossIDR)
                        : `${pendingWasteList.length.toLocaleString('id-ID')}`}
                    </div>
                    <div className={`mt-1 flex items-center gap-2 text-[11px] leading-tight ${textMuted}`}>
                      <span className={pendingWasteList.length > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-emerald-600 font-semibold'}>
                        {pendingWasteList.length} {dict.overview.pendingWasteUnit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Branch Status & Recent Goods Receipts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
                  <div className={`${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md p-3.5 sm:p-4`}>
                    <div className="flex items-center justify-between mb-2.5">
                      <h2 className={`text-sm font-bold ${textTitle}`}>{dict.overview.backOfficeOperationsTitle}</h2>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 whitespace-nowrap">
                        {visibleOutlets.filter((o) => !o.isEmergencyClosed).length} / {visibleOutlets.length} {dict.overview.openBranchesUnit}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="gm-compact-table w-full text-left text-xs">
                        <thead>
                          <tr className={`${tableHeaderClass} border-slate-200/80! dark:border-white/10!`}>
                            <th className="py-1.5 px-2.5">{dict.overview.colBranch}</th>
                            <th className="py-1.5 px-2.5">{dict.overview.colCity}</th>
                            <th className="py-1.5 px-2.5 text-right">{dict.overview.colStatus}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                          {visibleOutlets.map((outlet) => (
                            <tr key={outlet.storeId} className={`transition-colors ${isLight ? 'hover:bg-[var(--theme-surface)]/70' : 'hover:bg-white/[0.03]'}`}>
                              <td className={`py-2 px-2.5 font-semibold ${textTitle}`}>{outlet.storeName}</td>
                              <td className={`py-2 px-2.5 ${textMuted}`}>{outlet.city}</td>
                              <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    outlet.isEmergencyClosed
                                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${outlet.isEmergencyClosed ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                                  {outlet.isEmergencyClosed ? dict.overview.statusClosed : dict.overview.statusOpen}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className={`${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md p-3.5 sm:p-4`}>
                    <div className="flex items-center justify-between mb-2.5">
                      <h2 className={`text-sm font-bold ${textTitle}`}>{dict.overview.recentGrTitle}</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('inventory')}
                        className="text-xs text-[#0F4C3A] dark:text-emerald-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {dict.overview.viewWarehouseStock}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {scopedGrs.length === 0 ? (
                      <div className={`py-4 text-center text-xs ${textMuted}`}>
                        {dict.overview.noPendingGr}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {scopedGrs.slice(0, 5).map((gr) => (
                          <div
                            key={gr.id}
                            className={`${overviewSubCardClass} p-2.5 flex items-center justify-between gap-3 text-xs`}
                          >
                            <div className="min-w-0">
                              <div className={`font-mono font-bold ${textTitle} truncate`}>{gr.id}</div>
                              <div className={`text-[11px] ${textMuted} truncate`}>
                                {gr.vendorName} • {gr.storeName}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 whitespace-nowrap shrink-0">
                              {gr.items?.length || 0} SKU
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          return (
          <div className={`space-y-3.5 transition-opacity duration-200 ${isLoading && omzetData ? 'opacity-75' : 'opacity-100'}`}>
            {/* Compact Enterprise KPI Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={overviewKpiCardClass}>
                <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    {dict.overview.grossRevenueMtd}
                    <InfoTooltip text={dict.overview.grossRevenueTip} />
                  </span>
                  <span className="p-1.5 gm-theme-pill border rounded-lg shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className={`mt-1.5 text-lg xl:text-xl font-semibold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
                  {formatIDR(liveOmzetMTD)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight">
                  <span className="inline-flex items-center text-[#16A34A] dark:text-emerald-400 font-semibold font-mono tabular-nums whitespace-nowrap">
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                    {formatIDR(liveDailyTurnover)}{dict.ticker.perDay}
                  </span>
                  <span className={`${textMuted} whitespace-nowrap tabular-nums`}>
                    {liveMom >= 0 ? `+${liveMom}%` : `${liveMom}%`} MoM · {liveWow >= 0 ? `+${liveWow}%` : `${liveWow}%`} WoW
                  </span>
                </div>
              </div>

              <div className={overviewKpiCardClass}>
                <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                  <span className="truncate">{dict.overview.totalPaidTx}</span>
                  <span className="p-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg shrink-0">
                    <Package className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className={`mt-1.5 text-lg xl:text-xl font-semibold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
                  {liveOrders.toLocaleString('id-ID')}
                </div>
                <div className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight ${textMuted}`}>
                  <span className="whitespace-nowrap">{dict.overview.avgReceipt}</span>
                  <span className={`font-semibold font-mono tabular-nums whitespace-nowrap ${textTitle}`}>
                    {formatIDR(liveAvgBasket)}
                  </span>
                </div>
              </div>

              <div className={overviewKpiCardClass}>
                <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                  <span className="truncate">{dict.overview.qrisSuccess}</span>
                  <span className="p-1.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg shrink-0">
                    <QrCode className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className={`mt-1.5 text-lg xl:text-xl font-semibold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
                  {liveQrisRate}%
                </div>
                <div className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight ${textMuted}`}>
                  <span className="text-purple-600 dark:text-purple-400 font-medium font-mono tabular-nums whitespace-nowrap">
                    {liveQrisPaid}/{liveQrisAttempts} {dict.overview.settled}
                  </span>
                  <span className="whitespace-nowrap tabular-nums">· {dict.overview.avgSeconds} {liveQrisAvgSec} {dict.overview.secUnit}</span>
                </div>
              </div>

              <div className={overviewKpiCardClass}>
                <div className={`flex items-center justify-between gap-2 ${textMuted} text-[11.5px] font-medium`}>
                  <span className="truncate">{dict.overview.stockHealth}</span>
                  <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className={`mt-1.5 text-lg xl:text-xl font-semibold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
                  {canViewValuation
                    ? formatIDR(inventoryMetrics.totalValuationWAC)
                    : `${inventoryMetrics.totalStockCount.toLocaleString('id-ID')} ${dict.common.units}`}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight">
                  <span className={`font-semibold whitespace-nowrap ${inventoryMetrics.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}`}>
                    {inventoryMetrics.lowStockCount} {dict.overview.lowStockCount}
                  </span>
                  <span className={`${textMuted} whitespace-nowrap tabular-nums`}>
                    · {inventoryMetrics.totalStockCount.toLocaleString('id-ID')} {dict.common.units}
                  </span>
                  {(() => {
                    const warnDays = Math.max(1, Number(enterpriseSettings?.erpSettings?.halalCertExpiryWarningDays ?? 30));
                    const nowMs = Date.now();
                    const skuLabels = new Map<string, string>();
                    inventory.forEach((item) => {
                      const certExp = item.bpjphExpiryDate || (item as any).halalCertExpiry;
                      if (item.halalStatus === 'HALAL_CERTIFIED' && certExp) {
                        const expMs = new Date(certExp).getTime();
                        if (Number.isFinite(expMs) && Math.ceil((expMs - nowMs) / 86400000) <= warnDays) {
                          skuLabels.set(item.sku, `${item.sku} (BPJPH ${certExp})`);
                        }
                      }
                    });
                    inventoryBatches.forEach((b) => {
                      if ((Number(b.currentStock) || 0) <= 0 || !b.expiryDate) return;
                      if (selectedGlobalStore !== 'CONSOLIDATED' && selectedGlobalStore !== 'ALL' && b.storeId !== selectedGlobalStore) return;
                      const expMs = new Date(b.expiryDate).getTime();
                      if (Number.isFinite(expMs) && Math.ceil((expMs - nowMs) / 86400000) <= warnDays && !skuLabels.has(b.sku)) {
                        skuLabels.set(b.sku, `${b.sku} (${b.lotNumber} exp ${b.expiryDate})`);
                      }
                    });
                    if (skuLabels.size === 0) return null;
                    return (
                      <span
                        title={`BPJPH/BPOM (≤${warnDays}${dict.overview.daysShort}): ${Array.from(skuLabels.values()).join(' • ')}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                      >
                        BPJPH/BPOM ≤{warnDays}{dict.overview.daysShort}: {skuLabels.size}
                      </span>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Revenue by Branch & Sales by Category — Balanced Compact Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start">
              <div className={`lg:col-span-2 ${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md p-3.5 sm:p-4 flex flex-col`}>
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <h2 className={`text-sm font-bold ${textTitle}`}>{dict.overview.revenueByBranch}</h2>
                    <InfoTooltip text={dict.overview.revenueByBranchTip} />
                  </div>
                  <span className="gm-theme-pill inline-flex items-center whitespace-nowrap text-[11px] font-semibold px-2 py-0.5 rounded-md border tabular-nums">
                    {openOutletsCount} / {scopedBreakdown.length} {dict.overview.openBranchesUnit}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="gm-compact-table w-full text-left text-xs">
                    <thead>
                      <tr className={`${tableHeaderClass} border-slate-200/80! dark:border-white/10!`}>
                        <th className="py-1.5 px-2.5">{dict.overview.colBranch}</th>
                        <th className="py-1.5 px-2.5">{dict.overview.colCity}</th>
                        <th className="py-1.5 px-2.5 text-right">{dict.overview.colTransactions}</th>
                        <th className="py-1.5 px-2.5 text-right">{dict.overview.colRevenueIdr}</th>
                        <th className="py-1.5 px-2.5">{dict.overview.colShare}</th>
                        <th className="py-1.5 px-2.5 text-right">{dict.overview.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                      {scopedBreakdown.map((store) => (
                        <tr key={store.storeId} className={`transition-colors ${isLight ? 'hover:bg-[var(--theme-surface)]/70' : 'hover:bg-white/[0.03]'}`}>
                          <td className={`py-2 px-2.5 font-semibold ${textTitle} whitespace-nowrap`}>
                            {store.storeName}
                          </td>
                          <td className={`py-2 px-2.5 ${isLight ? 'text-slate-600' : 'text-slate-300'} whitespace-nowrap`}>{store.city}</td>
                          <td className={`py-2 px-2.5 text-right font-mono tabular-nums ${isLight ? 'text-[#0F172A]' : 'text-slate-200'}`}>{store.orderCount}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                            {formatIDR(store.omzet)}
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="flex items-center gap-2">
                              <div className={`w-14 ${isLight ? 'bg-slate-200/80' : 'bg-slate-800/80'} h-1.5 rounded-full overflow-hidden shrink-0`}>
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${store.sharePercent}%`,
                                    backgroundColor: chartColors.primary,
                                  }}
                                />
                              </div>
                              <span className={`text-[11px] ${textMuted} font-mono tabular-nums whitespace-nowrap`}>
                                {store.sharePercent}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {store.status === 'Closed' ? (
                              <span
                                data-status-badge="danger"
                                className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DC2626]/10 text-[#DC2626] dark:text-rose-300 border border-[#DC2626]/25"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                                {dict.overview.statusClosed}
                              </span>
                            ) : (
                              <span
                                data-status-badge="success"
                                className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#16A34A]/10 text-[#16A34A] dark:text-emerald-300 border border-[#16A34A]/25"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                                {dict.overview.statusOpen}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sales by Category */}
              <div className={`${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md p-3.5 sm:p-4 flex flex-col`}>
                <div className="flex items-center gap-1.5 mb-2.5">
                  <h2 className={`text-sm font-bold ${textTitle}`}>{dict.overview.salesByCategory}</h2>
                  <InfoTooltip text={dict.overview.salesByCategoryTip} />
                </div>

                <div className="space-y-2.5">
                  {(omzetData?.categoryBreakdown || []).map((cat, idx) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex justify-between items-baseline text-xs gap-2">
                        <span className={`${textTitle} font-medium truncate`}>{cat.label}</span>
                        <span className="gm-theme-link font-mono tabular-nums font-semibold shrink-0">{cat.sharePercent}%</span>
                      </div>
                      <div className={`w-full ${isLight ? 'bg-slate-200/80' : 'bg-slate-800/80'} h-1.5 rounded-full overflow-hidden`}>
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${cat.sharePercent}%`,
                            backgroundColor: chartColors.series[idx % chartColors.series.length],
                          }}
                        />
                      </div>
                      <div className={`flex justify-between text-[11px] ${textMuted} tabular-nums`}>
                        <span className="whitespace-nowrap">{cat.unitsSold.toLocaleString('id-ID')} {dict.overview.sold}</span>
                        <span className={`font-mono font-semibold whitespace-nowrap ${textTitle}`}>{formatIDR(cat.omzet)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top Selling Products */}
            <div className={`${overviewCardClass} hover:border-slate-300/90! dark:hover:border-white/20! hover:shadow-md p-3.5 sm:p-4`}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <h2 className={`text-sm font-bold ${textTitle}`}>{dict.overview.topProducts}</h2>
                  <InfoTooltip text={dict.overview.topProductsTip} />
                </div>
                <button
                  onClick={() => setActiveTab('inventory')}
                  className="text-xs gm-theme-link hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  {dict.overview.viewWarehouseStock}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {(omzetData?.topSkus || []).map((sku) => (
                  <div key={sku.sku} className={`${overviewSubCardClass} p-2.5 space-y-0.5`}>
                    <span className={`text-[10px] font-mono ${textMuted}`}>{sku.sku}</span>
                    <h3 className={`text-xs font-bold ${textTitle} line-clamp-1`}>{sku.productName}</h3>
                    <p className={`text-[11px] ${textMuted} tabular-nums`}>{sku.unitsSold} {dict.overview.sold}</p>
                    <p className={`text-xs font-mono tabular-nums font-bold ${textTitle} whitespace-nowrap`}>{formatIDR(sku.revenue)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* TAB 2: STORE OPERATIONS & OPERATING HOURS */}
        {/* ========================================================================= */}
        {activeTab === 'operations' && (
          <div className="space-y-6">
            {/* Network Master Switch & Announcement Banner */}
            <div className={`${cardClass} p-6`}>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[var(--theme-border)]">
                <div>
                  <h2 className={`text-base font-bold ${textTitle} flex items-center gap-2`}>
                    <Store className="w-5 h-5 gm-icon-accent" />
                    Company-Wide Storefront Network Status
                  </h2>
                  <p className={`text-xs ${textMuted} mt-0.5`}>
                    Control all 34 outlets simultaneously or override specific store hubs.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-medium ${textTitle}`}>
                      {storeStatus?.isOpen ? 'Network Online' : 'Network Closed'}
                    </span>
                    <button
                      onClick={handleToggleStoreOpen}
                      disabled={isUpdatingStatus || !canMutateOperations}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                        storeStatus?.isOpen ? 'gm-switch-on' : 'bg-red-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          storeStatus?.isOpen ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {!canMutateOperations && (
                <div className="mt-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Read-only operations monitor. Only Store Manager, COO, or Super Admin can toggle store status or edit operating schedules.</span>
                </div>
              )}

              {/* Custom Banner Editor */}
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className={`block text-xs font-semibold mb-1 ${textTitle}`}>
                      Customer Notice Banner (Displayed on Storefront Header)
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateOperations}
                      value={bannerInput}
                      onChange={(e) => setBannerInput(e.target.value)}
                      placeholder="e.g. Fresh harvest arrives daily from Lembang! Open 07:00 - 22:00 WIB."
                      className={`w-full px-3.5 py-2 text-xs rounded-xl disabled:opacity-60 ${inputClass}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${textTitle}`}>
                      Estimated Operating Window
                    </label>
                    <input
                      type="text"
                      disabled={!canMutateOperations}
                      value={reopenInput}
                      onChange={(e) => setReopenInput(e.target.value)}
                      placeholder="Open 07:00 - 22:00 Daily"
                      className={`w-full px-3.5 py-2 text-xs rounded-xl disabled:opacity-60 ${inputClass}`}
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={handleSaveBanner}
                    disabled={isUpdatingStatus || !canMutateOperations}
                    className="gm-btn-primary px-4 py-2 text-xs font-semibold rounded-xl border shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {canMutateOperations ? 'Save & Broadcast Banner' : 'Read-Only Mode'}
                  </button>
                </div>
              </div>
            </div>

            {/* Granular Outlets Grid */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className={`text-base font-bold ${textTitle}`}>Store Outlets Schedule &amp; Closure Control</h2>
                  <p className={`text-xs ${textMuted}`}>Configure operating hours, local timezone, and emergency closure per location</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {storeOutlets.map((outlet) => {
                  const isClosed = outlet.isEmergencyClosed || !storeStatus?.isOpen;
                  return (
                    <div
                      key={outlet.storeId}
                      className={`border rounded-2xl p-5 transition-all space-y-4 ${
                        isClosed
                          ? isLight
                            ? 'border-rose-200 bg-rose-50/40 text-slate-900'
                            : 'border-rose-900/50 bg-rose-950/20 text-slate-100'
                          : cardClass
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`font-bold ${textTitle} text-sm`}>{outlet.storeName}</span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              isLight ? 'bg-slate-100 text-slate-700 border border-slate-200' : 'bg-[#06100D] text-slate-300 border border-[#1A312A]/80'
                            }`}>
                              {outlet.timezone}
                            </span>
                          </div>
                          <p className={`text-xs ${textMuted} mt-0.5`}>{outlet.district}, {outlet.city}</p>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isClosed
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {isClosed ? 'CLOSED' : 'OPEN'}
                        </span>
                      </div>

                      <div className={`p-3 ${subCardClass} space-y-1.5 text-xs`}>
                        <div className="flex justify-between">
                          <span className={textMuted}>Operating Hours:</span>
                          <span className={`font-semibold ${textTitle}`}>{outlet.openTime} - {outlet.closeTime} {outlet.timezone}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className={textMuted}>Days Active:</span>
                          <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>{outlet.daysOpen}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className={textMuted}>Contact:</span>
                          <span className={`font-mono ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{outlet.contactPhone}</span>
                        </div>
                      </div>

                      {outlet.isEmergencyClosed && outlet.closureReason && (
                        <div className="p-2.5 bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-800/40 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-600" />
                          <span>Emergency Note: {outlet.closureReason}</span>
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className={`flex items-center justify-between pt-2 border-t ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                        <button
                          onClick={() => handleToggleOutletEmergency(outlet)}
                          disabled={!canMutateOperations}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                            outlet.isEmergencyClosed
                              ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/20'
                              : 'bg-rose-600/10 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-600/20'
                          }`}
                        >
                          {outlet.isEmergencyClosed ? 'Restore Open' : 'Emergency Close'}
                        </button>

                        <button
                          onClick={() => setEditingOutlet(outlet)}
                          disabled={!canMutateOperations}
                          className="gm-btn-secondary text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 border disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Schedule
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Edit Outlet Modal */}
            {editingOutlet && typeof document !== 'undefined' && createPortal(
              <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade">
                <div className={`${modalClass} max-w-lg w-full p-6 space-y-4 my-auto gm-modal-pop`}>
                  <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <h3 className={`text-base font-bold ${textTitle}`}>Edit Schedule: {editingOutlet.storeName}</h3>
                    <button
                      onClick={() => setEditingOutlet(null)}
                      className={`p-1.5 rounded-lg transition-colors ${isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#132822]/80 text-slate-300'}`}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Open Time</label>
                      <input
                        type="time"
                        value={editingOutlet.openTime}
                        onChange={(e) => setEditingOutlet({ ...editingOutlet, openTime: e.target.value })}
                        className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Close Time</label>
                      <input
                        type="time"
                        value={editingOutlet.closeTime}
                        onChange={(e) => setEditingOutlet({ ...editingOutlet, closeTime: e.target.value })}
                        className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Days Open</label>
                    <input
                      type="text"
                      value={editingOutlet.daysOpen}
                      onChange={(e) => setEditingOutlet({ ...editingOutlet, daysOpen: e.target.value })}
                      className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Emergency Closure Reason (Optional)</label>
                    <input
                      type="text"
                      value={editingOutlet.closureReason || ''}
                      onChange={(e) => setEditingOutlet({ ...editingOutlet, closureReason: e.target.value })}
                      placeholder="e.g. Sub-zero walk-in chiller routine servicing"
                      className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                    />
                  </div>

                  <div className={`flex justify-end gap-2 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <button
                      onClick={() => setEditingOutlet(null)}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]/80'
                      }`}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveOutletHours}
                      className="px-4 py-2 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-sm transition-all"
                    >
                      Save Operating Hours
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: MULTI-WAREHOUSE & STORE STOCK CONTROL */}
        {/* ========================================================================= */}
        {activeTab === 'inventory' && (
          <div className="space-y-2.5">
            {/* Cold Storage Temperature Monitoring — Collapsible compact bar so Stock Row #1 stays above the fold; hidden when IoT Cold-Chain Flag is OFF */}
            {activeModulesFlags.iotColdChain && (
              <div className={`${cardClass} ${isColdStoragePanelOpen ? 'p-4' : 'px-3.5 py-2'} border transition-all`}>
                <div className={`flex items-center justify-between gap-2 ${isColdStoragePanelOpen ? 'pb-3 border-b border-gray-100 dark:border-[#1A312A]/80' : ''}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <Thermometer className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                    <h3 className={`text-xs font-bold truncate ${textTitle}`}>
                      {dict.coldStorage.heading}
                    </h3>
                    <InfoTooltip text={dict.coldStorage.tooltip} />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 border border-emerald-500/20 whitespace-nowrap">
                      {coldStorageMode === 'manual_log' ? dict.coldStorage.modeManual : dict.coldStorage.modeIot}
                    </span>
                    <button
                      type="button"
                      data-testid="toggle-cold-storage-panel"
                      onClick={() => setIsColdStoragePanelOpen((prev) => !prev)}
                      aria-expanded={isColdStoragePanelOpen}
                      className="p-1 rounded-md text-slate-500 hover:text-[#164E29] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-emerald-300 dark:hover:bg-[#132822]/80 transition-colors cursor-pointer"
                    >
                      {isColdStoragePanelOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isColdStoragePanelOpen && (coldStorageMode === 'manual_log' ? (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <select
                        value={manualColdZone}
                        onChange={(e) => setManualColdZone(e.target.value)}
                        className={`px-3 py-2 text-xs rounded-xl ${inputClass}`}
                      >
                        <option value="Chiller Sayur & Susu (2–6°C)">Chiller Sayur &amp; Susu (2–6°C)</option>
                        <option value="Freezer Daging & Beku (-18°C)">Freezer Daging &amp; Beku (-18°C)</option>
                        <option value="Ruang Kering (20–25°C)">Ruang Kering (20–25°C)</option>
                      </select>
                      <input
                        type="number"
                        step="0.1"
                        value={manualColdTemp}
                        onChange={(e) => setManualColdTemp(e.target.value)}
                        placeholder={dict.coldStorage.tempPlaceholder}
                        className={`px-3 py-2 text-xs rounded-xl ${inputClass}`}
                      />
                      <input
                        type="text"
                        value={manualColdNote}
                        onChange={(e) => setManualColdNote(e.target.value)}
                        placeholder={dict.coldStorage.notePlaceholder}
                        className={`px-3 py-2 text-xs rounded-xl ${inputClass}`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(manualColdTemp);
                          if (!Number.isFinite(parsed)) return;
                          setManualColdLogs((prev) => [
                            {
                              id: `LOG-COLD-${Date.now().toString().slice(-4)}`,
                              zone: manualColdZone,
                              tempCelsius: parsed,
                              recordedBy: activeStaffSession?.userName || 'Staf Gudang',
                              recordedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                              note: manualColdNote.trim() || 'Pemeriksaan rutin',
                            },
                            ...prev,
                          ]);
                          setManualColdNote('');
                          onShowToast(dict.coldStorage.logSavedTitle, `${manualColdZone}: ${parsed}°C`);
                        }}
                        className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-semibold transition-colors"
                      >
                        {dict.coldStorage.recordTemp}
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className={tableHeaderClass}>
                            <th className="py-2 px-3">{dict.coldStorage.colTime}</th>
                            <th className="py-2 px-3">{dict.coldStorage.colZone}</th>
                            <th className="py-2 px-3">{dict.coldStorage.colTemp}</th>
                            <th className="py-2 px-3">Petugas</th>
                            <th className="py-2 px-3">Catatan</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-[#1A312A]/80'}`}>
                          {manualColdLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="py-2.5 px-3 font-mono">{log.recordedAt}</td>
                              <td className={`py-2.5 px-3 font-semibold ${textTitle}`}>{log.zone}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                                {log.tempCelsius}°C
                              </td>
                              <td className="py-2.5 px-3">{log.recordedBy}</td>
                              <td className={`py-2.5 px-3 ${textMuted}`}>{log.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 mt-4">
                    {climateConfigs.map((cfg) => {
                      const isBreached = cfg.isTempAlertActive;
                      const isCritical = cfg.alertSeverity === 'CRITICAL_BREACH';

                      return (
                        <div
                          key={cfg.warehouseZoneId}
                          className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                            isCritical
                              ? 'border-rose-500 bg-rose-500/5 shadow-xs'
                              : isBreached
                              ? 'border-amber-500 bg-amber-500/5'
                              : isLight
                              ? 'border-gray-200 bg-gray-50/70'
                              : 'border-[#1A312A]/80 bg-[#0F1F1B]/80'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="font-bold text-xs truncate text-gray-900 dark:text-slate-100">
                                {cfg.zoneName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                  isCritical
                                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                    : isBreached
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {isCritical ? 'KRITIS' : isBreached ? 'WASPADA' : 'NORMAL'}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                              <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80'}`}>
                                <span className="text-[10px] text-gray-400 block">Suhu Luar:</span>
                                <div className="font-bold mt-0.5 flex items-center gap-1">
                                  <Sun className="w-3 h-3 text-amber-500" />
                                  {cfg.ambientExternalTempCelsius}°C ({cfg.externalHumidityPercent}%)
                                </div>
                              </div>

                              <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80'}`}>
                                <span className="text-[10px] text-gray-400 block">Suhu Sensor:</span>
                                <div className={`font-mono font-bold mt-0.5 ${isBreached ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                  {cfg.currentActualTempCelsius}°C
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1.5 text-[11px] text-gray-500 dark:text-slate-400">
                              <div className="flex justify-between">
                                <span>Rentang Aman:</span>
                                <span className="font-mono font-semibold text-gray-700 dark:text-slate-300">
                                  {cfg.standardTempMinCelsius}°C s/d {cfg.standardTempMaxCelsius}°C
                                </span>
                              </div>
                              <div className="flex justify-between font-bold text-gray-800 dark:text-slate-200 pt-1 border-t border-gray-200 dark:border-[#1A312A]/80">
                                <span>Batas Alarm:</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400">
                                  &gt; {cfg.activeAlertThresholdCelsius}°C
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3.5 pt-2.5 border-t border-gray-200 dark:border-[#1A312A]/80 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-gray-400">
                              Atur Batas Suhu:
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                disabled={!canMutateClimateThresholds}
                                onClick={async () => {
                                  const newOffset = Number((cfg.adaptiveOffsetCelsius - 0.5).toFixed(1));
                                  try {
                                    const res = await apiClient.updateClimateThreshold(cfg.warehouseZoneId, {
                                      adaptiveOffsetCelsius: newOffset,
                                    });
                                    setClimateConfigs((prev) =>
                                      prev.map((c) => (c.warehouseZoneId === cfg.warehouseZoneId ? res.config : c))
                                    );
                                    onShowToast('Batas Diperbarui', `Penyesuaian suhu diatur ke ${newOffset}°C`);
                                  } catch (e) {
                                    onShowToast('Gagal', String(e));
                                  }
                                }}
                                className="px-2 py-0.5 rounded border border-gray-300 dark:border-[#1A312A]/80 text-xs font-bold hover:bg-gray-100 dark:hover:bg-[#132822]/80 disabled:opacity-40"
                              >
                                -0.5°
                              </button>
                              <button
                                disabled={!canMutateClimateThresholds}
                                onClick={async () => {
                                  const newOffset = Number((cfg.adaptiveOffsetCelsius + 0.5).toFixed(1));
                                  try {
                                    const res = await apiClient.updateClimateThreshold(cfg.warehouseZoneId, {
                                      adaptiveOffsetCelsius: newOffset,
                                    });
                                    setClimateConfigs((prev) =>
                                      prev.map((c) => (c.warehouseZoneId === cfg.warehouseZoneId ? res.config : c))
                                    );
                                    onShowToast('Batas Diperbarui', `Penyesuaian suhu diatur ke ${newOffset}°C`);
                                  } catch (e) {
                                    onShowToast('Gagal', String(e));
                                  }
                                }}
                                className="px-2 py-0.5 rounded border border-gray-300 dark:border-[#1A312A]/80 text-xs font-bold hover:bg-gray-100 dark:hover:bg-[#132822]/80 disabled:opacity-40"
                              >
                                +0.5°
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* Enterprise Inventory Operations — Cold-Chain Telemetry Strip + Odoo-Grade Control Panel + Stock Quants */}
            <EnterpriseInventoryView
              theme={theme}
              activeStaffSession={activeStaffSession}
              enableB2BFeatures={Boolean(
                enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                  enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                  propEnableB2BPortal
              )}
              selectedOutletFilter={selectedOutletFilter === 'CONSOLIDATED' ? 'ALL' : selectedOutletFilter}
              onOutletFilterChange={setSelectedOutletFilter}
              selectedStorageZoneFilter={selectedStorageZoneFilter}
              onStorageZoneFilterChange={setSelectedStorageZoneFilter}
              inventorySearch={inventorySearch}
              onInventorySearchChange={setInventorySearch}
              filteredTiers={filteredTiers}
              allTiers={inventoryTiers}
              inventory={inventory}
              batches={inventoryBatches}
              warehouseBins={warehouseBins}
              purchaseOrders={purchaseOrders}
              qcInspections={qcInspections}
              storeOutlets={storeOutlets}
              stockTransfers={stockTransfers}
              pickerOrders={pickerOrders}
              b2bOrders={b2bOrders}
              wholesaleProducts={wholesaleProducts}
              wasteRecords={wasteRecords}
              removalStrategies={removalStrategies}
              onSaveRemovalStrategies={async (next) => {
                const res = await apiClient.updateRemovalStrategies(next);
                setRemovalStrategies(res.config);
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onNavigateToProcurementDoc={navigateToProcurementDoc}
              onNavigateToVendorBill={navigateToVendorBillBridge}
              onAuditSku={(sku) => {
                setAdjustingSku(sku);
                setAdjustQty(0);
              }}
              onEditTier={(tier) => setEditingTier(tier)}
              onRefreshData={handleRefreshData}
              onShowToast={onShowToast}
              allowWarehouseStockOpname={Boolean(
                systemSettings?.allowWarehouseStockOpname ??
                  enterpriseSettings?.erpSettings?.allowWarehouseStockOpname
              )}
              inventorySubModules={mergeInventorySubModules(
                systemSettings?.inventorySubModules ??
                  systemSettings?.activeModules?.inventorySubModules ??
                  enterpriseSettings?.erpSettings?.activeModules?.inventorySubModules ??
                  enterpriseSettings?.erpSettings?.inventorySubModules
              )}
              renderStocktakeImport={() => (
                <SettingsModule
                  theme={theme}
                  activeStaffSession={activeStaffSession}
                  chartOfAccounts={chartOfAccounts}
                  storeOutlets={storeOutlets}
                  warehouseZones={warehouseZones}
                  inventoryTiers={inventoryTiers}
                  initialSubTab="import_opname"
                  standaloneMode="import_opname"
                  opnameSectionMode="stock_opname"
                  activeModules={activeModulesFlags}
                  onRefreshData={handleRefreshData}
                  onShowToast={onShowToast}
                />
              )}
              renderStockAdjustmentImport={() => (
                <SettingsModule
                  theme={theme}
                  activeStaffSession={activeStaffSession}
                  chartOfAccounts={chartOfAccounts}
                  storeOutlets={storeOutlets}
                  warehouseZones={warehouseZones}
                  inventoryTiers={inventoryTiers}
                  initialSubTab="import_opname"
                  standaloneMode="import_opname"
                  opnameSectionMode="stock_adjustment"
                  activeModules={activeModulesFlags}
                  onRefreshData={handleRefreshData}
                  onShowToast={onShowToast}
                />
              )}
            />

            {/* Edit Stock Tier Modal */}
            {editingTier && typeof document !== 'undefined' && createPortal(
              <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade">
                <div className={`${modalClass} max-w-lg w-full p-6 space-y-4 my-auto gm-modal-pop`}>
                  <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <div>
                      <h3 className={`text-base font-bold ${textTitle}`}>Item Metadata &amp; Handling Notes</h3>
                      <p className={`text-xs ${textMuted}`}>{editingTier.sku} - {editingTier.productName}</p>
                    </div>
                    <button
                      onClick={() => setEditingTier(null)}
                      className={`p-1.5 rounded-lg transition-colors ${isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#132822]/80 text-slate-300'}`}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`flex items-center gap-1.5 text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                        <span>Safety Stock Buffer</span>
                        <span
                          title="Minimum threshold quantity before Auto-Replenishment flags this SKU for restock"
                          className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-semibold bg-slate-200/70 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300 cursor-help"
                        >
                          ?
                        </span>
                      </label>
                      <input
                        type="number"
                        value={editingTier.safetyStockBuffer}
                        onChange={(e) => setEditingTier({ ...editingTier, safetyStockBuffer: Number(e.target.value) })}
                        className={`w-full px-3 py-2 text-[13px] rounded-xl ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                        Maximum Bin Capacity
                      </label>
                      <input
                        type="number"
                        value={editingTier.maxCapacity}
                        onChange={(e) => setEditingTier({ ...editingTier, maxCapacity: Number(e.target.value) })}
                        className={`w-full px-3 py-2 text-[13px] rounded-xl ${inputClass}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={`flex items-center gap-1.5 text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      <span>Klasifikasi Barang</span>
                      <InfoTooltip text="Menentukan apakah barang dapat dijual di kasir POS atau hanya untuk pemakaian internal." />
                    </label>
                    <select
                      value={editingTier.itemClassification || 'MERCHANDISE'}
                      onChange={(e) =>
                        setEditingTier({
                          ...editingTier,
                          itemClassification: e.target.value as 'MERCHANDISE' | 'FIXED_ASSET' | 'CONSUMABLE',
                        })
                      }
                      className={`w-full px-3 py-2 text-[13px] rounded-xl ${inputClass}`}
                    >
                      <option value="MERCHANDISE">Barang Dagangan (Dapat Dijual di Kasir POS)</option>
                      <option value="FIXED_ASSET">Aset Tetap / Peralatan Toko (Tidak Dijual di POS)</option>
                      <option value="CONSUMABLE">Bahan Habis Pakai Internal (Tidak Dijual di POS)</option>
                    </select>
                  </div>

                  <div>
                    <label className={`flex items-center gap-1.5 text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      <span>Ownership Type / Kepemilikan</span>
                    </label>
                    <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
                      <button
                        type="button"
                        onClick={() => setEditingTier({ ...editingTier, isConsignment: false })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          !editingTier.isConsignment
                            ? 'bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-100 shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Owned Inventory
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTier({
                            ...editingTier,
                            isConsignment: true,
                            consignmentCommissionPercent: editingTier.consignmentCommissionPercent ?? 20,
                            consignmentSupplier: editingTier.consignmentSupplier || editingTier.supplierName || '',
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          editingTier.isConsignment
                            ? 'bg-teal-600 text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Consignment (Titip Jual)
                      </button>
                    </div>
                    {editingTier.isConsignment && (
                      <div className={`mt-2.5 p-3 rounded-xl border space-y-2.5 ${isLight ? 'bg-teal-50/60 border-teal-200' : 'bg-teal-950/25 border-teal-800/50'}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="sm:col-span-2 space-y-1">
                            <label className={`block text-[11px] font-semibold ${isLight ? 'text-teal-900' : 'text-teal-200'}`}>
                              Consignment Supplier
                            </label>
                            <select
                              value={editingTier.consignmentSupplier || ''}
                              onChange={(e) =>
                                setEditingTier({
                                  ...editingTier,
                                  consignmentSupplier: e.target.value,
                                })
                              }
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg ${inputClass}`}
                            >
                              <option value="">-- Select or type below --</option>
                              {Array.from(
                                new Set(
                                  [
                                    ...purchaseOrders.map((p) => p.supplierName),
                                    ...inventory.map((it) => it.consignmentSupplier || it.supplierName),
                                    editingTier.supplierName,
                                    editingTier.consignmentSupplier,
                                  ].filter((s): s is string => Boolean(s && s.trim()))
                                )
                              )
                                .sort()
                                .map((sup) => (
                                  <option key={sup} value={sup}>
                                    {sup}
                                  </option>
                                ))}
                            </select>
                            <input
                              type="text"
                              value={editingTier.consignmentSupplier || ''}
                              onChange={(e) =>
                                setEditingTier({
                                  ...editingTier,
                                  consignmentSupplier: e.target.value,
                                })
                              }
                              placeholder="Or type consignment partner name..."
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg ${inputClass}`}
                            />
                          </div>
                          <div>
                            <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-teal-900' : 'text-teal-200'}`}>
                              Store Commission (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editingTier.consignmentCommissionPercent ?? 20}
                              onChange={(e) =>
                                setEditingTier({
                                  ...editingTier,
                                  consignmentCommissionPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                                })
                              }
                              className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg ${inputClass}`}
                            />
                          </div>
                        </div>
                        <p className={`text-[11px] leading-snug ${isLight ? 'text-teal-800/90' : 'text-teal-300/90'}`}>
                          Physical quantity and FEFO expiry batches remain fully tracked while Owned Inventory Valuation stays Rp 0. Vendor payable (#2015) accrues only when units sell.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={`block text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      Handling Instructions (Staff Directives)
                    </label>
                    <textarea
                      rows={3}
                      value={editingTier.handlingInstructions || ''}
                      onChange={(e) => setEditingTier({ ...editingTier, handlingInstructions: e.target.value })}
                      placeholder="e.g. Keep refrigerated at 4°C with gentle misting. Do not stack beyond 3 tiers."
                      className={`w-full px-3 py-2 text-[13px] rounded-xl ${inputClass}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      Internal Admin Notes
                    </label>
                    <input
                      type="text"
                      value={editingTier.internalNotes || ''}
                      onChange={(e) => setEditingTier({ ...editingTier, internalNotes: e.target.value })}
                      placeholder="e.g. Ciwidey morning harvest direct pick-up."
                      className={`w-full px-3 py-2 text-[13px] rounded-xl ${inputClass}`}
                    />
                  </div>

                  <div className={`flex justify-end gap-2 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <button
                      onClick={() => setEditingTier(null)}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]/80'
                      }`}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={async () => {
                        const matchedSupPo = editingTier.isConsignment
                          ? purchaseOrders.find((p) => p.supplierName === editingTier.consignmentSupplier)
                          : undefined;
                        await apiClient.updateStockTier(editingTier.id, {
                          safetyStockBuffer: editingTier.safetyStockBuffer,
                          maxCapacity: editingTier.maxCapacity,
                          handlingInstructions: editingTier.handlingInstructions,
                          internalNotes: editingTier.internalNotes,
                          itemClassification: editingTier.itemClassification || 'MERCHANDISE',
                          isConsignment: Boolean(editingTier.isConsignment),
                          consignmentSupplierId: editingTier.isConsignment
                            ? editingTier.consignmentSupplierId || matchedSupPo?.supplierId
                            : undefined,
                          consignmentSupplier: editingTier.isConsignment
                            ? (editingTier.consignmentSupplier || editingTier.supplierName || '').trim()
                            : undefined,
                          consignmentCommissionPercent: editingTier.isConsignment
                            ? Math.min(100, Math.max(0, Number(editingTier.consignmentCommissionPercent ?? 20)))
                            : undefined,
                        });
                        onShowToast('Metadata Saved', `Updated attributes for ${editingTier.productName}.`);
                        setEditingTier(null);
                        refreshAllData();
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-sm transition-all"
                    >
                      Save Attributes
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}

            {/* Audit Adjustment Modal */}
            {adjustingSku && typeof document !== 'undefined' && createPortal(
              <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade">
                <div className={`${modalClass} max-w-md w-full p-6 space-y-4 my-auto gm-modal-pop`}>
                  <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <h3 className={`text-base font-bold ${textTitle}`}>Physical Stocktake Adjustment</h3>
                    <button
                      onClick={() => setAdjustingSku(null)}
                      className={`p-1.5 rounded-lg transition-colors ${isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#132822]/80 text-slate-300'}`}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <p className={`text-xs ${textMuted}`}>
                    SKU: <strong className="text-[#0F4C3A] dark:text-emerald-400 font-mono">{adjustingSku}</strong>. Adjusting quantity will automatically calculate variance value and post a double-entry General Ledger entry.
                  </p>

                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Adjustment Delta (+ or - units)</label>
                    <QuantityInput
                      allowNegative
                      value={adjustQty}
                      onChange={(val) => setAdjustQty(val)}
                      placeholder="+5 or -3"
                      className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass} font-mono`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>Adjustment Reason</label>
                    <select
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                      className={`w-full px-3 py-2 text-xs rounded-xl ${inputClass}`}
                    >
                      <option value="Physical stocktake audit count">Physical stocktake audit count</option>
                      <option value="Spoilage / Damaged produce write-off">Spoilage / Damaged produce write-off</option>
                      <option value="Cold-chain temperature excursion">Cold-chain temperature excursion</option>
                      <option value="Supplier bonus sample added">Supplier bonus sample added</option>
                    </select>
                  </div>

                  <div className={`flex justify-end gap-2 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-[#1A312A]/80'}`}>
                    <button
                      onClick={() => setAdjustingSku(null)}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]/80'
                      }`}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handlePerformStockAdjust}
                      className="px-4 py-2 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-sm transition-all"
                    >
                      Post Adjustment to GL
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: ADVANCED PROCUREMENT & PARTIAL GOODS RECEIPT (GR) */}
        {/* ========================================================================= */}
        {activeTab === 'procurement' && (
          <ProcurementModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            selectedStore={selectedGlobalStore}
            inventory={inventory}
            purchaseRequests={purchaseRequests}
            purchaseOrders={purchaseOrders}
            goodsReceipts={goodsReceipts}
            vendorBills={vendorBills}
            storeOutlets={storeOutlets}
            focusTarget={procurementFocusTarget}
            onClearFocusTarget={() => setProcurementFocusTarget(null)}
            vendorBillBridgeTarget={vendorBillBridgeTarget}
            onClearVendorBillBridge={() => setVendorBillBridgeTarget(null)}
            onNavigateToVendorBill={navigateToVendorBillBridge}
            onNavigateToDoc={navigateToProcurementDoc}
            onRefreshData={handleRefreshData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 4B: B2B QUOTATIONS & PRO FORMA INVOICES ENGINE */}
        {/* ========================================================================= */}
        {activeTab === 'quotations' && (
          <QuotationsModule
            theme={theme}
            inventory={inventory}
            enterpriseSettings={enterpriseSettings}
            onRefreshData={handleRefreshData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 4C: STANDALONE CRM, LOYALTY & CUSTOMER 360°                           */}
        {/* ========================================================================= */}
        {activeTab === 'crm' && (
          <CrmLoyaltyModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            storeOutlets={storeOutlets}
            activeStaffSession={activeStaffSession}
            enableB2BFeatures={Boolean(
              enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                propEnableB2BPortal
            )}
            onShowToast={onShowToast}
            onNavigateToQuotations={
              Boolean(
                enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                  enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                  propEnableB2BPortal
              )
                ? () => setActiveTab('quotations')
                : undefined
            }
            onRefreshData={handleRefreshData}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 5: MULTI-STORE CHART OF ACCOUNTS & FINANCIAL ACCOUNTING */}
        {/* ========================================================================= */}
        {activeTab === 'accounting' && (
          <AccountingModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            enableB2BFeatures={Boolean(
              enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                propEnableB2BPortal
            )}
            selectedStore={selectedFinanceStore}
            onStoreChange={(s) => {
              if (isCurrentRoleBranchScoped) return;
              setSelectedFinanceStore(s);
              setSelectedGlobalStore(s);
            }}
            chartOfAccounts={chartOfAccounts}
            ledgerEntries={ledgerEntries}
            pnlReport={pnlReport}
            balanceSheet={balanceSheet}
            cashFlow={cashFlow}
            vendorBills={vendorBills}
            purchaseOrders={purchaseOrders}
            goodsReceipts={goodsReceipts}
            enterpriseSettings={enterpriseSettings}
            onRefreshData={handleRefreshData}
            onShowToast={onShowToast}
            activeSubTab={accountingDeepSubTab}
            onSubTabChange={(sub) => setAccountingDeepSubTab(sub)}
            vendorBillBridgeTarget={vendorBillBridgeTarget}
            onClearVendorBillBridge={() => setVendorBillBridgeTarget(null)}
            onNavigateToProcurementDoc={navigateToProcurementDoc}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 6: QRIS OPEN API & SPECS */}
        {/* ========================================================================= */}
        {activeTab === 'openapi' && isPlatformOwnerSession(activeStaffSession) && (
          <div className="space-y-6">
            <div className={`${cardClass} p-6 space-y-4`}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className={`text-base font-bold ${textTitle} flex items-center gap-2`}>
                    <QrCode className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    Indonesian National QR Standard (QRIS) Open API
                  </h2>
                  <p className={`text-xs ${textMuted}`}>
                    Compliant with Bank Indonesia &amp; ASPI Dynamic QRIS Specifications (NMID: ID1020039281744)
                  </p>
                </div>
                <a
                  href="/api/qris/openapi.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all border ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 hover:bg-[#132822]/80'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  View Raw openapi.json
                </a>
              </div>

              {/* Spec Summary Card */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className={`p-4 rounded-xl border space-y-1 ${subCardClass}`}>
                  <span className={`text-[11px] ${textMuted}`}>Endpoint 1: Generate QRIS</span>
                  <p className="font-mono text-xs font-bold text-[#0F4C3A] dark:text-emerald-400">POST /api/qris/generate</p>
                  <p className={`text-[11px] ${textMuted}`}>Generates EMVCo string payload with CRC16 checksum &amp; 15-minute expiry.</p>
                </div>

                <div className={`p-4 rounded-xl border space-y-1 ${subCardClass}`}>
                  <span className={`text-[11px] ${textMuted}`}>Endpoint 2: Real-Time Polling</span>
                  <p className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">GET /api/qris/status/:orderId</p>
                  <p className={`text-[11px] ${textMuted}`}>Zero-lag payment status polling for instant checkout transitions.</p>
                </div>

                <div className={`p-4 rounded-xl border space-y-1 ${subCardClass}`}>
                  <span className={`text-[11px] ${textMuted}`}>Endpoint 3: Settlement Webhook</span>
                  <p className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">POST /api/qris/simulate-pay</p>
                  <p className={`text-[11px] ${textMuted}`}>Simulates ASPI clearing, deducts warehouse inventory, posts GL entries.</p>
                </div>
              </div>
            </div>

            {/* Audit Trail Log */}
            <div className={`${cardClass} p-5 space-y-4`}>
              <div>
                <h3 className={`text-sm font-bold ${textTitle}`}>QRIS Transaction Settlement Audit Trail</h3>
                <p className={`text-xs ${textMuted}`}>Real-time ledger links between customer QR payments and stock deductions</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className={tableHeaderClass}>
                      <th className="py-2.5 px-3">Audit ID</th>
                      <th className="py-2.5 px-3">QRIS Ref</th>
                      <th className="py-2.5 px-3">Order ID</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-[#1A312A]/80'}`}>
                    {auditRecords.map((aud) => (
                      <tr key={aud.id} className={`transition-colors ${isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#0B1714]/60'}`}>
                        <td className="py-3 px-3 font-bold text-[#0F4C3A] dark:text-emerald-400">{aud.id}</td>
                        <td className={`py-3 px-3 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{aud.qrisReference}</td>
                        <td className="py-3 px-3 text-blue-600 dark:text-blue-400 font-bold">{aud.orderId}</td>
                        <td className={`py-3 px-3 ${isLight ? 'text-slate-700' : 'text-slate-200'} font-sans`}>{aud.customerName}</td>
                        <td className="py-3 px-3 text-[#0F4C3A] dark:text-emerald-400 font-bold">{formatIDR(aud.amount)}</td>
                        <td className={`py-3 px-3 ${textMuted}`}>{aud.settlementChannel}</td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            {aud.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB: FEFO & BATCH EXPIRY */}
        {/* ========================================================================= */}
        {activeTab === 'fefo' && (
          <FefoModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            inventory={inventory}
            sharedBatches={inventoryBatches}
            activeStaffSession={activeStaffSession}
            onRefreshData={refreshAllData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: SCRAP & WASTE MANAGEMENT */}
        {/* ========================================================================= */}
        {activeTab === 'waste' && (
          <WasteModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            inventory={inventory}
            batches={inventoryBatches}
            storeOutlets={storeOutlets}
            activeStaffSession={activeStaffSession}
            weightTolerances={systemSettings?.weightTolerances}
            onRefreshData={refreshAllData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: IN-STORE PICKER TERMINAL & CATCH WEIGHT */}
        {/* ========================================================================= */}
        {activeTab === 'picker' && (
          <PickerModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            inventory={inventory}
            activeStaffSession={activeStaffSession}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: SYSTEM ARCHITECTURE & ERD SPECIFICATION */}
        {/* ========================================================================= */}
        {activeTab === 'erd' && isPlatformOwnerSession(activeStaffSession) && (
          <ErdSpecsModule theme={theme} />
        )}

        {/* ========================================================================= */}
        {/* TAB: ROLES & SHIFTS ACCESS CONTROL (RBAC) */}
        {/* ========================================================================= */}
        {activeTab === 'rbac' && (
          <RbacModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            onShowToast={onShowToast}
            onSessionUpdated={(s) => setActiveStaffSession(s)}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: SECURITY AUDIT LOG & OPERATOR KPIs (COMBINED SINGLE SIDEBAR ENTRY) */}
        {/* ========================================================================= */}
        {activeTab === 'audit' && (() => {
          const canViewKpis = canonicalRole === 'super_admin' || canonicalRole === 'coo';
          const effectiveAuditView = canViewKpis ? auditSubTab : 'audit_log';
          return (
            <div className="space-y-3.5">
              <div
                className={`rounded-xl border overflow-hidden ${
                  isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] shadow-2xs' : 'bg-[#0B1714] border-emerald-950/90'
                }`}
              >
                <div className="px-3.5 py-2 flex items-center justify-between gap-2.5 min-h-[42px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </span>
                    <h1 className={`text-[13.5px] sm:text-[14.5px] font-semibold tracking-[-0.01em] truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {dict.sidebar.settingsAuditLogKpis}
                    </h1>
                  </div>
                  <span
                    className="gm-theme-subcard hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10.5px] font-medium whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-3 h-3 gm-icon-accent shrink-0" />
                    <span>{language === 'id' ? 'Jejak Audit Imutabel Aktif' : 'Immutable Audit Trail Active'}</span>
                  </span>
                </div>
                {canViewKpis && (
                  <div
                    role="tablist"
                    className="gm-theme-subcard px-3.5 flex items-center gap-5 border-t border-[var(--theme-border)] overflow-x-auto no-scrollbar flex-nowrap"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveAuditView === 'audit_log'}
                      onClick={() => setAuditSubTab('audit_log')}
                      className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
                        effectiveAuditView === 'audit_log'
                          ? 'gm-theme-tab-active font-semibold'
                          : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)] font-medium'
                      }`}
                    >
                      {language === 'id' ? 'Log Audit Keamanan' : 'Audit Log'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveAuditView === 'audit_kpis'}
                      onClick={() => setAuditSubTab('audit_kpis')}
                      className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
                        effectiveAuditView === 'audit_kpis'
                          ? 'gm-theme-tab-active font-semibold'
                          : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)] font-medium'
                      }`}
                    >
                      {language === 'id' ? 'Jejak & KPI Operator' : 'Trail & KPIs'}
                    </button>
                  </div>
                )}
              </div>

              {effectiveAuditView === 'audit_kpis' && canViewKpis ? (
                <AuditTrailKpiTab theme={theme} onShowToast={onShowToast} />
              ) : (
                <SecurityAuditModule
                  theme={theme}
                  selectedStore={selectedGlobalStore}
                  onShowToast={onShowToast}
                />
              )}
            </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* TAB: INVENTORY QUALITY CONTROL (QC) & SPOILAGE INSPECTIONS */}
        {/* ========================================================================= */}
        {activeTab === 'qc' && (
          <InventoryQCModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            inventory={inventory}
            batches={inventoryBatches}
            halalWarningDays={enterpriseSettings?.erpSettings?.halalCertExpiryWarningDays ?? 30}
            activeStaffSession={activeStaffSession}
            onRefreshData={refreshAllData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: LOGISTICS & SHIPPING DOCUMENTS (SURAT JALAN / DO) */}
        {/* ========================================================================= */}
        {activeTab === 'logistics' && (
          <LogisticsDocsModal
            theme={theme}
            isOpen={true}
            isStandalonePage={true}
            activeStaffSession={activeStaffSession}
            onClose={() => {}}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: INTER-WAREHOUSE STOCK TRANSFERS & TRACKING */}
        {/* ========================================================================= */}
        {activeTab === 'transfers' && (
          <SettingsModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            chartOfAccounts={chartOfAccounts}
            storeOutlets={storeOutlets}
            warehouseZones={warehouseZones}
            inventoryTiers={inventoryTiers}
            initialSubTab="transfer"
            standaloneMode="transfer"
            activeModules={activeModulesFlags}
            onRefreshData={handleRefreshData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: APPROVAL MATRIX & MULTI-TIER CLEARANCE QUEUE */}
        {/* ========================================================================= */}
        {activeTab === 'approvals' && (
          <ApprovalMatrixModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            selectedStore={selectedGlobalStore}
            onRefreshData={handleRefreshData}
            onShowToast={onShowToast}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB: SPECIALIZED GROCERY ANALYTICS & FIFO AGING REPORTS */}
        {/* ========================================================================= */}
        {activeTab === 'reports' && (
          <GroceryReportsModule
            theme={theme}
            selectedStore={selectedGlobalStore}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === 'system_settings' && (
          <div className="space-y-2.5">
            <div
              className="gm-theme-card rounded-xl border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div
                role="tablist"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modulesSubTab === 'modules'}
                  onClick={() => setModulesSubTab('modules')}
                  className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    modulesSubTab === 'modules'
                      ? 'gm-pill-active font-semibold shadow-2xs'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:bg-[var(--theme-accent-soft)] hover:text-[var(--theme-text-primary)] font-medium'
                  }`}
                >
                  {language === 'id' ? 'Modul & Preset Bisnis' : 'Modules & Presets'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modulesSubTab === 'trial_governance'}
                  onClick={() => setModulesSubTab('trial_governance')}
                  className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    modulesSubTab === 'trial_governance'
                      ? 'gm-pill-active font-semibold shadow-2xs'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:bg-[var(--theme-accent-soft)] hover:text-[var(--theme-text-primary)] font-medium'
                  }`}
                >
                  {language === 'id' ? 'Tata Kelola Trial & Demo' : 'Trial & Governance'}
                </button>
              </div>
              <span
                className="gm-theme-subcard hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 gm-icon-accent shrink-0" />
                <span>Strict Warehouse Isolation Active</span>
              </span>
            </div>

            {modulesSubTab === 'trial_governance' ? (
              <TrialGovernancePanel
                isLight={isLight}
                isSuperAdmin={canonicalRole === 'super_admin'}
                cardClass={cardClass}
                subCardClass={subCardClass}
                inputClass={`w-full h-8 px-2.5 py-1 text-[12px] rounded-lg border ${
                  isLight
                    ? 'bg-[#F8FAF9] border-[#CFDAD4] text-slate-900'
                    : 'bg-[#0F1F1B] border-[#1A312A] text-slate-100'
                }`}
                labelClass={`block text-[11.5px] font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-200'}`}
                onShowToast={onShowToast}
                onGovernanceUpdated={handleTrialGovernanceUpdated}
              />
            ) : (
              <SystemSettingsModule
                activeStaffSession={activeStaffSession}
                systemSettings={systemSettings}
                chartOfAccounts={chartOfAccounts}
                focusModulesNonce={settingsModulesFocusNonce}
                enableB2BAndStorefrontPortal={Boolean(
                  systemSettings?.enableB2BAndStorefrontPortal ??
                    enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                    enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                    propEnableB2BPortal
                )}
                onSettingsUpdated={(updated, meta) => {
                  setSystemSettings(updated);
                  if (!meta?.languageOnly) {
                    void refreshAllData();
                  }
                }}
                onNotify={(message, type) => {
                  onShowToast(type === 'error' ? t('settings.saveError') : t('settings.title'), message);
                }}
              />
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB: PENGATURAN USAHA (GROUPED VIA 8 SIDEBAR SUB-MENUS) */}
        {/* ========================================================================= */}
        {activeTab === 'settings' && (
          <SettingsModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            chartOfAccounts={chartOfAccounts}
            storeOutlets={storeOutlets}
            warehouseZones={warehouseZones}
            inventoryTiers={inventoryTiers}
            settingsNavGroup={settingsNavGroup}
            activeModules={activeModulesFlags}
            onPromotionsCountChange={(count) => setActivePromotionsCount(count)}
            onRefreshData={handleRefreshData}
            onOperatorAssignmentsUpdated={(res) => {
              setActiveStaffSession(res.currentSession);
              apiClient.setOperatorContext(res.currentSession);
              refreshAllData(res.currentSession);
            }}
            onShowToast={onShowToast}
            onNavigateToVendorBills={() => {
              setAccountingDeepSubTab('vendor_bills');
              setActiveTab('accounting');
            }}
            onNavigateToAnalytic={() => {
              setAccountingDeepSubTab('analytic_budgets');
              setActiveTab('accounting');
            }}
            onNavigateToMargin={() => {
              setAccountingDeepSubTab('margin_analysis');
              setActiveTab('accounting');
            }}
            onNavigateToQuotations={
              Boolean(
                enterpriseSettings?.erpSettings?.enableB2BFeatures ??
                  enterpriseSettings?.erpSettings?.enableB2BAndStorefrontPortal ??
                  propEnableB2BPortal
              )
                ? () => setActiveTab('quotations')
                : undefined
            }
            onTrialGovernanceUpdated={handleTrialGovernanceUpdated}
            onErpSettingsUpdated={(nextErp) => {
              setEnterpriseSettings((prev) =>
                prev
                  ? { ...prev, erpSettings: nextErp }
                  : prev
              );
              onErpSettingsUpdated?.(nextErp);
            }}
          />
        )}

        {activeTab === 'master_data' && (
          <MasterDataHubModule
            theme={theme}
            activeStaffSession={activeStaffSession}
            storeOutlets={storeOutlets}
            warehouseZones={warehouseZones}
            inventory={inventory}
            inventoryTiers={inventoryTiers}
            batches={inventoryBatches}
            chartOfAccounts={chartOfAccounts}
            selectedOutletFilter={selectedOutletFilter === 'CONSOLIDATED' ? 'ALL' : selectedOutletFilter}
            activeModules={activeModulesFlags}
            onShowToast={onShowToast}
            onRefreshData={handleRefreshData}
            onTrialGovernanceUpdated={handleTrialGovernanceUpdated}
            onErpSettingsUpdated={(nextErp) => {
              setEnterpriseSettings((prev) =>
                prev
                  ? { ...prev, erpSettings: nextErp }
                  : prev
              );
              onErpSettingsUpdated?.(nextErp);
            }}
          />
        )}
          </div>
          )}

        {/* State Machine Guard Y.4: Active Delivery In-Flight Store Closure Warning Modal */}
        {closureWarningModal && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade">
            <div className={`${modalClass} max-w-md w-full p-6 space-y-4 shadow-2xl my-auto gm-modal-pop`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${textTitle}`}>
                    Active Orders In-Flight Warning
                  </h3>
                  <p className={`text-xs ${textMuted}`}>
                    Store Closure Schedule Guard (Y.4)
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200 space-y-1.5 leading-relaxed">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>{closureWarningModal.activeOrdersCount} Active In-Transit Orders Detected</span>
                </div>
                <p>
                  {closureWarningModal.warningMessage}
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Emergency closing <span className="font-bold">{closureWarningModal.outlet.storeName}</span> while orders are currently &quot;Out for Delivery&quot; or &quot;Awaiting Pickup&quot; may disrupt customer tracking or driver dispatch.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-200 dark:border-[#1A312A]/80">
                <button
                  onClick={() => setClosureWarningModal(null)}
                  className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-all ${
                    isLight
                      ? 'bg-white hover:bg-gray-50 border-gray-200 text-gray-700'
                      : 'bg-[#06100D] hover:bg-[#132822]/80 border-[#1A312A]/80 text-slate-200'
                  }`}
                >
                  Abort / Keep Open
                </button>
                <button
                  onClick={() => {
                    const targetOutlet = closureWarningModal.outlet;
                    setClosureWarningModal(null);
                    handleToggleOutletEmergency(targetOutlet, true);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-all shadow-sm flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Confirm &amp; Force Closure
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
        </main>
        </>
        );
        })()}
      </div>

      {/* Floating Auto-Dismiss Toast for Top-Header Language Switch (CLS = 0, 2s auto-dismiss) */}
      {headerLangToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            data-testid="header-lang-toast"
            className={`${theme === 'dark' ? 'dark' : ''} fixed top-[62px] right-4 z-[80] pointer-events-none max-w-xs`}
          >
            <div
              key={headerLangToast.id}
              className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-xl border shadow-lg backdrop-blur-md text-xs font-semibold transition-all duration-200 ease-out gm-toast-enter bg-white/95 dark:bg-[#0B1714]/95 border-emerald-200 dark:border-emerald-800/70 text-[#0F4C3A] dark:text-emerald-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="leading-snug whitespace-nowrap">{headerLangToast.text}</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
