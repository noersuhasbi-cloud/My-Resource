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
  Search,
  EyeOff,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient.ts';
import type {
  ActiveModuleFlagKey,
  ActiveModulesFlags,
  ChartOfAccount,
  CoaMappingConfig,
  ColdStorageMode,
  DivisionRoleCode,
  RbacFifteenRoleMatrixRow,
  RbacSixRoleMatrixRow,
  StaffShiftSession,
  SystemBusinessRules,
  SystemSettingsSnapshot,
  WeightToleranceConfig,
} from '../../types/index.ts';
import {
  DEFAULT_ACTIVE_MODULES_FLAGS,
  MODULE_PERMISSION_META,
  RBAC_DEPARTMENT_GROUPS,
  buildDefaultRbac15RoleMatrix,
  isOwnerRoleCode,
  isSuperAdminSession,
  mergeRbac15RoleMatrix,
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
  onOpenStoreProfile?: () => void;
  onSettingsUpdated: (updated: SystemSettingsSnapshot, meta?: { languageOnly?: boolean }) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type SettingsTabId = 'modules' | 'rbac' | 'coa' | 'business_rules';
type Rbac15ModuleColumnKey = keyof RbacFifteenRoleMatrixRow['modules'];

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

const RBAC_15_COLUMN_KEYS: Rbac15ModuleColumnKey[] = [
  'inventoryFefo',
  'wasteShrinkage',
  'qualityControl',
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
  onOpenStoreProfile,
  onSettingsUpdated,
  onNotify,
}) => {
  const {
    language,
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
  const [coldStorageMode, setColdStorageMode] = useState<ColdStorageMode>(
    systemSettings?.coldStorageMode || 'manual_log'
  );
  const [rbacMatrix, setRbacMatrix] = useState<RbacSixRoleMatrixRow[]>(
    systemSettings?.rbacMatrix || []
  );
  const [rbac15Matrix, setRbac15Matrix] = useState<RbacFifteenRoleMatrixRow[]>(
    systemSettings?.rbac15RoleMatrix && systemSettings.rbac15RoleMatrix.length > 0
      ? mergeRbac15RoleMatrix(systemSettings.rbac15RoleMatrix)
      : buildDefaultRbac15RoleMatrix()
  );
  const [rbacSearchQuery, setRbacSearchQuery] = useState('');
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
      qrisClearingAccountCode: '1020',
      qrisClearingAccountName: 'Piutang QRIS / Bank',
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
      setColdStorageMode(snap.coldStorageMode || 'manual_log');
      setRbacMatrix(Array.isArray(snap.rbacMatrix) ? snap.rbacMatrix : []);
      setRbac15Matrix(mergeRbac15RoleMatrix(snap.rbac15RoleMatrix));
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

  const handleToggleRbac15Cell = (roleCode: DivisionRoleCode, moduleKey: Rbac15ModuleColumnKey) => {
    if (isOwnerRoleCode(roleCode)) return;
    setRbac15Matrix((prev) =>
      prev.map((row) =>
        row.roleCode === roleCode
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

  const handleToggleRbac15BranchScope = (roleCode: DivisionRoleCode) => {
    if (isOwnerRoleCode(roleCode)) return;
    setRbac15Matrix((prev) =>
      prev.map((row) => {
        if (row.roleCode !== roleCode) return row;
        const nextLocked = !row.branchLocked;
        return {
          ...row,
          branchLocked: nextLocked,
          canSelectAllOutlets: !nextLocked,
          canViewExecutiveTicker: !nextLocked,
        };
      })
    );
  };

  const handleToggleRbac15BlindOpname = (roleCode: DivisionRoleCode) => {
    if (isOwnerRoleCode(roleCode)) return;
    setRbac15Matrix((prev) =>
      prev.map((row) =>
        row.roleCode === roleCode
          ? { ...row, blindOpnameOnly: !row.blindOpnameOnly }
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

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const response = await apiClient.updateSystemSettings({
        language: selectedLang,
        activeModules,
        coldStorageMode,
        businessRules,
        rbacMatrix,
        rbac15RoleMatrix: rbac15Matrix,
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
      <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-8 text-center max-w-xl mx-auto mt-6">
        <div className="w-12 h-12 rounded-xl bg-[#FEE2E2] dark:bg-[#7F1D1D]/30 text-[#DC2626] dark:text-[#FCA5A5] flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#F9FAFB]">{t.restrictedTitle}</h2>
        <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] mt-1">
          {t.restrictedDesc}
        </p>
      </div>
    );
  }

  const tabs: Array<{ id: SettingsTabId; label: string; icon: React.ReactNode }> = [
    { id: 'modules', label: t.tabActiveModules, icon: <Sliders className="w-4 h-4" /> },
    { id: 'rbac', label: t.tabRolesAccess, icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'coa', label: t.tabCoaMapping, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'business_rules', label: t.tabBusinessRules, icon: <Scale className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Header Card + Integrated Primary Tabs (Cleanly Above the Fold) */}
      <div className="bg-white dark:bg-[#0C1714] border border-[#DCEBE3] dark:border-emerald-400/15 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {onOpenStoreProfile && (
              <div
                data-testid="settings-top-switcher"
                className="inline-flex items-center p-0.5 rounded-lg border border-[#DCEBE3] dark:border-emerald-400/20 bg-[#F4F8F6] dark:bg-[#060D0B] text-[11px] font-semibold"
              >
                <span className="px-2.5 py-1 rounded-md bg-[#0F4C3A] text-white shadow-2xs">
                  {dict.enterpriseConfig.tabSystemSettings}
                </span>
                <button
                  type="button"
                  onClick={onOpenStoreProfile}
                  className="px-2.5 py-1 rounded-md text-[#4B635B] dark:text-emerald-100/70 hover:text-[#0F4C3A] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {dict.enterpriseConfig.tabStoreEnterprise}
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-[#111827] dark:text-[#F9FAFB]">
                {t.title}
              </h1>
              <InfoTooltip text={t.tooltip} />
            </div>
            <p className="text-[11.5px] text-[#6B7280] dark:text-[#9CA3AF] leading-snug">
              {t.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Bilingual System Default Language Switcher (ID | EN) */}
            <div className="flex flex-col items-start xl:items-end gap-0.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023]">
                <Globe className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                <span className="text-[11px] font-semibold text-[#4B5563] dark:text-[#9CA3AF] whitespace-nowrap">
                  {t.languageLabel}
                </span>
                <InfoTooltip text={t.languageTooltip} />
                <div
                  role="group"
                  aria-label={t.languageLabel}
                  className="relative inline-grid grid-cols-2 w-[80px] h-[26px] p-0.5 rounded-lg border border-[#D1D5DB] dark:border-[#374151] bg-white dark:bg-[#171A1C] select-none shrink-0"
                >
                  <span
                    aria-hidden="true"
                    data-testid="lang-switch-pill"
                    className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-[#0F4C3A] shadow-2xs transition-transform duration-200 ease-out ${
                      selectedLang === 'en' ? 'translate-x-full' : 'translate-x-0'
                    }`}
                  />
                  <button
                    type="button"
                    data-testid="lang-switch-id"
                    aria-pressed={selectedLang === 'id'}
                    onClick={() => handleLanguageSwitch('id')}
                    className={`relative z-10 flex items-center justify-center text-[11px] font-bold rounded-md transition-colors duration-200 active:scale-95 cursor-pointer ${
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
                    className={`relative z-10 flex items-center justify-center text-[11px] font-bold rounded-md transition-colors duration-200 active:scale-95 cursor-pointer ${
                      selectedLang === 'en'
                        ? 'text-white'
                        : 'text-[#374151] dark:text-[#D1D5DB] hover:text-[#0F4C3A] dark:hover:text-emerald-300'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
              <span
                data-testid="settings-lang-default-hint"
                className="text-[10px] text-[#6B7280] dark:text-[#9CA3AF] leading-tight"
              >
                {t.languageDefaultHint}
              </span>
            </div>

            <button
              type="button"
              onClick={handleResetLocal}
              disabled={isSaving || isLoading}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-[#D1D5DB] dark:border-[#374151] bg-white dark:bg-[#1F2427] text-xs font-semibold text-[#374151] dark:text-[#E5E7EB] hover:bg-[#F9FAFB] dark:hover:bg-[#2A2F33] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{t.resetButton}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving || isLoading}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>{isSaving ? dict.common.saving : t.saveButton}</span>
            </button>
          </div>
        </div>

        {/* 4 Primary Sub-Tabs — Tightly Integrated Above the Fold */}
        <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-[#E5E7EB] dark:border-emerald-400/15">
          {tabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0F4C3A] text-white shadow-xs'
                    : 'bg-[#F8FAF9] dark:bg-[#121D1A] text-[#374151] dark:text-[#D1D5DB] border border-[#E5E7EB] dark:border-emerald-400/15 hover:border-[#0F4C3A]/40'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ACTIVE MODULES */}
      {activeSubTab === 'modules' && (
        <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.activeModulesHeading}
            </h2>
            <InfoTooltip text={t.activeModulesTooltip} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MODULE_KEYS.map((key) => {
              const enabled = activeModules[key] !== false;
              const modText = t.modules[key];
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#111827] dark:text-[#F9FAFB]">
                        {modText.label}
                      </span>
                      <InfoTooltip text={modText.tip} />
                    </div>
                    <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                      {t.statusLabel}{' '}
                      <span
                        className={
                          enabled
                            ? 'font-semibold text-[#0F4C3A] dark:text-[#34D399]'
                            : 'font-semibold text-[#6B7280] dark:text-[#9CA3AF]'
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
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] ${
                      enabled ? 'bg-[#0F4C3A]' : 'bg-[#D1D5DB] dark:bg-[#374151]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Cold Storage Mode selector when IoT Cold-Chain is enabled */}
          {activeModules.iotColdChain && (
            <div className="p-4 rounded-xl border border-[#0F4C3A]/30 bg-[#F0FDF4] dark:bg-[#064E3B]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#0F4C3A] text-white shrink-0">
                  <Thermometer className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
                      {t.coldStorageModeTitle}
                    </h3>
                    <InfoTooltip text={t.coldStorageModeTooltip} />
                  </div>
                  <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
                    {t.coldStorageModeDesc}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setColdStorageMode('manual_log')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    coldStorageMode === 'manual_log'
                      ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]'
                      : 'bg-white dark:bg-[#171A1C] text-[#374151] dark:text-[#D1D5DB] border-[#D1D5DB] dark:border-[#374151]'
                  }`}
                >
                  {t.modeManualLog}
                </button>
                <button
                  type="button"
                  onClick={() => setColdStorageMode('iot_sensor')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    coldStorageMode === 'iot_sensor'
                      ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]'
                      : 'bg-white dark:bg-[#171A1C] text-[#374151] dark:text-[#D1D5DB] border-[#D1D5DB] dark:border-[#374151]'
                  }`}
                >
                  {t.modeIotSensor}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 15-ROLE RBAC PERMISSION MATRIX (SYNCHRONIZED WITH 15 STAFF ACCOUNTS) */}
      {activeSubTab === 'rbac' && (() => {
        const isId = language === 'id';
        const q = rbacSearchQuery.trim().toLowerCase();
        const colLabel = (colKey: Rbac15ModuleColumnKey): string => {
          if (colKey === 'qualityControl') return isId ? 'QC & Halal' : 'QC & Halal';
          return t.modules[colKey].short;
        };

        return (
          <div
            data-testid="rbac-15-role-matrix"
            className="bg-white dark:bg-[#0C1714] border border-[#D8E8E0] dark:border-emerald-400/15 rounded-2xl p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[#0F241D] dark:text-emerald-50">
                    {isId
                      ? 'Matriks Akses RBAC — 15 Peran Perusahaan (Live Sync)'
                      : 'Enterprise RBAC Matrix — All 15 Staff Roles (Live Sync)'}
                  </h2>
                  <InfoTooltip text={t.rbacTooltip} />
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/10 text-[#0A4D3C] dark:text-emerald-300 border border-emerald-500/20">
                    15 {isId ? 'Peran' : 'Roles'} · 5 {isId ? 'Divisi' : 'Departments'}
                  </span>
                </div>
                <p className="text-xs text-[#4B635B] dark:text-emerald-100/60 mt-0.5">
                  {isId
                    ? 'Disinkronkan langsung dengan 15 akun staf di menu Staf & Shift. Klik Simpan Pengaturan untuk menerapkan perubahan.'
                    : 'Synchronized live with all 15 staff accounts in Staff & Shifts. Click Save Settings to apply changes.'}
                </p>
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={rbacSearchQuery}
                  onChange={(e) => setRbacSearchQuery(e.target.value)}
                  placeholder={isId ? 'Cari peran atau divisi...' : 'Filter roles or department...'}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-[#F7FAF8] dark:bg-[#060D0B] text-xs text-[#0F241D] dark:text-emerald-50 focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/30"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#DCEBE3] dark:border-emerald-400/15">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F2F7F5] dark:bg-[#060D0B] border-b border-[#DCEBE3] dark:border-emerald-400/15 text-[10.5px] font-bold uppercase tracking-wider text-[#4B635B] dark:text-emerald-100/65">
                    <th className="py-2.5 pl-3.5 pr-3 whitespace-nowrap">{t.rbacColRole}</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">{t.rbacColScope}</th>
                    {RBAC_15_COLUMN_KEYS.map((colKey) => (
                      <th key={colKey} className="py-2.5 px-1.5 text-center whitespace-nowrap">
                        {colLabel(colKey)}
                      </th>
                    ))}
                    <th className="py-2.5 px-2 text-center whitespace-nowrap" title={isId ? 'Mode Blind Opname (Anti-Fraud)' : 'Blind Opname Mode (Anti-Fraud)'}>
                      {isId ? 'Blind Opname' : 'Blind Opname'}
                    </th>
                    <th className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">
                      {isId ? 'Modul Aktif' : 'Active'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAF2EE] dark:divide-emerald-400/10 text-xs">
                  {RBAC_DEPARTMENT_GROUPS.map((group) => {
                    const groupRows = rbac15Matrix.filter((row) => {
                      if (row.department !== group.id) return false;
                      if (!q) return true;
                      return (
                        row.label.toLowerCase().includes(q) ||
                        row.roleCode.toLowerCase().includes(q) ||
                        group.labelEn.toLowerCase().includes(q) ||
                        group.labelId.toLowerCase().includes(q)
                      );
                    });
                    if (groupRows.length === 0) return null;

                    return (
                      <React.Fragment key={group.id}>
                        <tr className="bg-[#F7FAF8] dark:bg-[#0A1411]">
                          <td
                            colSpan={RBAC_15_COLUMN_KEYS.length + 4}
                            className="py-1.5 px-3.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#0A4D3C] dark:text-emerald-400"
                          >
                            {isId ? group.labelId : group.labelEn} ({groupRows.length})
                          </td>
                        </tr>
                        {groupRows.map((row) => {
                          const lockedOwner = isOwnerRoleCode(row.roleCode);
                          const isMultiBranch = !row.branchLocked;
                          const displayRoleLabel = row.label || getRoleLabel(row.roleCode as any);
                          const liveModCount = row.activeModulesCount ?? Object.values(row.modules).filter(Boolean).length;

                          return (
                            <tr
                              key={row.roleCode}
                              data-testid={`rbac-row-${row.roleCode}`}
                              className="hover:bg-[#F7FAF8]/90 dark:hover:bg-emerald-950/30 transition-colors"
                            >
                              <td className="py-2.5 pl-3.5 pr-3 whitespace-nowrap">
                                <div className="font-semibold text-[#0F241D] dark:text-emerald-50 flex items-center gap-1.5">
                                  <span>{displayRoleLabel}</span>
                                  {lockedOwner && (
                                    <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-[#4B635B] dark:text-emerald-100/50">
                                  {row.roleCode}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={lockedOwner}
                                  onClick={() => handleToggleRbac15BranchScope(row.roleCode)}
                                  title={
                                    lockedOwner
                                      ? (isId ? 'Owner selalu memiliki akses lintas cabang' : 'Owners always have multi-branch access')
                                      : (isId ? 'Klik untuk mengubah cakupan cabang' : 'Click to toggle branch scope')
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold border transition-colors ${
                                    isMultiBranch
                                      ? 'bg-emerald-500/10 border-emerald-500/25 text-[#0A4D3C] dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  } ${lockedOwner ? 'cursor-default opacity-90' : 'cursor-pointer hover:opacity-85'}`}
                                >
                                  <Building2 className="w-3 h-3 shrink-0" />
                                  <span>{isMultiBranch ? dict.common.allBranchesAndTicker : dict.common.lockedSingleBranch}</span>
                                </button>
                              </td>
                              {RBAC_15_COLUMN_KEYS.map((colKey) => {
                                const checked = row.modules[colKey] === true;
                                return (
                                  <td key={colKey} className="py-2.5 px-1.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={lockedOwner}
                                      onChange={() => handleToggleRbac15Cell(row.roleCode, colKey)}
                                      className="h-4 w-4 rounded border-[#C6DCD1] text-[#0A4D3C] focus:ring-[#0A4D3C] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                      aria-label={`${displayRoleLabel} - ${colLabel(colKey)}`}
                                    />
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-2 text-center">
                                <button
                                  type="button"
                                  disabled={lockedOwner}
                                  onClick={() => handleToggleRbac15BlindOpname(row.roleCode)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                                    row.blindOpnameOnly
                                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300'
                                      : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                                  } ${lockedOwner ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:opacity-85'}`}
                                  title={isId ? 'Kunci opname buta & sembunyikan HPP' : 'Enforce blind opname & hide financial cost'}
                                >
                                  <EyeOff className="w-3 h-3 shrink-0" />
                                  <span>{row.blindOpnameOnly ? 'ON' : 'OFF'}</span>
                                </button>
                              </td>
                              <td className="py-2.5 pl-2 pr-3.5 text-right whitespace-nowrap">
                                <span className="font-mono text-[11px] font-bold text-[#0A4D3C] dark:text-emerald-400">
                                  {liveModCount} / {MODULE_PERMISSION_META.length}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 3: ACCOUNT MAPPING (COA) */}
      {activeSubTab === 'coa' && (
        <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.coaHeading}
            </h2>
            <InfoTooltip text={t.coaTooltip} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                className="p-4 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023] space-y-2"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D1D5DB] dark:border-[#374151] bg-white dark:bg-[#171A1C] text-xs font-medium text-[#111827] dark:text-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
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
        <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-6 space-y-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.businessRulesHeading}
            </h2>
            <InfoTooltip text={t.businessRulesTooltip} />
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {t.allowNegativeStockLabel}
                  </span>
                  <InfoTooltip text={t.allowNegativeStockTip} />
                </div>
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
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
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] ${
                  businessRules.allow_negative_stock ? 'bg-[#0F4C3A]' : 'bg-[#D1D5DB] dark:bg-[#374151]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    businessRules.allow_negative_stock ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {t.posBlindCloseLabel}
                  </span>
                  <InfoTooltip text={t.posBlindCloseTip} />
                </div>
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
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
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F4C3A] ${
                  businessRules.pos_blind_close ? 'bg-[#0F4C3A]' : 'bg-[#D1D5DB] dark:bg-[#374151]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    businessRules.pos_blind_close ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Shrinkage Tolerance per Category */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#111827] dark:text-[#F9FAFB]">
                {t.shrinkageToleranceHeading}
              </h3>
              <InfoTooltip text={t.shrinkageToleranceTooltip} />
            </div>
            <div className="overflow-x-auto border border-[#E5E7EB] dark:border-[#2C3135] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] dark:bg-[#1C2023] border-b border-[#E5E7EB] dark:border-[#2C3135] text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                    <th className="py-2.5 px-4">{t.colCategory}</th>
                    <th className="py-2.5 px-4 text-right">{t.colToleranceLimit}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6] dark:divide-[#24282C] text-xs">
                  {weightTolerances.map((item) => (
                    <tr key={item.category}>
                      <td className="py-2.5 px-4 font-semibold text-[#111827] dark:text-[#F9FAFB]">
                        {item.categoryLabel || item.category}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={25}
                            step={0.1}
                            value={item.maxEvaporationTolerancePercent}
                            onChange={(e) => handleToleranceChange(item.category, e.target.value)}
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] dark:border-[#374151] bg-white dark:bg-[#171A1C] text-right font-semibold text-[#111827] dark:text-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]"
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
                  ? 'bg-white/95 dark:bg-[#12141C]/95 border-[#A7F3D0] dark:border-emerald-800/70 text-[#0F4C3A] dark:text-emerald-300'
                  : 'bg-white/95 dark:bg-[#12141C]/95 border-[#FECACA] dark:border-rose-800/70 text-[#991B1B] dark:text-rose-300'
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
