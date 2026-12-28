import React, { useEffect, useMemo, useState } from 'react';
import type {
  AuditTrailModuleType,
  AuditTrailOverviewResponse,
  FraudRadarResponse,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { useI18n } from '../../i18n/I18nContext';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  RefreshCw,
  Search,
  ShoppingCart,
  Warehouse,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  Flame,
  HelpCircle,
} from 'lucide-react';

interface AuditTrailKpiTabProps {
  theme: 'light' | 'dark';
  onShowToast: (title: string, message: string) => void;
}

const MODULE_OPTIONS: Array<{ value: 'ALL' | AuditTrailModuleType; label: string }> = [
  { value: 'ALL', label: 'All Modules' },
  { value: 'FINANCE', label: 'Finance & GL' },
  { value: 'INVENTORY', label: 'Inventory & Stocktake' },
  { value: 'POS', label: 'POS & Markdowns' },
  { value: 'PROCUREMENT', label: 'Procurement (PO/GR)' },
  { value: 'QUALITY', label: 'Quality & Batch Recall' },
  { value: 'SECURITY', label: 'Settings & RBAC' },
];

export const AuditTrailKpiTab: React.FC<AuditTrailKpiTabProps> = ({ theme, onShowToast }) => {
  const isLight = theme === 'light';
  const { t } = useI18n();
  const [activeSubView, setActiveSubView] = useState<'AUDIT' | 'FRAUD_RADAR'>('AUDIT');
  const [overview, setOverview] = useState<AuditTrailOverviewResponse | null>(null);
  const [fraudRadar, setFraudRadar] = useState<FraudRadarResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingRadar, setIsLoadingRadar] = useState<boolean>(false);
  const [resolvingAlertId, setResolvingAlertId] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<'ALL' | AuditTrailModuleType>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadAuditOverview = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await apiClient.getSettingsAuditTrail();
      setOverview(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Audit Trail Unavailable', msg);
    } finally {
      setIsLoading(false);
    }
  }, [onShowToast]);

  const loadFraudRadar = React.useCallback(async () => {
    setIsLoadingRadar(true);
    try {
      const data = await apiClient.getFraudRadar();
      setFraudRadar(data);
    } catch {
      // Keep non-blocking if role cannot load radar
    } finally {
      setIsLoadingRadar(false);
    }
  }, []);

  useEffect(() => {
    loadAuditOverview();
    loadFraudRadar();
  }, [loadAuditOverview, loadFraudRadar]);

  const handleResolveFraudAlert = async (alertId: string) => {
    setResolvingAlertId(alertId);
    try {
      const res = await apiClient.resolveFraudRadarAlert(
        alertId,
        'Investigated & verified by Loss Prevention Supervisor'
      );
      if (res.overview) {
        setFraudRadar(res.overview);
      } else {
        await loadFraudRadar();
      }
      await loadAuditOverview();
      onShowToast('Fraud Alert Resolved', res.message || `Alert ${alertId} marked as investigated.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Resolution Failed', msg);
    } finally {
      setResolvingAlertId(null);
    }
  };

  const filteredLogs = useMemo(() => {
    const logs = overview?.logs || [];
    return logs.filter((entry) => {
      if (moduleFilter !== 'ALL' && entry.module !== moduleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          entry.actorName.toLowerCase().includes(q) ||
          entry.actorRole.toLowerCase().includes(q) ||
          entry.referenceId.toLowerCase().includes(q) ||
          entry.action.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [overview, moduleFilter, searchQuery]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      onShowToast('No Rows to Export', 'Adjust filters so at least one audit entry is visible.');
      return;
    }

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (str.includes('"') || str.includes(',') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Audit ID',
      'Timestamp (ISO)',
      'Actor Name',
      'Actor Role',
      'Branch Scope',
      'Module',
      'Action',
      'Reference ID',
      'Summary',
    ];
    const lines = [
      headers.map(escapeCsv).join(','),
      ...filteredLogs.map((row) =>
        [
          row.id,
          row.timestamp,
          row.actorName,
          row.actorRole,
          row.branchScope,
          row.module,
          row.action,
          row.referenceId,
          row.summary,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grocematrix-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onShowToast('Audit Log Exported', `Downloaded ${filteredLogs.length} immutable audit log record(s) to CSV.`);
  };

  const getModuleBadgeClass = (mod: AuditTrailModuleType) => {
    switch (mod) {
      case 'FINANCE':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'INVENTORY':
        return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
      case 'POS':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      case 'PROCUREMENT':
        return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30';
      case 'QUALITY':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      case 'SECURITY':
      default:
        return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
    }
  };

  const kpis = overview?.operatorKpis;

  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* SUB-VIEW TOGGLE: AUDIT TRAIL VS FRAUD & LOSS PREVENTION RADAR */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`inline-flex items-center gap-1 p-0.5 rounded-lg border ${
            isLight ? 'bg-[#EFF4F1] border-[#CFDAD4]' : 'bg-[#091210] border-emerald-950/90'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveSubView('AUDIT')}
            className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeSubView === 'AUDIT'
                ? 'bg-[#0F4C3A] text-white'
                : isLight
                ? 'text-[#4F635B] hover:text-[#1A2822]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.auditLog.tabAuditTrail')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubView('FRAUD_RADAR');
              loadFraudRadar();
            }}
            className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeSubView === 'FRAUD_RADAR'
                ? 'bg-rose-600 text-white'
                : isLight
                ? 'text-[#4F635B] hover:text-[#1A2822]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.auditLog.tabFraudRadar')}</span>
            {fraudRadar && fraudRadar.activeCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-400 text-slate-950 font-black">
                {fraudRadar.activeCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div key={activeSubView} className="gm-tab-enter">
      {activeSubView === 'FRAUD_RADAR' ? (
        <div className="space-y-3.5">
          {/* COMPACT 4-COL RADAR KPI STRIP (~58px) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div
              className={`py-2.5 px-3.5 rounded-xl border ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
              }`}
            >
              <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                {t('compactModules.auditLog.fraudKpiTotalFlags')}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-rose-600 dark:text-rose-400">
                {fraudRadar?.activeCount ?? 0}
              </div>
            </div>
            <div
              className={`py-2.5 px-3.5 rounded-xl border ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
              }`}
            >
              <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                Critical Loss SKUs
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-red-600 dark:text-red-400">
                {fraudRadar?.criticalCount ?? 0}
              </div>
            </div>
            <div
              className={`py-2.5 px-3.5 rounded-xl border ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
              }`}
            >
              <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                {t('compactModules.auditLog.fraudKpiHighSeverity')}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-amber-600 dark:text-amber-400">
                {fraudRadar?.highRiskCount ?? 0}
              </div>
            </div>
            <div
              className={`py-2.5 px-3.5 rounded-xl border ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
              }`}
            >
              <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                Resolved Cases
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400">
                {fraudRadar?.resolvedCount ?? 0}
              </div>
            </div>
          </div>

          {/* ANOMALY ALERT CARDS */}
          <div
            className={`rounded-xl border overflow-visible ${
              isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
            }`}
          >
            <div
              className={`px-3.5 py-2 border-b rounded-t-xl flex flex-wrap items-center justify-between gap-2 ${
                isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]' : 'border-emerald-950/80 bg-[#091210]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Flame className="w-4 h-4 text-rose-500 shrink-0" />
                <h3 className={`text-sm font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                  {t('compactModules.auditLog.fraudTitle')}
                </h3>
                <div className="relative group shrink-0">
                  <button
                    type="button"
                    aria-label={t('compactModules.auditLog.fraudInfoAria')}
                    title={t('compactModules.auditLog.fraudInfoTooltip')}
                    className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                      isLight ? 'text-[#5C7269] hover:bg-[#E6ECE9] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#10211C] hover:text-slate-200'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                  <div
                    role="tooltip"
                    className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                      isLight
                        ? 'bg-[#F8FAF9] border-[#C4D2CB] text-[#1A2822]'
                        : 'bg-[#091210] border-emerald-900/80 text-slate-200'
                    }`}
                  >
                    {t('compactModules.auditLog.fraudInfoTooltip')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={loadFraudRadar}
                disabled={isLoadingRadar}
                title={t('compactModules.auditLog.refreshTooltip')}
                aria-label={t('compactModules.auditLog.refreshTooltip')}
                className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
                    : 'bg-[#0C1714] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRadar ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="p-3.5 space-y-2.5">
              {!fraudRadar || fraudRadar.alerts.length === 0 ? (
                <div className="py-6 text-center space-y-1">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                  <p className={`text-xs font-bold ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>
                    All Clear — Zero Active Fraud or Critical Shrinkage Anomalies
                  </p>
                  <p className={`text-[11px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    POS line voids, RMA/paid-outs, margin overrides, and stocktake variances are within policy thresholds.
                  </p>
                </div>
              ) : (
                fraudRadar.alerts.map((alert) => {
                  const isResolved = alert.status === 'RESOLVED';
                  const badgeStyle =
                    alert.severity === 'CRITICAL_LOSS'
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                      : alert.severity === 'HIGH_RISK'
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';

                  return (
                    <div
                      key={alert.id}
                      className={`p-3 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isResolved
                          ? isLight
                            ? 'bg-[#EFF4F1]/70 border-[#D1DCD6] opacity-75'
                            : 'bg-[#091210]/60 border-emerald-950/60 opacity-75'
                          : isLight
                          ? 'bg-[#EFF4F1]/40 border-[#CFDAD4]'
                          : 'bg-[#091210] border-emerald-950/90'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badgeStyle}`}>
                            {alert.severity}
                          </span>
                          <span className={`text-[11px] font-mono ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                            {alert.ruleCode} · {alert.storeId}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              isResolved
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {alert.status}
                          </span>
                        </div>
                        <h4 className={`text-xs font-bold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                          {alert.title}
                        </h4>
                        <p className={`text-[11.5px] ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                          {alert.description}
                        </p>
                        {isResolved && alert.resolvedBy && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                            Resolved by {alert.resolvedBy} on{' '}
                            {alert.resolvedAt ? new Date(alert.resolvedAt).toLocaleString('id-ID') : ''}
                            {alert.resolutionNote ? ` — "${alert.resolutionNote}"` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isResolved && (
                          <button
                            type="button"
                            disabled={resolvingAlertId === alert.id}
                            onClick={() => handleResolveFraudAlert(alert.id)}
                            className="h-8 px-3 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {resolvingAlertId === alert.id
                              ? 'Resolving...'
                              : 'Mark Investigated / Resolve'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RECENT TELEMETRY STREAM */}
          {fraudRadar && fraudRadar.recentEvents.length > 0 && (
            <div
              className={`rounded-xl border overflow-hidden ${
                isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
              }`}
            >
              <div className={`px-3.5 py-2 border-b ${isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]' : 'border-emerald-950/80 bg-[#091210]'}`}>
                <h4 className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                  Recent Cashier Security Telemetry ({fraudRadar.recentEvents.length})
                </h4>
              </div>
              <div className={`divide-y max-h-56 overflow-y-auto ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
                {fraudRadar.recentEvents.slice(0, 20).map((evt) => (
                  <div key={evt.id} className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-500/15 text-slate-700 dark:text-slate-300">
                        {evt.eventType}
                      </span>
                      <span className="font-semibold">{evt.operatorName}</span>
                      {evt.sku && <span className={`font-mono text-[11px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>({evt.sku})</span>}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                      {typeof evt.amountIDR === 'number' && evt.amountIDR > 0 && (
                        <span className="font-bold text-amber-600 dark:text-amber-400">{formatIDR(evt.amountIDR)}</span>
                      )}
                      <span className={isLight ? 'text-[#5C7269]' : 'text-slate-500'}>
                        {new Date(evt.timestamp).toLocaleTimeString('id-ID')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
      {/* COMPACT OPERATOR PRODUCTIVITY & COMPLIANCE KPI CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        {/* Card 1: Frontline Cashiers */}
        <div
          className={`p-3.5 rounded-xl border ${
            isLight
              ? 'bg-[#F8FAF9] border-[#CFDAD4]'
              : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShoppingCart className="w-3.5 h-3.5" />
              </div>
              <h4 className={`text-xs font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                Frontline Cashiers
              </h4>
            </div>
            {kpis && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                  kpis.cashiers.totalCashVarianceIDR === 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                }`}
              >
                {kpis.cashiers.totalCashVarianceIDR === 0 ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" /> 0 Short
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" /> Variance
                  </>
                )}
              </span>
            )}
          </div>

          <div className={`grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs pt-2 border-t ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>POS Receipts</div>
              <div className={`text-sm font-bold font-mono tabular-nums ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                {kpis ? kpis.cashiers.totalReceiptsProcessed : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Net POS Sales</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#0F4C3A] dark:text-emerald-400 truncate">
                {kpis ? formatIDR(kpis.cashiers.totalNetSalesIDR) : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Avg Basket</div>
              <div className={`text-xs font-bold font-mono tabular-nums ${isLight ? 'text-[#2F443C]' : 'text-slate-200'}`}>
                {kpis ? formatIDR(kpis.cashiers.avgBasketSizeIDR) : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Z-Report Accuracy</div>
              <div className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {kpis ? `${kpis.cashiers.shiftVarianceAccuracyPct.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Warehouse & QC Team */}
        <div
          className={`p-3.5 rounded-xl border ${
            isLight
              ? 'bg-[#F8FAF9] border-[#CFDAD4]'
              : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Warehouse className="w-3.5 h-3.5" />
            </div>
            <h4 className={`text-xs font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              Warehouse &amp; QC Team
            </h4>
          </div>

          <div className={`grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs pt-2 border-t ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>GRs / QC Checks</div>
              <div className={`text-sm font-bold font-mono tabular-nums ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                {kpis ? `${kpis.warehouseQc.totalGoodsReceiptsProcessed} / ${kpis.warehouseQc.totalQcInspectionsProcessed}` : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Stocktake Accuracy</div>
              <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {kpis ? `${kpis.warehouseQc.stocktakeCountAccuracyPct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Cold-Chain Pass</div>
              <div className={`text-xs font-bold font-mono tabular-nums ${isLight ? 'text-[#2F443C]' : 'text-slate-200'}`}>
                {kpis ? `${kpis.warehouseQc.qcPassRatePct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Cross-Dock / Transfers</div>
              <div className={`text-xs font-bold font-mono tabular-nums ${isLight ? 'text-[#2F443C]' : 'text-slate-200'}`}>
                {kpis ? `${kpis.warehouseQc.crossDockDispatchesCount} / ${kpis.warehouseQc.totalTransfersCount}` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Procurement & Finance */}
        <div
          className={`p-3.5 rounded-xl border ${
            isLight
              ? 'bg-[#F8FAF9] border-[#CFDAD4]'
              : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-3.5 h-3.5" />
            </div>
            <h4 className={`text-xs font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              Procurement &amp; Finance
            </h4>
          </div>

          <div className={`grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs pt-2 border-t ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>POs Issued</div>
              <div className={`text-sm font-bold font-mono tabular-nums ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                {kpis ? kpis.procurementFinance.totalPOsIssued : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>3-Way Auto-Match</div>
              <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {kpis ? `${kpis.procurementFinance.threeWayMatchAutoApprovalRatePct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Matrix Turnaround</div>
              <div className={`text-xs font-bold font-mono tabular-nums ${isLight ? 'text-[#2F443C]' : 'text-slate-200'}`}>
                {kpis ? `${kpis.procurementFinance.approvalMatrixTurnaroundCount} Decided` : '—'}
              </div>
            </div>
            <div>
              <div className={`text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Pending Queue</div>
              <div className="text-xs font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {kpis ? `${kpis.procurementFinance.approvalMatrixPendingCount} Pending` : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* IMMUTABLE AUDIT TRAIL EXPLORER */}
      <div
        className={`rounded-xl border overflow-visible ${
          isLight
            ? 'bg-[#F8FAF9] border-[#CFDAD4]'
            : 'bg-[#0C1714] border-emerald-950/90'
        }`}
      >
        <div
          className={`px-3.5 py-2 border-b rounded-t-xl flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]' : 'border-emerald-950/80 bg-[#091210]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            <h3 className={`text-sm font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {t('compactModules.auditLog.trailTableTitle')}
            </h3>
            <div className="relative group shrink-0">
              <button
                type="button"
                aria-label={t('compactModules.auditLog.trailInfoAria')}
                title={t('compactModules.auditLog.trailInfoTooltip')}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                  isLight ? 'text-[#5C7269] hover:bg-[#E6ECE9] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#10211C] hover:text-slate-200'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
              <div
                role="tooltip"
                className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                  isLight
                    ? 'bg-[#F8FAF9] border-[#C4D2CB] text-[#1A2822]'
                    : 'bg-[#091210] border-emerald-900/80 text-slate-200'
                }`}
              >
                {t('compactModules.auditLog.trailInfoTooltip')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`} />
              <input
                type="text"
                placeholder={t('compactModules.auditLog.searchTrailPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`h-8 w-44 sm:w-52 pl-8 pr-2.5 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                  isLight
                    ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]'
                    : 'bg-[#0C1714] border-emerald-950/90 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as 'ALL' | AuditTrailModuleType)}
              className={`h-8 px-2.5 text-xs rounded-lg border font-medium cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                isLight
                  ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822]'
                  : 'bg-[#0C1714] border-emerald-950/90 text-slate-100'
              }`}
            >
              {MODULE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value === 'ALL' ? t('compactModules.auditLog.allModules') : opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadAuditOverview}
              disabled={isLoading}
              title={t('compactModules.auditLog.refreshTooltip')}
              aria-label={t('compactModules.auditLog.refreshTooltip')}
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
                  : 'bg-[#0C1714] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-3 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{t('compactModules.auditLog.exportCsvBtn')}</span>
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto rounded-b-xl">
          <table className="gm-compact-table w-full min-w-[840px] text-left text-xs">
            <thead>
              <tr
                className={`border-b text-[10.5px] uppercase font-semibold tracking-wider ${
                  isLight ? 'border-[#D1DCD6] bg-[#EFF4F1] text-[#4F635B]' : 'border-emerald-950/80 bg-[#091210] text-slate-400'
                }`}
              >
                <th className="py-2 px-3 whitespace-nowrap">Timestamp</th>
                <th className="py-2 px-3 whitespace-nowrap">Actor &amp; Role</th>
                <th className="py-2 px-3 whitespace-nowrap">Branch</th>
                <th className="py-2 px-3 whitespace-nowrap">Module</th>
                <th className="py-2 px-3 whitespace-nowrap">Action</th>
                <th className="py-2 px-3 whitespace-nowrap">Ref ID</th>
                <th className="py-2 px-3">Summary</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
              {isLoading && !overview ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading immutable governance audit trail...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-8 text-center ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    No audit records match the current filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className={`transition-colors ${isLight ? 'hover:bg-[#EFF4F1]/80' : 'hover:bg-[#10211C]/70'}`}
                  >
                    <td className={`py-2 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                      {new Date(log.timestamp).toLocaleString('id-ID', {
                        year: 'numeric',
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className={`font-semibold leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                        {log.actorName}
                      </div>
                      <div className={`text-[10px] uppercase tracking-wide ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        {log.actorRole.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td className={`py-2 px-3 font-mono text-[11px] whitespace-nowrap ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                      {log.branchScope}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${getModuleBadgeClass(
                          log.module
                        )}`}
                      >
                        {log.module}
                      </span>
                    </td>
                    <td className={`py-2 px-3 font-mono text-[11px] font-semibold whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>
                      {log.action}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 whitespace-nowrap">
                      {log.referenceId}
                    </td>
                    <td className={`py-2 px-3 max-w-sm ${isLight ? 'text-[#2F443C]' : 'text-slate-300'}`}>
                      {log.summary}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}
      </div>
    </div>
  );
};
