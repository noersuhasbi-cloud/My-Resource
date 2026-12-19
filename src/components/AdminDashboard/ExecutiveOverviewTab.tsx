import React from 'react';
import type { OmzetAnalyticsReport } from '../../types/index.ts';
import { formatIDR } from '../../utils/formatters';
import { InfoTooltip } from '../InfoTooltip.tsx';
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
  const isConsolidated = !selectedStore || selectedStore === 'CONSOLIDATED' || selectedStore === 'ALL';
  const storeSlice = !isConsolidated
    ? omzetData?.storeBreakdown?.find((s) => s.storeId === selectedStore)
    : undefined;

  const scopedOmzetMTD = storeSlice ? storeSlice.omzet : omzetData?.totalRevenueMTD ?? 0;
  const scopedDailyTurnover = Math.round(scopedOmzetMTD / 30);
  const scopedOrders = storeSlice ? storeSlice.orderCount : omzetData?.totalOrders ?? 0;
  const scopedAvgBasket = scopedOrders > 0 ? Math.round(scopedOmzetMTD / scopedOrders) : omzetData?.averageBasketValue ?? 0;
  const momGrowth = omzetData?.momGrowthPercent ?? 0;
  const wowGrowth = omzetData?.wowGrowthPercent ?? 0;
  const qrisConversion = omzetData?.qrisMetrics?.conversionRatePercent ?? 0;
  const qrisSettled = omzetData?.qrisMetrics?.settledCount ?? 0;
  const qrisAttempts = omzetData?.qrisMetrics?.totalAttempts ?? 0;
  const qrisAvgSec = omzetData?.qrisMetrics?.averageSettlementSeconds ?? 0;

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
    'bg-white dark:bg-[#12141C] border border-gray-200/90 dark:border-slate-800/80 shadow-[0_4px_12px_rgba(0,0,0,0.03)] text-gray-900 dark:text-slate-100 rounded-2xl';
  const subCardClass =
    'bg-white dark:bg-[#090A0F]/80 border border-gray-200 dark:border-slate-800/80 text-gray-900 dark:text-slate-100 rounded-xl shadow-xs';
  const textTitle = 'text-gray-900 dark:text-slate-100';
  const textMuted = 'text-gray-500 dark:text-slate-400';
  const tableHeaderClass =
    'border-b border-gray-200 dark:border-slate-800/80 bg-gray-50/70 dark:bg-[#090A0F] text-gray-500 dark:text-slate-400 font-semibold uppercase text-[10px]';

  return (
    <div className="space-y-6">
      {/* KPI Stat Cards — Synchronized with live branch-scoped data */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${cardClass} p-5`}>
          <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
            <span>Omzet Kotor (Bulan Ini)</span>
            <span className="p-1.5 bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-400 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className={`mt-3 text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
            {formatIDR(scopedOmzetMTD)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
              <ArrowUpRight className="w-3.5 h-3.5" />
              {formatIDR(scopedDailyTurnover)}/hari
            </span>
            <span className={textMuted}>•</span>
            <span className={textMuted}>
              {momGrowth >= 0 ? `+${momGrowth}%` : `${momGrowth}%`} MoM ({wowGrowth >= 0 ? `+${wowGrowth}%` : `${wowGrowth}%`} WoW)
            </span>
          </div>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
            <span>Total Transaksi Lunas</span>
            <span className="p-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
              <Package className="w-4 h-4" />
            </span>
          </div>
          <div className={`mt-3 text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
            {scopedOrders.toLocaleString('id-ID')}
          </div>
          <div className={`mt-2 flex items-center gap-2 text-xs ${textMuted}`}>
            <span>Rata-rata Struk:</span>
            <span className={`font-semibold font-mono ${textTitle}`}>
              {formatIDR(scopedAvgBasket)}
            </span>
          </div>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
            <span>Keberhasilan QRIS</span>
            <span className="p-1.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg">
              <QrCode className="w-4 h-4" />
            </span>
          </div>
          <div className={`mt-3 text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
            {qrisConversion}%
          </div>
          <div className={`mt-2 flex items-center gap-2 text-xs ${textMuted}`}>
            <span className="text-purple-600 dark:text-purple-400 font-medium font-mono">
              {qrisSettled} / {qrisAttempts} lunas
            </span>
            <span>•</span>
            <span>Rata-rata {qrisAvgSec} dtk</span>
          </div>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className={`flex items-center justify-between ${textMuted} text-xs font-medium`}>
            <span>Nilai Persediaan</span>
            <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className={`mt-3 text-2xl font-bold ${textTitle} tracking-tight font-mono tabular-nums`}>
            {formatIDR(inventoryMetrics.totalValuationWAC)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className={`font-semibold ${inventoryMetrics.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}`}>
              {inventoryMetrics.lowStockCount} stok menipis
            </span>
            <span className={textMuted}>•</span>
            <span className={textMuted}>{inventoryMetrics.totalStockCount.toLocaleString('id-ID')} unit</span>
          </div>
        </div>
      </div>

      {/* Omzet per Cabang & Kategori */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`lg:col-span-2 ${cardClass} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className={`text-base font-bold ${textTitle}`}>Omzet per Cabang</h2>
              <InfoTooltip text="Perbandingan transaksi dan pendapatan masing-masing cabang." />
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-300 rounded-lg border border-emerald-500/20">
              {visibleStores.length} Cabang
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={tableHeaderClass}>
                  <th className="py-2.5 px-3">Cabang</th>
                  <th className="py-2.5 px-3">Kota</th>
                  <th className="py-2.5 px-3">Transaksi</th>
                  <th className="py-2.5 px-3">Omzet (IDR)</th>
                  <th className="py-2.5 px-3">Kontribusi</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {visibleStores.map((store) => (
                  <tr key={store.storeId} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/60">
                    <td className={`py-3 px-3 font-semibold ${textTitle}`}>{store.storeName}</td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{store.city}</td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-mono">{store.orderCount}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-[#0F4C3A] dark:text-emerald-400">
                      {formatIDR(store.omzet)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#0F4C3A] dark:bg-emerald-500 h-full rounded-full"
                            style={{ width: `${store.sharePercent}%` }}
                          />
                        </div>
                        <span className={`text-[11px] ${textMuted} font-mono`}>{store.sharePercent}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Buka
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Distribusi Kategori */}
        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <h2 className={`text-base font-bold ${textTitle}`}>Penjualan per Kategori</h2>
            <InfoTooltip text="Proporsi omzet berdasarkan kategori produk." />
          </div>

          <div className="space-y-3">
            {(omzetData?.categoryBreakdown || []).map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className={`${textTitle} font-medium`}>{cat.label}</span>
                  <span className="text-[#0F4C3A] dark:text-emerald-400 font-mono font-semibold">{cat.sharePercent}%</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#0F4C3A] dark:bg-emerald-500 h-full rounded-full"
                    style={{ width: `${cat.sharePercent}%` }}
                  />
                </div>
                <div className={`flex justify-between text-[11px] ${textMuted}`}>
                  <span>{cat.unitsSold.toLocaleString('id-ID')} terjual</span>
                  <span className="font-mono">{formatIDR(cat.omzet)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ringkasan Kanal, Piutang & Biaya Bongkar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className={`text-base font-bold ${textTitle}`}>Porsi Ritel vs Grosir</h2>
            <InfoTooltip text="Perbandingan omzet pelanggan eceran (B2C) dan grosir (B2B)." />
          </div>

          <div className="space-y-1.5">
            <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex">
              <div className="bg-emerald-600 dark:bg-emerald-500 h-full" style={{ width: `${b2cShare}%` }} />
              <div className="bg-indigo-600 dark:bg-indigo-500 h-full" style={{ width: `${b2bShare}%` }} />
            </div>
            <div className="flex justify-between text-[11px] font-mono">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Ritel: {b2cShare}%</span>
              <span className="text-indigo-700 dark:text-indigo-400 font-semibold">Grosir: {b2bShare}%</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className={`${subCardClass} p-3`}>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Ritel (B2C)</div>
              <div className={`text-sm font-bold font-mono ${textTitle} mt-0.5`}>{formatIDR(b2cRevenue)}</div>
              <div className={`text-[10px] ${textMuted} mt-1`}>{b2cOrders} transaksi</div>
            </div>
            <div className={`${subCardClass} p-3`}>
              <div className="text-[10px] font-semibold text-indigo-600 uppercase">Grosir (B2B)</div>
              <div className="text-sm font-bold font-mono text-indigo-700 dark:text-indigo-400 mt-0.5">
                {formatIDR(b2bRevenue)}
              </div>
              <div className={`text-[10px] ${textMuted} mt-1`}>{b2bOrders} pengiriman</div>
            </div>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className={`text-base font-bold ${textTitle}`}>Umur Piutang Grosir</h2>
            </div>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300">
              {arOverdueCount} Jatuh Tempo
            </span>
          </div>

          <div>
            <div className={`text-xs ${textMuted}`}>Total Piutang Berjalan</div>
            <div className={`text-xl font-bold font-mono ${textTitle} mt-0.5`}>{formatIDR(arTotal)}</div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40">
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">Lancar (0–30 Hari)</span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatIDR(arCurrent)}</span>
            </div>
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-800/40">
              <span className="font-semibold text-amber-800 dark:text-amber-300">31–60 Hari</span>
              <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{formatIDR(ar31to60)}</span>
            </div>
            <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/50 dark:border-rose-800/40">
              <span className="font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                Lewat 60 Hari
              </span>
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{formatIDR(ar60Plus)}</span>
            </div>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-4`}>
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className={`text-base font-bold ${textTitle}`}>Biaya Bongkar &amp; Retribusi</h2>
            <InfoTooltip text="Biaya tenaga bongkar dan retribusi pasar yang dimasukkan ke harga pokok persediaan." />
          </div>

          <div>
            <div className={`text-xs ${textMuted}`}>Total Biaya Masuk Persediaan</div>
            <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatIDR(informalCost)}
            </div>
          </div>

          <div className={`${subCardClass} p-3 text-xs space-y-2`}>
            <div className="flex justify-between items-center">
              <span className={textMuted}>Voucher Kas Kecil:</span>
              <span className={`font-mono font-bold ${textTitle}`}>{informalVouchers} dokumen</span>
            </div>
          </div>
        </div>
      </div>

      {/* Produk Terlaris */}
      <div className={`${cardClass} p-5`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className={`text-base font-bold ${textTitle}`}>Produk Terlaris</h2>
            <InfoTooltip text="Daftar produk dengan kontribusi penjualan tertinggi." />
          </div>
          {onNavigateToInventory && (
            <button
              onClick={onNavigateToInventory}
              className="text-xs text-[#0F4C3A] dark:text-emerald-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              Lihat Stok &amp; Gudang
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {(omzetData?.topSkus || []).map((sku, idx) => (
            <div key={`${sku.sku}-${idx}`} className={`${subCardClass} p-3.5 space-y-1.5`}>
              <span className={`text-[10px] font-mono ${textMuted}`}>{sku.sku}</span>
              <h3 className={`text-xs font-bold ${textTitle} line-clamp-1`}>{sku.productName}</h3>
              <p className={`text-[11px] ${textMuted}`}>{sku.unitsSold} terjual</p>
              <p className="text-xs font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{formatIDR(sku.revenue)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
