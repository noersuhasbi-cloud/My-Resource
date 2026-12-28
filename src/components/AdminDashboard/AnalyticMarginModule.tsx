import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type {
  AnalyticDepartment,
  ProductMarginRecord,
  EnterpriseSettingsConfig,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import {
  PieChart,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Edit3,
  RefreshCw,
  Search,
  DollarSign,
  Layers,
  X,
  Save,
  ArrowUpRight,
  HelpCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface AnalyticMarginModuleProps {
  theme: 'light' | 'dark';
  mode: 'analytic_budgets' | 'margin_analysis';
  enterpriseSettings?: EnterpriseSettingsConfig | null;
  onRefreshData?: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const AnalyticMarginModule: React.FC<AnalyticMarginModuleProps> = ({
  theme,
  mode,
  enterpriseSettings,
  onRefreshData,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { t, language } = useI18n();
  const isId = language === 'id';

  const [departments, setDepartments] = useState<AnalyticDepartment[]>([]);
  const [margins, setMargins] = useState<ProductMarginRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Margin filters
  const [marginSearch, setMarginSearch] = useState<string>('');
  const [marginCategory, setMarginCategory] = useState<string>('ALL');
  const [onlyLowMargin, setOnlyLowMargin] = useState<boolean>(false);

  // Edit / Create Department Modal
  const [editingDept, setEditingDept] = useState<AnalyticDepartment | null>(null);
  const [isCreatingDept, setIsCreatingDept] = useState<boolean>(false);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    manager: '',
    annualBudgetIDR: 150000000,
    actualCostIDR: 0,
    expectedRevenueIDR: 0,
    actualRevenueIDR: 0,
  });
  const [isSavingDept, setIsSavingDept] = useState<boolean>(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [deptRes, marginRes] = await Promise.all([
        apiClient.getAnalyticDepartments(),
        apiClient.getMarginAnalysis(),
      ]);
      setDepartments(deptRes);
      setMargins(marginRes);
    } catch (err) {
      console.error('Failed to load analytic & margin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openEditDept = (dept: AnalyticDepartment) => {
    setEditingDept(dept);
    setIsCreatingDept(false);
    setDeptForm({
      code: dept.code,
      name: dept.name,
      manager: dept.manager,
      annualBudgetIDR: dept.annualBudgetIDR,
      actualCostIDR: dept.actualCostIDR,
      expectedRevenueIDR: dept.expectedRevenueIDR ?? 0,
      actualRevenueIDR: dept.actualRevenueIDR ?? 0,
    });
  };

  const openCreateDept = () => {
    setEditingDept(null);
    setIsCreatingDept(true);
    setDeptForm({
      code: 'DEPT-NEW',
      name: '',
      manager: '',
      annualBudgetIDR: 150000000,
      actualCostIDR: 0,
      expectedRevenueIDR: 300000000,
      actualRevenueIDR: 0,
    });
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingDept(true);
    try {
      if (isCreatingDept) {
        const res = await apiClient.createAnalyticDepartment(deptForm);
        onShowToast('Cost Center Added', res.message);
      } else if (editingDept) {
        const res = await apiClient.updateAnalyticDepartment(editingDept.id, {
          name: deptForm.name,
          manager: deptForm.manager,
          annualBudgetIDR: Number(deptForm.annualBudgetIDR) || 0,
          actualCostIDR: Number(deptForm.actualCostIDR) || 0,
          expectedRevenueIDR: Number(deptForm.expectedRevenueIDR) || 0,
          actualRevenueIDR: Number(deptForm.actualRevenueIDR) || 0,
        });
        onShowToast('Budget Updated', res.message);
      }
      setEditingDept(null);
      setIsCreatingDept(false);
      await loadData();
      if (onRefreshData) onRefreshData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Error', msg);
    } finally {
      setIsSavingDept(false);
    }
  };

  // Department KPIs
  const deptKpis = useMemo(() => {
    const totalBudget = departments.reduce((s, d) => s + (d.annualBudgetIDR || 0), 0);
    const totalActualCost = departments.reduce((s, d) => s + (d.actualCostIDR || 0), 0);
    const totalExpectedRev = departments.reduce((s, d) => s + (d.expectedRevenueIDR || 0), 0);
    const totalActualRev = departments.reduce((s, d) => s + (d.actualRevenueIDR || 0), 0);
    const utilization = totalBudget > 0 ? (totalActualCost / totalBudget) * 100 : 0;
    return { totalBudget, totalActualCost, totalExpectedRev, totalActualRev, utilization };
  }, [departments]);

  // Margin KPIs & Filtering
  const warningThreshold = enterpriseSettings?.analyticAccounting?.marginWarningThresholdPercent ?? 25.0;

  const categories = useMemo(() => {
    const set = new Set<string>();
    margins.forEach((m) => set.add(m.category));
    return ['ALL', ...Array.from(set)];
  }, [margins]);

  const filteredMargins = useMemo(() => {
    return margins.filter((m) => {
      if (marginCategory !== 'ALL' && m.category !== marginCategory) return false;
      if (onlyLowMargin && !m.isLowMarginAlert) return false;
      if (marginSearch.trim()) {
        const q = marginSearch.toLowerCase();
        return m.name.toLowerCase().includes(q) || m.sku.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
      }
      return true;
    });
  }, [margins, marginCategory, onlyLowMargin, marginSearch]);

  const marginKpis = useMemo(() => {
    const avgMargin = margins.length > 0
      ? margins.reduce((s, m) => s + m.marginPercent, 0) / margins.length
      : 0;
    const lowAlertCount = margins.filter((m) => m.isLowMarginAlert).length;
    const totalMonthlyGP = margins.reduce((s, m) => s + m.totalGrossProfitMonth, 0);
    const landedSkuCount = margins.filter((m) => m.landedCostAbsorption > 0).length;
    return { avgMargin, lowAlertCount, totalMonthlyGP, landedSkuCount };
  }, [margins]);

  const cardClass = `rounded-xl border transition-all ${
    isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] shadow-2xs' : 'bg-[#0C1714] border-emerald-950/90'
  }`;

  const inputClass = `w-full px-3 py-1.5 text-xs rounded-lg border transition-colors focus:outline-none focus:ring-1 focus:ring-emerald-600 ${
    isLight
      ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]'
      : 'bg-[#091210] border-emerald-950/90 text-slate-100 placeholder:text-slate-500'
  }`;

  if (mode === 'analytic_budgets') {
    return (
      <div className="space-y-3.5 animate-fadeIn">
        {/* Compact KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className={`${cardClass} py-2.5 px-3.5`}>
            <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              <span className="truncate">{isId ? 'Total Anggaran Departemen' : 'Total Departmental Budget'}</span>
              <PieChart className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            </div>
            <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {formatIDR(deptKpis.totalBudget)}
            </div>
            <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
              {departments.length} {isId ? 'Pusat Biaya Aktif' : 'Active Cost Centers'}
            </div>
          </div>

          <div className={`${cardClass} py-2.5 px-3.5`}>
            <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              <span className="truncate">{isId ? 'Biaya Aktual Terkomitmen' : 'Actual Cost Committed'}</span>
              <Layers className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            </div>
            <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {formatIDR(deptKpis.totalActualCost)}
            </div>
            <div className={`text-[10.5px] mt-0.5 font-mono tabular-nums truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
              {deptKpis.utilization.toFixed(1)}% {isId ? 'Utilisasi Anggaran' : 'Budget Utilization'}
            </div>
          </div>

          <div className={`${cardClass} py-2.5 px-3.5`}>
            <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              <span className="truncate">{isId ? 'Sisa Ruang Anggaran' : 'Remaining Budget Headroom'}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 text-emerald-700 dark:text-emerald-400">
              {formatIDR(deptKpis.totalBudget - deptKpis.totalActualCost)}
            </div>
            <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
              {isId ? 'Sisa batas OpEx & CapEx' : 'Remaining OpEx & CapEx cap'}
            </div>
          </div>

          <div className={`${cardClass} py-2.5 px-3.5`}>
            <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              <span className="truncate">{isId ? 'Pendapatan Aktual vs Target' : 'Actual vs Expected Revenue'}</span>
              <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>
            <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {formatIDR(deptKpis.totalActualRev)}
            </div>
            <div className={`text-[10.5px] mt-0.5 font-mono tabular-nums truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
              {isId ? 'Target:' : 'Target:'} {formatIDR(deptKpis.totalExpectedRev)}
            </div>
          </div>
        </div>

        {/* Department Budgets Table */}
        <div className={`${cardClass} overflow-visible`}>
          <div className={`px-3.5 py-2 min-h-[42px] rounded-t-xl border-b flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/60' : 'border-emerald-950/80 bg-[#091210]/70'
          }`}>
            <div className="flex items-center gap-2 min-w-0">
              <h3 className={`text-[13.5px] sm:text-sm font-semibold tracking-[-0.01em] truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                {t('compactModules.analyticBudgets.title')}
              </h3>
              <div className="relative group/tip shrink-0">
                <button
                  type="button"
                  aria-label={t('compactModules.analyticBudgets.infoAria')}
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isLight ? 'text-[#5C7269] hover:text-[#0F4C3A] hover:bg-[#E6ECE9]' : 'text-slate-400 hover:text-emerald-300 hover:bg-[#10211C]'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
                <div className={`pointer-events-none opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                  isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#1A2822]' : 'bg-[#0C1714] border-emerald-900/90 text-slate-200'
                }`}>
                  {t('compactModules.analyticBudgets.infoTooltip')}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={loadData}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border text-xs transition-colors cursor-pointer ${
                  isLight ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]' : 'bg-[#091210] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
                }`}
                title={t('compactModules.analyticBudgets.refreshTooltip')}
                aria-label={t('compactModules.analyticBudgets.refreshTooltip')}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={openCreateDept}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white transition-all shadow-2xs whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('compactModules.analyticBudgets.addBtn')}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-b-xl">
            <table className="gm-compact-table w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                  isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/80 text-[#4F635B]' : 'border-emerald-950/80 bg-[#091210] text-slate-400'
                }`}>
                  <th className="py-2 px-3 whitespace-nowrap">{t('compactModules.analyticBudgets.colCodeCenter')}</th>
                  <th className="py-2 px-3 whitespace-nowrap">{isId ? 'Pemilik Anggaran' : 'Budget Owner'}</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Anggaran Tahunan' : 'Annual Budget'}</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Biaya Aktual' : 'Actual Cost'}</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Varians Biaya' : 'Cost Variance'}</th>
                  <th className="py-2 px-3 whitespace-nowrap">{t('compactModules.analyticBudgets.colUtilization')}</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Pendapatan (Aktual / Target)' : 'Rev (Actual / Expected)'}</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">{t('compactModules.analyticBudgets.colAction')}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
                {departments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={`py-8 text-center text-xs ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                      {isLoading ? (isId ? 'Memuat pusat biaya analitik...' : 'Loading analytic cost centers...') : t('compactModules.analyticBudgets.emptyRecords')}
                    </td>
                  </tr>
                ) : (
                  departments.map((dept) => {
                    const util = dept.utilizationPercent ?? (dept.annualBudgetIDR > 0 ? Number(((dept.actualCostIDR / dept.annualBudgetIDR) * 100).toFixed(1)) : 0);
                    const statusLabel =
                      dept.status === 'OVER_BUDGET'
                        ? (isId ? 'Melebihi' : 'Over Budget')
                        : dept.status === 'WARNING'
                        ? (isId ? 'Mendekati Batas' : 'Near Limit')
                        : (isId ? 'Sesuai Target' : 'On Track');
                    return (
                      <tr key={dept.id} className={`transition-colors ${isLight ? 'hover:bg-[#EFF4F1]/70' : 'hover:bg-[#10211C]/70'}`}>
                        <td className="py-2 px-3">
                          <div className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 whitespace-nowrap">{dept.code}</div>
                          <div className={`font-semibold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>{dept.name}</div>
                        </td>
                        <td className={`py-2 px-3 whitespace-nowrap ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>{dept.manager}</td>
                        <td className={`py-2 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                          {formatIDR(dept.annualBudgetIDR)}
                        </td>
                        <td className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>
                          {formatIDR(dept.actualCostIDR)}
                        </td>
                        <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          dept.varianceIDR < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}>
                          {dept.varianceIDR >= 0 ? `+${formatIDR(dept.varianceIDR)}` : formatIDR(dept.varianceIDR)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="w-32 space-y-1">
                            <div className="flex justify-between text-[10px] font-mono tabular-nums">
                              <span className={dept.status === 'OVER_BUDGET' ? 'text-rose-600 dark:text-rose-400 font-bold' : dept.status === 'WARNING' ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                                {statusLabel}
                              </span>
                              <span className="font-bold">{util}%</span>
                            </div>
                            <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#D1DCD6]' : 'bg-emerald-950/90'}`}>
                              <div
                                className={`h-full rounded-full transition-all ${
                                  util > 100 ? 'bg-rose-500' : util > 80 ? 'bg-amber-500' : 'bg-emerald-600'
                                }`}
                                style={{ width: `${Math.min(100, util)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                          <div className={`font-bold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>{formatIDR(dept.actualRevenueIDR ?? 0)}</div>
                          <div className={isLight ? 'text-[#5C7269]' : 'text-slate-400'}>{isId ? 'Target:' : 'Goal:'} {formatIDR(dept.expectedRevenueIDR ?? 0)}</div>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditDept(dept)}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              isLight
                                ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]'
                                : 'bg-[#091210] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{isId ? 'Ubah Anggaran' : 'Edit Budget'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create / Edit Department Modal */}
        {(editingDept || isCreatingDept) && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => {
              setEditingDept(null);
              setIsCreatingDept(false);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden my-auto ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#1A2822]' : 'bg-[#0C1714] border-emerald-950/90 text-slate-100'
              }`}
            >
              <div className={`px-4 py-3 border-b flex items-center justify-between ${isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/80' : 'border-emerald-950/80 bg-[#091210]'}`}>
                <div>
                  <h3 className="text-sm font-bold">
                    {isCreatingDept
                      ? (isId ? 'Daftarkan Pusat Biaya Analitik' : 'Register Analytic Cost Center')
                      : `${isId ? 'Perbarui Anggaran:' : 'Update Budget:'} ${editingDept?.code}`}
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    {isId ? 'Tersinkronisasi langsung dengan Pengaturan Analitik & Anggaran Enterprise' : 'Synchronizes immediately with Enterprise Analytics & Budget Settings'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDept(null);
                    setIsCreatingDept(false);
                  }}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isLight ? 'hover:bg-[#E6ECE9]' : 'hover:bg-[#10211C]'}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDept} className="p-4 space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Kode Pusat Biaya *' : 'Cost Center Code *'}</label>
                    <input
                      type="text"
                      required
                      disabled={!isCreatingDept}
                      value={deptForm.code}
                      onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                      className={`font-mono font-bold ${inputClass} ${!isCreatingDept ? 'opacity-60' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Manajer / Pemilik *' : 'Manager / Owner *'}</label>
                    <input
                      type="text"
                      required
                      value={deptForm.manager}
                      onChange={(e) => setDeptForm({ ...deptForm, manager: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">{isId ? 'Nama Departemen / Proyek *' : 'Department / Project Name *'}</label>
                  <input
                    type="text"
                    required
                    value={deptForm.name}
                    onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Anggaran Biaya Tahunan (IDR)' : 'Annual Cost Budget (IDR)'}</label>
                    <input
                      type="number"
                      min={0}
                      value={deptForm.annualBudgetIDR}
                      onChange={(e) => setDeptForm({ ...deptForm, annualBudgetIDR: Number(e.target.value) })}
                      className={`font-mono font-bold ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Biaya Aktual Terkomitmen (IDR)' : 'Actual Cost Committed (IDR)'}</label>
                    <input
                      type="number"
                      min={0}
                      value={deptForm.actualCostIDR}
                      onChange={(e) => setDeptForm({ ...deptForm, actualCostIDR: Number(e.target.value) })}
                      className={`font-mono font-bold ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Target Pendapatan (IDR)' : 'Expected Revenue Target (IDR)'}</label>
                    <input
                      type="number"
                      min={0}
                      value={deptForm.expectedRevenueIDR}
                      onChange={(e) => setDeptForm({ ...deptForm, expectedRevenueIDR: Number(e.target.value) })}
                      className={`font-mono font-bold ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{isId ? 'Pendapatan Aktual Diakui (IDR)' : 'Actual Revenue Recognized (IDR)'}</label>
                    <input
                      type="number"
                      min={0}
                      value={deptForm.actualRevenueIDR}
                      onChange={(e) => setDeptForm({ ...deptForm, actualRevenueIDR: Number(e.target.value) })}
                      className={`font-mono font-bold ${inputClass}`}
                    />
                  </div>
                </div>

                <div className={`flex justify-end gap-2 pt-3 border-t ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDept(null);
                      setIsCreatingDept(false);
                    }}
                    className={`h-8 px-3.5 rounded-lg font-semibold border cursor-pointer ${
                      isLight ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]' : 'border-emerald-950/90 bg-[#091210] text-slate-300 hover:bg-[#10211C]'
                    }`}
                  >
                    {isId ? 'Batal' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingDept}
                    className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-lg font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingDept ? (isId ? 'Menyimpan...' : 'Saving...') : (isId ? 'Simpan Anggaran' : 'Save Budget')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  // MODE 2: REAL-TIME PRODUCT MARGIN ANALYSIS
  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* Compact Margin KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className={`${cardClass} py-2.5 px-3.5`}>
          <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            <span className="truncate">{isId ? 'Rata-rata Margin Kotor Katalog' : 'Catalog Avg Gross Margin'}</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 text-emerald-700 dark:text-emerald-400">
            {marginKpis.avgMargin.toFixed(1)}%
          </div>
          <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {isId ? `Ambang peringatan: <${warningThreshold}%` : `Warning threshold: <${warningThreshold}%`}
          </div>
        </div>

        <div className={`${cardClass} py-2.5 px-3.5`}>
          <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            <span className="truncate">{isId ? 'SKU Peringatan Margin Rendah' : 'Low-Margin Alert SKUs'}</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${marginKpis.lowAlertCount > 0 ? 'text-amber-600 dark:text-amber-400' : isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {marginKpis.lowAlertCount}
          </div>
          <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {isId ? 'Perlu penyesuaian harga atau negosiasi pemasok' : 'Requires repricing or supplier renegotiation'}
          </div>
        </div>

        <div className={`${cardClass} py-2.5 px-3.5`}>
          <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            <span className="truncate">{isId ? 'Est. Laba Kotor Bulanan' : 'Est. Monthly Gross Profit'}</span>
            <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {formatIDR(marginKpis.totalMonthlyGP)}
          </div>
          <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {isId ? 'Termasuk serapan biaya landed cost' : 'Inclusive of landed cost absorption'}
          </div>
        </div>

        <div className={`${cardClass} py-2.5 px-3.5`}>
          <div className={`flex items-center justify-between text-[11px] font-medium ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            <span className="truncate">{isId ? 'SKU Terkoreksi Landed Cost' : 'Landed-Cost Adjusted SKUs'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-1 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {marginKpis.landedSkuCount} SKUs
          </div>
          <div className={`text-[10.5px] mt-0.5 truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {isId ? 'Ongkir & kuli bongkar masuk ke HPP' : 'Freight & kuli bongkar factored into COGS'}
          </div>
        </div>
      </div>

      {/* Margin Analysis Data Grid */}
      <div className={`${cardClass} overflow-visible`}>
        <div className={`px-3.5 py-2 min-h-[42px] rounded-t-xl border-b flex flex-wrap items-center justify-between gap-2 ${
          isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/60' : 'border-emerald-950/80 bg-[#091210]/70'
        }`}>
          <div className="flex items-center gap-2 min-w-0">
            <h3 className={`text-[13.5px] sm:text-sm font-semibold tracking-[-0.01em] truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {t('compactModules.marginAnalysis.title')}
            </h3>
            <div className="relative group/tip shrink-0">
              <button
                type="button"
                aria-label={t('compactModules.marginAnalysis.infoAria')}
                className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isLight ? 'text-[#5C7269] hover:text-[#0F4C3A] hover:bg-[#E6ECE9]' : 'text-slate-400 hover:text-emerald-300 hover:bg-[#10211C]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
              <div className={`pointer-events-none opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#1A2822]' : 'bg-[#0C1714] border-emerald-900/90 text-slate-200'
              }`}>
                {t('compactModules.marginAnalysis.infoTooltip')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`} />
              <input
                type="text"
                value={marginSearch}
                onChange={(e) => setMarginSearch(e.target.value)}
                placeholder={t('compactModules.marginAnalysis.searchPlaceholder')}
                className={`h-8 pl-8 pr-2.5 text-xs rounded-lg border w-44 focus:outline-none focus:ring-1 focus:ring-emerald-600 ${
                  isLight ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]' : 'bg-[#091210] border-emerald-950/90 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={marginCategory}
              onChange={(e) => setMarginCategory(e.target.value)}
              className={`h-8 px-2.5 text-xs rounded-lg border font-medium cursor-pointer ${
                isLight ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822]' : 'bg-[#091210] border-emerald-950/90 text-slate-100'
              }`}
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c === 'ALL' ? t('compactModules.marginAnalysis.allCategories') : c.replace(/_/g, ' ')}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyLowMargin(!onlyLowMargin)}
              className={`h-8 px-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                onlyLowMargin
                  ? 'bg-amber-600 text-white border-amber-600'
                  : isLight
                  ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]'
                  : 'bg-[#091210] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
              }`}
            >
              {t('compactModules.marginAnalysis.lowMarginToggle')} ({marginKpis.lowAlertCount})
            </button>

            <button
              type="button"
              onClick={loadData}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                isLight ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]' : 'bg-[#091210] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
              }`}
              title={t('compactModules.marginAnalysis.refreshTooltip')}
              aria-label={t('compactModules.marginAnalysis.refreshTooltip')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-b-xl">
          <table className="gm-compact-table w-full min-w-[880px] text-left text-xs">
            <thead>
              <tr className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/80 text-[#4F635B]' : 'border-emerald-950/80 bg-[#091210] text-slate-400'
              }`}>
                <th className="py-2 px-3 whitespace-nowrap">{t('compactModules.marginAnalysis.colSkuProduct')}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Harga Dasar' : 'Base Cost'}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Tambahan Landed' : 'Landed Add-On'}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'HPP Unit Aktual' : 'True Unit COGS'}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{t('compactModules.marginAnalysis.colSellPrice')}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Laba Kotor / Unit' : 'Gross Profit / Unit'}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{t('compactModules.marginAnalysis.colUnitMargin')}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{isId ? 'Est. Laba Bulanan' : 'Est. Monthly Profit'}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
              {filteredMargins.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`py-8 text-center text-xs ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    {isLoading ? (isId ? 'Menghitung margin produk...' : 'Computing product margins...') : t('compactModules.marginAnalysis.emptyRecords')}
                  </td>
                </tr>
              ) : (
                filteredMargins.map((m) => (
                  <tr key={m.sku} className={`transition-colors ${isLight ? 'hover:bg-[#EFF4F1]/70' : 'hover:bg-[#10211C]/70'}`}>
                    <td className="py-2 px-3">
                      <div className={`font-semibold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>{m.name}</div>
                      <div className={`flex items-center gap-1.5 text-[10px] font-mono ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        <span>{m.sku}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans capitalize">{m.category.replace(/_/g, ' ')}</span>
                      </div>
                    </td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>{formatIDR(m.baseCost)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.landedCostAbsorption > 0 ? (
                        <span className="text-blue-600 dark:text-blue-400 font-semibold">
                          +{formatIDR(m.landedCostAbsorption)}
                        </span>
                      ) : (
                        <span className={isLight ? 'text-[#5C7269]' : 'text-slate-500'}>-</span>
                      )}
                    </td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {formatIDR(m.totalUnitCost)}
                    </td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {formatIDR(m.sellingPrice)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap">
                      {formatIDR(m.grossProfit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className={`font-bold ${
                        m.isLowMarginAlert ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}>
                        {m.marginPercent}%
                      </span>
                      {m.isLowMarginAlert && (
                        <div className="text-[10px] font-sans text-amber-600 dark:text-amber-400">
                          {isId ? `< ${warningThreshold}%` : `Below ${warningThreshold}%`}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className={`font-bold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>{formatIDR(m.totalGrossProfitMonth)}</div>
                      <div className={`text-[10px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>{m.unitsSoldMonth} {isId ? 'unit/bln' : 'units/mo'}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
