import React, { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { ActiveModulesFlags, StaffShiftSession } from '../../types/index.ts';
import type { AdminDashboardTab } from './AdminSidebar';
import { DEFAULT_ACTIVE_MODULES_FLAGS, isSuperAdminSession } from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';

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
  iconColorClass: string;
  isEnabled: boolean;
}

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
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Strict RBAC guard: ONLY Owner / Super Admin sees the 9-dot App Launcher
  const isOwner = isSuperAdminSession(activeStaffSession);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!isOwner) {
    return null;
  }

  const isLight = theme === 'light';
  const flags: ActiveModulesFlags = {
    ...DEFAULT_ACTIVE_MODULES_FLAGS,
    ...(activeModules || {}),
  };

  const fefoEnabled = flags.inventoryFefo !== false;
  const wasteEnabled = flags.wasteShrinkage !== false;
  const fefoWasteEnabled = fefoEnabled || wasteEnabled;
  const fefoWasteTarget: AdminDashboardTab = fefoEnabled ? 'fefo' : 'waste';

  const tiles: LauncherTileConfig[] = [
    {
      id: 'warehouse',
      targetTab: 'inventory',
      matchTabs: ['inventory', 'picker', 'transfers'],
      icon: Boxes,
      iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
      isEnabled: flags.inventoryFefo !== false,
    },
    {
      id: 'fefoWaste',
      targetTab: fefoWasteTarget,
      matchTabs: ['fefo', 'waste', 'qc'],
      icon: Clock,
      iconColorClass: 'text-emerald-700 dark:text-emerald-400',
      isEnabled: fefoWasteEnabled,
    },
    {
      id: 'purchasing',
      targetTab: 'procurement',
      matchTabs: ['procurement', 'quotations'],
      icon: Truck,
      iconColorClass: 'text-sky-700 dark:text-sky-400',
      isEnabled: flags.purchasing !== false,
    },
    {
      id: 'pos',
      targetTab: 'pos',
      matchTabs: ['pos'],
      icon: CreditCard,
      iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
      isEnabled: flags.posKasir !== false,
    },
    {
      id: 'finance',
      targetTab: 'accounting',
      matchTabs: ['accounting', 'reports'],
      icon: ReceiptText,
      iconColorClass: 'text-teal-700 dark:text-teal-400',
      isEnabled: flags.akuntansiCoa !== false,
    },
    {
      id: 'crm',
      targetTab: 'crm',
      matchTabs: ['crm'],
      icon: HeartHandshake,
      iconColorClass: 'text-emerald-700 dark:text-emerald-400',
      isEnabled: flags.crm !== false,
    },
    {
      id: 'fleet',
      targetTab: 'logistics',
      matchTabs: ['logistics'],
      icon: FileText,
      iconColorClass: 'text-indigo-700 dark:text-indigo-400',
      isEnabled: flags.fleetLogistik !== false,
    },
    {
      id: 'settings',
      targetTab: 'system_settings',
      matchTabs: ['system_settings', 'settings', 'rbac', 'audit', 'openapi', 'erd'],
      icon: Sliders,
      iconColorClass: 'text-[#0F4C3A] dark:text-emerald-400',
      isEnabled: true,
    },
  ];

  const handleTileClick = (tile: LauncherTileConfig) => {
    setIsOpen(false);
    if (!tile.isEnabled) {
      onOpenActiveModulesSettings();
      return;
    }
    onSelectTab(tile.targetTab);
  };

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        data-testid="owner-app-launcher-btn"
        aria-label={dict.appLauncher.buttonLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title={dict.appLauncher.buttonLabel}
        className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          isOpen
            ? 'bg-[#0F4C3A] border-[#0F4C3A] text-white shadow-xs'
            : isLight
            ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-[#0F4C3A]'
            : 'bg-[#12141C] hover:bg-slate-800/80 border-slate-800/80 text-slate-200'
        }`}
      >
        <NineDotGridIcon className="w-4 h-4" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={dict.appLauncher.title}
          data-testid="owner-app-launcher-popover"
          className={`absolute left-0 top-full mt-2 w-[340px] sm:w-[416px] max-w-[calc(100vw-2rem)] rounded-xl border shadow-xl z-50 overflow-hidden ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-[#12141C] border-slate-800 text-slate-100'
          }`}
        >
          {/* Popover Header */}
          <div
            className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
              isLight ? 'border-slate-100 bg-slate-50/70' : 'border-slate-800/80 bg-[#090A0F]/60'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-tight whitespace-nowrap">
                {dict.appLauncher.title}
              </div>
              <div className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {dict.appLauncher.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenActiveModulesSettings();
              }}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'text-[#0F4C3A] hover:bg-emerald-50'
                  : 'text-emerald-400 hover:bg-emerald-950/60'
              }`}
            >
              <span>{dict.appLauncher.manageModulesLink}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          {/* 8 Existing Modules Grid */}
          <div className="p-3 grid grid-cols-2 gap-2">
            {tiles.map((tile) => {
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
                  title={!tile.isEnabled ? dict.appLauncher.inactiveTooltip : copy.label}
                  className={`group flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                    !tile.isEnabled
                      ? isLight
                        ? 'bg-slate-50/80 border-dashed border-slate-200 text-slate-400 hover:border-slate-300 hover:bg-slate-100/70'
                        : 'bg-[#090A0F]/60 border-dashed border-slate-800 text-slate-500 hover:border-slate-700'
                      : isCurrent
                      ? isLight
                        ? 'bg-emerald-50/80 border-[#0F4C3A]/35 text-[#0F4C3A]'
                        : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                      : isLight
                      ? 'bg-white border-slate-200/80 hover:border-[#0F4C3A]/35 hover:bg-slate-50 text-slate-800'
                      : 'bg-[#090A0F]/40 border-slate-800/80 hover:border-emerald-700/50 hover:bg-slate-900/70 text-slate-200'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      !tile.isEnabled
                        ? isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-400'
                          : 'bg-slate-900 border-slate-800 text-slate-500'
                        : isCurrent
                        ? 'bg-[#0F4C3A] border-[#0F4C3A] text-white'
                        : isLight
                        ? 'bg-slate-50 border-slate-200/80 group-hover:bg-emerald-50/70 group-hover:border-emerald-200'
                        : 'bg-slate-900 border-slate-800 group-hover:bg-emerald-950/60'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        !tile.isEnabled
                          ? 'text-slate-400'
                          : isCurrent
                          ? 'text-white'
                          : tile.iconColorClass
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-semibold leading-tight whitespace-nowrap ${
                          !tile.isEnabled
                            ? 'text-slate-500 dark:text-slate-400'
                            : isCurrent
                            ? 'text-[#0F4C3A] dark:text-emerald-300'
                            : isLight
                            ? 'text-slate-800'
                            : 'text-slate-100'
                        }`}
                      >
                        {copy.label}
                      </span>
                      {!tile.isEnabled && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0"
                          aria-label={dict.appLauncher.inactiveBadge}
                        >
                          <Lock className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] leading-snug mt-0.5 truncate ${
                        !tile.isEnabled
                          ? 'text-slate-400 dark:text-slate-500'
                          : isLight
                          ? 'text-slate-500'
                          : 'text-slate-400'
                      }`}
                    >
                      {!tile.isEnabled ? dict.appLauncher.inactiveBadge : copy.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
