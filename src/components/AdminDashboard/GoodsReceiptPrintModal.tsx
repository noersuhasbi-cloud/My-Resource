import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  FileText,
  Printer,
  Receipt,
  Thermometer,
  X,
} from 'lucide-react';
import type { GoodsReceiptRecord, PurchaseOrder } from '../../types/index.ts';
import { useTranslation } from '../../i18n/I18nContext';

interface GoodsReceiptPrintModalProps {
  gr: GoodsReceiptRecord | null;
  linkedPo?: PurchaseOrder | null;
  isWarehouseRole: boolean;
  theme: 'light' | 'dark';
  companyName?: string;
  onClose: () => void;
}

export const GoodsReceiptPrintModal: React.FC<GoodsReceiptPrintModalProps> = ({
  gr,
  linkedPo = null,
  isWarehouseRole,
  theme,
  companyName = 'PT GroceMart Ritel Nusantara',
  onClose,
}) => {
  const { language, dict, formatNumber } = useTranslation();
  const tp = dict.procurement;
  const dateLocale = language === 'id' ? 'id-ID' : 'en-US';
  const [printFormat, setPrintFormat] = useState<'a4' | 'thermal80'>('a4');

  useEffect(() => {
    if (!gr) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [gr, onClose]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('gm-printing-gr-receipt', 'gm-printing-gr-thermal80');
    };
  }, []);

  const orderedQtyBySku = useMemo(() => {
    const map = new Map<string, number>();
    if (linkedPo?.items) {
      for (const it of linkedPo.items) {
        map.set(it.sku, it.orderedQuantity);
      }
    }
    return map;
  }, [linkedPo]);

  if (!gr || typeof document === 'undefined') return null;

  const firstTemp = gr.items.find((it) => typeof it.tempCheckCelsius === 'number')?.tempCheckCelsius;
  const formattedColdTemp =
    typeof firstTemp === 'number'
      ? `${firstTemp}°C ${tp.tempVerifiedSuffix}`
      : tp.tempOk;

  const totalReceivedQty = gr.items.reduce((sum, it) => sum + (Number(it.quantityReceived) || 0), 0);
  const totalBonusQty = gr.items.reduce((sum, it) => sum + (Number(it.bonusQty) || 0), 0);

  const translateQcCondition = (cond?: string) => {
    if (!cond) return tp.receiveQcColdVerified;
    const lower = cond.toLowerCase();
    if (lower.includes('quarantine') || lower.includes('karantina')) return tp.receiveQcQuarantine;
    if (lower.includes('reject') || lower.includes('tolak') || lower.includes('rusak') || lower.includes('damaged')) {
      return tp.receiveQcRejected;
    }
    if (lower.includes('grade a') || lower.includes('passed')) return tp.receiveQcPassedGradeA;
    if (lower.includes('minor') || lower.includes('discrepancy')) {
      return language === 'id' ? 'Selisih Minor' : 'Minor Discrepancy';
    }
    return tp.receiveQcColdVerified;
  };

  const handleTriggerPrint = () => {
    document.body.classList.add('gm-printing-gr-receipt');
    if (printFormat === 'thermal80') {
      document.body.classList.add('gm-printing-gr-thermal80');
    } else {
      document.body.classList.remove('gm-printing-gr-thermal80');
    }

    const cleanup = () => {
      document.body.classList.remove('gm-printing-gr-receipt', 'gm-printing-gr-thermal80');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    requestAnimationFrame(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    });
  };

  return createPortal(
    <div
      id="gr-receipt-print-portal"
      className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto`}
    >
      <div
        data-testid="gr-print-preview-modal"
        className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#12141C] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto"
      >
        {/* Top Modal Controls (Hidden when printing) */}
        <div className="gm-gr-no-print px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#0F4C3A] text-white shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {tp.grPrintModalTitle}
              </h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {gr.id} · {gr.deliveryNoteNumber} · {gr.vendorName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Format Switcher: A4 vs Thermal 80mm */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-[#090A0F] p-1">
              <button
                type="button"
                data-testid="gr-print-format-a4"
                onClick={() => setPrintFormat('a4')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  printFormat === 'a4'
                    ? 'bg-[#0F4C3A] text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{tp.grPrintFormatA4}</span>
              </button>
              <button
                type="button"
                data-testid="gr-print-format-thermal"
                onClick={() => setPrintFormat('thermal80')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  printFormat === 'thermal80'
                    ? 'bg-[#0F4C3A] text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{tp.grPrintFormatThermal}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={dict.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Canvas Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/75 dark:bg-[#090A0F] flex justify-center">
          {/* ===============================================================
              PRINTABLE RECEIPT SHEET (ALWAYS CRISP WHITE PAPER + BLACK INK)
             =============================================================== */}
          <div
            id="gr-receipt-print-sheet"
            data-print-format={printFormat}
            className={`bg-white text-black border border-slate-300 shadow-lg ${
              printFormat === 'thermal80'
                ? 'w-[320px] max-w-full p-4 text-[11px] leading-snug rounded-md'
                : 'w-full max-w-[780px] p-6 sm:p-8 text-xs leading-relaxed rounded-lg'
            }`}
          >
            {printFormat === 'a4' ? (
              /* ---------------------- A4 OFFICIAL GOODS RECEIPT SLIP ---------------------- */
              <div className="space-y-5">
                {/* Document Header */}
                <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-black">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      {companyName}
                    </div>
                    <div className="text-sm font-bold text-black mt-0.5">{gr.storeName}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {tp.grPrintWarehouseDest}: {gr.warehouseZoneId}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base sm:text-lg font-extrabold tracking-tight text-black uppercase">
                      {tp.grPrintDocTitle}
                    </div>
                    <div className="text-[10px] font-semibold tracking-wider text-slate-600 uppercase">
                      {tp.grPrintDocSubtitle}
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-black text-[11px] font-bold font-mono">
                      <span>{gr.id}</span>
                      <span>•</span>
                      <span>{gr.isPartial ? tp.shipmentPartial : tp.shipmentFull}</span>
                    </div>
                  </div>
                </div>

                {/* Operational Metadata Grid (Zero Prices / Zero AP / Zero GL for Warehouse) */}
                <div className="grid grid-cols-2 gap-4 text-[11.5px]">
                  <div className="space-y-1.5 border border-slate-300 rounded-md p-3">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.colGrNumber}:</span>
                      <span className="font-mono font-bold text-black">{gr.id}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.grPrintDateLabel}:</span>
                      <span className="font-mono font-semibold text-black">
                        {new Date(gr.receivedAt).toLocaleString(dateLocale)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.colSuratJalan}:</span>
                      <span className="font-mono font-bold text-black">{gr.deliveryNoteNumber}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.colPoRef}:</span>
                      <span className="font-mono font-semibold text-black">{gr.poId}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 border border-slate-300 rounded-md p-3">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.receiveVendorLabel}:</span>
                      <span className="font-bold text-black text-right">{gr.vendorName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.grPrintReceivingOfficer}:</span>
                      <span className="font-semibold text-black text-right">{gr.receivedBy}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.grPrintColdChainLabel}:</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-black">
                        <Thermometer className="w-3 h-3" />
                        {formattedColdTemp}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{tp.grPrintVerificationStatus}:</span>
                      <span className="inline-flex items-center gap-1 font-bold text-black">
                        <CheckCircle2 className="w-3 h-3" />
                        {tp.statusVerified}
                      </span>
                    </div>
                    {!isWarehouseRole && gr.glEntryId && (
                      <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
                        <span className="text-slate-600">{tp.colGlVoucher}:</span>
                        <span className="font-mono font-semibold text-black">{gr.glEntryId}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Physical Receiving Line Items Table (Zero Currency Columns) */}
                <div className="overflow-hidden border border-slate-400 rounded-md">
                  <table className="w-full text-left border-collapse text-[11px] gm-compact-table">
                    <thead>
                      <tr className="border-b border-slate-400 bg-slate-100 text-black font-bold">
                        <th className="py-2 px-2 text-center w-8">{tp.grPrintColNo}</th>
                        <th className="py-2 px-2">{tp.grPrintColSkuProduct}</th>
                        <th className="py-2 px-2">{tp.grPrintColBatchLot}</th>
                        <th className="py-2 px-2 whitespace-nowrap">{tp.grPrintColExpiry}</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">{tp.grPrintColOrdered}</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">{tp.grPrintColReceived}</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">{tp.grPrintColBonusFoc}</th>
                        <th className="py-2 px-2">{tp.grPrintColRackZone}</th>
                        <th className="py-2 px-2">{tp.grPrintColQcStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {gr.items.map((item, idx) => {
                        const orderedQty = orderedQtyBySku.get(item.sku) ?? item.quantityReceived;
                        return (
                          <tr key={`${item.sku}-${idx}`}>
                            <td className="py-2 px-2 text-center font-mono">{idx + 1}</td>
                            <td className="py-2 px-2">
                              <div className="font-bold text-black">{item.productName}</div>
                              <div className="font-mono text-[10px] text-slate-600">{item.sku}</div>
                            </td>
                            <td className="py-2 px-2 font-mono">{item.batchNumber || '—'}</td>
                            <td className="py-2 px-2 font-mono whitespace-nowrap">
                              {item.expiryDate ? item.expiryDate.split('T')[0] : '—'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">{formatNumber(orderedQty)}</td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-black">
                              {formatNumber(item.quantityReceived)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">
                              {item.bonusQty && item.bonusQty > 0 ? `+${formatNumber(item.bonusQty)}` : '0'}
                            </td>
                            <td className="py-2 px-2 font-mono text-[10px]">{gr.warehouseZoneId}</td>
                            <td className="py-2 px-2">
                              <div className="font-semibold text-black">
                                {translateQcCondition(item.qualityCondition)}
                              </div>
                              {typeof item.tempCheckCelsius === 'number' && (
                                <div className="font-mono text-[10px] text-slate-600">
                                  {item.tempCheckCelsius}°C {tp.tempVerifiedSuffix}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-400 bg-slate-50 font-bold text-black">
                        <td colSpan={5} className="py-2 px-2 text-right uppercase text-[10.5px]">
                          {tp.grPrintTotalReceivedUnits}
                        </td>
                        <td className="py-2 px-2 text-right font-mono">{formatNumber(totalReceivedQty)}</td>
                        <td className="py-2 px-2 text-right font-mono">
                          {totalBonusQty > 0 ? `+${formatNumber(totalBonusQty)}` : '0'}
                        </td>
                        <td colSpan={2} className="py-2 px-2 text-[10px] text-slate-600 font-normal">
                          {gr.items.length} SKU
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Receiving Remarks */}
                <div className="border border-slate-300 rounded-md p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    {tp.grPrintNotesHeading}
                  </div>
                  <p className="text-[11.5px] text-black">
                    {gr.receiverNotes?.trim() ? gr.receiverNotes : tp.grPrintNoNotes}
                  </p>
                </div>

                {/* Two Formal Signature Boxes */}
                <div className="grid grid-cols-2 gap-6 pt-3">
                  <div className="border border-slate-300 rounded-md p-3.5 text-center">
                    <div className="text-[11px] font-bold uppercase text-black">
                      {tp.grPrintSigWarehouse}
                    </div>
                    <div className="h-16" />
                    <div className="border-t border-black pt-1.5 font-bold text-xs text-black">
                      {gr.receivedBy}
                    </div>
                    <div className="text-[10px] text-slate-600">{tp.grPrintSigHint}</div>
                  </div>
                  <div className="border border-slate-300 rounded-md p-3.5 text-center">
                    <div className="text-[11px] font-bold uppercase text-black">
                      {tp.grPrintSigDriver}
                    </div>
                    <div className="h-16" />
                    <div className="border-t border-black pt-1.5 font-bold text-xs text-black">
                      {gr.vendorName}
                    </div>
                    <div className="text-[10px] text-slate-600">{tp.grPrintSigHint}</div>
                  </div>
                </div>

                {/* Operational Hygiene Footer */}
                <div className="pt-2 border-t border-dashed border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
                  <span>{tp.grPrintOperationalNotice}</span>
                  <span className="font-mono">{gr.id}</span>
                </div>
              </div>
            ) : (
              /* ---------------------- THERMAL 80MM WAREHOUSE QUICK SLIP ---------------------- */
              <div className="space-y-3 font-mono text-black">
                <div className="text-center border-b border-dashed border-black pb-2">
                  <div className="font-bold text-xs uppercase">{companyName}</div>
                  <div className="text-[10.5px] font-semibold">{gr.storeName}</div>
                  <div className="font-extrabold text-xs mt-1 uppercase tracking-wide">
                    {tp.grPrintDocTitle}
                  </div>
                  <div className="text-[10px] font-bold mt-0.5">
                    {gr.id} ({gr.isPartial ? tp.shipmentPartial : tp.shipmentFull})
                  </div>
                </div>

                <div className="space-y-1 text-[10.5px] border-b border-dashed border-black pb-2">
                  <div className="flex justify-between gap-2">
                    <span>{tp.colSuratJalan}:</span>
                    <span className="font-bold text-right">{gr.deliveryNoteNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.colPoRef}:</span>
                    <span className="font-bold">{gr.poId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.receiveVendorLabel}:</span>
                    <span className="font-bold text-right">{gr.vendorName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.grPrintDateLabel}:</span>
                    <span className="text-right">{new Date(gr.receivedAt).toLocaleString(dateLocale)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.grPrintReceivingOfficer}:</span>
                    <span className="text-right">{gr.receivedBy}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.grPrintColdChainLabel}:</span>
                    <span className="font-bold">{formattedColdTemp}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{tp.grPrintVerificationStatus}:</span>
                    <span className="font-bold">{tp.statusVerified}</span>
                  </div>
                </div>

                <div className="space-y-2 border-b border-dashed border-black pb-2">
                  {gr.items.map((item, idx) => (
                    <div key={`${item.sku}-${idx}`} className="space-y-0.5">
                      <div className="font-bold text-[11px]">
                        {idx + 1}. {item.productName}
                      </div>
                      <div className="flex justify-between text-[10px]">
                        <span>{item.sku} · {item.batchNumber || '-'}</span>
                        <span className="font-bold">
                          +{formatNumber(item.quantityReceived)}
                          {item.bonusQty && item.bonusQty > 0 ? ` (+${item.bonusQty} FOC)` : ''}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-700">
                        <span>ED: {item.expiryDate ? item.expiryDate.split('T')[0] : '-'}</span>
                        <span>{translateQcCondition(item.qualityCondition)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between font-bold text-[11px] border-b border-dashed border-black pb-2">
                  <span>{tp.grPrintTotalReceivedUnits}:</span>
                  <span>
                    {formatNumber(totalReceivedQty)} {dict.common.units}
                    {totalBonusQty > 0 ? ` (+${formatNumber(totalBonusQty)} FOC)` : ''}
                  </span>
                </div>

                <div className="text-[10px] border-b border-dashed border-black pb-2">
                  <div className="font-bold">{tp.grPrintNotesHeading}:</div>
                  <div>{gr.receiverNotes?.trim() ? gr.receiverNotes : tp.grPrintNoNotes}</div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 text-center text-[10px]">
                  <div>
                    <div className="font-bold">{tp.grPrintSigWarehouse}</div>
                    <div className="h-12" />
                    <div className="border-t border-black pt-1 font-bold truncate">{gr.receivedBy}</div>
                  </div>
                  <div>
                    <div className="font-bold">{tp.grPrintSigDriver}</div>
                    <div className="h-12" />
                    <div className="border-t border-black pt-1 font-bold truncate">{gr.vendorName}</div>
                  </div>
                </div>

                <div className="text-center text-[9px] text-slate-600 pt-1">
                  {tp.grPrintOperationalNotice}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions (Hidden when printing) */}
        <div className="gm-gr-no-print px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#12141C]">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            {tp.grPrintOperationalNotice}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090A0F] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
            >
              {dict.common.close}
            </button>
            <button
              type="button"
              data-testid="gr-print-execute-btn"
              onClick={handleTriggerPrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tp.grPrintNowBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
