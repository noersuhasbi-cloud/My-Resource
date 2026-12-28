import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type {
  CoretaxExportRow,
  CustomerRmaRecord,
  PphWithholdingRecord,
  PphWithholdingType,
  RmaDisposition,
  RmaRefundMethod,
  RmaSourceChannel,
  VendorRtvDebitNote,
  StaffShiftSession,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { normalizeEnterpriseRole } from '../../utils/rbac';
import { usePrint } from '../../context/PrintContext';
import { InfoTooltip } from '../InfoTooltip';

interface ComplianceAccountingPanelsProps {
  theme: 'light' | 'dark';
  mode: 'rma_rtv' | 'coretax_djp';
  selectedStore: string;
  activeStaffSession?: StaffShiftSession | null;
  enableB2BFeatures?: boolean;
  onRefreshData: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const ComplianceAccountingPanels: React.FC<ComplianceAccountingPanelsProps> = ({
  theme,
  mode,
  selectedStore,
  activeStaffSession,
  enableB2BFeatures = false,
  onRefreshData,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { triggerPrint } = usePrint();
  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canIssueRma =
    !activeStaffSession ||
    ['cashier', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canIssueRtv =
    !activeStaffSession ||
    ['purchasing', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);

  // Module 1: RMA & RTV state
  const [rmaList, setRmaList] = useState<CustomerRmaRecord[]>([]);
  const [rtvList, setRtvList] = useState<VendorRtvDebitNote[]>([]);
  const [rmaSources, setRmaSources] = useState<{
    posReceipts: any[];
    b2cOrders: any[];
    b2bOrders: any[];
  }>({ posReceipts: [], b2cOrders: [], b2bOrders: [] });

  const [sourceChannel, setSourceChannel] = useState<RmaSourceChannel>(enableB2BFeatures ? 'B2B' : 'POS');
  const [selectedSourceRef, setSelectedSourceRef] = useState<string>('');
  const [disposition, setDisposition] = useState<RmaDisposition>('RESTOCK_ATP');
  const [refundMethod, setRefundMethod] = useState<RmaRefundMethod>(enableB2BFeatures ? 'AR_REDUCTION' : 'CASH');
  const [rmaReason, setRmaReason] = useState<string>('Damaged carton / short-dated delivery return');
  const [isCreatingRma, setIsCreatingRma] = useState<boolean>(false);

  useEffect(() => {
    if (!enableB2BFeatures && sourceChannel === 'B2B') {
      setSourceChannel('POS');
      if (refundMethod === 'AR_REDUCTION') setRefundMethod('CASH');
    }
  }, [enableB2BFeatures, sourceChannel, refundMethod]);

  // RTV form
  const [rtvSku, setRtvSku] = useState<string>('SKU-PRD-002');
  const [rtvSupplier, setRtvSupplier] = useState<string>('PT Lembang Agro Sejahtera');
  const [rtvQty, setRtvQty] = useState<number>(5);
  const [rtvLot, setRtvLot] = useState<string>('BAT-202611-QC');
  const [rtvReason, setRtvReason] = useState<string>('QC Rejected on Receiving Dock (Cold Chain Breach)');
  const [isCreatingRtv, setIsCreatingRtv] = useState<boolean>(false);

  // Module 5: Coretax & PPh 22/23 state
  const [coretaxData, setCoretaxData] = useState<{
    generatedAt: string;
    summary: {
      totalRows: number;
      totalPpnKeluaranIDR: number;
      totalNotaReturPpnIDR: number;
      b2bMissingNpwpCount: number;
      sembakoExemptCount?: number;
      standardPpnCount?: number;
      pphTotalWithheldIDR?: number;
    };
    rows: CoretaxExportRow[];
    csvContent: string;
    xmlContent: string;
  } | null>(null);
  const [isLoadingCoretax, setIsLoadingCoretax] = useState<boolean>(false);
  const [npwpVerifyInput, setNpwpVerifyInput] = useState<string>('013084492007000');
  const [npwpCheckRes, setNpwpCheckRes] = useState<any>(null);

  const [pphRecords, setPphRecords] = useState<PphWithholdingRecord[]>([]);
  const [pphSummary, setPphSummary] = useState<{
    totalPph22IDR: number;
    totalPph23IDR: number;
    totalWithheldIDR: number;
  }>({ totalPph22IDR: 0, totalPph23IDR: 0, totalWithheldIDR: 0 });
  const [pphType, setPphType] = useState<PphWithholdingType>('PPH_22');
  const [pphCounterpartyName, setPphCounterpartyName] = useState<string>('');
  const [pphCounterpartyNpwp, setPphCounterpartyNpwp] = useState<string>('013084492007000');
  const [pphInvoiceRef, setPphInvoiceRef] = useState<string>('');
  const [pphGrossDppIDR, setPphGrossDppIDR] = useState<number>(10000000);
  const [pphNotes, setPphNotes] = useState<string>('Pemotongan PPh Instansi Pemerintah / Jasa Logistik');
  const [isSubmittingPph, setIsSubmittingPph] = useState<boolean>(false);

  const loadRmaRtvData = async () => {
    try {
      const [rmas, rtvs, sources] = await Promise.all([
        apiClient.getComplianceRmaList(selectedStore).catch(() => [] as CustomerRmaRecord[]),
        apiClient.getComplianceRtvList(selectedStore).catch(() => [] as VendorRtvDebitNote[]),
        apiClient.getComplianceRmaSources().catch(() => ({
          b2bOrders: [],
          b2cOrders: [],
          posReceipts: [],
        })),
      ]);
      setRmaList(rmas);
      setRtvList(rtvs);
      setRmaSources(sources);
      if (!selectedSourceRef) {
        const defaultRef =
          (enableB2BFeatures ? sources.b2bOrders[0]?.referenceId : undefined) ||
          sources.posReceipts[0]?.referenceId ||
          sources.b2cOrders[0]?.referenceId ||
          '';
        setSelectedSourceRef(defaultRef);
      }
    } catch (err) {
      console.error('Failed to load RMA/RTV records:', err);
    }
  };

  const loadCoretax = async () => {
    setIsLoadingCoretax(true);
    try {
      const [data, pphRes] = await Promise.all([
        apiClient.getCoretaxExport().catch(() => null),
        apiClient.getPphWithholdings().catch(() => ({
          records: [] as PphWithholdingRecord[],
          summary: { totalPph22IDR: 0, totalPph23IDR: 0, totalWithheldIDR: 0 },
        })),
      ]);
      setCoretaxData(data);
      setPphRecords(pphRes.records || []);
      setPphSummary(pphRes.summary || { totalPph22IDR: 0, totalPph23IDR: 0, totalWithheldIDR: 0 });
    } catch (err) {
      console.error('Failed to load Coretax export:', err);
    } finally {
      setIsLoadingCoretax(false);
    }
  };

  const handleSubmitPph = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pphCounterpartyName.trim() || !pphInvoiceRef.trim() || pphGrossDppIDR <= 0) {
      onShowToast('Form Incomplete', 'Nama rekanan, nomor invoice/PO, dan DPP wajib diisi.');
      return;
    }
    setIsSubmittingPph(true);
    try {
      const res = await apiClient.postPphWithholding({
        pphType,
        counterpartyName: pphCounterpartyName.trim(),
        counterpartyNpwp: pphCounterpartyNpwp.trim(),
        invoiceRef: pphInvoiceRef.trim(),
        grossDppIDR: Math.round(pphGrossDppIDR),
        notes: pphNotes.trim(),
      });
      onShowToast(
        'Bukti Potong PPh Tercatat',
        `${res.record.pphType.replace('_', ' ')} (${res.record.ratePercent}%) sebesar ${formatIDR(res.record.withheldAmountIDR)} dibukukan ke GL #1160 / #1200.`
      );
      setPphCounterpartyName('');
      setPphInvoiceRef('');
      await loadCoretax();
      onRefreshData();
    } catch (err: any) {
      onShowToast('PPh Withholding Error', err?.message || 'Gagal mencatat pemotongan PPh.');
    } finally {
      setIsSubmittingPph(false);
    }
  };

  useEffect(() => {
    if (mode === 'rma_rtv') loadRmaRtvData();
    if (mode === 'coretax_djp') loadCoretax();
  }, [mode, selectedStore]);

  const activeSourceList =
    sourceChannel === 'B2B'
      ? rmaSources.b2bOrders
      : sourceChannel === 'B2C'
      ? rmaSources.b2cOrders
      : rmaSources.posReceipts;

  const selectedOrderObj =
    activeSourceList.find((s) => s.referenceId === selectedSourceRef) || activeSourceList[0];

  const handleSubmitRma = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderObj || !selectedOrderObj.items?.length) {
      onShowToast('No Order Selected', 'Select a POS receipt, B2C order, or B2B order first.');
      return;
    }
    setIsCreatingRma(true);
    try {
      const firstItem = selectedOrderObj.items[0];
      const res = await apiClient.createComplianceRma({
        sourceChannel,
        sourceReferenceId: selectedOrderObj.referenceId,
        storeId: selectedOrderObj.storeId,
        storeName: selectedOrderObj.storeName,
        customerId: selectedOrderObj.customerId,
        customerName: selectedOrderObj.customerName,
        customerNpwpOrNik: selectedOrderObj.customerNpwpOrNik,
        refundMethod: sourceChannel === 'B2B' ? 'AR_REDUCTION' : refundMethod,
        items: [
          {
            sku: firstItem.sku,
            productName: firstItem.productName,
            category: firstItem.category,
            quantity: 1,
            unitPriceIDR: firstItem.unitPriceIDR,
            unitCostIDR: firstItem.unitCostIDR,
            disposition,
            lotNumber: firstItem.lotNumber,
            reason: rmaReason,
          },
        ],
        notes: rmaReason,
      });
      onShowToast('Nota Retur Credit Note Issued', res.message);
      await loadRmaRtvData();
      onRefreshData();
    } catch (err: any) {
      onShowToast('RMA Error', err.message || 'Failed to create RMA');
    } finally {
      setIsCreatingRma(false);
    }
  };

  const handleSubmitRtv = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingRtv(true);
    try {
      const res = await apiClient.createComplianceRtv({
        sku: rtvSku,
        supplierName: rtvSupplier,
        storeId: selectedStore === 'CONSOLIDATED' ? 'store-jkt-senopati' : selectedStore,
        lotNumber: rtvLot,
        quantityReturned: rtvQty,
        reason: rtvReason,
      });
      onShowToast('Vendor Debit Note Issued', res.message);
      await loadRmaRtvData();
      onRefreshData();
    } catch (err: any) {
      onShowToast('RTV Error', err.message || 'Failed to create RTV Debit Note');
    } finally {
      setIsCreatingRtv(false);
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast('DJP File Downloaded', `Generated ${filename} for Coretax / e-Faktur upload.`);
  };

  const cardClass = `rounded-xl border p-3.5 space-y-2.5 ${
    isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] shadow-2xs' : 'bg-[#0B1714] border-[#1A312A]'
  }`;

  const inputClass = `w-full h-8 px-2.5 text-xs rounded-lg border ${
    isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-gray-900' : 'bg-[#0F1F1B] border-[#1A312A] text-slate-100 placeholder:text-slate-500'
  }`;

  if (mode === 'rma_rtv') {
    return (
      <div className="space-y-3 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Customer RMA / Nota Retur Penjualan Form */}
          <form onSubmit={handleSubmitRma} className={cardClass}>
            <div className="flex items-center gap-2 pb-2 border-b border-[#CFDAD4]/80 dark:border-[#1A312A]">
              <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm font-bold truncate">
                Customer Sales Return (RMA &amp; Nota Retur Penjualan)
              </h3>
              <InfoTooltip text="Restock ATP vs Scrap Quarantine · Reverses Revenue (#4010/#4020), AR (#1200), & PPN Keluaran (#2025)" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Order Channel</label>
                <select
                  value={sourceChannel}
                  onChange={(e) => {
                    const ch = e.target.value as RmaSourceChannel;
                    setSourceChannel(ch);
                    const list =
                      ch === 'B2B'
                        ? rmaSources.b2bOrders
                        : ch === 'B2C'
                        ? rmaSources.b2cOrders
                        : rmaSources.posReceipts;
                    setSelectedSourceRef(list[0]?.referenceId || '');
                  }}
                  className={inputClass}
                >
                  {enableB2BFeatures && <option value="B2B">B2B Wholesale Order (AR #1200)</option>}
                  <option value="POS">POS Register Receipt</option>
                  <option value="B2C">B2C Storefront Order</option>
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Source Receipt / Order</label>
                <select
                  value={selectedOrderObj?.referenceId || ''}
                  onChange={(e) => setSelectedSourceRef(e.target.value)}
                  className={`font-mono ${inputClass}`}
                >
                  {activeSourceList.length === 0 ? (
                    <option value="">No records found</option>
                  ) : (
                    activeSourceList.map((s) => (
                      <option key={s.referenceId} value={s.referenceId}>
                        {s.referenceId} · {s.customerName} ({formatIDR(s.totalAmountIDR)})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Mandatory Disposition</label>
                <select
                  value={disposition}
                  onChange={(e) => setDisposition(e.target.value as RmaDisposition)}
                  className={inputClass}
                >
                  <option value="RESTOCK_ATP">Good Condition (Restock Available ATP)</option>
                  <option value="SCRAP_QUARANTINE">Damaged/Expired (Scrap Quarantine)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Settlement / Credit Note</label>
                <select
                  value={sourceChannel === 'B2B' ? 'AR_REDUCTION' : refundMethod}
                  disabled={sourceChannel === 'B2B'}
                  onChange={(e) => setRefundMethod(e.target.value as RmaRefundMethod)}
                  className={inputClass}
                >
                  {enableB2BFeatures && <option value="AR_REDUCTION">Reduce B2B AR (#1200)</option>}
                  <option value="CASH">Cash Refund (#1010)</option>
                  <option value="STORE_CREDIT">Store Credit Voucher (#2020)</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[10.5px] font-semibold mb-0.5">Return Reason &amp; QC Note</label>
              <input
                type="text"
                value={rmaReason}
                onChange={(e) => setRmaReason(e.target.value)}
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={isCreatingRma || !selectedOrderObj || !canIssueRma}
              className="w-full py-1.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {!canIssueRma
                  ? 'Read-Only (Requires Cashier/Manager/COO)'
                  : isCreatingRma
                  ? 'Issuing Nota Retur...'
                  : 'Issue Credit Note (Nota Retur Penjualan)'}
              </span>
            </button>
          </form>

          {/* Return-to-Vendor / RTV Debit Note Form */}
          <form onSubmit={handleSubmitRtv} className={cardClass}>
            <div className="flex items-center gap-2 pb-2 border-b border-[#CFDAD4]/80 dark:border-[#1A312A]">
              <Truck className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <h3 className="text-sm font-bold truncate">
                Return-to-Vendor (RTV &amp; Nota Retur Pembelian)
              </h3>
              <InfoTooltip text="Deducts Inventory (#1040), reduces Vendor AP (#2010), & reverses PPN Masukan (#2026)" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">SKU / Rejected Batch</label>
                <input
                  type="text"
                  value={rtvSku}
                  onChange={(e) => setRtvSku(e.target.value)}
                  className={`font-mono ${inputClass}`}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Supplier Name</label>
                <input
                  type="text"
                  value={rtvSupplier}
                  onChange={(e) => setRtvSupplier(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Quantity Returned</label>
                <input
                  type="number"
                  min={1}
                  value={rtvQty}
                  onChange={(e) => setRtvQty(Math.max(1, Number(e.target.value) || 1))}
                  className={`font-mono font-bold ${inputClass}`}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold mb-0.5">Lot / Batch Number</label>
                <input
                  type="text"
                  value={rtvLot}
                  onChange={(e) => setRtvLot(e.target.value)}
                  className={`font-mono ${inputClass}`}
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[10.5px] font-semibold mb-0.5">QC Rejection / Damage Reason</label>
              <input
                type="text"
                value={rtvReason}
                onChange={(e) => setRtvReason(e.target.value)}
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={isCreatingRtv || !canIssueRtv}
              className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {!canIssueRtv
                  ? 'Read-Only (Requires Purchasing/Manager/COO)'
                  : isCreatingRtv
                  ? 'Generating Debit Note...'
                  : 'Issue Vendor Debit Note (Nota Retur Pembelian)'}
              </span>
            </button>
          </form>
        </div>

        {/* Ledgers: Customer Credit Notes & Vendor Debit Notes */}
        <div className={cardClass}>
          <h4 className="text-sm font-bold">Customer Credit Notes (Nota Retur Penjualan) — {rmaList.length}</h4>
          <div className="overflow-x-auto rounded-lg border border-[#CFDAD4] dark:border-[#1A312A]">
            <table className="w-full text-left text-xs">
              <thead className={`border-b text-[10px] font-bold uppercase ${isLight ? 'bg-[#EFF4F1] text-gray-600 border-[#CFDAD4]' : 'bg-[#0F1F1B] text-slate-400 border-[#1A312A]'}`}>
                <tr>
                  <th className="py-1.5 px-2.5">Nota Retur #</th>
                  <th className="py-1.5 px-2.5">Channel / Source</th>
                  <th className="py-1.5 px-2.5">Customer</th>
                  <th className="py-1.5 px-2.5">Disposition</th>
                  <th className="py-1.5 px-2.5 text-right">PPN Adjusted</th>
                  <th className="py-1.5 px-2.5 text-right">Total Credit Note</th>
                  <th className="py-1.5 px-2.5 text-right">Print</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-[#CFDAD4]/70' : 'divide-[#1A312A]'}`}>
                {rmaList.map((rma) => (
                  <tr key={rma.id} className={isLight ? 'hover:bg-slate-50' : 'hover:bg-[#132822]'}>
                    <td className="py-1.5 px-2.5 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                      {rma.notaReturNumber}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono">
                      {rma.sourceChannel} · {rma.sourceReferenceId}
                    </td>
                    <td className="py-1.5 px-2.5 font-semibold">{rma.customerName}</td>
                    <td className="py-1.5 px-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          rma.items[0]?.disposition === 'RESTOCK_ATP'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {rma.items[0]?.disposition === 'RESTOCK_ATP' ? 'RESTOCK ATP' : 'SCRAP QUARANTINE'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                      {formatIDR(rma.ppnReversedIDR)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-bold tabular-nums">
                      {formatIDR(rma.totalCreditNoteIDR)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          triggerPrint({
                            type: 'nota_retur_customer',
                            format: 'a4',
                            rma,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                          isLight
                            ? 'bg-[#F8FAF9] border-[#CFDAD4] text-gray-700 hover:bg-slate-100'
                            : 'bg-[#0F1F1B] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
                        }`}
                        title="Print Nota Retur Penjualan (DJP A4)"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Nota Retur</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="text-sm font-bold pt-1">Vendor Debit Notes (Nota Retur Pembelian / RTV) — {rtvList.length}</h4>
          <div className="overflow-x-auto rounded-lg border border-[#CFDAD4] dark:border-[#1A312A]">
            <table className="w-full text-left text-xs">
              <thead className={`border-b text-[10px] font-bold uppercase ${isLight ? 'bg-[#EFF4F1] text-gray-600 border-[#CFDAD4]' : 'bg-[#0F1F1B] text-slate-400 border-[#1A312A]'}`}>
                <tr>
                  <th className="py-1.5 px-2.5">Debit Note #</th>
                  <th className="py-1.5 px-2.5">Supplier</th>
                  <th className="py-1.5 px-2.5">SKU &amp; Lot</th>
                  <th className="py-1.5 px-2.5 text-center">Qty</th>
                  <th className="py-1.5 px-2.5 text-right">PPN Masukan Reversed</th>
                  <th className="py-1.5 px-2.5 text-right">Total AP Debit</th>
                  <th className="py-1.5 px-2.5 text-right">Print</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
                {rtvList.map((rtv) => (
                  <tr key={rtv.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-rose-600 dark:text-rose-400">
                      {rtv.debitNoteNumber}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{rtv.supplierName}</td>
                    <td className="py-2.5 px-3 font-mono">
                      {rtv.sku} · {rtv.lotNumber}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      {rtv.quantityReturned} {rtv.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatIDR(rtv.ppnMasukanReversedIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {formatIDR(rtv.totalDebitNoteIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          triggerPrint({
                            type: 'nota_retur_vendor',
                            format: 'a4',
                            rtv,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                          isLight
                            ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                            : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
                        }`}
                        title="Print Nota Retur Pembelian (DJP A4)"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Nota Retur</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // MODE: CORETAX / E-FAKTUR DJP EXPORT
  return (
    <div className="space-y-6">
      <div className={cardClass}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-[#1A312A]/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#0F4C3A] text-white text-[10px] font-bold uppercase">
                DJP Coretax / e-Faktur 4.0
              </span>
              <span className="text-xs text-gray-500 dark:text-slate-400">
                {enableB2BFeatures
                  ? 'B2B Faktur Pajak · B2C Digunggung · Nota Retur Compliance'
                  : 'Retail Digunggung · Nota Retur Compliance'}
              </span>
            </div>
            <h3 className="text-base font-bold mt-1">
              Indonesian VAT Ledger &amp; DJP Coretax CSV/XML Export
            </h3>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadCoretax}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 dark:border-[#1A312A]/80 dark:bg-[#0B1714]/90 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCoretax ? 'animate-spin' : ''}`} />
              <span>Recompile</span>
            </button>
            <button
              type="button"
              disabled={!coretaxData}
              onClick={() =>
                coretaxData &&
                downloadFile(
                  coretaxData.csvContent,
                  `Coretax_eFaktur_DJP_${new Date().toISOString().slice(0, 10)}.csv`,
                  'text/csv;charset=utf-8;'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download Coretax e-Faktur (.CSV)</span>
            </button>
            <button
              type="button"
              disabled={!coretaxData}
              onClick={() =>
                coretaxData &&
                downloadFile(
                  coretaxData.xmlContent,
                  `Coretax_TaxInvoiceBulk_${new Date().toISOString().slice(0, 10)}.xml`,
                  'application/xml;charset=utf-8;'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Generate Coretax XML</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        {coretaxData && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
              <span className="font-sans text-[11px] text-gray-500 dark:text-slate-400 block">
                Compiled Tax Documents
              </span>
              <span className="text-lg font-extrabold block mt-1">{coretaxData.summary.totalRows}</span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
              <span className="font-sans text-[11px] text-gray-500 dark:text-slate-400 block">
                Net PPN Keluaran (VAT Out)
              </span>
              <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 block mt-1">
                {formatIDR(coretaxData.summary.totalPpnKeluaranIDR)}
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
              <span className="font-sans text-[11px] text-gray-500 dark:text-slate-400 block">
                Nota Retur PPN Deducted
              </span>
              <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400 block mt-1">
                -{formatIDR(coretaxData.summary.totalNotaReturPpnIDR)}
              </span>
            </div>
            <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'}`}>
              <span className="font-sans text-[11px] text-gray-500 dark:text-slate-400 block">
                {enableB2BFeatures ? 'B2B Missing NPWP/NIK' : 'Missing NPWP/NIK'}
              </span>
              <span className="text-lg font-extrabold text-rose-600 dark:text-rose-400 block mt-1">
                {coretaxData.summary.b2bMissingNpwpCount}
              </span>
            </div>
          </div>
        )}

        {/* PP 49/2022 Sembako Exempt & PPh Withholding Strip */}
        {coretaxData && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className={`px-2.5 py-1 rounded-lg border ${isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'}`}>
              BKP PPN (Kode 01/04): <strong>{coretaxData.summary.standardPpnCount ?? 0}</strong>
            </span>
            <span className={`px-2.5 py-1 rounded-lg border ${isLight ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-sky-500/10 border-sky-500/30 text-sky-300'}`}>
              Sembako Dibebaskan PP 49/2022 (Kode 08): <strong>{coretaxData.summary.sembakoExemptCount ?? 0}</strong>
            </span>
            <span className={`px-2.5 py-1 rounded-lg border ${isLight ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'}`}>
              Total PPh 22/23 Dipotong (#1160): <strong>{formatIDR(pphSummary.totalWithheldIDR)}</strong>
            </span>
          </div>
        )}

        {/* Inline 16-Digit NPWP / NIK Validator Bar */}
        <div
          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'
          }`}
        >
          <div className="flex items-center gap-2 flex-1">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <input
              type="text"
              value={npwpVerifyInput}
              onChange={(e) => setNpwpVerifyInput(e.target.value)}
              placeholder="Validate 16-digit NIK/NPWP before Faktur Pajak..."
              className={`max-w-xs font-mono ${inputClass}`}
            />
            <button
              type="button"
              disabled={!npwpVerifyInput.trim()}
              onClick={async () => {
                try {
                  const res = await apiClient.validateNpwpOrNik(npwpVerifyInput);
                  setNpwpCheckRes(res);
                } catch (err: any) {
                  setNpwpCheckRes({ valid: false, error: err?.message || 'Validation service unavailable' });
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-white font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Verify 16-Digit NPWP/NIK
            </button>
          </div>
          {npwpCheckRes && (
            <span
              className={`font-mono text-[11px] font-bold flex items-center gap-1 ${
                npwpCheckRes.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {npwpCheckRes.valid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {npwpCheckRes.valid ? `${npwpCheckRes.type}: ${npwpCheckRes.formatted}` : npwpCheckRes.error}
            </span>
          )}
        </div>

        {/* Compiled e-Faktur / Coretax Preview Table */}
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-[#1A312A]/80">
          <table className="w-full text-left text-xs">
            <thead className={`border-b text-[10px] font-bold uppercase ${isLight ? 'bg-gray-50 text-gray-500 border-gray-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'}`}>
              <tr>
                <th className="py-2.5 px-3">Type &amp; Kode</th>
                <th className="py-2.5 px-3">Faktur / Nota #</th>
                <th className="py-2.5 px-3">Counterparty &amp; NPWP/NIK</th>
                <th className="py-2.5 px-3 text-right">DPP (IDR)</th>
                <th className="py-2.5 px-3 text-right">PPN (IDR)</th>
                <th className="py-2.5 px-3 text-right">Total (IDR)</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
              {(coretaxData?.rows || []).map((row) => (
                <tr key={row.rowId} className={isLight ? 'hover:bg-gray-50/70' : 'hover:bg-[#0B1714]/60'}>
                  <td className="py-2.5 px-3">
                    <span className="font-mono font-bold block text-[11px]">{row.documentType}</span>
                    <span className="text-[10px] text-gray-500 dark:text-slate-400">
                      Kode {row.kodeTransaksi} · {row.taxClassification}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">{row.documentNumber}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{row.counterpartyName}</div>
                    <div className="font-mono text-[10px] text-gray-500 dark:text-slate-400">
                      TIN: {row.npwpOrNik}{' '}
                      {row.isNpwpValid ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">· VALID</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">· Digunggung</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatIDR(row.dppIDR)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">{formatIDR(row.ppnIDR)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">{formatIDR(row.totalIDR)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PPh Pasal 22 (1.5%) & PPh Pasal 23 (2%) Withholding Tax Ledger */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-[#1A312A]/80">
          <div>
            <h4 className="text-sm font-bold">
              PPh Pasal 22 (1.5%) &amp; PPh Pasal 23 (2%) Withholding Tax Ledger (COA #1160 / #1200)
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              Catat bukti potong PPh 22 (bendaharawan pemerintah/BUMN) &amp; PPh 23 (jasa logistik/sewa) dengan jurnal otomatis DR #1160 / CR #1200.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              PPh 22: {formatIDR(pphSummary.totalPph22IDR)}
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 font-bold">
              PPh 23: {formatIDR(pphSummary.totalPph23IDR)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmitPph} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end text-xs">
          <div>
            <label className="block font-semibold mb-1">Jenis PPh</label>
            <select
              value={pphType}
              onChange={(e) => setPphType(e.target.value as PphWithholdingType)}
              className={inputClass}
            >
              <option value="PPH_22">PPh Pasal 22 (1.5%)</option>
              <option value="PPH_23">PPh Pasal 23 (2.0%)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Nama Rekanan / Pemotong</label>
            <input
              type="text"
              value={pphCounterpartyName}
              onChange={(e) => setPphCounterpartyName(e.target.value)}
              placeholder="PT Pertamina / Bendahara Dinas"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">NPWP Rekanan</label>
            <input
              type="text"
              value={pphCounterpartyNpwp}
              onChange={(e) => setPphCounterpartyNpwp(e.target.value)}
              className={`font-mono ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">No. Invoice / PO</label>
            <input
              type="text"
              value={pphInvoiceRef}
              onChange={(e) => setPphInvoiceRef(e.target.value)}
              placeholder="B2B-2026-001"
              className={`font-mono ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Nilai DPP (IDR)</label>
            <input
              type="number"
              min={1000}
              step={100000}
              value={pphGrossDppIDR}
              onChange={(e) => setPphGrossDppIDR(Math.max(0, Number(e.target.value) || 0))}
              className={`font-mono font-bold ${inputClass}`}
            />
          </div>
          <button
            type="submit"
            disabled={isSubmittingPph}
            className="py-2 px-3 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isSubmittingPph ? 'Menyimpan...' : 'Catat Bukti Potong'}</span>
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-[#1A312A]/80">
          <table className="w-full text-left text-xs">
            <thead className={`border-b text-[10px] font-bold uppercase ${isLight ? 'bg-gray-50 text-gray-500 border-gray-200' : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'}`}>
              <tr>
                <th className="py-2.5 px-3">ID &amp; Tanggal</th>
                <th className="py-2.5 px-3">Jenis &amp; Tarif</th>
                <th className="py-2.5 px-3">Rekanan / NPWP</th>
                <th className="py-2.5 px-3">Ref Invoice</th>
                <th className="py-2.5 px-3 text-right">DPP (IDR)</th>
                <th className="py-2.5 px-3 text-right">PPh Dipotong</th>
                <th className="py-2.5 px-3 text-right">GL Entry</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
              {pphRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500 dark:text-slate-400">
                    Belum ada transaksi pemotongan PPh 22 / PPh 23 tercatat.
                  </td>
                </tr>
              ) : (
                pphRecords.map((rec) => (
                  <tr key={rec.id} className={isLight ? 'hover:bg-gray-50/70' : 'hover:bg-[#0B1714]/60'}>
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-bold block text-[11px]">{rec.id}</span>
                      <span className="text-[10px] text-gray-500 dark:text-slate-400">
                        {new Date(rec.timestamp).toLocaleDateString('id-ID')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          rec.pphType === 'PPH_22'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        {rec.pphType.replace('_', ' ')} ({rec.ratePercent}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{rec.counterpartyName}</div>
                      <div className="font-mono text-[10px] text-gray-500 dark:text-slate-400">
                        NPWP: {rec.counterpartyNpwp || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{rec.invoiceRef}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatIDR(rec.grossDppIDR)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                      {formatIDR(rec.withheldAmountIDR)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[10px] text-gray-500 dark:text-slate-400">
                      {rec.glEntryIds.join(', ')}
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
