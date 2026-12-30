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
} from 'lucide-react';

export type AdminDashboardTab =
  | 'overview'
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
        iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
        items: [
          {
            id: 'overview',
            label: s.overview,
            tab: 'overview',
            icon: LayoutDashboard,
            iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
            allowed: allow('overview'),
          },
          {
            id: 'operations',
            label: s.operations,
            tab: 'operations',
            icon: Store,
            iconColorClass: 'text-blue-600 dark:text-blue-400',
            badgeCount: emergencyClosedCount,
            badgeTone: 'amber',
            allowed: allow('operations'),
          },
          {
            id: 'approvals',
            label: s.approvals,
            tab: 'approvals',
            icon: ShieldCheck,
            iconColorClass: 'text-amber-600 dark:text-amber-400',
            allowed: allow('approvals'),
          },
        ],
      },
      {
        id: 'warehouse',
        label: s.groupWarehouseStock,
        icon: Boxes,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        items: [
          {
            id: 'inventory',
            label: s.inventory,
            tab: 'inventory',
            icon: Boxes,
            iconColorClass: 'text-indigo-600 dark:text-indigo-400',
            badgeCount: lowStockCount,
            badgeTone: 'amber',
            allowed: allow('inventory'),
          },
          {
            id: 'picker',
            label: s.picker,
            tab: 'picker',
            icon: Scan,
            iconColorClass: 'text-amber-600 dark:text-amber-400',
            allowed: allow('picker'),
          },
          {
            id: 'transfers',
            label: s.transfers,
            tab: 'transfers',
            icon: ArrowRightLeft,
            iconColorClass: 'text-cyan-600 dark:text-cyan-400',
            allowed: allow('transfers'),
          },
          {
            id: 'logistics',
            label: s.logistics,
            tab: 'logistics',
            icon: FileText,
            iconColorClass: 'text-indigo-600 dark:text-indigo-400',
            allowed: allow('logistics'),
          },
        ],
      },
      {
        id: 'fresh',
        label: s.groupFreshWaste,
        icon: Clock,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        items: [
          {
            id: 'fefo',
            label: s.fefo,
            tab: 'fefo',
            icon: Clock,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('fefo'),
          },
          {
            id: 'waste',
            label: s.waste,
            tab: 'waste',
            icon: Trash2,
            iconColorClass: 'text-rose-600 dark:text-rose-400',
            allowed: allow('waste'),
          },
          {
            id: 'qc',
            label: s.qc,
            tab: 'qc',
            icon: CheckSquare,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('qc'),
          },
        ],
      },
      {
        id: 'purchasing',
        label: s.groupPurchasing,
        icon: Truck,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        items: [
          {
            id: 'procurement',
            label: isWarehouseRole ? s.procurementWarehouse : s.procurement,
            tab: 'procurement',
            icon: Truck,
            iconColorClass: 'text-sky-600 dark:text-sky-400',
            badgeCount: partialPoCount,
            badgeTone: 'sky',
            allowed: allow('procurement'),
          },
          {
            id: 'quotations',
            label: s.quotations,
            tab: 'quotations',
            icon: FileSpreadsheet,
            iconColorClass: 'text-amber-600 dark:text-amber-400',
            allowed: allow('quotations'),
          },
        ],
      },
      {
        id: 'pos',
        label: s.groupPosCashier,
        icon: CreditCard,
        iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
        items: [
          {
            id: 'pos',
            label: s.pos,
            tab: 'pos',
            icon: CreditCard,
            iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
            allowed: allow('pos'),
          },
          {
            id: 'crm',
            label: s.crm,
            tab: 'crm',
            icon: HeartHandshake,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('crm'),
          },
        ],
      },
      {
        id: 'finance',
        label: s.groupFinanceReports,
        icon: ReceiptText,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        items: [
          {
            id: 'accounting-pnl',
            label: s.pnl,
            tab: 'accounting',
            accountingSubTab: 'pnl',
            icon: TrendingUp,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('pnl'),
          },
          {
            id: 'accounting-balance_sheet',
            label: s.balanceSheet,
            tab: 'accounting',
            accountingSubTab: 'balance_sheet',
            icon: Scale,
            iconColorClass: 'text-blue-600 dark:text-blue-400',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('balance_sheet'),
          },
          {
            id: 'accounting-trial_balance',
            label: s.trialBalance,
            tab: 'accounting',
            accountingSubTab: 'trial_balance',
            icon: FileSpreadsheet,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('trial_balance'),
          },
          {
            id: 'accounting-cash_flow',
            label: s.cashFlow,
            tab: 'accounting',
            accountingSubTab: 'cash_flow',
            icon: DollarSign,
            iconColorClass: 'text-amber-600 dark:text-amber-400',
            sectionHeader: s.financeSectionStatements,
            allowed: allowAccountingSub('cash_flow'),
          },
          {
            id: 'accounting-gl',
            label: s.gl,
            tab: 'accounting',
            accountingSubTab: 'gl',
            icon: ReceiptText,
            iconColorClass: 'text-purple-600 dark:text-purple-400',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('gl'),
          },
          {
            id: 'accounting-coa',
            label: s.coa,
            tab: 'accounting',
            accountingSubTab: 'coa',
            icon: Building2,
            iconColorClass: 'text-teal-600 dark:text-teal-400',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('coa'),
          },
          {
            id: 'accounting-vendor_bills',
            label: s.vendorBills,
            tab: 'accounting',
            accountingSubTab: 'vendor_bills',
            icon: FileCheck2,
            iconColorClass: 'text-indigo-600 dark:text-indigo-400',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('vendor_bills'),
          },
          {
            id: 'accounting-consignment',
            label: s.consignment,
            tab: 'accounting',
            accountingSubTab: 'consignment',
            icon: PackageCheck,
            iconColorClass: 'text-teal-600 dark:text-teal-400',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('consignment'),
          },
          {
            id: 'accounting-b2b_ar',
            label: s.b2bAr,
            tab: 'accounting',
            accountingSubTab: 'b2b_ar',
            icon: CreditCard,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            sectionHeader: s.financeSectionLedger,
            allowed: allowAccountingSub('b2b_ar'),
          },
          {
            id: 'reports',
            label: s.reports,
            tab: 'reports',
            icon: BarChart3,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allow('reports'),
          },
          {
            id: 'accounting-analytic_budgets',
            label: s.budgets,
            tab: 'accounting',
            accountingSubTab: 'analytic_budgets',
            icon: PieChart,
            iconColorClass: 'text-purple-600 dark:text-purple-400',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allowAccountingSub('analytic_budgets'),
          },
          {
            id: 'accounting-margin_analysis',
            label: s.marginAnalysis,
            tab: 'accounting',
            accountingSubTab: 'margin_analysis',
            icon: BarChart3,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            sectionHeader: s.financeSectionAnalytics,
            allowed: allowAccountingSub('margin_analysis'),
          },
        ],
      },
      {
        id: 'system',
        label: s.groupSystemSettings,
        icon: Sliders,
        iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
        items: [
          {
            id: 'system_settings',
            label: s.systemSettings,
            tab: 'system_settings',
            settingsNavGroup: 'modules_governance',
            searchKeywords: 'modules business mode preset trial demo governance modul mode bisnis percobaan',
            icon: Sliders,
            iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
            allowed: allow('system_settings'),
          },
          {
            id: 'settings-company_branches_tax',
            label: s.settingsCompanyBranchesTax,
            tab: 'settings',
            settingsNavGroup: 'company_branches_tax',
            searchKeywords: 'company store profile branches omzet access tax npwp ppn coretax perusahaan cabang profil toko pajak',
            icon: Building2,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('settings'),
          },
          {
            id: 'settings-inventory_erp_rules',
            label: s.settingsInventoryErpRules,
            tab: 'settings',
            settingsNavGroup: 'inventory_erp_rules',
            searchKeywords: 'inventory valuation costing landed cost warehouse routing bins analytic cost centers erp rules period lock backup restore inventaris valuasi gudang pusat biaya aturan erp kunci periode',
            icon: Scale,
            iconColorClass: 'text-indigo-600 dark:text-indigo-400',
            allowed: allow('settings'),
          },
          {
            id: 'settings-finance_approvals',
            label: s.settingsFinanceApprovals,
            tab: 'settings',
            settingsNavGroup: 'finance_approvals',
            searchKeywords: 'finance coa chart of accounts mapping 3-way matching ap approval matrix quotations policies keuangan bagan akun pemetaan persetujuan penawaran',
            icon: ShieldCheck,
            iconColorClass: 'text-teal-600 dark:text-teal-400',
            allowed: allow('settings'),
          },
          {
            id: 'settings-pos_promo_loyalty',
            label: s.settingsPosPromoLoyalty,
            tab: 'settings',
            settingsNavGroup: 'pos_promo_loyalty',
            searchKeywords: 'pos checkout rules promotions promo voucher loyalty member tiers kasir promosi loyalitas',
            icon: CreditCard,
            iconColorClass: 'text-amber-600 dark:text-amber-400',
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
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('settings'),
          },
          {
            id: 'rbac',
            label: s.rbac,
            tab: 'rbac',
            settingsNavGroup: 'roles_shifts',
            searchKeywords: 'roles shifts rbac users permissions staff access peran shift pengguna hak akses',
            icon: Users,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
            allowed: allow('rbac'),
          },
          {
            id: 'audit',
            label: s.settingsAuditLogKpis,
            tab: 'audit',
            settingsNavGroup: 'audit_log_kpis',
            searchKeywords: 'audit log trail operator kpi security fraud radar log audit keamanan kinerja operator',
            icon: FileCheck2,
            iconColorClass: 'text-blue-600 dark:text-blue-400',
            allowed: allow('audit'),
          },
          {
            id: 'openapi',
            label: s.openapi,
            tab: 'openapi',
            searchKeywords: 'api docs openapi swagger developer',
            icon: FileCode2,
            iconColorClass: 'text-violet-600 dark:text-violet-400',
            sectionHeader: s.platformDeveloperDivider,
            allowed: allow('openapi'),
          },
          {
            id: 'erd',
            label: s.erd,
            tab: 'erd',
            searchKeywords: 'data schema erd database tables skema data',
            icon: Database,
            iconColorClass: 'text-emerald-600 dark:text-emerald-400',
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

  // Quick Search results strictly filtered from already RBAC + Feature-Flag authorized visibleGroups
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{ groupLabel: string; groupId: AccordionGroupId; item: NavMenuItem }> = [];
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
  }, [normalizedQuery, visibleGroups]);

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
        className={`border-b flex-shrink-0 gm-sidebar-header gm-sidebar-header-surface overflow-hidden ${
          compact
            ? 'h-[88px] py-2.5 px-2 flex flex-col items-center justify-center gap-2'
            : 'h-[54px] flex items-center justify-between gap-2 px-3'
        } ${isLight ? 'border-slate-200 bg-white' : 'border-[#1A312A]/80 bg-[#0B1714]'}`}
      >
        <div
          data-brand-monogram={sidebarMonogram}
          className={`flex items-center min-w-0 overflow-hidden ${
            compact ? 'justify-center' : 'flex-1'
          }`}
        >
          {sidebarLogo ? (
            <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#06100D] border border-[#D8E8E0] dark:border-emerald-400/20 flex items-center justify-center p-0.5 flex-shrink-0 overflow-hidden">
              <img src={sidebarLogo} alt={sidebarBrandName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <GroceBrandEmblem size="sm" />
          )}

          {!compact && (
            <div className="ml-2.5 mr-1 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  title={sidebarBrandName}
                  className={`gm-sidebar-title text-[12.5px] font-bold tracking-tight leading-tight min-w-0 flex-1 truncate ${
                    isLight ? 'text-slate-900' : 'text-slate-100'
                  }`}
                >
                  {sidebarBrandName}
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold leading-none bg-[#0F4C3A]/10 text-[#0F4C3A] border border-[#0F4C3A]/20 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-800/50 whitespace-nowrap shrink-0">
                  ERP
                </span>
              </div>
              <p
                title={companyBranding?.partnerName || s.brandSubtitle}
                className={`gm-sidebar-subtitle text-[10.5px] leading-tight mt-0.5 truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}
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
          } ${
            isLight
              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-[#0F4C3A]'
              : 'bg-[#06100D] hover:bg-[#132822]/80 border-[#1A312A]/80 text-slate-300'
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
            className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-[#1A312A]/80 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            aria-label={s.closeMenu}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Menu Search Input (Right below logo) */}
      <div
        className={`gm-sidebar-header-surface flex-shrink-0 border-b ${
          compact ? 'px-2 py-2.5 flex justify-center' : 'px-3 py-2.5'
        } ${isLight ? 'border-slate-100 bg-white' : 'border-[#1A312A]/60 bg-[#0B1714]'}`}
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
            className={`gm-sidebar-search w-10 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-[#0F4C3A]'
                : 'bg-[#06100D] hover:bg-[#132822]/80 border-[#1A312A] text-slate-300'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <div className="relative">
            <Search
              className={`gm-sidebar-muted w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                isLight ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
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
              className={`gm-sidebar-search w-full pl-8 pr-8 py-1.5 rounded-lg border text-xs transition-colors outline-none ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#0F4C3A]'
                  : 'bg-[#06100D] border-[#1A312A] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
              }`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label={s.searchClear}
                className={`gm-sidebar-muted absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded transition-colors cursor-pointer ${
                  isLight
                    ? 'text-slate-400 hover:text-slate-700'
                    : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className={`gm-sidebar-muted absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold pointer-events-none ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-400'
                    : 'bg-[#0B1714] border-slate-700 text-slate-500'
                }`}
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
                      active
                        ? 'bg-gradient-to-r from-[#0A4D3C] to-[#117A5E] dark:from-[#0E7A5C] dark:to-[#10B981] text-white font-semibold shadow-[0_2px_10px_-2px_rgba(10,77,60,0.35)]'
                        : isLight
                        ? 'text-slate-700 hover:bg-[#EAF4EF]'
                        : 'text-slate-200 hover:bg-emerald-950/50'
                    }`}
                  >
                    <ItemIcon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-white' : item.iconColorClass
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold whitespace-nowrap leading-tight">
                        {item.label}
                      </div>
                      <div
                        className={`text-[10px] whitespace-nowrap leading-tight mt-0.5 ${
                          active
                            ? 'text-emerald-100/85'
                            : isLight
                            ? 'text-slate-400'
                            : 'text-slate-500'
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
                <p className={`text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {s.searchEmptyTitle}
                </p>
                <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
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
                <div key={group.id} className="relative flex justify-center">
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
                    className={`gm-sidebar-rail-btn relative w-10 h-10 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                      hasActiveChild
                        ? 'bg-gradient-to-br from-[#0A4D3C] to-[#117A5E] dark:from-[#0E7A5C] dark:to-[#10B981] text-white shadow-[0_2px_10px_-2px_rgba(10,77,60,0.35)]'
                        : isLight
                        ? 'text-slate-600 hover:bg-[#EAF4EF] hover:text-[#0A4D3C]'
                        : 'text-slate-300 hover:bg-emerald-950/60 hover:text-emerald-300'
                    }`}
                  >
                    <GroupIcon
                      className={`w-4 h-4 ${
                        hasActiveChild ? 'text-white' : group.iconColorClass
                      }`}
                    />
                    {totalGroupBadges > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[#090A0F] text-[10px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-white dark:ring-[#12141C]">
                        {totalGroupBadges}
                      </span>
                    )}
                  </button>
                </div>
              );
            }

            return (
              <div
                key={group.id}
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
                  className={`gm-sidebar-group-btn w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    hasActiveChild
                      ? isLight
                        ? 'bg-emerald-50/90 text-[#0F4C3A] font-bold'
                        : 'bg-emerald-950/60 text-emerald-300 font-bold'
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-100/90 hover:text-slate-900'
                      : 'text-slate-300 hover:bg-[#0B1714]/80 hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <GroupIcon
                      className={`w-4 h-4 flex-shrink-0 ${
                        hasActiveChild
                          ? 'text-[#0F4C3A] dark:text-emerald-300'
                          : group.iconColorClass
                      }`}
                    />
                    <span className="whitespace-nowrap text-left">{group.label}</span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {!isExpanded && totalGroupBadges > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold tabular-nums">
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
                    className={`gm-sidebar-panel-divider mt-1 ml-4 pl-2.5 border-l space-y-0.5 py-0.5 ${
                      isLight ? 'border-slate-200' : 'border-[#1A312A]'
                    }`}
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
                                  ? `mt-2 pt-2 border-t gm-sidebar-panel-divider ${
                                      isLight ? 'border-slate-200/80 text-slate-400' : 'border-[#1A312A]/80 text-slate-500'
                                    }`
                                  : isLight
                                  ? 'pt-1 pb-0.5 text-slate-400'
                                  : 'pt-1 pb-0.5 text-slate-500'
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
                              active
                                ? "bg-gradient-to-r from-[#0A4D3C] to-[#117A5E] dark:from-[#0E7A5C] dark:to-[#10B981] text-white font-semibold shadow-[0_2px_10px_-2px_rgba(10,77,60,0.35)] before:content-[''] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-emerald-300"
                                : isLight
                                ? 'text-slate-600 hover:text-[#0F241D] hover:bg-[#EAF4EF]/90 font-medium'
                                : 'text-slate-400 hover:text-emerald-100 hover:bg-emerald-950/50 font-medium'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ItemIcon
                                className={`w-3.5 h-3.5 flex-shrink-0 ${
                                  active ? 'text-white' : item.iconColorClass
                                }`}
                              />
                              <span className="truncate text-left">{item.label}</span>
                            </span>

                            {item.badgeCount !== undefined && item.badgeCount > 0 && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums shrink-0 ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : item.badgeTone === 'sky'
                                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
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
            );
          })
        )}
      </nav>
      </div>

      {/* Footer: Optional Storefront Link Only (Logout lives strictly at top-right header) */}
      {canViewStorefront && (
        <div
          className={`gm-sidebar-footer-bar px-2.5 py-2.5 border-t border-slate-200 dark:border-[#1A312A]/80 flex-shrink-0 transition-colors ${
            isLight ? 'bg-[#E6ECE9]/55' : 'bg-[#06100D]'
          }`}
        >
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
            } py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-[#F8FAF9] hover:bg-[#EBF4EF] border border-[#D1DCD6] text-[#1A2822]'
                : 'bg-[#0B1714] hover:bg-[#0B1714]/90 border border-[#1A312A]/80 text-slate-200'
            }`}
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
        } ${
          isLight
            ? 'gm-chrome-surface border-slate-200 shadow-[4px_0_24px_rgba(15,35,24,0.04)]'
            : 'bg-[#0B1714] border-[#1A312A]/80'
        }`}
      >
        {renderSidebarBody(isCollapsed)}
      </aside>

      {/* Fixed Hover Tooltip for Collapsed Desktop Icon Rail (Never Clipped by Overflow) */}
      {isCollapsed && railTooltip && (
        <div
          role="tooltip"
          style={{ top: railTooltip.top }}
          className="hidden lg:block fixed left-[70px] -translate-y-1/2 z-50 pointer-events-none px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[#0B1714] text-white shadow-lg border border-slate-700"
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
            className="fixed inset-0 bg-[#0B1714]/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside
            className={`gm-themed-sidebar relative w-[272px] max-w-[85vw] h-full border-r shadow-2xl z-10 ${
              isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]'
            }`}
          >
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}
    </>
  );
};
