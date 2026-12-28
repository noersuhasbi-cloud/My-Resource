import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Handshake, HelpCircle, RefreshCw, RotateCcw } from 'lucide-react';
import type { ConsignmentLedgerEntry, InventoryBatch, StaffShiftSession } from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { normalizeEnterpriseRole } from '../../utils/rbac';
import { useI18n } from '../../i18n/I18nContext';

interface ConsignmentSettlementPanelProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  activeStaffSession?: StaffShiftSession | null;
  onSettled?: () => void;
  onShowToast?: (title: string, message: string) => void;
}

export const ConsignmentSettlementPanel: React.FC<ConsignmentSettlementPanelProps> = ({
  theme,
  selectedStore,
  activeStaffSession,
  onSettled,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { t } = useI18n();
  const canSettleConsignment =
    !activeStaffSession ||
    ['admin', 'coo', 'super_admin'].includes(normalizeEnterpriseRole(activeStaffSession.userRole));
  const [loading, setLoading] = useState(true);
  const [settlingSupplier, setSettlingSupplier] = useState<string | null>(null);
  const [returningBatchId, setReturningBatchId] = useState<string | null>(null);
  const [data, setData] = useState<{
    summary: {
      unsettledPayableIDR: number;
      settledTotalIDR: number;
      totalStoreCommissionIDR: number;
      totalUnsoldUnits: number;
      activeBatchesCount: number;
    };
    suppliers: string[];
    activeStock: InventoryBatch[];
    salesLedger: ConsignmentLedgerEntry[];
  }>({
    summary: {
      unsettledPayableIDR: 0,
      settledTotalIDR: 0,
      totalStoreCommissionIDR: 0,
      totalUnsoldUnits: 0,
      activeBatchesCount: 0,
    },
    suppliers: [],
    activeStock: [],
    salesLedger: [],
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getConsignmentDashboard(selectedStore);
      setData(res);
    } catch (err: any) {
      onShowToast?.('Consignment Load Failed', err?.message || 'Unable to load consignment ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedStore]);

  const handleSettleSupplier = async (supplierName: string) => {
    setSettlingSupplier(supplierName);
    try {
      const res = await apiClient.settleConsignmentSupplier({ supplierName });
      onShowToast?.('Consignment Settled to Vendor Bill', res.message);
      await loadData();
      onSettled?.();
    } catch (err: any) {
      onShowToast?.('Settlement Failed', err?.message || 'Could not settle supplier consignment.');
    } finally {
      setSettlingSupplier(null);
    }
  };

  const handleReturnUnsold = async (batch: InventoryBatch) => {
    setReturningBatchId(batch.batchId);
    try {
      const res = await apiClient.returnConsignmentStockRtv({
        batchId: batch.batchId,
        quantity: batch.currentStock,
        reason: 'Unsold Titip Jual Return to UMKM Partner',
      });
      onShowToast?.('Consignment RTV Returned', res.message);
      await loadData();
      onSettled?.();
    } catch (err: any) {
      onShowToast?.('RTV Return Failed', err?.message || 'Could not return unsold stock.');
    } finally {
      setReturningBatchId(null);
    }
  };

  const unsettledBySupplier = data.suppliers
    .map((sup) => {
      const rows = data.salesLedger.filter((l) => l.supplierName === sup && l.status === 'UNSETTLED');
      return {
        supplierName: sup,
        count: rows.length,
        payableIDR: rows.reduce((s, r) => s + r.payableToVendorIDR, 0),
      };
    })
    .filter((s) => s.count > 0);

  return (
    <div className="space-y-3.5">
      {/* Slim Single-Row Header (~42px) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Handshake className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <h3 className={`text-sm sm:text-base font-bold tracking-tight truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {t('compactModules.consignment.title')}
          </h3>
          <div className="relative group shrink-0">
            <button
              type="button"
              aria-label={t('compactModules.consignment.infoAria')}
              title={t('compactModules.consignment.infoTooltip')}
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
              {t('compactModules.consignment.infoTooltip')}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          title={t('compactModules.consignment.refreshTooltip')}
          aria-label={t('compactModules.consignment.refreshTooltip')}
          className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0 ${
            isLight
              ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
              : 'bg-[#091210] border-emerald-950/90 text-slate-300 hover:bg-[#10211C]'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Compact 1-Row 4-Column KPI Strip (~58px) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiUnsettledLiability')}
          </div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap text-amber-600 dark:text-amber-400 mt-0.5">
            {formatIDR(data.summary.unsettledPayableIDR)}
          </div>
          <div className={`text-[11px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiUnsettledSub')}
          </div>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiStoreMargin')}
          </div>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-400 mt-0.5">
            {formatIDR(data.summary.totalStoreCommissionIDR)}
          </div>
          <div className={`text-[11px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiStoreMarginSub')}
          </div>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiSettledBills')}
          </div>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {formatIDR(data.summary.settledTotalIDR)}
          </div>
          <div className={`text-[11px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiSettledSub')}
          </div>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <div className={`text-[11px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiUnsoldStock')}
          </div>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {data.summary.totalUnsoldUnits} u ({data.summary.activeBatchesCount} lots)
          </div>
          <div className={`text-[11px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.kpiUnsoldSub')}
          </div>
        </div>
      </div>

      {/* Pending Settlements by Supplier */}
      {unsettledBySupplier.length > 0 && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'bg-amber-50/75 border-amber-200/90' : 'bg-amber-500/5 border-amber-500/20'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
              {t('compactModules.consignment.pendingBarTitle')} (DR 2015 / CR 2010)
            </div>
            <div className={`text-[11px] ${isLight ? 'text-amber-800/80' : 'text-amber-300/70'}`}>
              {t('compactModules.consignment.pendingBarSub')}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unsettledBySupplier.map((sup) => (
              <button
                key={sup.supplierName}
                type="button"
                disabled={settlingSupplier === sup.supplierName || !canSettleConsignment}
                onClick={() => handleSettleSupplier(sup.supplierName)}
                className="h-8 px-3 rounded-lg bg-[#0F4C3A] hover:bg-[#0c3d2e] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {settlingSupplier === sup.supplierName
                    ? t('compactModules.consignment.btnSettling')
                    : `${t('compactModules.consignment.btnCreateApBill')}: ${sup.supplierName} (${sup.count} · ${formatIDR(sup.payableIDR)})`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Unsold Consignment Batches */}
      <div
        className={`rounded-xl border overflow-hidden ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
        }`}
      >
        <div
          className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
            isLight ? 'bg-[#EFF4F1] border-[#D1DCD6]' : 'bg-[#091210] border-emerald-950/80'
          }`}
        >
          <span className={`text-xs font-bold ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {t('compactModules.consignment.sectionStockTitle')} ({data.activeStock.length})
          </span>
          <span className={`text-[11px] hidden sm:inline truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.consignment.sectionStockSub')}
          </span>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="gm-compact-table w-full min-w-[680px] text-xs text-left">
            <thead
              className={`border-b text-[10.5px] uppercase font-semibold tracking-wider ${
                isLight ? 'bg-[#EFF4F1] border-[#D1DCD6] text-[#4F635B]' : 'bg-[#091210] border-emerald-950/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="px-3 py-2 whitespace-nowrap">{t('compactModules.consignment.colProductSku')}</th>
                <th className="px-3 py-2 whitespace-nowrap">{t('compactModules.consignment.colVendor')}</th>
                <th className="px-3 py-2 whitespace-nowrap">Outlet / Lot</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colUnsold')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colMarginSplit')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colAction')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
              {data.activeStock.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`px-3 py-6 text-center text-xs ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    {t('compactModules.consignment.emptyStock')}
                  </td>
                </tr>
              ) : (
                data.activeStock.map((b) => (
                  <tr
                    key={b.batchId}
                    className={`transition-colors ${isLight ? 'hover:bg-[#EFF4F1]/80' : 'hover:bg-[#10211C]/70'}`}
                  >
                    <td className="px-3 py-2">
                      <div className={`font-semibold leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                        {b.productName}
                      </div>
                      <div className={`font-mono text-[10.5px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        {b.sku}
                      </div>
                    </td>
                    <td className={`px-3 py-2 whitespace-nowrap ${isLight ? 'text-[#2F443C]' : 'text-slate-200'}`}>
                      {b.consignmentSupplier || b.supplierName}
                    </td>
                    <td className={`px-3 py-2 font-mono text-[11px] whitespace-nowrap ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                      {b.storeName} · {b.lotNumber}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono font-bold tabular-nums whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {b.currentStock}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                      {b.consignmentCommissionPercent ?? 20}%
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {b.currentStock > 0 ? (
                        <button
                          type="button"
                          disabled={returningBatchId === b.batchId || !canSettleConsignment}
                          onClick={() => handleReturnUnsold(b)}
                          className="h-7 px-2.5 rounded-md border border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 disabled:opacity-50 disabled:cursor-not-allowed text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3 h-3 shrink-0" />
                          <span>{returningBatchId === b.batchId ? '...' : t('compactModules.consignment.btnRtv')}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] opacity-50">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Consignment Sales Ledger */}
      <div
        className={`rounded-xl border overflow-hidden ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
        }`}
      >
        <div
          className={`px-3.5 py-2 border-b text-xs font-bold ${
            isLight ? 'bg-[#EFF4F1] border-[#D1DCD6] text-[#1A2822]' : 'bg-[#091210] border-emerald-950/80 text-slate-100'
          }`}
        >
          {t('compactModules.consignment.sectionLogsTitle')} ({data.salesLedger.length})
        </div>
        <div className="w-full overflow-x-auto">
          <table className="gm-compact-table w-full min-w-[700px] text-xs text-left">
            <thead
              className={`border-b text-[10.5px] uppercase font-semibold tracking-wider ${
                isLight ? 'bg-[#EFF4F1] border-[#D1DCD6] text-[#4F635B]' : 'bg-[#091210] border-emerald-950/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="px-3 py-2 whitespace-nowrap">{t('compactModules.consignment.colSource')}</th>
                <th className="px-3 py-2 whitespace-nowrap">{t('compactModules.consignment.colProductSku')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colQtySold')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">Gross Sales</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colStoreMargin')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colVendorDue')}</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">{t('compactModules.consignment.colStatus')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
              {data.salesLedger.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`px-3 py-6 text-center text-xs ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    {t('compactModules.consignment.emptyLogs')}
                  </td>
                </tr>
              ) : (
                data.salesLedger.map((row) => (
                  <tr
                    key={row.id}
                    className={`transition-colors ${isLight ? 'hover:bg-[#EFF4F1]/80' : 'hover:bg-[#10211C]/70'}`}
                  >
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      <div className={`font-bold leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                        {row.referenceId}
                      </div>
                      <div className={`text-[10px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        {row.channel} · {row.storeName}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className={`font-semibold leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                        {row.productName}
                      </div>
                      <div className={`text-[10px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        {row.supplierName}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">{row.quantitySold}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatIDR(row.grossSalesIDR)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                      {formatIDR(row.storeMarginIDR)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono font-bold tabular-nums whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {formatIDR(row.payableToVendorIDR)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          row.status === 'SETTLED'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {row.status === 'SETTLED' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                        <span>
                          {row.status === 'SETTLED'
                            ? `${t('compactModules.consignment.statusSettled')}${row.vendorBillId ? ` (${row.vendorBillId})` : ''}`
                            : t('compactModules.consignment.statusPending')}
                        </span>
                      </span>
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
