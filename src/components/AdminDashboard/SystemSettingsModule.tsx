import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import { apiClient } from '../../services/apiClient.ts';
import type {
  ActiveModuleFlagKey,
  ActiveModulesFlags,
  ChartOfAccount,
  CoaMappingConfig,
  ColdStorageMode,
  RbacSixRoleMatrixRow,
  StaffShiftSession,
  SystemBusinessRules,
  SystemSettingsSnapshot,
  WeightToleranceConfig,
} from '../../types/index.ts';
import { DEFAULT_ACTIVE_MODULES_FLAGS, isSuperAdminSession } from '../../utils/rbac.ts';
import { InfoTooltip } from '../InfoTooltip.tsx';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import type { AppLanguage } from '../../i18n/types.ts';

interface SystemSettingsModuleProps {
  activeStaffSession: StaffShiftSession | null;
  systemSettings: SystemSettingsSnapshot | null;
  chartOfAccounts: ChartOfAccount[];
  onSettingsUpdated: (updated: SystemSettingsSnapshot) => void;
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
  onSettingsUpdated,
  onNotify,
}) => {
  const { language, setLanguage, dict, getRoleLabel } = useTranslation();
  const t = dict.settings;
  const isAllowed = isSuperAdminSession(activeStaffSession);

  const [activeSubTab, setActiveSubTab] = useState<SettingsTabId>('modules');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [selectedLang, setSelectedLang] = useState<AppLanguage>(
    systemSettings?.language === 'en' ? 'en' : language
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

  const hydrateFromSnapshot = (snap: SystemSettingsSnapshot) => {
    setActiveModules({ ...DEFAULT_ACTIVE_MODULES_FLAGS, ...snap.activeModules });
    setColdStorageMode(snap.coldStorageMode || 'manual_log');
    setRbacMatrix(Array.isArray(snap.rbacMatrix) ? snap.rbacMatrix : []);
    if (snap.language === 'en' || snap.language === 'id') {
      setSelectedLang(snap.language);
      setLanguage(snap.language);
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
  };

  useEffect(() => {
    if (systemSettings) {
      hydrateFromSnapshot(systemSettings);
    }
  }, [systemSettings]);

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
  }, [isAllowed]);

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
    setSelectedLang(nextLang);
    setLanguage(nextLang);
    try {
      const response = await apiClient.updateSystemSettings({ language: nextLang });
      if (response.settings) {
        onSettingsUpdated(response.settings);
      }
      const msg = nextLang === 'en' ? 'System language switched to English (EN).' : 'Bahasa sistem diubah ke Bahasa Indonesia (ID).';
      setStatusBanner({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || t.saveError;
      setStatusBanner({ type: 'error', text: msg });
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

  const handleSaveAll = async () => {
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const response = await apiClient.updateSystemSettings({
        language: selectedLang,
        activeModules,
        coldStorageMode,
        businessRules,
        rbacMatrix,
        coaMapping,
        weightTolerances,
      });
      if (response.settings) {
        hydrateFromSnapshot(response.settings);
        onSettingsUpdated(response.settings);
      }
      const msg = response.message || t.savedSuccess;
      setStatusBanner({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || t.saveError;
      setStatusBanner({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetLocal = () => {
    if (systemSettings) {
      hydrateFromSnapshot(systemSettings);
      setStatusBanner(null);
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

  const getRoleDisplayLabel = (row: RbacSixRoleMatrixRow): string => {
    return getRoleLabel(row.roleKey) || row.label;
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[#111827] dark:text-[#F9FAFB]">
              {t.title}
            </h1>
            <InfoTooltip text={t.tooltip} />
          </div>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-1">
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Bilingual Language Selector (ID / EN) — Super Admin Only inside System Settings */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#2C3135] bg-[#FAFAFA] dark:bg-[#1C2023]">
            <Globe className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-semibold text-[#4B5563] dark:text-[#9CA3AF] whitespace-nowrap">
              {t.languageLabel}
            </span>
            <InfoTooltip text={t.languageTooltip} />
            <div className="inline-flex rounded-lg border border-[#D1D5DB] dark:border-[#374151] overflow-hidden bg-white dark:bg-[#171A1C]">
              <button
                type="button"
                data-testid="lang-switch-id"
                onClick={() => handleLanguageSwitch('id')}
                className={`px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedLang === 'id'
                    ? 'bg-[#0F4C3A] text-white'
                    : 'text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#2A2F33]'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                data-testid="lang-switch-en"
                onClick={() => handleLanguageSwitch('en')}
                className={`px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedLang === 'en'
                    ? 'bg-[#0F4C3A] text-white'
                    : 'text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F3F4F6] dark:hover:bg-[#2A2F33]'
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D1D5DB] dark:border-[#374151] bg-white dark:bg-[#1F2427] text-xs font-semibold text-[#374151] dark:text-[#E5E7EB] hover:bg-[#F9FAFB] dark:hover:bg-[#2A2F33] transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.resetButton}
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving || isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? dict.common.saving : t.saveButton}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium ${
            statusBanner.type === 'success'
              ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/30 border-[#A7F3D0] dark:border-[#065F46] text-[#065F46] dark:text-[#6EE7B7]'
              : 'bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border-[#FECACA] dark:border-[#991B1B] text-[#991B1B] dark:text-[#FCA5A5]'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] dark:border-[#2C3135] pb-2">
        {tabs.map((tab) => {
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-[#0F4C3A] text-white shadow-sm'
                  : 'bg-white dark:bg-[#171A1C] text-[#374151] dark:text-[#D1D5DB] border border-[#E5E7EB] dark:border-[#2C3135] hover:border-[#0F4C3A]/40'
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

      {/* TAB 2: ROLES & PERMISSIONS */}
      {activeSubTab === 'rbac' && (
        <div className="bg-white dark:bg-[#171A1C] border border-[#E5E7EB] dark:border-[#2C3135] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#111827] dark:text-[#F9FAFB]">
                {t.rbacHeading}
              </h2>
              <InfoTooltip text={t.rbacTooltip} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#2C3135] text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                  <th className="py-3 pr-4">{t.rbacColRole}</th>
                  <th className="py-3 px-3">{t.rbacColScope}</th>
                  {RBAC_COLUMN_KEYS.map((colKey) => (
                    <th key={colKey} className="py-3 px-2 text-center whitespace-nowrap">
                      {t.modules[colKey].short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] dark:divide-[#24282C] text-xs">
                {rbacMatrix.map((row) => {
                  const isExecutiveRole = row.canSelectAllOutlets && row.canViewExecutiveTicker;
                  const roleLabel = getRoleDisplayLabel(row);
                  return (
                    <tr key={row.roleKey} className="hover:bg-[#FAFAFA] dark:hover:bg-[#1C2023]">
                      <td className="py-3.5 pr-4 font-semibold text-[#111827] dark:text-[#F9FAFB] whitespace-nowrap">
                        {roleLabel}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            isExecutiveRole
                              ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#0F4C3A] dark:text-[#6EE7B7]'
                              : 'bg-[#F3F4F6] dark:bg-[#272B2F] text-[#4B5563] dark:text-[#9CA3AF]'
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
                          <td key={colKey} className="py-3.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={lockedOwner}
                              onChange={() => handleToggleRbacCell(row.roleKey, colKey)}
                              className="h-4 w-4 rounded border-[#D1D5DB] text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
        </div>
      )}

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
    </div>
  );
};
