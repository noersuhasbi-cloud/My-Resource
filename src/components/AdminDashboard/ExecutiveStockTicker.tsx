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
  onNavigateTab: (tab: AdminDashboardTab) => void;
}

export const ExecutiveStockTicker: React.FC<ExecutiveStockTickerProps> = ({
  selectedStore,
  omzetData,
  batches,
  storeOutlets,
  lowStockCount,
  totalStockCount,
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
      ? 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800/60'
      : tickerMetrics.warningCount > 0
      ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/60'
      : 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700/60';

  return (
    <div
      className="w-full bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-b border-emerald-200/80 dark:border-emerald-800/50 transition-colors"
      aria-label={t.ariaLabel}
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-extrabold tracking-tight text-[#0F4C3A] dark:text-[#22C55E]">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{t.dailySummary}</span>
          </span>

          <span className="text-emerald-400 dark:text-emerald-700" aria-hidden="true">
            |
          </span>

          <div className="inline-flex items-center gap-1.5">
            <span className="opacity-80 font-medium">{t.dailyTurnover}</span>
            <strong className="font-mono tabular-nums font-bold text-[#0F4C3A] dark:text-emerald-100">
              {formatRp(tickerMetrics.dailyTurnoverIDR)}{t.perDay}
            </strong>
            <span className="inline-flex items-center text-[11px] font-mono font-bold text-emerald-700 dark:text-[#22C55E]">
              <ArrowUpRight className="w-3 h-3" />
              {tickerMetrics.dodGrowth >= 0 ? `+${tickerMetrics.dodGrowth}%` : `${tickerMetrics.dodGrowth}%`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigateTab('fefo')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold transition-all duration-200 ease-out hover:opacity-95 cursor-pointer ${wasteBadgeClass}`}
            title={t.openFefoTitle}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>{t.wasteRisk}</span>
            <strong className="font-mono tabular-nums">
              {formatRp(tickerMetrics.wasteRiskIDR)}
            </strong>
            <span className="font-mono opacity-85">
              ({tickerMetrics.criticalCount} {t.criticalShort} · {tickerMetrics.warningCount} {t.warningShort})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="inline-flex items-center gap-2 text-[11px] font-medium hover:underline transition-all duration-200 ease-out cursor-pointer"
            title={t.openInventoryTitle}
          >
            <Warehouse className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-[#22C55E] shrink-0" />
            <span>
              {t.activeBranches}{' '}
              <strong className="font-mono tabular-nums">
                {tickerMetrics.openOutlets}/{tickerMetrics.totalOutlets}
              </strong>
            </span>
            <span className="opacity-60" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Boxes className="w-3 h-3 text-[#0F4C3A] dark:text-[#22C55E]" />
              {formatNumber(totalStockCount)} {dict.common.units} ({tickerMetrics.activeBatchesCount} {t.lots})
            </span>
            {lowStockCount > 0 && (
              <>
                <span className="opacity-60" aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  {lowStockCount} {t.lowStock}
                </span>
              </>
            )}
            {tickerMetrics.activeDiscountCount > 0 && (
              <>
                <span className="opacity-60" aria-hidden="true">·</span>
                <span className="font-semibold text-[#0F4C3A] dark:text-[#22C55E]">
                  {tickerMetrics.activeDiscountCount} {t.activePromo}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
