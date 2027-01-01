import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sliders,
  ShieldCheck,
  BookOpen,
  Scale,
  Save,
  RotateCcw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Thermometer,
  Building2,
  Globe,
  X,
  ChevronDown,
  Layers,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient.ts';
import type {
  ActiveModuleFlagKey,
  ActiveModulesFlags,
  BusinessModePreset,
  BusinessModePresetId,
  ChartOfAccount,
  CoaMappingConfig,
  ColdStorageMode,
  InventorySubModuleKey,
  InventorySubModulesFlags,
  RbacSixRoleMatrixRow,
  StaffShiftSession,
  SystemBusinessRules,
  SystemSettingsSnapshot,
  WeightToleranceConfig,
} from '../../types/index.ts';
import {
  BUSINESS_MODE_PRESETS,
  DEFAULT_ACTIVE_MODULES_FLAGS,
  DEFAULT_INVENTORY_SUB_MODULES_FLAGS,
  detectBusinessModePreset,
  isSuperAdminSession,
  mergeInventorySubModules,
} from '../../utils/rbac.ts';
import { InfoTooltip } from '../InfoTooltip.tsx';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { idDictionary } from '../../i18n/id.ts';
import { enDictionary } from '../../i18n/en.ts';
import type { AppLanguage } from '../../i18n/types.ts';

interface SystemSettingsModuleProps {
  activeStaffSession: StaffShiftSession | null;
  systemSettings: SystemSettingsSnapshot | null;
  chartOfAccounts: ChartOfAccount[];
  focusModulesNonce?: number;
  enableB2BAndStorefrontPortal?: boolean;
  onSettingsUpdated: (updated: SystemSettingsSnapshot, meta?: { languageOnly?: boolean }) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type SettingsTabId = 'modules' | 'rbac' | 'coa' | 'business_rules';
type RbacModuleColumnKey = keyof RbacSixRoleMatrixRow['modules'];

const MODULE_KEYS: ActiveModuleFlagKey[] = [
  'inventoryFefo',
  'wasteShrinkage',
  'purchasing',
  'posKasir',
  'akuntansiCoa',
  'crm',
  'fleetLogistik',
  'iotColdChain',
];

const INVENTORY_SUB_MODULE_META: Array<{
  key: InventorySubModuleKey;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
}> = [
  {
    key: 'kanbanOperations',
    labelId: 'Kanban Operations',
    labelEn: 'Kanban Operations',
    descId: 'Papan status hub gudang & visual antrean replenishment.',
    descEn: 'Warehouse hub status board & visual replenishment queue.',
  },
  {
    key: 'fefoRackHeatmap',
    labelId: 'FEFO Rack Heatmap',
    labelEn: 'FEFO Rack Heatmap',
    descId: 'Peta panas rak berdasarkan masa kedaluwarsa (FEFO).',
    descEn: 'Rack expiry heatmap visualization (FEFO).',
  },
  {
    key: 'warehouseRackSetup',
    labelId: 'Warehouse Rack Setup',
    labelEn: 'Warehouse Rack Setup',
    descId: 'Konfigurasi topologi rak/bin per cabang & strategi ambil.',
    descEn: 'Per-branch rack/bin topology & removal strategy setup.',
  },
  {
    key: 'repacking',
    labelId: 'Repacking & Bundling',
    labelEn: 'Repacking & Bundling',
    descId: 'Pecah curah (break-bulk) & perakitan paket/hampers.',
    descEn: 'Break-bulk repacking & bundle/hamper assembly.',
  },
  {
    key: 'cratesDeposits',
    labelId: 'Crates & Returnable Deposits',
    labelEn: 'Crates & Returnable Deposits',
    descId: 'Pelacakan krat/palet pinjam & deposit jaminan kemasan.',
    descEn: 'Returnable crate/pallet tracking & container deposits.',
  },
];

const RBAC_COLUMN_KEYS: RbacModuleColumnKey[] = [
  'inventoryFefo',
  'wasteShrinkage',
  'purchasing',
  'posKasir',
  'akuntansiCoa',
  'crm',
  'fleetLogistik',
];

export const SystemSettingsModule: React.FC<SystemSettingsModuleProps> = ({
  activeStaffSession,
  systemSettings,
  chartOfAccounts,
  focusModulesNonce = 0,
  enableB2BAndStorefrontPortal: propB2bPortal = false,
  onSettingsUpdated,
  onNotify,
}) => {
  const {
    systemDefaultLanguage,
    setSystemDefaultLanguage,
    syncSystemDefaultLanguage,
    dict,
    getRoleLabel,
  } = useTranslation();
  const t = dict.settings;
  const isAllowed = isSuperAdminSession(activeStaffSession);

  const [activeSubTab, setActiveSubTab] = useState<SettingsTabId>('modules');

  useEffect(() => {
    if (focusModulesNonce > 0) {
      setActiveSubTab('modules');
    }
  }, [focusModulesNonce]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [floatingToast, setFloatingToast] = useState<{
    id: number;
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const langRequestSeqRef = useRef<number>(0);

  const triggerFloatingToast = useCallback((type: 'success' | 'error', text: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setFloatingToast({ id: Date.now(), type, text });
    toastTimerRef.current = setTimeout(() => {
      setFloatingToast(null);
      toastTimerRef.current = null;
    }, 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const [selectedLang, setSelectedLang] = useState<AppLanguage>(
    systemSettings?.language === 'en' || systemSettings?.language === 'id'
      ? systemSettings.language
      : systemDefaultLanguage
  );
  const [activeModules, setActiveModules] = useState<ActiveModulesFlags>(
    systemSettings?.activeModules || DEFAULT_ACTIVE_MODULES_FLAGS
  );
  const [inventorySubModules, setInventorySubModules] = useState<InventorySubModulesFlags>(() =>
    mergeInventorySubModules(
      systemSettings?.inventorySubModules ?? systemSettings?.activeModules?.inventorySubModules
    )
  );
  const [isInvSubPanelOpen, setIsInvSubPanelOpen] = useState<boolean>(true);
  const [enableB2bPortal, setEnableB2bPortal] = useState<boolean>(
    Boolean(systemSettings?.enableB2BAndStorefrontPortal ?? propB2bPortal)
  );
  const [coldStorageMode, setColdStorageMode] = useState<ColdStorageMode>(
    systemSettings?.coldStorageMode || 'manual_log'
  );
  const [rbacMatrix, setRbacMatrix] = useState<RbacSixRoleMatrixRow[]>(
    systemSettings?.rbacMatrix || []
  );
  const [allowWarehouseStockOpname, setAllowWarehouseStockOpname] = useState<boolean>(
    Boolean(systemSettings?.allowWarehouseStockOpname)
  );
  const [coaMapping, setCoaMapping] = useState<CoaMappingConfig>(
    systemSettings?.coaMapping || {
      posRevenueAccountCode: '4010',
      posRevenueAccountName: 'Penjualan Ritel POS',
      inventoryAssetAccountCode: '1040',
      inventoryAssetAccountName: 'Persediaan Barang Dagang',
      cogsAccountCode: '5010',
      cogsAccountName: 'Harga Pokok Penjualan (HPP)',
      shrinkageExpenseAccountCode: '6030',
      shrinkageExpenseAccountName: 'Beban Susut & Waste Persediaan',
      cashClearingAccountCode: '1010',
      cashClearingAccountName: 'Kas Toko & Kasir',
      qrisClearingAccountCode: '1030',
      qrisClearingAccountName: 'Piutang Penyelesaian QRIS',
      edcClearingAccountCode: '1020',
      edcClearingAccountName: 'Piutang EDC / Kartu',
      taxPayableAccountCode: '2025',
      taxPayableAccountName: 'PPN Keluaran',
      cashShortAccountCode: '6090',
      cashShortAccountName: 'Beban Selisih Kas Kurang',
      cashOverAccountCode: '4090',
      cashOverAccountName: 'Pendapatan Selisih Kas Lebih',
      updatedAt: new Date().toISOString(),
      updatedBy: 'System',
    }
  );
  const [businessRules, setBusinessRules] = useState<SystemBusinessRules>(
    systemSettings?.businessRules || {
      allow_negative_stock: false,
      pos_blind_close: true,
    }
  );
  const [weightTolerances, setWeightTolerances] = useState<WeightToleranceConfig[]>(
    systemSettings?.weightTolerances || []
  );

  const hydrateFromSnapshot = useCallback(
    (snap: SystemSettingsSnapshot) => {
      setActiveModules({ ...DEFAULT_ACTIVE_MODULES_FLAGS, ...snap.activeModules });
      setInventorySubModules(
        mergeInventorySubModules(
          snap.inventorySubModules ?? snap.activeModules?.inventorySubModules
        )
      );
      if (typeof snap.enableB2BAndStorefrontPortal === 'boolean') {
        setEnableB2bPortal(snap.enableB2BAndStorefrontPortal);
      }
      setColdStorageMode(snap.coldStorageMode || 'manual_log');
      setRbacMatrix(Array.isArray(snap.rbacMatrix) ? snap.rbacMatrix : []);
      setAllowWarehouseStockOpname(Boolean(snap.allowWarehouseStockOpname));
      if (snap.language === 'en' || snap.language === 'id') {
        setSelectedLang(snap.language);
        syncSystemDefaultLanguage(snap.language);
      }
      if (snap.coaMapping && snap.coaMapping.inventoryAssetAccountCode) {
        setCoaMapping(snap.coaMapping);
      }
      if (snap.businessRules) {
        setBusinessRules(snap.businessRules);
      }
      if (Array.isArray(snap.weightTolerances)) {
        setWeightTolerances(snap.weightTolerances);
      }
    },
    [syncSystemDefaultLanguage]
  );

  useEffect(() => {
    if (systemSettings) {
      hydrateFromSnapshot(systemSettings);
    }
  }, [systemSettings, hydrateFromSnapshot]);

  useEffect(() => {
    if (!isAllowed) return;
    let mounted = true;
    const loadFresh = async () => {
      setIsLoading(true);
      try {
        const res = await apiClient.getSystemSettings();
        if (mounted && res?.settings) {
          hydrateFromSnapshot(res.settings);
        }
      } catch (err) {
        console.error('Failed to load system settings:', err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    loadFresh();
    return () => {
      mounted = false;
    };
  }, [isAllowed, hydrateFromSnapshot]);

  const sortedCoaOptions = useMemo(() => {
    const list = [...(chartOfAccounts || [])];
    list.sort((a, b) => a.accountCode.localeCompare(b.accountCode));
    return list;
  }, [chartOfAccounts]);

  const resolveAccountName = (code: string, fallback: string): string => {
    const match = sortedCoaOptions.find((a) => a.accountCode === code);
    return match ? match.accountName : fallback;
  };

  const handleLanguageSwitch = async (nextLang: AppLanguage) => {
    if (nextLang === selectedLang && nextLang === systemDefaultLanguage) return;
    const reqId = ++langRequestSeqRef.current;

    // Instant in-memory switch (<16ms) with zero reload, zero layout shift
    setSelectedLang(nextLang);
    setSystemDefaultLanguage(nextLang);

    const immediateMsg =
      nextLang === 'en'
        ? enDictionary.settings.languageSwitchedToast
        : idDictionary.settings.languageSwitchedToast;
    triggerFloatingToast('success', immediateMsg);

    try {
      const response = await apiClient.updateSystemSettings({ language: nextLang });
      if (reqId !== langRequestSeqRef.current) return;
      if (response.settings) {
        onSettingsUpdated(response.settings, { languageOnly: true });
      }
    } catch (err: any) {
      if (reqId !== langRequestSeqRef.current) return;
      const msg = err?.message || t.saveError;
      triggerFloatingToast('error', msg);
      onNotify?.(msg, 'error');
    }
  };

  const handleToggleModule = (key: ActiveModuleFlagKey) => {
    setActiveModules((prev) => {
      const nextVal = !prev[key];
      if (key === 'iotColdChain' && nextVal) {
        setColdStorageMode('manual_log');
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const handleToggleInventorySubModule = (key: InventorySubModuleKey) => {
    setInventorySubModules((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleRbacCell = (roleKey: RbacSixRoleMatrixRow['roleKey'], moduleKey: RbacModuleColumnKey) => {
    if (roleKey === 'owner_super_admin') return;
    setRbacMatrix((prev) =>
      prev.map((row) =>
        row.roleKey === roleKey
          ? {
              ...row,
              modules: {
                ...row.modules,
                [moduleKey]: !row.modules[moduleKey],
              },
            }
          : row
      )
    );
  };

  const handleCoaSelect = (
    field: 'inventory' | 'cogs' | 'shrinkage' | 'cashShort' | 'cashOver',
    code: string
  ) => {
    setCoaMapping((prev) => {
      if (field === 'inventory') {
        return {
          ...prev,
          inventoryAssetAccountCode: code,
          inventoryAssetAccountName: resolveAccountName(code, prev.inventoryAssetAccountName),
        };
      }
      if (field === 'cogs') {
        return {
          ...prev,
          cogsAccountCode: code,
          cogsAccountName: resolveAccountName(code, prev.cogsAccountName),
        };
      }
      if (field === 'shrinkage') {
        return {
          ...prev,
          shrinkageExpenseAccountCode: code,
          shrinkageExpenseAccountName: resolveAccountName(code, prev.shrinkageExpenseAccountName),
        };
      }
      if (field === 'cashShort') {
        return {
          ...prev,
          cashShortAccountCode: code,
          cashShortAccountName: resolveAccountName(code, prev.cashShortAccountName || 'Selisih Kas Kurang'),
        };
      }
      return {
        ...prev,
        cashOverAccountCode: code,
        cashOverAccountName: resolveAccountName(code, prev.cashOverAccountName || 'Selisih Kas Lebih'),
      };
    });
  };

  const handleToleranceChange = (category: string, rawValue: string) => {
    const parsed = Number(rawValue);
    const safeVal = Number.isFinite(parsed) ? Math.min(25, Math.max(0, parsed)) : 0;
    setWeightTolerances((prev) =>
      prev.map((item) =>
        item.category === category
          ? { ...item, maxEvaporationTolerancePercent: safeVal }
          : item
      )
    );
  };

  const activeBusinessPresetId: BusinessModePresetId | null = useMemo(
    () => detectBusinessModePreset(activeModules, enableB2bPortal),
    [activeModules, enableB2bPortal]
  );

  const handleApplyBusinessModePreset = async (preset: BusinessModePreset) => {
    const nextInvSub: InventorySubModulesFlags = mergeInventorySubModules(
      preset.inventorySubModules ?? DEFAULT_INVENTORY_SUB_MODULES_FLAGS
    );
    const nextModules: ActiveModulesFlags = {
      ...activeModules,
      ...preset.activeModules,
      inventorySubModules: nextInvSub,
    };
    const nextB2b = preset.enableB2BAndStorefrontPortal;
    setActiveModules(nextModules);
    setInventorySubModules(nextInvSub);
    setEnableB2bPortal(nextB2b);
    setIsSaving(true);
    try {
      const response = await apiClient.updateSystemSettings({
        language: selectedLang,
        activeModules: nextModules,
        inventorySubModules: nextInvSub,
        enableB2BAndStorefrontPortal: nextB2b,
        businessModePreset: preset.id,
        coldStorageMode,
        businessRules,
        rbacMatrix,
        allowWarehouseStockOpname,
        coaMapping,
        weightTolerances,
      });
      if (response.settings) {
        hydrateFromSnapshot(response.settings);
        onSettingsUpdated(response.settings);
      }
      const label = t.businessModePresets[preset.id].label;
      const msg = `${label} — ${t.savedSuccess}`;
      triggerFloatingToast('success', msg);
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || t.saveError;
      triggerFloatingToast('error', msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const mergedModulesWithInvSub: ActiveModulesFlags = {
        ...activeModules,
        inventorySubModules,
      };
      const response = await apiClient.updateSystemSettings({
        language: selectedLang,
        activeModules: mergedModulesWithInvSub,
        inventorySubModules,
        enableB2BAndStorefrontPortal: enableB2bPortal,
        businessModePreset: detectBusinessModePreset(mergedModulesWithInvSub, enableB2bPortal) ?? undefined,
        coldStorageMode,
        businessRules,
        rbacMatrix,
        allowWarehouseStockOpname,
        coaMapping,
        weightTolerances,
      });
      if (response.settings) {
        hydrateFromSnapshot(response.settings);
        onSettingsUpdated(response.settings);
      }
      const msg = t.savedSuccess;
      triggerFloatingToast('success', msg);
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || t.saveError;
      triggerFloatingToast('error', msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetLocal = () => {
    if (systemSettings) {
      hydrateFromSnapshot(systemSettings);
      setFloatingToast(null);
    }
  };

  if (!isAllowed) {
    return (
      <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl p-6 text-center max-w-xl mx-auto mt-4">
        <div className="w-11 h-11 rounded-xl bg-[#FEE2E2] dark:bg-[#7F1D1D]/30 text-[#DC2626] dark:text-[#FCA5A5] flex items-center justify-center mx-auto mb-3">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-[#111827] dark:text-[#F9FAFB]">{t.restrictedTitle}</h2>
        <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-1">
          {t.restrictedDesc}
        </p>
      </div>
    );
  }

  const tabs: Array<{ id: SettingsTabId; label: string; icon: React.ReactNode }> = [
    { id: 'modules', label: t.tabActiveModules, icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'rbac', label: t.tabRolesAccess, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'coa', label: t.tabCoaMapping, icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'business_rules', label: t.tabBusinessRules, icon: <Scale className="w-3.5 h-3.5" /> },
  ];

  const getRoleDisplayLabel = (row: RbacSixRoleMatrixRow): string => {
    return getRoleLabel(row.roleKey) || row.label;
  };

  return (
    <div className="space-y-3">
      {/* Compact Single-Row Header Bar */}
      <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-[15px] sm:text-base font-bold text-[#111827] dark:text-[#F9FAFB] truncate">
              {t.title}
            </h1>
            <InfoTooltip text={`${t.tooltip} — ${t.subtitle}`} />
          </div>
          <p
            data-testid="settings-lang-default-hint"
            className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate mt-0.5"
          >
            {t.languageDefaultHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Bilingual System Default Language Switcher (ID | EN) with Smooth Sliding Active Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-[#E6ECE9]/55 dark:bg-[#0F1F1B]">
            <Globe className="w-3.5 h-3.5 gm-icon-accent shrink-0" />
            <span className="text-[11px] font-semibold text-[#4B5563] dark:text-[#9CA3AF] whitespace-nowrap">
              {t.languageLabel}
            </span>
            <InfoTooltip text={t.languageTooltip} />
            <div
              role="group"
              aria-label={t.languageLabel}
              className="relative inline-grid grid-cols-2 w-[76px] h-[24px] p-0.5 rounded-md border border-[#CFDAD4] dark:border-[#1A312A] bg-[#F8FAF9] dark:bg-[#0B1714] select-none shrink-0"
            >
              {/* Smooth Sliding Active Pill Indicator */}
              <span
                aria-hidden="true"
                data-testid="lang-switch-pill"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded gm-switch-on shadow-2xs transition-transform duration-200 ease-out ${
                  selectedLang === 'en' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                data-testid="lang-switch-id"
                aria-pressed={selectedLang === 'id'}
                onClick={() => handleLanguageSwitch('id')}
                className={`relative z-10 flex items-center justify-center text-[10.5px] font-bold rounded transition-colors duration-200 active:scale-95 cursor-pointer ${
                  selectedLang === 'id'
                    ? 'text-white'
                    : 'text-[#374151] dark:text-[#D1D5DB] hover:text-[#0F4C3A] dark:hover:text-emerald-300'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                data-testid="lang-switch-en"
                aria-pressed={selectedLang === 'en'}
                onClick={() => handleLanguageSwitch('en')}
                className={`relative z-10 flex items-center justify-center text-[10.5px] font-bold rounded transition-colors duration-200 active:scale-95 cursor-pointer ${
                  selectedLang === 'en'
                    ? 'text-white'
                    : 'text-[#374151] dark:text-[#D1D5DB] hover:text-[#0F4C3A] dark:hover:text-emerald-300'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetLocal}
            disabled={isSaving || isLoading}
            className="gm-btn-secondary inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0 gm-icon-accent" />
            <span>{t.resetButton}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving || isLoading}
            className="gm-btn-primary inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>{isSaving ? dict.common.saving : t.saveButton}</span>
          </button>
        </div>
      </div>

      {/* Compact Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--theme-border)] pb-2">
        {tabs.map((tab) => {
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'gm-pill-active shadow-2xs'
                  : 'gm-btn-secondary'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACTIVE MODULES */}
      {activeSubTab === 'modules' && (
        <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl p-3.5 sm:p-4 space-y-4">
          {/* Commercial Business Mode & Package Presets */}
          <div className="space-y-2.5" data-testid="business-mode-presets-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB] truncate">
                  {t.businessModeHeading}
                </h2>
                <InfoTooltip text={t.businessModeSubtitle} />
              </div>
              {!activeBusinessPresetId && (
                <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap shrink-0">
                  {t.businessModeCustomBadge}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {BUSINESS_MODE_PRESETS.map((preset) => {
                const isSelected = activeBusinessPresetId === preset.id;
                const copy = t.businessModePresets[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSaving || isLoading}
                    data-testid={`business-mode-preset-${preset.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleApplyBusinessModePreset(preset)}
                    className={`text-left p-3 rounded-xl border transition-all duration-200 cursor-pointer disabled:opacity-60 flex flex-col justify-between gap-2 min-w-0 ${
                      isSelected
                        ? 'gm-selected-card shadow-xs'
                        : 'gm-theme-subcard hover:border-[var(--theme-primary)]/45'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="text-[13px] font-bold text-[#111827] dark:text-[#F9FAFB] truncate">
                          {copy.label}
                        </span>
                        {isSelected && (
                          <span className="gm-pill-active px-1.5 py-0.5 rounded text-[9.5px] font-bold border whitespace-nowrap shrink-0">
                            {t.businessModeActiveBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#4B5563] dark:text-[#9CA3AF]">
                        {copy.desc}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 pt-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                          preset.enableB2BAndStorefrontPortal
                            ? 'gm-theme-pill'
                            : 'bg-[var(--theme-surface)] border-[var(--theme-border)] text-[var(--theme-text-muted)]'
                        }`}
                      >
                        {preset.enableB2BAndStorefrontPortal
                          ? t.businessModeB2bIncluded
                          : t.businessModeB2bOff}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#CFDAD4] dark:border-[#1A312A] pt-3.5 flex items-center gap-1.5">
            <h2 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.activeModulesHeading}
            </h2>
            <InfoTooltip text={t.activeModulesTooltip} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {MODULE_KEYS.map((key) => {
              const enabled = activeModules[key] !== false;
              const modText = t.modules[key];
              const activeInvSubCount = INVENTORY_SUB_MODULE_META.filter(
                (m) => inventorySubModules[m.key]
              ).length;
              const isEn = selectedLang === 'en';
              return (
                <React.Fragment key={key}>
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] bg-[#E6ECE9]/40 dark:bg-[#0F1F1B] hover:border-[#0F4C3A]/35 dark:hover:bg-[#132822] transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F9FAFB] truncate">
                          {modText.label}
                        </span>
                        <InfoTooltip text={modText.tip} />
                      </div>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 truncate">
                        {t.statusLabel}{' '}
                        <span
                          className={
                            enabled
                              ? 'font-semibold gm-theme-link'
                              : 'font-semibold text-[var(--theme-text-muted)]'
                          }
                        >
                          {enabled ? dict.common.active : dict.common.inactive}
                        </span>
                        {key === 'iotColdChain' && !enabled ? ` (${t.defaultOffNote})` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => handleToggleModule(key)}
                      className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--theme-primary)] ${
                        enabled ? 'gm-switch-on' : 'bg-[#CFDAD4] dark:bg-[#1A312A]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {key === 'inventoryFefo' && enabled && (
                    <div
                      data-testid="inventory-submodules-panel"
                      className="md:col-span-2 ml-0 sm:ml-4 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] border-l-4 border-l-[var(--theme-primary)] bg-[var(--theme-card-elevated)] overflow-hidden transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setIsInvSubPanelOpen((prev) => !prev)}
                        aria-expanded={isInvSubPanelOpen}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--theme-accent-soft)]/35 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="p-1.5 rounded-lg gm-icon-badge shrink-0">
                            <Layers className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[12.5px] font-bold text-[#111827] dark:text-[#F9FAFB]">
                                Sub-Fitur Modular Inventory
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border gm-theme-pill whitespace-nowrap">
                                {activeInvSubCount}/5 {isEn ? 'active' : 'aktif'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                              {isEn
                                ? 'Toggle advanced Inventory tabs without affecting backend FEFO, ledger, or GL.'
                                : 'Atur tab lanjutan Inventory tanpa menonaktifkan FEFO, ledger, rak default, atau GL backend.'}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[var(--theme-text-muted)] transition-transform duration-150 ${
                            isInvSubPanelOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isInvSubPanelOpen && (
                        <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-[#CFDAD4]/70 dark:border-[#1A312A]">
                          {/* Core Always-On Banner */}
                          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#E6ECE9]/55 dark:bg-[#0F1F1B] border border-[#CFDAD4]/80 dark:border-[#1A312A]">
                            <div className="text-[11px] text-[#374151] dark:text-[#D1D5DB]">
                              <span className="font-semibold text-[#111827] dark:text-[#F9FAFB]">
                                Core Inventory:
                              </span>{' '}
                              Stock &amp; Lot List, Stocktake &amp; Opname, Stock Adjustment &amp; Import
                            </div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              {isEn ? 'Always On (Core)' : 'Selalu Aktif (Core)'}
                            </span>
                          </div>

                          {/* 5 Independent Sub-Feature Toggles */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {INVENTORY_SUB_MODULE_META.map((sub) => {
                              const subEnabled = Boolean(inventorySubModules[sub.key]);
                              return (
                                <div
                                  key={sub.key}
                                  className="flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-[#F8FAF9] dark:bg-[#0B1714] hover:border-[var(--theme-primary)]/40 transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F9FAFB] leading-tight">
                                      {isEn ? sub.labelEn : sub.labelId}
                                    </div>
                                    <p className="text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 leading-snug">
                                      {isEn ? sub.descEn : sub.descId}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={subEnabled}
                                    aria-label={isEn ? sub.labelEn : sub.labelId}
                                    data-testid={`inv-submodule-toggle-${sub.key}`}
                                    onClick={() => handleToggleInventorySubModule(sub.key)}
                                    className={`relative mt-0.5 inline-flex h-4.5 w-8.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--theme-primary)] ${
                                      subEnabled ? 'gm-switch-on' : 'bg-[#CFDAD4] dark:bg-[#1A312A]'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                        subEnabled ? 'translate-x-4.5' : 'translate-x-0.5'
                                      }`}
                                    />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Cold Storage Mode selector when IoT Cold-Chain is enabled */}
          {activeModules.iotColdChain && (
            <div className="p-3 rounded-xl border gm-selected-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg gm-icon-badge shrink-0">
                  <Thermometer className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[13px] font-bold text-[#111827] dark:text-[#F9FAFB] truncate">
                      {t.coldStorageModeTitle}
                    </h3>
                    <InfoTooltip text={t.coldStorageModeTooltip} />
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 truncate">
                    {t.coldStorageModeDesc}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setColdStorageMode('manual_log')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    coldStorageMode === 'manual_log'
                      ? 'gm-pill-active shadow-2xs'
                      : 'gm-btn-secondary'
                  }`}
                >
                  {t.modeManualLog}
                </button>
                <button
                  type="button"
                  onClick={() => setColdStorageMode('iot_sensor')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    coldStorageMode === 'iot_sensor'
                      ? 'gm-pill-active shadow-2xs'
                      : 'gm-btn-secondary'
                  }`}
                >
                  {t.modeIotSensor}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSIONS */}
      {activeSubTab === 'rbac' && (
        <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl p-3.5 sm:p-4 space-y-3.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
                {t.rbacHeading}
              </h2>
              <InfoTooltip text={t.rbacTooltip} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#CFDAD4] dark:border-[#1A312A] text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                  <th className="py-2 pr-3">{t.rbacColRole}</th>
                  <th className="py-2 px-2.5">{t.rbacColScope}</th>
                  {RBAC_COLUMN_KEYS.map((colKey) => (
                    <th key={colKey} className="py-2 px-1.5 text-center whitespace-nowrap">
                      {t.modules[colKey].short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CFDAD4]/60 dark:divide-[#1A312A] text-xs">
                {rbacMatrix.map((row) => {
                  const isExecutiveRole = row.canSelectAllOutlets && row.canViewExecutiveTicker;
                  const roleLabel = getRoleDisplayLabel(row);
                  return (
                    <tr key={row.roleKey} className="hover:bg-[#E6ECE9]/50 dark:hover:bg-[#132822] transition-colors">
                      <td className="py-2.5 pr-3 font-semibold text-[#111827] dark:text-[#F9FAFB] whitespace-nowrap">
                        {roleLabel}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                            isExecutiveRole
                              ? 'bg-[#ECFDF5] dark:bg-[#132822] text-[#0F4C3A] dark:text-[#6EE7B7] border border-emerald-500/25'
                              : 'bg-[#E6ECE9]/80 dark:bg-[#0F1F1B] text-[#4B5563] dark:text-[#9CA3AF] border border-[#CFDAD4]/60 dark:border-[#1A312A]'
                          }`}
                        >
                          <Building2 className="w-3 h-3" />
                          {isExecutiveRole ? dict.common.allBranchesAndTicker : dict.common.lockedSingleBranch}
                        </span>
                      </td>
                      {RBAC_COLUMN_KEYS.map((colKey) => {
                        const checked = row.modules[colKey] === true;
                        const lockedOwner = row.roleKey === 'owner_super_admin';
                        return (
                          <td key={colKey} className="py-2.5 px-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={lockedOwner}
                              onChange={() => handleToggleRbacCell(row.roleKey, colKey)}
                              className="h-4 w-4 rounded border-[#CFDAD4] dark:border-[#1A312A] text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                              aria-label={`${roleLabel} - ${t.modules[colKey].short}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Dynamic Anti-Fraud Toggle: Warehouse Admin Blind Stock Opname Access */}
          <div
            data-testid="setting-warehouse-opname-card"
            className="pt-3 border-t border-[#CFDAD4] dark:border-[#1A312A] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5 max-w-2xl">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                {t.warehouseOpnameToggleTitle}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[13px] font-bold text-[#111827] dark:text-[#F9FAFB]">
                  {t.warehouseOpnameToggleLabel}
                </h3>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    allowWarehouseStockOpname
                      ? 'bg-[#ECFDF5] text-[#0F4C3A] dark:bg-[#132822] dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-700/60'
                      : 'bg-[#E6ECE9] text-[#4B5563] dark:bg-[#0F1F1B] dark:text-[#9CA3AF] border border-[#CFDAD4] dark:border-[#1A312A]'
                  }`}
                >
                  {allowWarehouseStockOpname ? t.warehouseOpnameToggleOn : t.warehouseOpnameToggleOff}
                </span>
              </div>
              <p className="text-[11.5px] text-[#4B5563] dark:text-[#9CA3AF] leading-snug">
                {t.warehouseOpnameToggleHelper}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              data-testid="toggle-allow-warehouse-opname"
              aria-checked={allowWarehouseStockOpname}
              aria-label={t.warehouseOpnameToggleLabel}
              onClick={async () => {
                const nextVal = !allowWarehouseStockOpname;
                setAllowWarehouseStockOpname(nextVal);
                try {
                  const res = await apiClient.updateSystemSettings({
                    allowWarehouseStockOpname: nextVal,
                  });
                  if (res?.settings) {
                    hydrateFromSnapshot(res.settings);
                    onSettingsUpdated(res.settings);
                  }
                  const msg = nextVal
                    ? `${t.warehouseOpnameToggleLabel}: ${t.warehouseOpnameToggleOn}`
                    : `${t.warehouseOpnameToggleLabel}: ${t.warehouseOpnameToggleOff}`;
                  triggerFloatingToast('success', msg);
                  onNotify?.(msg, 'success');
                } catch (err: any) {
                  setAllowWarehouseStockOpname(!nextVal);
                  const msg = err?.message || t.saveError;
                  triggerFloatingToast('error', msg);
                  onNotify?.(msg, 'error');
                }
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] focus:ring-offset-2 ${
                allowWarehouseStockOpname ? 'bg-[#0F4C3A]' : 'bg-[#CFDAD4] dark:bg-[#1A312A]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                  allowWarehouseStockOpname ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: ACCOUNT MAPPING (COA) */}
      {activeSubTab === 'coa' && (
        <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl p-3.5 sm:p-4 space-y-3.5">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.coaHeading}
            </h2>
            <InfoTooltip text={t.coaTooltip} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                field: 'inventory' as const,
                label: t.coaInventory,
                value: coaMapping.inventoryAssetAccountCode,
                tip: t.coaInventoryTip,
              },
              {
                field: 'cogs' as const,
                label: t.coaCogs,
                value: coaMapping.cogsAccountCode,
                tip: t.coaCogsTip,
              },
              {
                field: 'shrinkage' as const,
                label: t.coaShrinkage,
                value: coaMapping.shrinkageExpenseAccountCode,
                tip: t.coaShrinkageTip,
              },
              {
                field: 'cashShort' as const,
                label: t.coaCashShort,
                value: coaMapping.cashShortAccountCode || '6090',
                tip: t.coaCashShortTip,
              },
              {
                field: 'cashOver' as const,
                label: t.coaCashOver,
                value: coaMapping.cashOverAccountCode || '4090',
                tip: t.coaCashOverTip,
              },
            ].map((row) => (
              <div
                key={row.field}
                className="p-3 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] bg-[#E6ECE9]/40 dark:bg-[#0F1F1B] space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-bold text-[#111827] dark:text-[#F9FAFB]">
                    {row.label}
                  </label>
                  <InfoTooltip text={row.tip} />
                </div>
                <select
                  value={row.value}
                  onChange={(e) => handleCoaSelect(row.field, e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-[#F8FAF9] dark:bg-[#0B1714] text-xs font-medium text-[#111827] dark:text-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                >
                  {sortedCoaOptions.length === 0 && (
                    <option value={row.value}>{row.value}</option>
                  )}
                  {sortedCoaOptions.map((acc) => (
                    <option key={acc.accountCode} value={acc.accountCode}>
                      {acc.accountCode} — {acc.accountName} ({acc.category})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: BUSINESS RULES */}
      {activeSubTab === 'business_rules' && (
        <div className="bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl p-3.5 sm:p-4 space-y-4">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.businessRulesHeading}
            </h2>
            <InfoTooltip text={t.businessRulesTooltip} />
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] bg-[#E6ECE9]/40 dark:bg-[#0F1F1B]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {t.allowNegativeStockLabel}
                  </span>
                  <InfoTooltip text={t.allowNegativeStockTip} />
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                  {t.allowNegativeStockDefault} • {t.currentState}:{' '}
                  <strong className="text-[#111827] dark:text-[#F9FAFB]">
                    {businessRules.allow_negative_stock ? dict.common.active : dict.common.inactive}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={businessRules.allow_negative_stock}
                onClick={() =>
                  setBusinessRules((prev) => ({
                    ...prev,
                    allow_negative_stock: !prev.allow_negative_stock,
                  }))
                }
                className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] ${
                  businessRules.allow_negative_stock ? 'bg-[#0F4C3A]' : 'bg-[#CFDAD4] dark:bg-[#1A312A]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    businessRules.allow_negative_stock ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] bg-[#E6ECE9]/40 dark:bg-[#0F1F1B]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {t.posBlindCloseLabel}
                  </span>
                  <InfoTooltip text={t.posBlindCloseTip} />
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                  {t.posBlindCloseDefault} • {t.currentState}:{' '}
                  <strong className="text-[#111827] dark:text-[#F9FAFB]">
                    {businessRules.pos_blind_close ? dict.common.active : dict.common.inactive}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={businessRules.pos_blind_close}
                onClick={() =>
                  setBusinessRules((prev) => ({
                    ...prev,
                    pos_blind_close: !prev.pos_blind_close,
                  }))
                }
                className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] ${
                  businessRules.pos_blind_close ? 'bg-[#0F4C3A]' : 'bg-[#CFDAD4] dark:bg-[#1A312A]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    businessRules.pos_blind_close ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Shrinkage Tolerance per Category */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[13px] font-bold text-[#111827] dark:text-[#F9FAFB]">
                {t.shrinkageToleranceHeading}
              </h3>
              <InfoTooltip text={t.shrinkageToleranceTooltip} />
            </div>
            <div className="overflow-x-auto border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#E6ECE9]/60 dark:bg-[#0F1F1B] border-b border-[#CFDAD4] dark:border-[#1A312A] text-[10.5px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                    <th className="py-2 px-3.5">{t.colCategory}</th>
                    <th className="py-2 px-3.5 text-right">{t.colToleranceLimit}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CFDAD4]/60 dark:divide-[#1A312A] text-xs">
                  {weightTolerances.map((item) => (
                    <tr key={item.category} className="hover:bg-[#E6ECE9]/40 dark:hover:bg-[#132822] transition-colors">
                      <td className="py-2 px-3.5 font-semibold text-[#111827] dark:text-[#F9FAFB]">
                        {item.categoryLabel || item.category}
                      </td>
                      <td className="py-2 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={25}
                            step={0.1}
                            value={item.maxEvaporationTolerancePercent}
                            onChange={(e) => handleToleranceChange(item.category, e.target.value)}
                            className="w-20 h-7 px-2 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-[#F8FAF9] dark:bg-[#0F1F1B] text-right font-semibold text-[#111827] dark:text-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
                          />
                          <span className="text-[#6B7280] dark:text-[#9CA3AF] font-semibold">%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Floating Auto-Dismissing Feedback Toast (CLS = 0, never shifts 4-tab layout downward) */}
      {floatingToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            data-testid="settings-floating-toast"
            className="fixed top-20 right-5 z-[70] pointer-events-none max-w-sm w-auto"
          >
            <div
              key={floatingToast.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-lg backdrop-blur-md text-xs font-semibold transition-all duration-200 ease-out gm-toast-enter ${
                floatingToast.type === 'success'
                  ? 'bg-[#F8FAF9]/95 dark:bg-[#0B1714]/95 border-[#A7F3D0] dark:border-emerald-800/70 text-[#0F4C3A] dark:text-emerald-300'
                  : 'bg-[#F8FAF9]/95 dark:bg-[#0B1714]/95 border-[#FECACA] dark:border-rose-800/70 text-[#991B1B] dark:text-rose-300'
              }`}
            >
              {floatingToast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
              <span className="leading-snug">{floatingToast.text}</span>
              <button
                type="button"
                onClick={() => setFloatingToast(null)}
                aria-label={dict.common.close}
                className="p-0.5 rounded-md opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
