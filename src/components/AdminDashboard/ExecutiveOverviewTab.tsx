import React from 'react';
import type { OmzetAnalyticsReport } from '../../types/index.ts';
import { InfoTooltip } from '../InfoTooltip.tsx';
import { ModularEcosystemPattern } from '../BrandPatterns';
import { useTranslation } from '../../i18n/I18nContext.tsx';
import { useThemeChartColors } from '../../styles/themeChartColors';
import {
  TrendingUp,
  Package,
  QrCode,
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  Building2,
  CalendarClock,
  ShieldAlert,
  Coins,
} from 'lucide-react';

interface ExecutiveOverviewTabProps {
  selectedStore?: string;
  omzetData: OmzetAnalyticsReport | null;
  inventoryMetrics: {
    lowStockCount: number;
    totalStockCount: number;
    totalValuationWAC: number;
  };
  onNavigateToInventory?: () => void;
}

export const ExecutiveOverviewTab: React.FC<ExecutiveOverviewTabProps> = ({
  selectedStore = 'CONSOLIDATED',
  omzetData,
  inventoryMetrics,
  onNavigateToInventory,
}) => {
  const { dict, formatRp, formatNumber } = useTranslation();
  const chartColors = useThemeChartColors();
  const t = dict.overview;

  const isConsolidated = !selectedStore || selectedStore === 'CONSOLIDATED' || selectedStore === 'ALL';
  const storeSlice = !isConsolidated
    ? omzetData?.storeBreakdown?.find((s) => s.storeId === selectedStore)
    : undefined;

  const scopedOmzetMTD = storeSlice ? storeSlice.omzet : isConsolidated ? omzetData?.totalRevenueMTD ?? 0 : 0;
  const scopedDailyTurnover = Math.round(scopedOmzetMTD / 30);
  const scopedOrders = storeSlice ? storeSlice.orderCount : isConsolidated ? omzetData?.totalOrders ?? 0 : 0;
  const scopedAvgBasket = scopedOrders > 0 ? Math.round(scopedOmzetMTD / scopedOrders) : isConsolidated ? omzetData?.averageBasketValue ?? 0 : 0;
  const momGrowth = scopedOmzetMTD > 0 ? omzetData?.momGrowthPercent ?? 0 : 0;
  const wowGrowth = scopedOmzetMTD > 0 ? omzetData?.wowGrowthPercent ?? 0 : 0;
  const qrisConversion = scopedOmzetMTD > 0 ? omzetData?.qrisMetrics?.conversionRatePercent ?? 0 : 0;
  const qrisSettled = scopedOmzetMTD > 0 ? omzetData?.qrisMetrics?.settledCount ?? 0 : 0;
  const qrisAttempts = scopedOmzetMTD > 0 ? omzetData?.qrisMetrics?.totalAttempts ?? 0 : 0;
  const qrisAvgSec = scopedOmzetMTD > 0 ? omzetData?.qrisMetrics?.averageSettlementSeconds ?? 0 : 0;

  const visibleStores = isConsolidated
    ? omzetData?.storeBreakdown || []
    : (omzetData?.storeBreakdown || []).filter((s) => s.storeId === selectedStore);

  const b2cShare = omzetData?.b2bVsB2cSplit?.b2cSharePercent ?? 0;
  const b2bShare = omzetData?.b2bVsB2cSplit?.b2bSharePercent ?? 0;
  const b2cRevenue = omzetData?.b2bVsB2cSplit?.b2cRevenue ?? 0;
  const b2bRevenue = omzetData?.b2bVsB2cSplit?.b2bRevenue ?? 0;
  const b2cOrders = omzetData?.b2bVsB2cSplit?.b2cOrders ?? 0;
  const b2bOrders = omzetData?.b2bVsB2cSplit?.b2bOrdersCount ?? 0;

  const arTotal = omzetData?.arAgingSummary?.totalArIDR ?? 0;
  const arCurrent = omzetData?.arAgingSummary?.currentIDR ?? 0;
  const ar31to60 = omzetData?.arAgingSummary?.days31to60IDR ?? 0;
  const ar60Plus = omzetData?.arAgingSummary?.overdue60PlusIDR ?? 0;
  const arOverdueCount = omzetData?.arAgingSummary?.overdueAccountsCount ?? 0;

  const informalCost = omzetData?.informalLandedCostSummary?.totalAbsorbedIDR ?? 0;
  const informalVouchers = omzetData?.informalLandedCostSummary?.voucherCount ?? 0;

  const cardClass =
    'gm-theme-card bg-[var(--theme-card-bg)] dark:bg-[#0B1714] border border-[var(--theme-border)] dark:border-[#1A312A]/80 shadow-sm text-[#0F172A] dark:text-slate-100 rounded-2xl';
  const kpiCardClass =
    `${cardClass} relative overflow-hidden p-5 transition-all duration-200 hover:border-[var(--theme-primary)]/40 hover:shadow-md`;
  const subCardClass =
    'gm-theme-subcard bg-[var(--theme-surface)]/70 dark:bg-[#0F1F1B]/80 border border-[var(--theme-border)] dark:border-[#1A312A]/80 text-[#0F172A] dark:text-slate-100 rounded-xl shadow-xs';
  const textTitle = 'text-[#0F172A] dark:text-slate-100';
  const textMuted = 'text-slate-500 dark:text-slate-400';
  const tableHeaderClass =
    'gm-theme-thead border-b border-[var(--theme-border)] dark:border-[#1A312A]/80 bg-[var(--theme-surface)]/75 dark:bg-[#0B1714]/90 text-slate-600 dark:text-slate-300 font-semibold uppercase text-[10px]';

  return (
    <div className="space-y-6">
      {/* KPI Stat Cards — Synchronized with live branch-scoped data */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={kpiCardClass}>
          <ModularEcosystemPattern variant="kpi-micro" className="absolute -top-2 -right-2 w-24 h-24 z-0" />
          <div className="relative z-10">
            <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
              <span>{t.grossRevenueMtd}</span>
              <span className="p-1.5 gm-theme-pill border rounded-lg shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className={`mt-2.5 text-xl xl:text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
              {formatRp(scopedOmzetMTD)}
            </div>
            <div className="mt-2 space-y-0.5 text-[11.5px]">
              <div className="inline-flex items-center text-[#16A34A] dark:text-emerald-400 font-semibold font-mono whitespace-nowrap">
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                <span>{formatRp(scopedDailyTurnover)}{dict.ticker.perDay}</span>
              </div>
              <div className={`${textMuted} font-mono text-[11px] whitespace-nowrap`}>
                {momGrowth >= 0 ? `+${momGrowth}%` : `${momGrowth}%`} MoM · {wowGrowth >= 0 ? `+${wowGrowth}%` : `${wowGrowth}%`} WoW
              </div>
            </div>
          </div>
        </div>

        <div className={kpiCardClass}>
          <ModularEcosystemPattern variant="kpi-micro" className="absolute -top-2 -right-2 w-24 h-24 z-0" />
          <div className="relative z-10">
            <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
              <span>{t.totalPaidTx}</span>
              <span className="p-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg shrink-0">
                <Package className="w-4 h-4" />
              </span>
            </div>
            <div className={`mt-2.5 text-xl xl:text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
              {formatNumber(scopedOrders)}
            </div>
            <div className={`mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] ${textMuted}`}>
              <span className="whitespace-nowrap">{t.avgReceipt}</span>
              <span className={`font-semibold font-mono whitespace-nowrap ${textTitle}`}>
                {formatRp(scopedAvgBasket)}
              </span>
            </div>
          </div>
        </div>

        <div className={kpiCardClass}>
          <ModularEcosystemPattern variant="kpi-micro" className="absolute -top-2 -right-2 w-24 h-24 z-0" />
          <div className="relative z-10">
            <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
              <span>{t.qrisSuccess}</span>
              <span className="p-1.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg shrink-0">
                <QrCode className="w-4 h-4" />
              </span>
            </div>
            <div className={`mt-2.5 text-xl xl:text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
              {qrisConversion}%
            </div>
            <div className={`mt-2 space-y-0.5 text-[11.5px] ${textMuted}`}>
              <div className="text-purple-600 dark:text-purple-400 font-semibold font-mono whitespace-nowrap">
                {formatNumber(qrisSettled)} / {formatNumber(qrisAttempts)} {t.settled}
              </div>
              <div className="text-[11px] font-mono whitespace-nowrap">
                {t.avgSeconds} {qrisAvgSec} {t.secUnit}
              </div>
            </div>
          </div>
        </div>

        <div className={kpiCardClass}>
          <ModularEcosystemPattern variant="kpi-micro" className="absolute -top-2 -right-2 w-24 h-24 z-0" />
          <div className="relative z-10">
            <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
              <span>{t.inventoryValue}</span>
              <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
            </div>
            <div className={`mt-2.5 text-xl xl:text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums whitespace-nowrap`}>
              {formatRp(inventoryMetrics.totalValuationWAC)}
            </div>
            <div className="mt-2 space-y-0.5 text-[11.5px]">
              <div className={`font-semibold whitespace-nowrap ${inventoryMetrics.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}`}>
                {inventoryMetrics.lowStockCount} {t.lowStockCount}
              </div>
              <div className={`${textMuted} font-mono text-[11px] whitespace-nowrap`}>
                {formatNumber(inventoryMetrics.totalStockCount)} {dict.common.units}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Revenue by Branch & Category */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={`lg:col-span-2 ${cardClass} p-4 sm:p-5`}>
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <h2 className={`text-base font-bold ${textTitle}`}>{t.revenueByBranch}</h2>
              <InfoTooltip text={t.revenueByBranchTip} />
            </div>
            <span className="gm-theme-pill text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap">
              {visibleStores.length} {t.branchesCount}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="overview-revenue-by-branch-table">
              <thead>
                <tr className={tableHeaderClass}>
                  <th className="py-2 px-2.5 whitespace-nowrap">{t.colBranch}</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">{t.colCity}</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-right">{t.colTransactions}</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-right">{t.colRevenue}</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">{t.colShare}</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">{t.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border)] dark:divide-[#1A312A]/80">
                {visibleStores.map((store) => (
                  <tr key={store.storeId} className="transition-colors hover:bg-[var(--theme-surface)]/70 dark:hover:bg-white/[0.03]">
                    <td
                      className={`py-2.5 px-2.5 font-semibold whitespace-nowrap max-w-[180px] truncate ${textTitle}`}
                      title={store.storeName}
                    >
                      {store.storeName}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {store.city}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#0F172A] dark:text-slate-200 font-mono tabular-nums text-right whitespace-nowrap">
                      {formatNumber(store.orderCount)}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono tabular-nums font-semibold text-[#0F172A] dark:text-slate-100 text-right whitespace-nowrap">
                      {formatRp(store.omzet)}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-14 h-1.5 rounded-full overflow-hidden shrink-0 bg-slate-200/80 dark:bg-slate-800/80"
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${store.sharePercent}%`, backgroundColor: chartColors.primary }}
                          />
                        </div>
                        <span className={`text-[11px] ${textMuted} font-mono tabular-nums`}>{store.sharePercent}%</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <span
                        data-status-badge="success"
                        className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#16A34A]/10 text-[#16A34A] dark:text-emerald-300 border border-[#16A34A]/25"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                        {t.statusOpen}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category Distribution */}
        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <h2 className={`text-base font-bold ${textTitle}`}>{t.salesByCategory}</h2>
            <InfoTooltip text={t.salesByCategoryTip} />
          </div>

          <div className="space-y-3">
            {(omzetData?.categoryBreakdown || []).map((cat, idx) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className={`${textTitle} font-medium`}>{cat.label}</span>
                  <span className="gm-theme-link font-mono font-semibold tabular-nums">{cat.sharePercent}%</span>
                </div>
                <div className="w-full bg-slate-200/80 dark:bg-slate-800/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${cat.sharePercent}%`,
                      backgroundColor: chartColors.series[idx % chartColors.series.length],
                    }}
                  />
                </div>
                <div className={`flex justify-between text-[11px] ${textMuted}`}>
                  <span>{formatNumber(cat.unitsSold)} {t.sold}</span>
                  <span className={`font-mono font-semibold ${textTitle}`}>{formatRp(cat.omzet)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Channel Split, AR Aging & Informal Landed Cost */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 gm-theme-link" />
            <h2 className={`text-base font-bold ${textTitle}`}>{t.retailVsWholesale}</h2>
            <InfoTooltip text={t.retailVsWholesaleTip} />
          </div>

          <div className="space-y-1.5">
            <div className="h-3 w-full bg-slate-200/80 dark:bg-slate-800/80 rounded-full overflow-hidden flex">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${b2cShare}%`, backgroundColor: chartColors.primary }}
              />
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${b2bShare}%`, backgroundColor: chartColors.accent }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono">
              <span className="gm-theme-link font-semibold">{t.retail}: {b2cShare}%</span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">{t.wholesale}: {b2bShare}%</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className={`${subCardClass} p-3`}>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">{t.retailB2c}</div>
              <div className={`text-sm font-bold font-mono ${textTitle} mt-0.5`}>{formatRp(b2cRevenue)}</div>
              <div className={`text-[10px] ${textMuted} mt-1`}>{b2cOrders} {t.txUnit}</div>
            </div>
            <div className={`${subCardClass} p-3`}>
              <div className="text-[10px] font-semibold text-indigo-600 uppercase">{t.wholesaleB2b}</div>
              <div className="text-sm font-bold font-mono text-indigo-700 dark:text-indigo-400 mt-0.5">
                {formatRp(b2bRevenue)}
              </div>
              <div className={`text-[10px] ${textMuted} mt-1`}>{b2bOrders} {t.deliveriesUnit}</div>
            </div>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className={`text-base font-bold ${textTitle}`}>{t.arAgingTitle}</h2>
            </div>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300">
              {arOverdueCount} {t.overdue}
            </span>
          </div>

          <div>
            <div className={`text-xs ${textMuted}`}>{t.totalActiveAr}</div>
            <div className={`text-xl font-bold font-mono ${textTitle} mt-0.5`}>{formatRp(arTotal)}</div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40">
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">{t.current030}</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatRp(arCurrent)}</span>
            </div>
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-800/40">
              <span className="font-semibold text-amber-800 dark:text-amber-300">{t.days3160}</span>
              <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{formatRp(ar31to60)}</span>
            </div>
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/50 dark:border-rose-800/40">
              <span className="font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                {t.over60Days}
              </span>
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{formatRp(ar60Plus)}</span>
            </div>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 gm-theme-link" />
            <h2 className={`text-base font-bold ${textTitle}`}>{t.informalCostTitle}</h2>
            <InfoTooltip text={t.informalCostTip} />
          </div>

          <div>
            <div className={`text-xs ${textMuted}`}>{t.totalAbsorbedCost}</div>
            <div className={`text-xl font-bold font-mono ${textTitle} mt-0.5`}>
              {formatRp(informalCost)}
            </div>
          </div>

          <div className={`${subCardClass} p-3 text-xs space-y-2`}>
            <div className="flex justify-between items-center">
              <span className={textMuted}>{t.pettyCashVouchers}</span>
              <span className={`font-mono font-bold ${textTitle}`}>{informalVouchers} {t.documentsUnit}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className={`${cardClass} p-5`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className={`text-base font-bold ${textTitle}`}>{t.topProducts}</h2>
            <InfoTooltip text={t.topProductsTip} />
          </div>
          {onNavigateToInventory && (
            <button
              onClick={onNavigateToInventory}
              className="text-xs gm-theme-link hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              {t.viewWarehouseStock}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {(omzetData?.topSkus || []).map((sku, idx) => (
            <div key={`${sku.sku}-${idx}`} className={`${subCardClass} p-3.5 space-y-1.5`}>
              <span className={`text-[10px] font-mono ${textMuted}`}>{sku.sku}</span>
              <h3 className={`text-xs font-bold ${textTitle} line-clamp-1`}>{sku.productName}</h3>
              <p className={`text-[11px] ${textMuted}`}>{sku.unitsSold} {t.sold}</p>
              <p className={`text-xs font-mono font-bold ${textTitle}`}>{formatRp(sku.revenue)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
