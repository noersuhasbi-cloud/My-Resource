import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Boxes,
  Clock,
  CreditCard,
  HeartHandshake,
  Lock,
  ReceiptText,
  Sliders,
  Truck,
  FileText,
  ArrowUpRight,
  Search,
  X,
} from 'lucide-react';
import type { ActiveModulesFlags, StaffShiftSession } from '../../types/index.ts';
import type { AdminDashboardTab } from './AdminSidebar';
import {
  DEFAULT_ACTIVE_MODULES_FLAGS,
  isModulePermissionTabAllowed,
  isRoleTabAllowed,
  isSuperAdminSession,
  isTabEnabledByFeatureFlags,
  normalizeApprovalRoleCode,
} from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';
import {
  GroceBrandEmblem,
  FluidSilkWavePattern,
} from '../BrandPatterns';

interface OwnerAppLauncherPopoverProps {
  theme: 'light' | 'dark';
  activeTab: AdminDashboardTab;
  activeStaffSession?: StaffShiftSession | null;
  activeModules?: ActiveModulesFlags | null;
  onSelectTab: (tab: AdminDashboardTab) => void;
  onOpenActiveModulesSettings: () => void;
}

interface LauncherTileConfig {
  id: 'warehouse' | 'fefoWaste' | 'purchasing' | 'pos' | 'finance' | 'crm' | 'fleet' | 'settings';
  targetTab: AdminDashboardTab;
  matchTabs: AdminDashboardTab[];
  icon: React.FC<{ className?: string }>;
  squircleGradient: string;
  squircleShadow: string;
  isEnabled: boolean;
}

const MULTI_MODULE_LAUNCHER_ROLES = new Set([
  'PLATFORM_OWNER',
  'CLIENT_OWNER',
  'STORE_MANAGER',
  'WAREHOUSE_HEAD',
  'PURCHASING_HEAD',
  'FINANCE_MANAGER',
  'HEAD_ACCOUNTING',
]);

const NineDotGridIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <circle cx="3" cy="3" r="1.4" />
    <circle cx="8" cy="3" r="1.4" />
    <circle cx="13" cy="3" r="1.4" />
    <circle cx="3" cy="8" r="1.4" />
    <circle cx="8" cy="8" r="1.4" />
    <circle cx="13" cy="8" r="1.4" />
    <circle cx="3" cy="13" r="1.4" />
    <circle cx="8" cy="13" r="1.4" />
    <circle cx="13" cy="13" r="1.4" />
  </svg>
);

export const OwnerAppLauncherPopover: React.FC<OwnerAppLauncherPopoverProps> = ({
  theme,
  activeTab,
  activeStaffSession,
  activeModules,
  onSelectTab,
  onOpenActiveModulesSettings,
}) => {
  const { dict } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isOwner = isSuperAdminSession(activeStaffSession);
  const resolvedRoleCode = activeStaffSession
    ? normalizeApprovalRoleCode(activeStaffSession.roleCode || activeStaffSession.userRole)
    : null;
  const canUseLauncher =
    isOwner || (Boolean(resolvedRoleCode) && MULTI_MODULE_LAUNCHER_ROLES.has(resolvedRoleCode as string));

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const flags: ActiveModulesFlags = useMemo(
    () => ({
      ...DEFAULT_ACTIVE_MODULES_FLAGS,
      ...(activeModules || {}),
    }),
    [activeModules]
  );

  const tiles = useMemo(() => {
    const fefoEnabled = flags.inventoryFefo !== false;
    const wasteEnabled = flags.wasteShrinkage !== false;
    const fefoWasteEnabled = fefoEnabled || wasteEnabled;
    const fefoWasteTarget: AdminDashboardTab = fefoEnabled ? 'fefo' : 'waste';

    const allTiles: LauncherTileConfig[] = [
      {
        id: 'warehouse',
        targetTab: 'inventory',
        matchTabs: ['inventory', 'picker', 'transfers'],
        icon: Boxes,
        squircleGradient: 'from-[#0A4D3C] via-[#0F6E56] to-[#10B981]',
        squircleShadow: 'shadow-emerald-900/25',
        isEnabled: flags.inventoryFefo !== false,
      },
      {
        id: 'fefoWaste',
        targetTab: fefoWasteTarget,
        matchTabs: ['fefo', 'waste', 'qc'],
        icon: Clock,
        squircleGradient: 'from-[#B45309] via-[#D97706] to-[#F59E0B]',
        squircleShadow: 'shadow-amber-900/25',
        isEnabled: fefoWasteEnabled,
      },
      {
        id: 'purchasing',
        targetTab: 'procurement',
        matchTabs: ['procurement', 'quotations'],
        icon: Truck,
        squircleGradient: 'from-[#0369A1] via-[#0284C7] to-[#38BDF8]',
        squircleShadow: 'shadow-sky-900/25',
        isEnabled: flags.purchasing !== false,
      },
      {
        id: 'pos',
        targetTab: 'pos',
        matchTabs: ['pos'],
        icon: CreditCard,
        squircleGradient: 'from-[#047857] via-[#059669] to-[#34D399]',
        squircleShadow: 'shadow-emerald-900/25',
        isEnabled: flags.posKasir !== false,
      },
      {
        id: 'finance',
        targetTab: 'accounting',
        matchTabs: ['accounting', 'reports'],
        icon: ReceiptText,
        squircleGradient: 'from-[#0F766E] via-[#0D9488] to-[#2DD4BF]',
        squircleShadow: 'shadow-teal-900/25',
        isEnabled: flags.akuntansiCoa !== false,
      },
      {
        id: 'crm',
        targetTab: 'crm',
        matchTabs: ['crm'],
        icon: HeartHandshake,
        squircleGradient: 'from-[#4338CA] via-[#4F46E5] to-[#818CF8]',
        squircleShadow: 'shadow-indigo-900/25',
        isEnabled: flags.crm !== false,
      },
      {
        id: 'fleet',
        targetTab: 'logistics',
        matchTabs: ['logistics'],
        icon: FileText,
        squircleGradient: 'from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]',
        squircleShadow: 'shadow-blue-900/25',
        isEnabled: flags.fleetLogistik !== false,
      },
      {
        id: 'settings',
        targetTab: 'system_settings',
        matchTabs: ['system_settings', 'settings', 'rbac', 'approvals', 'audit', 'openapi', 'erd'],
        icon: Sliders,
        squircleGradient: 'from-[#1E293B] via-[#334155] to-[#0F4C3A]',
        squircleShadow: 'shadow-slate-900/30',
        isEnabled: true,
      },
    ];

    const isTabAllowedForSession = (tab: AdminDashboardTab): boolean => {
      if (!activeStaffSession) return false;
      if (!isTabEnabledByFeatureFlags(tab, flags)) return false;
      if (activeStaffSession.modulePermissions) {
        return isModulePermissionTabAllowed(activeStaffSession.modulePermissions, tab, activeStaffSession.roleCode);
      }
      return isRoleTabAllowed(activeStaffSession.userRole, tab);
    };

    return isOwner
      ? allTiles
      : allTiles
          .map((tile) => {
            if (!tile.isEnabled) return null;
            const allowedTarget = tile.matchTabs.find((tab) => isTabAllowedForSession(tab));
            if (!allowedTarget) return null;
            return { ...tile, targetTab: allowedTarget };
          })
          .filter((t): t is LauncherTileConfig => Boolean(t));
  }, [activeStaffSession, flags, isOwner]);

  const filteredTiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tiles;
    return tiles.filter((tile) => {
      const copy = dict.appLauncher.tiles[tile.id];
      return (
        copy.label.toLowerCase().includes(q) ||
        copy.desc.toLowerCase().includes(q) ||
        tile.id.toLowerCase().includes(q)
      );
    });
  }, [dict.appLauncher.tiles, searchQuery, tiles]);

  if (!canUseLauncher || tiles.length === 0) {
    return null;
  }

  const isLight = theme === 'light';
  const ec = dict.enterpriseConfig;

  const handleTileClick = (tile: LauncherTileConfig) => {
    setIsOpen(false);
    if (!tile.isEnabled) {
      if (isOwner) onOpenActiveModulesSettings();
      return;
    }
    onSelectTab(tile.targetTab);
  };

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        data-testid="owner-app-launcher-btn"
        aria-label={dict.appLauncher.buttonLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title={dict.appLauncher.buttonLabel}
        className={`w-[34px] h-[34px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          isOpen
            ? 'bg-[#0B5642] border-[#0B5642] text-white shadow-xs'
            : isLight
            ? 'bg-[#F8FAF9] hover:bg-[#EBF4EF] border-[#CFDAD4] text-[#1A2822] hover:text-[#0B5642]'
            : 'bg-[#12141C] hover:bg-slate-800/80 border-slate-800/80 text-slate-200'
        }`}
      >
        <NineDotGridIcon className="w-4 h-4" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={dict.appLauncher.title}
            data-testid="owner-app-launcher-popover"
            onClick={() => setIsOpen(false)}
            className={`fixed inset-0 z-50 flex flex-col overflow-y-auto backdrop-blur-xl animate-fadeIn ${
              isLight
                ? 'bg-gradient-to-br from-[#E2EAE6]/97 via-[#E8EFEA]/97 to-[#EDF2EF]/97 text-[#1A2822]'
                : 'dark bg-[#060D0B]/92 text-emerald-50'
            }`}
          >
            {/* Subtle Botanical Ambient Silk Pattern */}
            <FluidSilkWavePattern
              variant="workspace"
              className="fixed inset-0 z-0 opacity-[0.09] dark:opacity-[0.08] pointer-events-none"
            />

            {/* Overlay Top Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative z-10 w-full border-b px-4 sm:px-8 h-16 flex items-center justify-between gap-4 shrink-0 ${
                isLight
                  ? 'border-[#CFDAD4] bg-[#EEF3F0]/88'
                  : 'border-emerald-400/15 bg-[#0C1714]/65'
              }`}
            >
              {/* Left: Brand Emblem + Title */}
              <div className="flex items-center gap-2.5 shrink-0">
                <GroceBrandEmblem size="sm" />
                <div className="leading-tight hidden sm:block">
                  <div className="text-sm font-bold tracking-tight">GroceMart ERP</div>
                  <div className={`text-[11px] ${isLight ? 'text-[#4B635B]' : 'text-emerald-100/60'}`}>
                    {dict.appLauncher.title}
                  </div>
                </div>
              </div>

              {/* Center: Quick-Filter Search Box */}
              <div className="relative flex-1 max-w-md mx-auto">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid="app-launcher-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={ec.launcherSearchPlaceholder}
                  className={`w-full pl-10 pr-8 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/35 ${
                    isLight
                      ? 'bg-white border-[#CFE5DA] text-[#0F241D] placeholder:text-slate-400 shadow-2xs'
                      : 'bg-[#0C1714] border-emerald-400/25 text-emerald-50 placeholder:text-emerald-100/45'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={dict.sidebar.searchClear}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Right: Close (Esc) */}
              <button
                type="button"
                data-testid="app-launcher-close-btn"
                onClick={() => setIsOpen(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-[#CFE5DA] text-[#1D3A30]'
                    : 'bg-[#0C1714] hover:bg-emerald-950/70 border-emerald-400/20 text-emerald-100'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{ec.launcherCloseEsc}</span>
              </button>
            </div>

            {/* Centered Odoo-Style Tile Grid */}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-10">
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[880px] mx-auto"
              >
                {filteredTiles.length === 0 ? (
                  <div
                    className={`py-14 text-center rounded-2xl border text-sm font-medium ${
                      isLight
                        ? 'bg-white/80 border-[#DCEBE3] text-[#4B635B]'
                        : 'bg-[#0C1714]/80 border-emerald-400/15 text-emerald-100/60'
                    }`}
                  >
                    {ec.launcherNoResults}
                  </div>
                ) : (
                  <div
                    data-testid="app-launcher-grid"
                    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6"
                  >
                    {filteredTiles.map((tile) => {
                      const Icon = tile.icon;
                      const copy = dict.appLauncher.tiles[tile.id];
                      const isCurrent = tile.isEnabled && tile.matchTabs.includes(activeTab);

                      return (
                        <button
                          key={tile.id}
                          type="button"
                          data-testid={`launcher-tile-${tile.id}`}
                          data-module-enabled={tile.isEnabled ? 'true' : 'false'}
                          onClick={() => handleTileClick(tile)}
                          title={!tile.isEnabled ? dict.appLauncher.inactiveTooltip : copy.desc}
                          className={`group relative flex flex-col items-center text-center px-4 py-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                            !tile.isEnabled
                              ? isLight
                                ? 'bg-[#F8FAF9]/65 border-dashed border-[#C4D2CB] text-slate-400 hover:bg-[#F8FAF9] hover:border-[#9EB4A8]'
                                : 'bg-[#0C1714]/50 border-dashed border-slate-700 text-slate-500 hover:bg-[#0C1714]/80 hover:border-slate-600'
                              : isCurrent
                              ? isLight
                                ? 'bg-[#F8FAF9] border-[#0B5642] ring-2 ring-[#0D624C]/20 shadow-md -translate-y-0.5'
                                : 'bg-[#0F241D] border-emerald-400/70 ring-2 ring-emerald-400/20 shadow-lg -translate-y-0.5'
                              : isLight
                              ? 'bg-[#F8FAF9] border-[#D1DCD6] hover:bg-[#F8FAF9] hover:border-[#0B5642]/50 hover:shadow-md hover:-translate-y-1'
                              : 'bg-[#0C1714]/85 border-emerald-400/15 hover:bg-[#10231D] hover:border-emerald-400/45 hover:shadow-xl hover:-translate-y-1'
                          }`}
                        >
                          {/* Active Indicator Dot */}
                          {isCurrent && (
                            <span
                              aria-hidden="true"
                              className="absolute top-3 right-3 w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                            />
                          )}

                          {/* Locked Indicator Badge (Owner-only OFF feature flag) */}
                          {!tile.isEnabled && (
                            <span
                              aria-label={dict.appLauncher.inactiveBadge}
                              className="absolute top-3 right-3 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                            >
                              <Lock className="w-2.5 h-2.5" />
                            </span>
                          )}

                          {/* 64x64 Gradient Icon Squircle */}
                          <div
                            className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-3.5 transition-transform duration-200 group-hover:scale-105 ${
                              !tile.isEnabled
                                ? isLight
                                  ? 'bg-slate-200/80 text-slate-400'
                                  : 'bg-slate-800/80 text-slate-500'
                                : `bg-gradient-to-br ${tile.squircleGradient} text-white shadow-lg ${tile.squircleShadow}`
                            }`}
                          >
                            <Icon className="w-7 h-7" />
                          </div>

                          {/* Clean Centered 1–2 Word Module Title */}
                          <span
                            className={`text-sm font-bold tracking-tight leading-snug ${
                              !tile.isEnabled
                                ? 'text-slate-500 dark:text-slate-400'
                                : isLight
                                ? 'text-[#0F241D]'
                                : 'text-emerald-50'
                            }`}
                          >
                            {copy.label}
                          </span>

                          {/* Subtle Subtitle on Hover (always softly visible on mobile/touch) */}
                          <span
                            className={`mt-1 text-[11px] leading-snug line-clamp-2 transition-opacity duration-200 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 ${
                              !tile.isEnabled
                                ? 'text-slate-400 dark:text-slate-500 sm:opacity-80'
                                : isLight
                                ? 'text-[#4B635B]'
                                : 'text-emerald-100/70'
                            }`}
                          >
                            {!tile.isEnabled ? dict.appLauncher.inactiveBadge : copy.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Owner-Only Footer Quick-Link */}
                {isOwner && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      data-testid="app-launcher-manage-modules-link"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenActiveModulesSettings();
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        isLight
                          ? 'bg-white/90 hover:bg-white border-[#CFE5DA] text-[#0A4D3C] shadow-xs'
                          : 'bg-[#0C1714]/90 hover:bg-emerald-950/80 border-emerald-400/25 text-emerald-300 shadow-xs'
                      }`}
                    >
                      <span>{dict.appLauncher.manageModulesLink}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
