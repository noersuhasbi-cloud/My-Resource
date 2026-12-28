import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  GroceryMetricsReport,
  InventoryBatch,
  BatchRecallTraceResult,
  CustomerRecallNotification,
} from '../../types/index.ts';
import { formatIDR } from '../../utils/formatters';
import { apiClient } from '../../services/apiClient';
import { usePrint } from '../../context/PrintContext';
import { useI18n } from '../../i18n/I18nContext';
import {
  TrendingUp,
  Clock,
  Trash2,
  Scan,
  Printer,
  Download,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Percent,
  RefreshCw,
  Building2,
  ShieldAlert,
  ShieldCheck,
  Search,
  ShoppingCart,
  Package,
  Truck,
  Send,
  Lock,
  Unlock,
  Thermometer,
  FileText,
  User,
  Phone,
  Mail,
  MapPin,
  X,
  ExternalLink,
  HelpCircle,
} from 'lucide-react';

interface GroceryReportsModuleProps {
  theme: 'light' | 'dark';
  selectedStore?: string;
  onShowToast: (title: string, message: string) => void;
}

export const GroceryReportsModule: React.FC<GroceryReportsModuleProps> = ({
  theme,
  selectedStore = 'CONSOLIDATED',
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { triggerPrint } = usePrint();
  const { t } = useI18n();

  // Sub-tabs: 'all' | 'fifo' | 'waste' | 'fulfillment' | 'recall'
  const [activeTab, setActiveTab] = useState<'all' | 'fifo' | 'waste' | 'fulfillment' | 'recall'>('all');
  const [reportData, setReportData] = useState<GroceryMetricsReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // FDA / EU Batch Traceability & Food Safety Recall State
  const [recallSearchQuery, setRecallSearchQuery] = useState<string>('BAT-2601-PRD');
  const [recallTraceResult, setRecallTraceResult] = useState<BatchRecallTraceResult | null>(null);
  const [isTracing, setIsTracing] = useState<boolean>(false);
  const [isQuarantining, setIsQuarantining] = useState<boolean>(false);
  const [isNotifying, setIsNotifying] = useState<boolean>(false);
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState<boolean>(false);
  const [notificationChannel, setNotificationChannel] = useState<'WhatsApp' | 'SMS' | 'Email'>('WhatsApp');
  const [quarantineReason, setQuarantineReason] = useState<string>(
    'Precautionary Food Safety Hold (Class I Microbial / Pathogen Notice)'
  );
  const [sentNotifications, setSentNotifications] = useState<CustomerRecallNotification[]>([]);

  const handleTraceBatch = async (queryToSearch = recallSearchQuery) => {
    if (!queryToSearch.trim()) return;
    setIsTracing(true);
    try {
      const result = await apiClient.traceBatchRecall(queryToSearch);
      setRecallTraceResult(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Batch Trace Error', msg);
    } finally {
      setIsTracing(false);
    }
  };

  const handleQuarantineBatch = async () => {
    if (!recallTraceResult) return;
    setIsQuarantining(true);
    try {
      const res = await apiClient.quarantineBatch({
        batchId: recallTraceResult.batchId,
        reason: quarantineReason,
        recallClassification: 'Class I (High Risk / Immediate Hazard)',
        hazardDescription: 'Potential microbial contamination detected in batch lot upstream testing.',
        auditorName: 'Corporate Food Safety Officer',
      });
      onShowToast('Lot Quarantined Across Warehouses', res.message);
      await handleTraceBatch(recallTraceResult.batchId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Quarantine Error', msg);
    } finally {
      setIsQuarantining(false);
    }
  };

  const handleReleaseBatch = async () => {
    if (!recallTraceResult) return;
    try {
      const res = await apiClient.releaseBatchRecall(recallTraceResult.batchId);
      onShowToast('Lot Released from Quarantine', res.message);
      await handleTraceBatch(recallTraceResult.batchId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Release Error', msg);
    }
  };

  const handleBroadcastRecallAlert = async () => {
    if (!recallTraceResult) return;
    setIsNotifying(true);
    try {
      const res = await apiClient.notifyRecallCustomers({
        batchId: recallTraceResult.batchId,
        channel: notificationChannel,
        message: `URGENT GROCEMART FOOD RECALL: Lot #${recallTraceResult.lotNumber} (${recallTraceResult.productName}) has been recalled under FDA FSMA / EU RASFF safety protocol. Do not consume. Bring to any outlet for 100% refund.`,
      });
      setSentNotifications((prev) => [...res.notifications, ...prev]);
      setIsNotifyModalOpen(false);
      onShowToast(
        'Recall Notice Broadcast',
        `Dispatched emergency advisory to ${res.notifications.length} customers via ${notificationChannel}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Broadcast Error', msg);
    } finally {
      setIsNotifying(false);
    }
  };

  const fetchMetrics = async () => {
    setIsLoading(true);
    try {
      const data = await apiClient.getGroceryMetrics(selectedStore);
      setReportData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Reports Error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, [selectedStore]);

  const handlePrint = () => {
    const operatorName = apiClient.getOperatorContext()?.userName || 'Operations Analyst';

    triggerPrint({
      type: 'grocery_analytics',
      format: 'a4',
      selectedStore,
      activeTab,
      operatorName,
      reportData,
      recallTraceResult,
    });
  };

  const cardClass = `rounded-xl border transition-colors ${
    isLight
      ? 'bg-[#F8FAF9] border-[#CFDAD4]'
      : 'bg-[#0C1714] border-emerald-950/90'
  }`;

  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* Compact 2-Row Module Header & Tabs (Matches Financial Statements & GL) */}
      <div className={`${cardClass} overflow-visible`}>
        {/* Row 1: Slim Title + Status Tag + (?) Tooltip + Icon Refresh + Print (~42px) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            <h1 className={`text-sm sm:text-base font-bold tracking-tight truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {t('compactModules.reports.title')}
            </h1>
            <span
              className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-[#EFF4F1] text-[#0F4C3A] border-[#C4D2CB]'
                  : 'bg-emerald-950/80 text-emerald-300 border-emerald-800/50'
              }`}
            >
              {t('compactModules.reports.syncBadge')}
            </span>
            <div className="relative group shrink-0">
              <button
                type="button"
                aria-label={t('compactModules.reports.infoAria')}
                title={t('compactModules.reports.infoTooltip')}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                  isLight ? 'text-[#5C7269] hover:bg-[#EFF4F1] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#10211C] hover:text-slate-200'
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
                {t('compactModules.reports.infoTooltip')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={fetchMetrics}
              disabled={isLoading}
              title={t('compactModules.reports.refreshTooltip')}
              aria-label={t('compactModules.reports.refreshTooltip')}
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
                  : 'bg-[#091210] border-emerald-950/90 text-slate-300 hover:bg-[#10211C]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822] hover:bg-[#E6ECE9]'
                  : 'bg-[#091210] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
              }`}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{t('compactModules.reports.printBtn')}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Slim Underline Tab Bar */}
        <div
          role="tablist"
          className={`px-3.5 flex items-center gap-4 border-t overflow-x-auto no-scrollbar flex-nowrap rounded-b-xl ${
            isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/60' : 'border-emerald-950/80 bg-[#091210]/70'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
              activeTab === 'all'
                ? 'border-[#0F4C3A] dark:border-emerald-400 text-[#0F4C3A] dark:text-emerald-300 font-semibold'
                : isLight
                ? 'border-transparent text-[#4F635B] hover:text-[#1A2822] font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
            }`}
          >
            {t('compactModules.reports.tabExecutive')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fifo'}
            onClick={() => setActiveTab('fifo')}
            className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'fifo'
                ? 'border-[#0F4C3A] dark:border-emerald-400 text-[#0F4C3A] dark:text-emerald-300 font-semibold'
                : isLight
                ? 'border-transparent text-[#4F635B] hover:text-[#1A2822] font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.reports.tabFifo')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'waste'}
            onClick={() => setActiveTab('waste')}
            className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'waste'
                ? 'border-[#0F4C3A] dark:border-emerald-400 text-[#0F4C3A] dark:text-emerald-300 font-semibold'
                : isLight
                ? 'border-transparent text-[#4F635B] hover:text-[#1A2822] font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.reports.tabWaste')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fulfillment'}
            onClick={() => setActiveTab('fulfillment')}
            className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'fulfillment'
                ? 'border-[#0F4C3A] dark:border-emerald-400 text-[#0F4C3A] dark:text-emerald-300 font-semibold'
                : isLight
                ? 'border-transparent text-[#4F635B] hover:text-[#1A2822] font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
            }`}
          >
            <Scan className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.reports.tabSla')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'recall'}
            onClick={() => {
              setActiveTab('recall');
              if (!recallTraceResult) handleTraceBatch('BAT-2601-PRD');
            }}
            className={`py-2 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'recall'
                ? 'border-rose-600 dark:border-rose-400 text-rose-700 dark:text-rose-300 font-semibold'
                : isLight
                ? 'border-transparent text-rose-700/80 hover:text-rose-800 font-medium'
                : 'border-transparent text-rose-400/80 hover:text-rose-300 font-medium'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{t('compactModules.reports.tabRecall')}</span>
          </button>
        </div>
      </div>

      {reportData && (
        <div className="space-y-3.5">
          {/* SECTION 1: FIFO & BATCH EXPIRY INTELLIGENCE */}
          {(activeTab === 'all' || activeTab === 'fifo') && (
            <div className={`${cardClass} p-3.5 sm:p-4 space-y-3.5`}>
              <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className={`font-bold text-sm truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    FIFO Expiry Risk &amp; Batch Aging Distribution
                  </h3>
                </div>

                <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                  <span className={isLight ? 'text-[#5C7269]' : 'text-slate-400'}>At-Risk (&lt;7d):</span>
                  <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {formatIDR(reportData.fifoExpiryMetrics.atRiskInventoryValueIDR)}
                  </span>
                </div>
              </div>

              {/* Compact 4-Column Aging Buckets Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {reportData.fifoExpiryMetrics.agingBuckets.map((b, idx) => (
                  <div
                    key={idx}
                    className={`py-2.5 px-3.5 rounded-xl border ${
                      idx === 0
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-200'
                        : idx === 1
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                        : isLight
                        ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#1A2822]'
                        : 'bg-[#091210] border-emerald-950/90 text-slate-100'
                    }`}
                  >
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide block opacity-75 truncate">
                      {b.bucket}
                    </span>
                    <div className="text-base sm:text-lg font-mono font-bold tabular-nums whitespace-nowrap mt-0.5">
                      {b.units} <span className="text-[11px] font-normal opacity-80">units</span>
                    </div>
                    <div className="text-[11px] font-mono font-semibold tabular-nums opacity-85 truncate">
                      {formatIDR(b.valueIDR)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Compact VIVO Recovery Strip */}
              <div className="px-3.5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <p className="text-emerald-900 dark:text-emerald-200 text-[11.5px] leading-snug">
                    <strong className="text-emerald-950 dark:text-emerald-300">VIVO Clearance Recovery:</strong>{' '}
                    {reportData.fifoExpiryMetrics.vivoDiscountSoldUnits} units liquidated at 25% near-expiry discount, recovering{' '}
                    <strong className="font-mono tabular-nums">{formatIDR(reportData.fifoExpiryMetrics.vivoRevenueRecoveredIDR)}</strong>.
                  </p>
                </div>

                <div className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0">
                  Turnover: {reportData.fifoExpiryMetrics.batchTurnoverRateDays}d
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: WASTE & SHRINKAGE DECOMPOSITION */}
          {(activeTab === 'all' || activeTab === 'waste') && (
            <div className={`${cardClass} p-3.5 sm:p-4 space-y-3.5`}>
              <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h3 className={`font-bold text-sm truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    Grocery Shrinkage &amp; Moisture Loss Decomposition
                  </h3>
                </div>

                <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                  <span className={isLight ? 'text-[#5C7269]' : 'text-slate-400'}>Shrink-to-Sales:</span>
                  <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {reportData.wasteShrinkageMetrics.shrinkToSalesRatioPercent}% (&lt;2.5% target)
                  </span>
                </div>
              </div>

              {/* Compact 4-Column Cause Breakdown */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[10.5px] font-semibold block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                    Natural Moisture Loss
                  </span>
                  <span className={`font-mono font-bold text-base sm:text-lg tabular-nums whitespace-nowrap block mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    {formatIDR(reportData.wasteShrinkageMetrics.naturalMoistureLossIDR)}
                  </span>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Produce weight audit</span>
                </div>

                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[10.5px] font-semibold block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                    Trim, Wash &amp; Prep
                  </span>
                  <span className={`font-mono font-bold text-base sm:text-lg tabular-nums whitespace-nowrap block mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    {formatIDR(reportData.wasteShrinkageMetrics.prepAndWashLossIDR)}
                  </span>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Prep &amp; outer leaves</span>
                </div>

                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[10.5px] font-semibold block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                    Handling Damage
                  </span>
                  <span className={`font-mono font-bold text-base sm:text-lg tabular-nums whitespace-nowrap block mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    {formatIDR(reportData.wasteShrinkageMetrics.handlingDamageLossIDR)}
                  </span>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Dropped / bruised</span>
                </div>

                <div className="py-2.5 px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10">
                  <span className="text-[10.5px] text-rose-600 dark:text-rose-400 font-semibold block truncate">
                    Expired / Spoilage Scrap
                  </span>
                  <span className="font-mono font-bold text-base sm:text-lg tabular-nums whitespace-nowrap text-rose-700 dark:text-rose-300 block mt-0.5">
                    {formatIDR(reportData.wasteShrinkageMetrics.expiredSpoilageLossIDR)}
                  </span>
                  <span className="text-[10.5px] text-rose-700/80 dark:text-rose-300/80 block truncate">Non-recoverable scrap</span>
                </div>
              </div>

              {/* Department Breakdown */}
              <div className="space-y-1.5">
                <span className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
                  Shrinkage Allocation by Department
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {reportData.wasteShrinkageMetrics.departmentBreakdown.map((dept, idx) => (
                    <div
                      key={idx}
                      className={`px-3 py-2 rounded-lg border text-xs space-y-1 ${
                        isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]/70' : 'border-emerald-950/90 bg-[#091210]'
                      }`}
                    >
                      <div className="flex justify-between gap-2">
                        <span className={`font-semibold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>{dept.department}</span>
                        <span className="font-mono font-bold tabular-nums whitespace-nowrap">
                          {formatIDR(dept.lossIDR)} ({dept.percentage}%)
                        </span>
                      </div>
                      <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#D1DCD6]' : 'bg-emerald-950'}`}>
                        <div
                          className="h-full bg-rose-500 rounded-full"
                          style={{ width: `${dept.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: FULFILLMENT & PICKER SLA METRICS */}
          {(activeTab === 'all' || activeTab === 'fulfillment') && (
            <div className={`${cardClass} p-3.5 sm:p-4 space-y-3.5`}>
              <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Scan className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h3 className={`font-bold text-sm truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    Storefront Fulfillment &amp; Picker SLA Benchmarks
                  </h3>
                </div>

                <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 font-mono">
                  SLA Grade A+
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>Average Pick Time</span>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 text-emerald-700 dark:text-emerald-400">
                    {reportData.fulfillmentMetrics.averagePickTimeMinutes} <span className="text-xs font-normal">mins</span>
                  </div>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Target &lt; 6.0 mins</span>
                </div>

                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>Catch-Weight Accuracy</span>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 text-sky-700 dark:text-sky-400">
                    {reportData.fulfillmentMetrics.catchWeightAccuracyPercent}%
                  </div>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Within ±5% tolerance</span>
                </div>

                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>Substitutions Accepted</span>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 text-indigo-700 dark:text-indigo-400">
                    {reportData.fulfillmentMetrics.substitutionsAcceptedPercent}%
                  </div>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>WhatsApp approval</span>
                </div>

                <div className={`py-2.5 px-3.5 rounded-xl border ${isLight ? 'border-[#CFDAD4] bg-[#EFF4F1]' : 'border-emerald-950/90 bg-[#091210]'}`}>
                  <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>Click &amp; Collect Rate</span>
                  <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 text-teal-700 dark:text-teal-400">
                    {reportData.fulfillmentMetrics.clickAndCollectFulfillmentRatePercent}%
                  </div>
                  <span className={`text-[10.5px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>Ready within 15 min</span>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: GLOBAL COMPLIANCE - FDA FSMA 204 / EU RASFF FOOD SAFETY RECALL & BATCH TRACEABILITY */}
          {(activeTab === 'all' || activeTab === 'recall') && (
            <div className={`${cardClass} p-3.5 sm:p-4 space-y-3.5 border-rose-500/30 dark:border-rose-500/30`}>
              {/* Slim Recall Header */}
              <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${isLight ? 'border-[#D1DCD6]' : 'border-emerald-950/80'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h3 className={`font-bold text-sm truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                    {t('compactModules.reports.recallTitle')}
                  </h3>
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 font-mono whitespace-nowrap">
                    FSMA 204 · RASFF
                  </span>
                  <div className="relative group shrink-0">
                    <button
                      type="button"
                      aria-label={t('compactModules.reports.recallTitle')}
                      title={t('compactModules.reports.recallTooltip')}
                      className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                        isLight ? 'text-[#5C7269] hover:bg-[#EFF4F1] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#10211C] hover:text-slate-200'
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
                      {t('compactModules.reports.recallTooltip')}
                    </div>
                  </div>
                </div>

                {recallTraceResult && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {recallTraceResult.recallStatus === 'quarantined' ? (
                      <button
                        type="button"
                        onClick={handleReleaseBatch}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5 shrink-0" />
                        <span>Release Quarantine</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleQuarantineBatch}
                        disabled={isQuarantining}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>{isQuarantining ? 'Quarantining...' : 'Quarantine Lot'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsNotifyModalOpen(true)}
                      className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>Notify ({recallTraceResult.onlineOrders.length})</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Search Bar & Quick Chips */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C7269] dark:text-slate-400" />
                    <input
                      type="text"
                      value={recallSearchQuery}
                      onChange={(e) => setRecallSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleTraceBatch()}
                      placeholder="Search Batch ID (e.g. BAT-2601-PRD), Lot # (LOT-2601-A1), or SKU..."
                      className={`w-full h-8 pl-8 pr-3 rounded-lg text-xs font-mono font-medium border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isLight
                          ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]'
                          : 'bg-[#091210] border-emerald-950/90 text-slate-100 placeholder:text-slate-500'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTraceBatch()}
                    disabled={isTracing}
                    className="h-8 px-3.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isTracing ? 'animate-spin' : ''}`} />
                    <span>{isTracing ? 'Tracing...' : 'Trace Lot'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                  <span className={`text-[11px] font-semibold ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    Sample Lots:
                  </span>
                  {[
                    { label: 'Organic Fuji Apples (BAT-2601)', query: 'BAT-2601-PRD' },
                    { label: 'Dragon Fruit (BAT-2602)', query: 'BAT-2602-PRD' },
                    { label: 'Wagyu Tenderloin (BAT-2603)', query: 'BAT-2603-PRD' },
                    { label: 'SKU-PRD-001', query: 'SKU-PRD-001' },
                    { label: 'SKU-PRD-004', query: 'SKU-PRD-004' },
                  ].map((chip) => (
                    <button
                      key={chip.query}
                      type="button"
                      onClick={() => {
                        setRecallSearchQuery(chip.query);
                        handleTraceBatch(chip.query);
                      }}
                      className={`h-6 px-2 rounded-md text-[10.5px] font-mono font-medium border transition-colors cursor-pointer ${
                        recallSearchQuery === chip.query
                          ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]'
                          : isLight
                          ? 'bg-[#EFF4F1] hover:bg-[#E6ECE9] border-[#CFDAD4] text-[#2F443C]'
                          : 'bg-[#091210] hover:bg-[#10211C] border-emerald-950/90 text-slate-300'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Batch Overview & Trace Results */}
              {recallTraceResult ? (
                <div className="space-y-3.5 animate-fadeIn">
                  {/* Summary Card */}
                  <div
                    className={`p-3.5 rounded-xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-3 ${
                      recallTraceResult.recallStatus === 'quarantined'
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-900 dark:text-rose-200'
                        : isLight
                        ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs font-mono">{recallTraceResult.batchId}</span>
                        <span className="text-xs">·</span>
                        <span className="font-semibold text-xs">Lot #{recallTraceResult.lotNumber}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                            recallTraceResult.recallStatus === 'quarantined'
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {recallTraceResult.recallStatus === 'quarantined'
                            ? 'QUARANTINED'
                            : 'ACTIVE'}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm mt-0.5">{recallTraceResult.productName}</h4>
                      <p className="text-[11px] opacity-80">
                        SKU: <code className="font-mono">{recallTraceResult.sku}</code> · Supplier:{' '}
                        <strong>{recallTraceResult.supplierName}</strong> · Recv: {recallTraceResult.receivedDate} · Exp: {recallTraceResult.expiryDate}
                      </p>
                      {recallTraceResult.quarantineReason && (
                        <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 mt-0.5">
                          Notice: {recallTraceResult.quarantineReason} ({recallTraceResult.quarantinedAt ? new Date(recallTraceResult.quarantinedAt).toLocaleString() : 'Now'})
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-center px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
                        <span className="text-[10px] block opacity-70">On-Hand</span>
                        <span className="text-sm font-bold font-mono tabular-nums">{recallTraceResult.currentWarehouseStock} u</span>
                      </div>
                      <div className="text-center px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
                        <span className="text-[10px] block opacity-70">Quarantined</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {recallTraceResult.quarantinedStock} u
                        </span>
                      </div>
                      <div className="text-center px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
                        <span className="text-[10px] block opacity-70">Online Orders</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          {recallTraceResult.onlineOrders.length}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 4-Stage Traceability Pipeline */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Stage 1: Upstream Supplier Origin */}
                    <div className={`p-4 rounded-xl border ${isLight ? 'bg-white border-gray-200' : 'bg-[#090A0F] border-slate-800/80'} space-y-3`}>
                      <div className="flex items-center justify-between border-b pb-2 border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <h4 className="font-bold text-xs uppercase tracking-wider">
                            1. Upstream Supplier Origin &amp; Intake Note
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">Inbound Logistics</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80">
                          <span className="text-[10px] text-gray-400 dark:text-slate-400 block">Supplier Name</span>
                          <span className="font-bold mt-0.5 block">{recallTraceResult.upstreamOrigin.supplierName}</span>
                          <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">{recallTraceResult.upstreamOrigin.supplierId}</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80">
                          <span className="text-[10px] text-gray-400 dark:text-slate-400 block">Purchase Order &amp; Delivery Note</span>
                          <span className="font-mono font-bold mt-0.5 block">{recallTraceResult.upstreamOrigin.poId}</span>
                          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                            Surat Jalan: {recallTraceResult.upstreamOrigin.deliveryNoteNumber}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80">
                          <span className="text-[10px] text-gray-400 dark:text-slate-400 block">Intake Cold-Chain Temp</span>
                          <span className="font-mono font-bold mt-0.5 flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <Thermometer className="w-3.5 h-3.5" />
                            {recallTraceResult.upstreamOrigin.intakeTempCelsius}°C (Chilled Intact)
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80">
                          <span className="text-[10px] text-gray-400 dark:text-slate-400 block">Intake QC Inspection</span>
                          <span className="font-bold mt-0.5 block text-emerald-700 dark:text-emerald-400">
                            {recallTraceResult.upstreamOrigin.intakeQualityStatus}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Stage 2: Warehouse Storage Zones */}
                    <div className={`p-4 rounded-xl border ${isLight ? 'bg-white border-gray-200' : 'bg-[#090A0F] border-slate-800/80'} space-y-3`}>
                      <div className="flex items-center justify-between border-b pb-2 border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <h4 className="font-bold text-xs uppercase tracking-wider">
                            2. Warehouse Storage Zones &amp; Isolation
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">
                          {recallTraceResult.warehouseLocations.length} Hubs Allocated
                        </span>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {recallTraceResult.warehouseLocations.map((loc) => (
                          <div
                            key={`${loc.storeId}-${loc.warehouseZoneId}`}
                            className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="font-bold">{loc.storeName}</div>
                              <div className="text-[10px] font-mono text-gray-400 dark:text-slate-400">
                                Zone: {loc.warehouseZoneId} • Storage: {loc.storageType}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-bold">
                                {loc.physicalStock} on-hand ({loc.availableStock} avail)
                              </div>
                              <span
                                className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded ${
                                  loc.isQuarantined
                                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                    : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {loc.isQuarantined ? 'Quarantined Locked' : 'Normal Circulation'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Stage 3: Downstream POS Transactions */}
                    <div className={`p-4 rounded-xl border ${isLight ? 'bg-white border-gray-200' : 'bg-[#090A0F] border-slate-800/80'} space-y-3`}>
                      <div className="flex items-center justify-between border-b pb-2 border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <ShoppingCart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <h4 className="font-bold text-xs uppercase tracking-wider">
                            3. Downstream POS Retail Register Sales
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">
                          {recallTraceResult.posSales.length} In-Store Transactions
                        </span>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {recallTraceResult.posSales.length === 0 ? (
                          <div className="py-6 text-center text-xs text-gray-400 dark:text-slate-400">
                            No storefront POS transactions logged for this lot yet.
                          </div>
                        ) : (
                          recallTraceResult.posSales.map((pos) => (
                            <div
                              key={pos.transactionId}
                              className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-bold font-mono text-[#0F4C3A] dark:text-emerald-400">
                                  {pos.receiptNumber}
                                </div>
                                <div className="text-[10px] text-gray-400 dark:text-slate-400">
                                  {pos.storeName} • Cashier: {pos.cashierName} • {new Date(pos.timestamp).toLocaleTimeString()}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-mono font-bold">{pos.quantitySold} units</div>
                                <div className="text-[10px] text-gray-400 dark:text-slate-400">{formatIDR(pos.lineTotal)}</div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Stage 4: Downstream Online Customer Orders */}
                    <div className={`p-4 rounded-xl border ${isLight ? 'bg-white border-gray-200' : 'bg-[#090A0F] border-slate-800/80'} space-y-3`}>
                      <div className="flex items-center justify-between border-b pb-2 border-gray-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          <h4 className="font-bold text-xs uppercase tracking-wider">
                            4. Downstream Online Customer Deliveries
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">
                          {recallTraceResult.onlineOrders.length} Online Shipments
                        </span>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {recallTraceResult.onlineOrders.length === 0 ? (
                          <div className="py-6 text-center text-xs text-gray-400 dark:text-slate-400">
                            No online ecommerce orders currently associated with this lot.
                          </div>
                        ) : (
                          recallTraceResult.onlineOrders.map((ord) => (
                            <div
                              key={ord.orderId}
                              className="p-2.5 rounded-lg bg-gray-50 dark:bg-[#12141C] border border-gray-200/60 dark:border-slate-800/80 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-bold">{ord.customerName}</div>
                                <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                  Order #{ord.orderId} • {ord.customerPhone}
                                </div>
                                <div className="text-[10px] text-gray-400 dark:text-slate-400 truncate max-w-xs">
                                  {ord.deliveryAddress || 'Senopati Hub Delivery'}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-mono font-bold block">{ord.quantity} units</span>
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 uppercase">
                                  {ord.status}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Regulatory Compliance Advisory Dossier */}
                  {recallTraceResult.regulatoryNotice && (
                    <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 space-y-2 text-xs">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span className="font-bold text-rose-950 dark:text-rose-200">
                            Official Regulatory Recall Classification: {recallTraceResult.regulatoryNotice.recallClassification}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[10px] text-rose-800 dark:text-rose-300">
                          <span>{recallTraceResult.regulatoryNotice.fdaReportableFoodRegistryId}</span>
                          <span>•</span>
                          <span>{recallTraceResult.regulatoryNotice.euRasffReferenceNumber}</span>
                          <span>•</span>
                          <span>{recallTraceResult.regulatoryNotice.fsanzAlertId}</span>
                        </div>
                      </div>
                      <p className="text-rose-900 dark:text-rose-300 leading-relaxed text-[11px]">
                        <strong>Hazard Description:</strong> {recallTraceResult.regulatoryNotice.hazardDescription}
                      </p>
                      <p className="text-rose-950 dark:text-rose-200 font-semibold text-[11px]">
                        <strong>Action Mandate:</strong> {recallTraceResult.regulatoryNotice.recommendedAction}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-gray-400">
                  Enter a Batch ID, Lot #, or SKU above and click Trace Lot to inspect the full supply chain.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Emergency Customer Advisory Broadcast Modal */}
      {isNotifyModalOpen && recallTraceResult && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className={`${cardClass} max-w-lg w-full p-6 space-y-4 shadow-2xl my-auto`}>
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-800/80 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900 dark:text-slate-100">
                    Broadcast Emergency Food Safety Advisory
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400">
                    Targeting {recallTraceResult.onlineOrders.length} confirmed online order recipients
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNotifyModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1 text-slate-800 dark:text-slate-200">Dispatch Communication Channel</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['WhatsApp', 'SMS', 'Email'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setNotificationChannel(ch)}
                      className={`p-2 rounded-xl border text-xs font-bold text-center cursor-pointer transition-all ${
                        notificationChannel === ch
                          ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]'
                          : isLight
                          ? 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-700'
                          : 'bg-[#090A0F] hover:bg-slate-900/60 border-slate-800/80 text-slate-300'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1 text-slate-800 dark:text-slate-200">Advisory Message Content</label>
                <textarea
                  readOnly
                  rows={4}
                  value={`[URGENT FOOD SAFETY ADVISORY] Dear Customer, our quality assurance system detected that your order contains lot #${recallTraceResult.lotNumber} (${recallTraceResult.productName}). Under FDA/EU food safety protocols, please do not consume this item. You have been issued a 100% immediate refund. For questions, contact GroceMart Safety Desk at +62 21-5098-8888.`}
                  className={`w-full p-3 rounded-xl border text-xs font-mono ${
                    isLight ? 'bg-gray-50 border-gray-200 text-gray-800' : 'bg-[#090A0F] border-slate-800/80 text-slate-200'
                  }`}
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  This action dispatches official regulatory recall notices to all downstream consumers and logs an immutable audit trail entry in the security compliance ledger.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200 dark:border-slate-800/80">
              <button
                type="button"
                onClick={() => setIsNotifyModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-800/80 text-xs font-semibold dark:text-slate-300 hover:dark:bg-slate-900/60 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBroadcastRecallAlert}
                disabled={isNotifying}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isNotifying ? 'Dispatching...' : `Broadcast to ${recallTraceResult.onlineOrders.length} Customers`}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
