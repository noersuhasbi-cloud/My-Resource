import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import type {
  InventoryBatch,
  OmzetAnalyticsReport,
  StoreOutletSchedule,
} from '../../types/index.ts';
import type { AdminDashboardTab } from './AdminSidebar';
import { computeUnifiedFefoMetrics } from '../../utils/fefoMetrics.ts';
import { useTranslation } from '../../i18n/I18nContext.tsx';

interface ExecutiveStockTickerProps {
  selectedStore: string;
  omzetData: OmzetAnalyticsReport | null;
  batches: InventoryBatch[];
  storeOutlets: StoreOutletSchedule[];
  lowStockCount: number;
  totalStockCount: number;
  isCompact?: boolean;
  onNavigateTab: (tab: AdminDashboardTab) => void;
}

export const ExecutiveStockTicker: React.FC<ExecutiveStockTickerProps> = ({
  selectedStore,
  omzetData,
  batches,
  storeOutlets,
  lowStockCount,
  totalStockCount,
  isCompact = false,
  onNavigateTab,
}) => {
  const { dict, formatRp, formatNumber } = useTranslation();
  const t = dict.ticker;

  const tickerMetrics = useMemo(() => {
    const isConsolidated = !selectedStore || selectedStore === 'CONSOLIDATED' || selectedStore === 'ALL';

    // 1. Live Daily Turnover (exact same calculation as overview KPI cards)
    const storeSlice = !isConsolidated
      ? omzetData?.storeBreakdown?.find((s) => s.storeId === selectedStore)
      : undefined;
    const mtdOmzet = storeSlice
      ? storeSlice.omzet
      : isConsolidated
      ? omzetData?.totalRevenueMTD ?? 0
      : 0;
    const dailyTurnoverIDR = Math.round(mtdOmzet / 30);
    const dodGrowth = mtdOmzet > 0 ? omzetData?.dodGrowthPercent ?? 0 : 0;

    // 2. Unified Single-Source FEFO Aggregation (100% synced with FefoModule KPI cards)
    const fefo = computeUnifiedFefoMetrics(batches, selectedStore);

    // 3. Live Outlet Operational Status (zero hardcoded fallbacks)
    const scopedOutlets = isConsolidated
      ? storeOutlets
      : storeOutlets.filter((o) => o.storeId === selectedStore);
    const openOutlets = scopedOutlets.filter(
      (o) => !o.isEmergencyClosed && !o.isHolidayMode
    ).length;
    const totalOutlets = scopedOutlets.length;

    return {
      dailyTurnoverIDR,
      dodGrowth,
      criticalCount: fefo.criticalCount,
      warningCount: fefo.warningCount,
      wasteRiskIDR: fefo.shrinkageRiskValueIDR,
      activeDiscountCount: fefo.activeDiscountBatchCount,
      openOutlets,
      totalOutlets,
      activeBatchesCount: fefo.totalActiveBatches,
    };
  }, [selectedStore, omzetData, batches, storeOutlets]);

  const wasteBadgeClass =
    tickerMetrics.criticalCount > 0
      ? 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60'
      : tickerMetrics.warningCount > 0
      ? 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60'
      : 'bg-green-50 text-[#16A34A] border-green-200 dark:bg-green-950/50 dark:text-green-300 dark:border-green-800/60';

  return (
    <div
      data-testid="executive-stock-ticker"
      className="print:hidden gm-shell-ticker w-full border-b transition-colors"
      aria-label={t.ariaLabel}
    >
      <div
        className={`max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-x-2.5 gap-y-1 text-[11px] xl:text-[11.5px] flex-wrap ${
          isCompact ? 'min-h-[30px] py-1' : 'min-h-[32px] py-1'
        }`}
      >
        <div className="flex items-center gap-x-2 gap-y-0.5 min-w-0 shrink-0">
          <span className="gm-shell-accent-text inline-flex items-center gap-1 font-extrabold tracking-tight shrink-0 whitespace-nowrap">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className={isCompact ? 'hidden 2xl:inline' : ''}>{t.dailySummary}</span>
          </span>

          <span className={`opacity-35 shrink-0 ${isCompact ? 'hidden 2xl:inline' : ''}`} aria-hidden="true">
            |
          </span>

          <div className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="text-[var(--theme-text-muted)] dark:text-slate-300 font-medium hidden sm:inline">
              {t.dailyTurnover}
            </span>
            <strong className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-slate-100">
              {formatRp(tickerMetrics.dailyTurnoverIDR)}{t.perDay}
            </strong>
            <span
              className={`inline-flex items-center text-[11px] font-mono font-bold ${
                tickerMetrics.dodGrowth >= 0
                  ? 'text-[#16A34A] dark:text-green-400'
                  : 'text-[#DC2626] dark:text-red-400'
              }`}
            >
              <ArrowUpRight className="w-3 h-3" />
              {tickerMetrics.dodGrowth >= 0 ? `+${tickerMetrics.dodGrowth}%` : `${tickerMetrics.dodGrowth}%`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-x-2 gap-y-1 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => onNavigateTab('fefo')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-all duration-200 ease-out hover:opacity-95 cursor-pointer shrink-0 whitespace-nowrap ${wasteBadgeClass}`}
            title={`${t.openFefoTitle} (${tickerMetrics.criticalCount} ${t.criticalShort} · ${tickerMetrics.warningCount} ${t.warningShort})`}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span className={isCompact ? 'hidden 2xl:inline' : ''}>{t.wasteRisk}</span>
            <strong className="font-mono tabular-nums">
              {formatRp(tickerMetrics.wasteRiskIDR)}
            </strong>
            <span className={`font-mono opacity-85 ${isCompact ? 'hidden 2xl:inline' : 'hidden xl:inline'}`}>
              ({tickerMetrics.criticalCount} {t.criticalShort} · {tickerMetrics.warningCount} {t.warningShort})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F172A] dark:text-slate-100 hover:underline transition-all duration-200 ease-out cursor-pointer whitespace-nowrap shrink-0"
            title={`${t.openInventoryTitle}${
              tickerMetrics.activeDiscountCount > 0
                ? ` · ${tickerMetrics.activeDiscountCount} ${t.activePromo}`
                : ''
            }`}
          >
            <Warehouse className="w-3.5 h-3.5 gm-shell-accent-text shrink-0" />
            <span className="shrink-0">
              <span className={`text-[var(--theme-text-muted)] dark:text-slate-300 ${isCompact ? 'hidden 2xl:inline' : 'hidden xl:inline'}`}>
                {t.activeBranches}{' '}
              </span>
              <strong className="font-mono tabular-nums text-[#0F172A] dark:text-slate-100">
                {tickerMetrics.openOutlets}/{tickerMetrics.totalOutlets}
              </strong>
            </span>
            <span className="opacity-45 shrink-0" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#0F172A] dark:text-slate-100 whitespace-nowrap shrink-0">
              <Boxes className="w-3 h-3 gm-shell-accent-text shrink-0" />
              <span>
                {formatNumber(totalStockCount)} {dict.common.units}
                <span className={isCompact ? 'hidden 2xl:inline' : 'hidden lg:inline'}>
                  {' '}({tickerMetrics.activeBatchesCount} {t.lots})
                </span>
              </span>
            </span>
            {lowStockCount > 0 && (
              <>
                <span className="opacity-45 shrink-0" aria-hidden="true">·</span>
                <span className="font-semibold text-[#D97706] dark:text-amber-300 shrink-0 whitespace-nowrap">
                  {lowStockCount} {t.lowStock}
                </span>
              </>
            )}
            {tickerMetrics.activeDiscountCount > 0 && (
              <span className={`inline-flex items-center gap-1.5 shrink-0 ${isCompact ? 'hidden 2xl:inline-flex' : 'hidden xl:inline-flex'}`}>
                <span className="opacity-45" aria-hidden="true">·</span>
                <span className="font-semibold gm-shell-accent-text">
                  {tickerMetrics.activeDiscountCount} {t.activePromo}
                </span>
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
