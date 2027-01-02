import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveModulesFlags,
  CompanyPublicBranding,
  StaffShiftSession,
  TrialGovernanceStatusSnapshot,
} from '../../types/index.ts';
import { getCompanyMonogram, isSafeLogoUrl } from '../../utils/formatters';
import {
  hasModuleAccess,
  isAccountingSubTabAllowed,
  isModulePermissionTabAllowed,
  isRoleTabAllowed,
  isOwnerRoleCode,
  isPlatformOwnerSession,
  isSuperAdminSession,
  isTabEnabledByFeatureFlags,
  normalizeEnterpriseRole,
} from '../../utils/rbac';
import {
  isAccountingAreaAllowedByGovernance,
  isModuleAllowedByGovernance,
  isSubRoleAllowedByGovernance,
  mapAccountingSubTabToGovernanceArea,
  mapDashboardTabToGovernanceModule,
} from '../../utils/trialGovernance';
import { useTranslation } from '../../i18n/I18nContext';
import { GroceBrandEmblem, BauhausMosaicAccent } from '../BrandPatterns';
import {
  LayoutDashboard,
  Store,
  Boxes,
  Clock,
  Trash2,
  Scan,
  Truck,
  ReceiptText,
  FileCode2,
  Database,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  TrendingUp,
  Scale,
  DollarSign,
  Building2,
  X,
  Store as StoreIcon,
  ShieldCheck,
  Users,
  FileCheck2,
  LogOut,
  CreditCard,
  CheckSquare,
  ArrowRightLeft,
  BarChart3,
  FileText,
  FileSpreadsheet,
  PieChart,
  Sliders,
  Settings,
  HeartHandshake,
  Search,
  PackageCheck,
  Mail,
  Layers,
} from 'lucide-react';

export type AdminDashboardTab =
  | 'overview'
  | 'master_data'
  | 'pos'
  | 'crm'
  | 'operations'
  | 'inventory'
  | 'fefo'
  | 'waste'
  | 'picker'
  | 'procurement'
  | 'quotations'
  | 'qc'
  | 'logistics'
  | 'transfers'
  | 'approvals'
  | 'reports'
  | 'settings'
  | 'system_settings'
  | 'accounting'
  | 'openapi'
  | 'erd'
  | 'rbac'
  | 'audit';

export type AccountingSubTab =
  | 'pnl'
  | 'balance_sheet'
  | 'trial_balance'
  | 'cash_flow'
  | 'gl'
  | 'coa'
  | 'vendor_bills'
  | 'b2b_ar'
  | 'analytic_budgets'
  | 'margin_analysis'
  | 'consignment';

export type SettingsNavGroupId =
  | 'modules_governance'
  | 'company_branches_tax'
  | 'inventory_erp_rules'
  | 'finance_approvals'
  | 'pos_promo_loyalty'
  | 'communication_gateway'
  | 'roles_shifts'
  | 'audit_log_kpis';

type AccordionGroupId =
  | 'home'
  | 'warehouse'
  | 'fresh'
  | 'purchasing'
  | 'pos'
  | 'finance'
  | 'system';

interface NavMenuItem {
  id: string;
  label: string;
  tab: AdminDashboardTab;
  accountingSubTab?: AccountingSubTab;
  settingsNavGroup?: SettingsNavGroupId;
  searchKeywords?: string;
  icon: React.FC<{ className?: string }>;
  iconColorClass: string;
  badgeCount?: number;
  badgeTone?: 'amber' | 'sky';
  sectionHeader?: string;
  allowed: boolean;
}

interface AccordionGroupDef {
  id: AccordionGroupId;
  label: string;
  icon: React.FC<{ className?: string }>;
  iconColorClass: string;
  items: NavMenuItem[];
}

interface AdminSidebarProps {
  theme: 'light' | 'dark';
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: AdminDashboardTab;
  onSelectTab: (tab: AdminDashboardTab) => void;
  accountingSubTab: AccountingSubTab;
  onSelectAccountingSubTab: (sub: AccountingSubTab) => void;
  settingsNavGroup?: SettingsNavGroupId;
  onSelectSettingsNavGroup?: (group: SettingsNavGroupId) => void;
  activePromotionsCount?: number;
  isFinanceMenuOpen?: boolean;
  onToggleFinanceMenu?: () => void;
  isSettingsMenuOpen?: boolean;
  onToggleSettingsMenu?: () => void;
  emergencyClosedCount: number;
  lowStockCount: number;
  partialPoCount: number;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onCloseToStorefront: () => void;
  onLogout?: () => void;
  activeStaffSession?: StaffShiftSession | null;
  trialGovernance?: TrialGovernanceStatusSnapshot | null;
  enableB2BAndStorefrontPortal?: boolean;
  companyBranding?: CompanyPublicBranding | null;
  activeModules?: ActiveModulesFlags | null;
}

export function isDashboardTabAllowed(
  session: StaffShiftSession | null | undefined,
  tab: AdminDashboardTab,
  trialGovernance?: TrialGovernanceStatusSnapshot | null,
  enableB2BAndStorefrontPortal: boolean = false,
  activeModules?: ActiveModulesFlags | null
): boolean {
  if (tab === 'quotations' && !enableB2BAndStorefrontPortal) return false;
  if (tab === 'system_settings') {
    return isSuperAdminSession(session);
  }
  if (tab === 'openapi' || tab === 'erd') {
    return isPlatformOwnerSession(session);
  }
  if (!isTabEnabledByFeatureFlags(tab, activeModules)) return false;
  if (!session) return true;
  const baseAllowed = session.modulePermissions
    ? isModulePermissionTabAllowed(session.modulePermissions, tab, session.roleCode)
    : isRoleTabAllowed(session.userRole, tab);
  if (!baseAllowed) return false;
  if (trialGovernance && session.roleCode && !isOwnerRoleCode(session.roleCode)) {
    if (trialGovernance.isOperationalLocked) return false;
    if (!isSubRoleAllowedByGovernance(trialGovernance, session.roleCode)) return false;
    const modKey = mapDashboardTabToGovernanceModule(tab);
    if (modKey && !isModuleAllowedByGovernance(trialGovernance, modKey, session.roleCode)) {
      return false;
    }
  }
  return true;
}

function getGroupForTab(tab: AdminDashboardTab): AccordionGroupId {
  switch (tab) {
    case 'overview':
    case 'operations':
    case 'approvals':
      return 'home';
    case 'inventory':
    case 'picker':
    case 'transfers':
    case 'logistics':
      return 'warehouse';
    case 'fefo':
    case 'waste':
    case 'qc':
      return 'fresh';
    case 'procurement':
    case 'quotations':
      return 'purchasing';
    case 'pos':
    case 'crm':
      return 'pos';
    case 'reports':
    case 'accounting':
      return 'finance';
    case 'system_settings':
    case 'settings':
    case 'rbac':
    case 'audit':
    case 'openapi':
    case 'erd':
      return 'system';
    default:
      return 'home';
  }
}

function isEditableElement(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  theme,
  isCollapsed,
  onToggleCollapse,
  activeTab,
  onSelectTab,
  accountingSubTab,
  onSelectAccountingSubTab,
  settingsNavGroup = 'company_branches_tax',
  onSelectSettingsNavGroup,
  activePromotionsCount = 0,
  emergencyClosedCount,
  lowStockCount,
  partialPoCount,
  isMobileOpen,
  onCloseMobile,
  onCloseToStorefront,
  onLogout,
  activeStaffSession,
  trialGovernance,
  enableB2BAndStorefrontPortal = false,
  companyBranding,
  activeModules,
}) => {
  const { dict } = useTranslation();
  const s = dict.sidebar;
  const isLight = theme === 'light';

  const sidebarBrandName = companyBranding?.companyName || 'GroceMart';
  const sidebarLogo = isSafeLogoUrl(companyBranding?.logoUrl) ? companyBranding!.logoUrl! : '';
  const sidebarMonogram = getCompanyMonogram(sidebarBrandName);
  const isWarehouseRole = normalizeEnterpriseRole(activeStaffSession?.userRole) === 'warehouse';

  // Single-open accordion group state — automatically follows active route
  const [openGroupId, setOpenGroupId] = useState<AccordionGroupId | null>(() =>
    getGroupForTab(activeTab)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [railTooltip, setRailTooltip] = useState<{ label: string; top: number } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFocusSearchRef = useRef(false);

  // Auto-expand matching parent group whenever route changes
  useEffect(() => {
    setOpenGroupId(getGroupForTab(activeTab));
  }, [activeTab]);

  // Focus search input after expanding from collapsed icon rail
  useEffect(() => {
    if (!isCollapsed && pendingFocusSearchRef.current) {
      pendingFocusSearchRef.current = false;
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [isCollapsed]);

  // Clear tooltip when sidebar expands
  useEffect(() => {
    if (!isCollapsed) {
      setRailTooltip(null);
    }
  }, [isCollapsed]);

  // Safe global '/' shortcut for Quick Menu Search — strictly ignores active form fields
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented
      ) {
        return;
      }
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      event.preventDefault();
      if (isCollapsed && window.innerWidth >= 1024) {
        pendingFocusSearchRef.current = true;
        onToggleCollapse();
        return;
      }
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isCollapsed, onToggleCollapse]);

  const allow = (tab: AdminDashboardTab) =>
    isDashboardTabAllowed(
      activeStaffSession,
      tab,
      trialGovernance,
      enableB2BAndStorefrontPortal,
      activeModules
    );

  const allowAccountingSub = (sub: AccountingSubTab) => {
    if (!allow('accounting')) return false;
    if (sub === 'b2b_ar' && !enableB2BAndStorefrontPortal) return false;
    if (!isAccountingSubTabAllowed(activeStaffSession, sub)) return false;
    if (
      trialGovernance &&
      activeStaffSession?.roleCode &&
      !isOwnerRoleCode(activeStaffSession.roleCode)
    ) {
      const area = mapAccountingSubTabToGovernanceArea(sub);
      if (
        area &&
        !isAccountingAreaAllowedByGovernance(trialGovernance, area, activeStaffSession.roleCode)
      ) {
        return false;
      }
    }
    return true;
  };

  const canViewStorefront =
    Boolean(enableB2BAndStorefrontPortal) &&
    (activeStaffSession ? hasModuleAccess(activeStaffSession, 'storefront', 'view') === true : true);

  // 7 Parent Accordion Groups preserving 100% of existing 22 AdminDashboardTab + 11 AccountingSubTab routes
  const visibleGroups = useMemo<AccordionGroupDef[]>(() => {
    const allGroups: AccordionGroupDef[] = [
      {
        id: 'home',
        label: s.groupHome,
        icon: LayoutDashboard,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'overview',
            label: s.overview,
            tab: 'overview',
            icon: LayoutDashboard,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('overview'),
          },
          {
            id: 'operations',
            label: s.operations,
            tab: 'operations',
            icon: Store,
            iconColorClass: 'gm-sidebar-icon',
            badgeCount: emergencyClosedCount,
            badgeTone: 'amber',
            allowed: allow('operations'),
          },
          {
            id: 'approvals',
            label: s.approvals,
            tab: 'approvals',
            icon: ShieldCheck,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('approvals'),
          },
        ],
      },
      {
        id: 'warehouse',
        label: s.groupWarehouseStock,
        icon: Boxes,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'inventory',
            label: s.inventory,
            tab: 'inventory',
            icon: Boxes,
            iconColorClass: 'gm-sidebar-icon',
            badgeCount: lowStockCount,
            badgeTone: 'amber',
            allowed: allow('inventory'),
          },
          {
            id: 'picker',
            label: s.picker,
            tab: 'picker',
            icon: Scan,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('picker'),
          },
          {
            id: 'transfers',
            label: s.transfers,
            tab: 'transfers',
            icon: ArrowRightLeft,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('transfers'),
          },
          {
            id: 'logistics',
            label: s.logistics,
            tab: 'logistics',
            icon: FileText,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('logistics'),
          },
        ],
      },
      {
        id: 'fresh',
        label: s.groupFreshWaste,
        icon: Clock,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'fefo',
            label: s.fefo,
            tab: 'fefo',
            icon: Clock,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('fefo'),
          },
          {
            id: 'waste',
            label: s.waste,
            tab: 'waste',
            icon: Trash2,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('waste'),
          },
          {
            id: 'qc',
            label: s.qc,
            tab: 'qc',
            icon: CheckSquare,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('qc'),
          },
        ],
      },
      {
        id: 'purchasing',
        label: s.groupPurchasing,
        icon: Truck,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'procurement',
            label: isWarehouseRole ? s.procurementWarehouse : s.procurement,
            tab: 'procurement',
            icon: Truck,
            iconColorClass: 'gm-sidebar-icon',
            badgeCount: partialPoCount,
            badgeTone: 'sky',
            allowed: allow('procurement'),
          },
          {
            id: 'quotations',
            label: s.quotations,
            tab: 'quotations',
            icon: FileSpreadsheet,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('quotations'),
          },
        ],
      },
      {
        id: 'pos',
        label: s.groupPosCashier,
        icon: CreditCard,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'pos',
            label: s.pos,
            tab: 'pos',
            icon: CreditCard,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('pos'),
          },
          {
            id: 'crm',
            label: s.crm,
            tab: 'crm',
            icon: HeartHandshake,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('crm'),
          },
        ],
      },
      {
        id: 'finance',
        label: s.groupFinanceReports,
        icon: ReceiptText,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'accounting-pnl',
            label: s.pnl,
            tab: 'accounting',
            accountingSubTab: 'pnl',
            icon: TrendingUp,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('pnl'),
          },
          {
            id: 'accounting-balance_sheet',
            label: s.balanceSheet,
            tab: 'accounting',
            accountingSubTab: 'balance_sheet',
            icon: Scale,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('balance_sheet'),
          },
          {
            id: 'accounting-trial_balance',
            label: s.trialBalance,
            tab: 'accounting',
            accountingSubTab: 'trial_balance',
            icon: FileSpreadsheet,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('trial_balance'),
          },
          {
            id: 'accounting-cash_flow',
            label: s.cashFlow,
            tab: 'accounting',
            accountingSubTab: 'cash_flow',
            icon: DollarSign,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('cash_flow'),
          },
          {
            id: 'accounting-gl',
            label: s.gl,
            tab: 'accounting',
            accountingSubTab: 'gl',
            icon: ReceiptText,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('gl'),
          },
          {
            id: 'accounting-coa',
            label: s.coa,
            tab: 'accounting',
            accountingSubTab: 'coa',
            icon: Building2,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('coa'),
          },
          {
            id: 'accounting-vendor_bills',
            label: s.vendorBills,
            tab: 'accounting',
            accountingSubTab: 'vendor_bills',
            icon: FileCheck2,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('vendor_bills'),
          },
          {
            id: 'accounting-consignment',
            label: s.consignment,
            tab: 'accounting',
            accountingSubTab: 'consignment',
            icon: PackageCheck,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('consignment'),
          },
          {
            id: 'accounting-b2b_ar',
            label: s.b2bAr,
            tab: 'accounting',
            accountingSubTab: 'b2b_ar',
            icon: CreditCard,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('b2b_ar'),
          },
          {
            id: 'reports',
            label: s.reports,
            tab: 'reports',
            icon: BarChart3,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allow('reports'),
          },
          {
            id: 'accounting-analytic_budgets',
            label: s.budgets,
            tab: 'accounting',
            accountingSubTab: 'analytic_budgets',
            icon: PieChart,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allowAccountingSub('analytic_budgets'),
          },
          {
            id: 'accounting-margin_analysis',
            label: s.marginAnalysis,
            tab: 'accounting',
            accountingSubTab: 'margin_analysis',
            icon: BarChart3,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allowAccountingSub('margin_analysis'),
          },
        ],
      },
      {
        id: 'system',
        label: s.groupSystemSettings,
        icon: Sliders,
        iconColorClass: 'gm-sidebar-icon',
        items: [
          {
            id: 'system_settings',
            label: s.systemSettings,
            tab: 'system_settings',
            settingsNavGroup: 'modules_governance',
            searchKeywords: 'modules business mode preset trial demo governance modul mode bisnis percobaan',
            icon: Sliders,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('system_settings'),
          },
          {
            id: 'settings-company_branches_tax',
            label: s.settingsCompanyBranchesTax,
            tab: 'settings',
            settingsNavGroup: 'company_branches_tax',
            searchKeywords: 'company store profile branches omzet access tax npwp ppn coretax perusahaan cabang profil toko pajak',
            icon: Building2,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('settings'),
          },
          {
            id: 'settings-inventory_erp_rules',
            label: s.settingsInventoryErpRules,
            tab: 'settings',
            settingsNavGroup: 'inventory_erp_rules',
            searchKeywords: 'inventory valuation costing landed cost warehouse routing bins analytic cost centers erp rules period lock backup restore inventaris valuasi gudang pusat biaya aturan erp kunci periode',
            icon: Scale,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('settings'),
          },
          {
            id: 'settings-finance_approvals',
            label: s.settingsFinanceApprovals,
            tab: 'settings',
            settingsNavGroup: 'finance_approvals',
            searchKeywords: 'finance coa chart of accounts mapping 3-way matching ap approval matrix quotations policies keuangan bagan akun pemetaan persetujuan penawaran',
            icon: ShieldCheck,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('settings'),
          },
          {
            id: 'settings-pos_promo_loyalty',
            label: s.settingsPosPromoLoyalty,
            tab: 'settings',
            settingsNavGroup: 'pos_promo_loyalty',
            searchKeywords: 'pos checkout rules promotions promo voucher loyalty member tiers kasir promosi loyalitas',
            icon: CreditCard,
            iconColorClass: 'gm-sidebar-icon',
            badgeCount: activePromotionsCount > 0 ? activePromotionsCount : undefined,
            badgeTone: 'amber',
            allowed: allow('settings'),
          },
          {
            id: 'settings-communication_gateway',
            label: s.settingsEmailWhatsApp,
            tab: 'settings',
            settingsNavGroup: 'communication_gateway',
            searchKeywords: 'email smtp whatsapp gateway api notifications surel notifikasi',
            icon: Mail,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('settings'),
          },
          {
            id: 'rbac',
            label: s.rbac,
            tab: 'rbac',
            settingsNavGroup: 'roles_shifts',
            searchKeywords: 'roles shifts rbac users permissions staff access peran shift pengguna hak akses',
            icon: Users,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('rbac'),
          },
          {
            id: 'audit',
            label: s.settingsAuditLogKpis,
            tab: 'audit',
            settingsNavGroup: 'audit_log_kpis',
            searchKeywords: 'audit log trail operator kpi security fraud radar log audit keamanan kinerja operator',
            icon: FileCheck2,
            iconColorClass: 'gm-sidebar-icon',
            allowed: allow('audit'),
          },
          {
            id: 'openapi',
            label: s.openapi,
            tab: 'openapi',
            searchKeywords: 'api docs openapi swagger developer',
            icon: FileCode2,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.platformDeveloperDivider,
            allowed: allow('openapi'),
          },
          {
            id: 'erd',
            label: s.erd,
            tab: 'erd',
            searchKeywords: 'data schema erd database tables skema data',
            icon: Database,
            iconColorClass: 'gm-sidebar-icon',
            sectionHeader: s.platformDeveloperDivider,
            allowed: allow('erd'),
          },
        ],
      },
    ];

    return allGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.allowed),
      }))
      .filter((group) => group.items.length > 0);
  }, [
    s,
    activeStaffSession,
    trialGovernance,
    enableB2BAndStorefrontPortal,
    activeModules,
    activePromotionsCount,
    emergencyClosedCount,
    lowStockCount,
    partialPoCount,
  ]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const canViewMasterData = allow('master_data');
  const masterDataNavItem = useMemo<NavMenuItem>(
    () => ({
      id: 'master_data',
      label: s.masterData,
      tab: 'master_data',
      searchKeywords:
        'master data perusahaan cabang outlet gudang rak produk sku supplier vendor pelanggan b2b coa akuntansi pajak user rbac pos qris printer',
      icon: Layers,
      iconColorClass: 'gm-sidebar-icon',
      allowed: canViewMasterData,
    }),
    [s.masterData, canViewMasterData]
  );

  // Quick Search results strictly filtered from already RBAC + Feature-Flag authorized visibleGroups
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{ groupLabel: string; groupId: AccordionGroupId; item: NavMenuItem }> = [];
    if (
      masterDataNavItem.allowed &&
      (masterDataNavItem.label.toLowerCase().includes(normalizedQuery) ||
        (masterDataNavItem.searchKeywords || '').toLowerCase().includes(normalizedQuery))
    ) {
      results.push({ groupLabel: s.groupSystemSettings, groupId: 'system', item: masterDataNavItem });
    }
    for (const group of visibleGroups) {
      const groupMatch = group.label.toLowerCase().includes(normalizedQuery);
      for (const item of group.items) {
        const keywordMatch = item.searchKeywords
          ? item.searchKeywords.toLowerCase().includes(normalizedQuery)
          : false;
        if (groupMatch || item.label.toLowerCase().includes(normalizedQuery) || keywordMatch) {
          results.push({ groupLabel: group.label, groupId: group.id, item });
        }
      }
    }
    return results;
  }, [normalizedQuery, visibleGroups, masterDataNavItem, s.groupSystemSettings]);

  const isItemActive = (item: NavMenuItem): boolean => {
    if (item.accountingSubTab) {
      return activeTab === 'accounting' && accountingSubTab === item.accountingSubTab;
    }
    if (item.tab === 'settings' && item.settingsNavGroup) {
      return activeTab === 'settings' && settingsNavGroup === item.settingsNavGroup;
    }
    return activeTab === item.tab;
  };

  const handleSelectItem = (item: NavMenuItem) => {
    if (item.accountingSubTab) {
      onSelectAccountingSubTab(item.accountingSubTab);
      onSelectTab('accounting');
    } else if (item.settingsNavGroup) {
      onSelectSettingsNavGroup?.(item.settingsNavGroup);
      onSelectTab(item.tab);
    } else {
      onSelectTab(item.tab);
    }
    setSearchQuery('');
    if (window.innerWidth < 1024) {
      onCloseMobile();
    }
  };

  const handleGroupHeaderClick = (group: AccordionGroupDef, compactMode: boolean) => {
    if (compactMode) {
      if (group.items.length === 1) {
        handleSelectItem(group.items[0]);
        return;
      }
      setOpenGroupId(group.id);
      onToggleCollapse();
      return;
    }
    // Single-open accordion toggle
    setOpenGroupId((prev) => (prev === group.id ? null : group.id));
  };

  const renderSidebarBody = (compact: boolean) => (
    <div className="flex flex-col h-full select-none overflow-x-hidden">
      {/* Brand Header + Collapse Toggle (<< / >>) */}
      <div
        className={`border-b flex-shrink-0 gm-sidebar-header gm-sidebar-header-surface border-[var(--theme-sidebar-border)] overflow-hidden ${
          compact
            ? 'h-[88px] py-2.5 px-2 flex flex-col items-center justify-center gap-2'
            : 'h-[54px] flex items-center justify-between gap-2 px-3'
        }`}
      >
        <div
          data-brand-monogram={sidebarMonogram}
          className={`flex items-center min-w-0 overflow-hidden ${
            compact ? 'justify-center' : 'flex-1'
          }`}
        >
          {sidebarLogo ? (
            <div className="gm-brand-logo-frame w-8 h-8 rounded-lg flex items-center justify-center p-0.5 flex-shrink-0 overflow-hidden">
              <img src={sidebarLogo} alt={sidebarBrandName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="gm-brand-logo-frame p-0.5 rounded-xl flex items-center justify-center shrink-0">
              <GroceBrandEmblem size="xs" />
            </div>
          )}

          {!compact && (
            <div className="ml-2.5 mr-1 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  title={sidebarBrandName}
                  className="gm-sidebar-title text-[12.5px] font-bold tracking-tight leading-tight min-w-0 flex-1 truncate text-[var(--theme-sidebar-text)]"
                >
                  {sidebarBrandName}
                </span>
                <span className="gm-sidebar-erp-chip px-1.5 py-0.5 rounded text-[9px] font-bold leading-none border whitespace-nowrap shrink-0">
                  ERP
                </span>
              </div>
              <p
                title={companyBranding?.partnerName || s.brandSubtitle}
                className="gm-sidebar-subtitle text-[10.5px] leading-tight mt-0.5 truncate text-[var(--theme-sidebar-muted)]"
              >
                {companyBranding?.partnerName || s.brandSubtitle}
              </p>
            </div>
          )}
        </div>

        {/* Desktop Collapse / Expand Toggle (<< / >>) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          data-testid="sidebar-collapse-toggle"
          title={compact ? s.expandSidebar : s.collapseSidebar}
          aria-label={compact ? s.expandSidebar : s.collapseSidebar}
          aria-expanded={!compact}
          className={`gm-sidebar-search hidden lg:flex items-center justify-center rounded-lg border text-xs shrink-0 cursor-pointer transition-colors ${
            compact ? 'w-9 h-7' : 'w-7 h-7'
          }`}
        >
          {compact ? (
            <ChevronsRight className="w-4 h-4" />
          ) : (
            <ChevronsLeft className="w-4 h-4" />
          )}
        </button>

        {/* Mobile Drawer Close Button */}
        {!compact && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="gm-sidebar-search lg:hidden p-1.5 rounded-lg border cursor-pointer transition-colors"
            aria-label={s.closeMenu}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Menu Search Input (Right below logo) */}
      <div
        className={`gm-sidebar-header-surface flex-shrink-0 border-b border-[var(--theme-sidebar-border)] ${
          compact ? 'px-2 py-2.5 flex justify-center' : 'px-3 py-2.5'
        }`}
      >
        {compact ? (
          <button
            type="button"
            onClick={() => {
              pendingFocusSearchRef.current = true;
              onToggleCollapse();
            }}
            onMouseEnter={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setRailTooltip({ label: `${s.searchPlaceholder} (/)`, top: rect.top + rect.height / 2 });
            }}
            onMouseLeave={() => setRailTooltip(null)}
            aria-label={s.searchShortcutHint}
            title={`${s.searchPlaceholder} (/)`}
            className="gm-sidebar-search w-10 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <div className="relative">
            <Search className="gm-sidebar-search-icon w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  searchInputRef.current?.blur();
                } else if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  handleSelectItem(searchResults[0].item);
                }
              }}
              data-testid="sidebar-menu-search"
              placeholder={s.searchPlaceholder}
              aria-label={s.searchShortcutHint}
              className="gm-sidebar-search w-full pl-8 pr-8 py-1.5 rounded-lg border text-xs outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label={s.searchClear}
                className="gm-sidebar-search-icon absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded transition-opacity cursor-pointer hover:opacity-100 opacity-85"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="gm-sidebar-kbd absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold pointer-events-none leading-none"
              >
                /
              </kbd>
            )}
          </div>
        )}
      </div>

      {/* Main Navigation Body: Search Results OR 7-Group Single-Open Accordion */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {!compact && (
          <BauhausMosaicAccent
            variant="sidebar"
            className="pointer-events-none absolute bottom-0 left-0 right-0 h-52 z-0"
          />
        )}
      <nav
        aria-label="ERP Navigation"
        className={`relative z-10 flex-1 overflow-y-auto overflow-x-hidden ${
          compact
            ? 'px-2 py-3 space-y-1.5 no-scrollbar'
            : 'px-2.5 py-3 space-y-1 scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-slate-800'
        }`}
      >
        {!compact && normalizedQuery ? (
          <div className="space-y-1" data-testid="sidebar-search-results">
            {searchResults.length > 0 ? (
              searchResults.map(({ groupLabel, item }) => {
                const ItemIcon = item.icon;
                const active = isItemActive(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`sidebar-search-item-${item.id}`}
                    data-active={active ? 'true' : 'false'}
                    onClick={() => handleSelectItem(item)}
                    className={`gm-sidebar-item-btn w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-all cursor-pointer ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    <ItemIcon className="gm-sidebar-icon w-4 h-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold whitespace-nowrap leading-tight">
                        {item.label}
                      </div>
                      <div
                        className={`text-[10px] whitespace-nowrap leading-tight mt-0.5 ${
                          active ? 'opacity-85' : 'gm-sidebar-muted opacity-80'
                        }`}
                      >
                        {groupLabel}
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-6 text-center">
                <p className="gm-sidebar-title text-xs font-semibold">
                  {s.searchEmptyTitle}
                </p>
                <p className="gm-sidebar-muted text-[11px] mt-1">
                  {s.searchEmptyHint}
                </p>
              </div>
            )}
          </div>
        ) : (
          visibleGroups.map((group) => {
            const GroupIcon = group.icon;
            const hasActiveChild = group.items.some((item) => isItemActive(item));
            const isExpanded = openGroupId === group.id;
            const totalGroupBadges = group.items.reduce(
              (sum, item) => sum + (item.badgeCount || 0),
              0
            );

            if (compact) {
              return (
                <React.Fragment key={group.id}>
                  {group.id === 'system' && masterDataNavItem.allowed && (
                    <div className="relative flex justify-center">
                      <button
                        type="button"
                        data-testid="sidebar-nav-item-master_data"
                        data-active={activeTab === 'master_data' ? 'true' : 'false'}
                        onClick={() => handleSelectItem(masterDataNavItem)}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setRailTooltip({ label: masterDataNavItem.label, top: rect.top + rect.height / 2 });
                        }}
                        onMouseLeave={() => setRailTooltip(null)}
                        aria-label={masterDataNavItem.label}
                        title={masterDataNavItem.label}
                        className="gm-sidebar-rail-btn relative w-10 h-10 rounded-lg flex items-center justify-center transition-all cursor-pointer"
                      >
                        <Layers className="gm-sidebar-icon w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <div className="relative flex justify-center">
                    <button
                      type="button"
                      data-testid={`sidebar-rail-group-${group.id}`}
                      data-active={hasActiveChild ? 'true' : 'false'}
                      onClick={() => handleGroupHeaderClick(group, true)}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setRailTooltip({ label: group.label, top: rect.top + rect.height / 2 });
                      }}
                      onMouseLeave={() => setRailTooltip(null)}
                      aria-label={group.label}
                      title={group.label}
                      className="gm-sidebar-rail-btn relative w-10 h-10 rounded-lg flex items-center justify-center transition-all cursor-pointer"
                    >
                      <GroupIcon className="gm-sidebar-icon w-4 h-4" />
                      {totalGroupBadges > 0 && (
                        <span
                          className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-[var(--theme-sidebar-bg-solid)] ${
                            emergencyClosedCount > 0 && group.items.some((i) => i.id === 'operations')
                              ? 'gm-sidebar-badge-danger'
                              : 'gm-sidebar-badge-warning'
                          }`}
                        >
                          {totalGroupBadges}
                        </span>
                      )}
                    </button>
                  </div>
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={group.id}>
                {group.id === 'system' && masterDataNavItem.allowed && (
                  <button
                    type="button"
                    data-testid="sidebar-nav-item-master_data"
                    data-active={activeTab === 'master_data' ? 'true' : 'false'}
                    onClick={() => handleSelectItem(masterDataNavItem)}
                    className={`gm-sidebar-group-btn gm-sidebar-item-btn w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'master_data' ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Layers className="gm-sidebar-icon w-4 h-4 flex-shrink-0" />
                      <span className="whitespace-nowrap text-left">{masterDataNavItem.label}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">
                      Hub
                    </span>
                  </button>
                )}
                <div
                  data-testid={`sidebar-accordion-group-${group.id}`}
                  className="rounded-lg"
                >
                {/* Accordion Parent Header */}
                <button
                  type="button"
                  data-testid={`sidebar-accordion-trigger-${group.id}`}
                  data-active={hasActiveChild ? 'true' : 'false'}
                  aria-expanded={isExpanded}
                  onClick={() => handleGroupHeaderClick(group, false)}
                  className={`gm-sidebar-group-btn w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    hasActiveChild ? 'font-bold' : 'font-semibold'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <GroupIcon className="gm-sidebar-icon w-4 h-4 flex-shrink-0" />
                    <span className="whitespace-nowrap text-left">{group.label}</span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {!isExpanded && totalGroupBadges > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums leading-none ${
                          emergencyClosedCount > 0 && group.items.some((i) => i.id === 'operations')
                            ? 'gm-sidebar-badge-danger'
                            : 'gm-sidebar-badge-warning'
                        }`}
                      >
                        {totalGroupBadges}
                      </span>
                    )}
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 gm-sidebar-muted opacity-80" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 gm-sidebar-muted opacity-80" />
                    )}
                  </span>
                </button>

                {/* Accordion Sub-Menu Items */}
                {isExpanded && (
                  <div
                    data-testid={`sidebar-accordion-panel-${group.id}`}
                    className="gm-sidebar-panel-divider mt-1 ml-4 pl-2.5 border-l space-y-0.5 py-0.5"
                  >
                    {group.items.map((item, idx) => {
                      const ItemIcon = item.icon;
                      const active = isItemActive(item);
                      const prevHeader = idx > 0 ? group.items[idx - 1].sectionHeader : undefined;
                      const showSectionHeader = Boolean(item.sectionHeader && item.sectionHeader !== prevHeader);
                      return (
                        <React.Fragment key={item.id}>
                          {showSectionHeader && (
                            <div
                              data-testid={`sidebar-section-label-${group.id}-${idx}`}
                              className={`gm-sidebar-muted px-2.5 text-[9.5px] font-bold tracking-[0.08em] uppercase whitespace-nowrap ${
                                idx > 0
                                  ? 'mt-2 pt-2 border-t gm-sidebar-panel-divider'
                                  : 'pt-1 pb-0.5'
                              }`}
                            >
                              {item.sectionHeader}
                            </div>
                          )}
                          <button
                            type="button"
                            data-testid={`sidebar-nav-item-${item.id}`}
                            data-active={active ? 'true' : 'false'}
                            onClick={() => handleSelectItem(item)}
                            className={`gm-sidebar-item-btn relative w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] leading-snug transition-all cursor-pointer ${
                              active ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ItemIcon className="gm-sidebar-icon w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate text-left">{item.label}</span>
                            </span>

                            {item.badgeCount !== undefined && item.badgeCount > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums shrink-0 ${
                                  item.id === 'operations' && emergencyClosedCount > 0
                                    ? 'gm-sidebar-badge-danger'
                                    : 'gm-sidebar-badge-warning'
                                }`}
                              >
                                {item.badgeCount}
                              </span>
                            )}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
              </React.Fragment>
            );
          })
        )}
      </nav>
      </div>

      {/* Footer: Optional Storefront Link Only (Logout lives strictly at top-right header) */}
      {canViewStorefront && (
        <div className="gm-sidebar-footer-bar px-2.5 py-2.5 border-t flex-shrink-0 transition-colors">
          <button
            type="button"
            onClick={onCloseToStorefront}
            onMouseEnter={(e) => {
              if (!compact) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setRailTooltip({ label: s.viewStorefront, top: rect.top + rect.height / 2 });
            }}
            onMouseLeave={() => setRailTooltip(null)}
            title={compact ? s.viewStorefront : undefined}
            className={`gm-sidebar-footer-btn w-full flex items-center justify-center ${
              compact ? 'px-2' : 'px-3'
            } py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors`}
          >
            <StoreIcon className="w-4 h-4 flex-shrink-0" />
            {!compact && <span className="ml-2 whitespace-nowrap">{s.viewStorefront}</span>}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar (264px Expanded <-> 64px Icon Rail) */}
      <aside
        data-testid="admin-sidebar-desktop"
        data-collapsed={isCollapsed ? 'true' : 'false'}
        className={`hidden lg:block print:hidden fixed inset-y-0 left-0 z-40 gm-sidebar-aside gm-themed-sidebar border-r gm-surface ${
          isCollapsed ? 'w-[64px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarBody(isCollapsed)}
      </aside>

      {/* Fixed Hover Tooltip for Collapsed Desktop Icon Rail (Never Clipped by Overflow) */}
      {isCollapsed && railTooltip && (
        <div
          role="tooltip"
          style={{ top: railTooltip.top }}
          className="hidden lg:block fixed left-[70px] -translate-y-1/2 z-50 pointer-events-none px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[var(--theme-sidebar-deep)] text-[var(--theme-sidebar-text)] shadow-lg border border-[var(--theme-sidebar-border)]"
        >
          {railTooltip.label}
        </div>
      )}

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="ERP Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="gm-themed-sidebar relative w-[272px] max-w-[85vw] h-full border-r shadow-2xl z-10">
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}
    </>
  );
};
