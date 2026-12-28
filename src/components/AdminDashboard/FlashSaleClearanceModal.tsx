import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  Check,
  Clock,
  Copy,
  MapPin,
  Send,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import type {
  InventoryBatch,
  InventoryItem,
  StaffShiftSession,
  WarehouseRackConfig,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { canSessionViewValuation, normalizeEnterpriseRole } from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';

interface FlashSaleClearanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  batch: InventoryBatch | null;
  inventory?: InventoryItem[];
  racks?: WarehouseRackConfig[];
  activeStaffSession?: StaffShiftSession | null;
  onCompleted: () => Promise<void> | void;
  onShowToast: (title: string, message: string) => void;
}

const mapBatchZone = (
  zone: InventoryBatch['storageZone']
): WarehouseRackConfig['storageZone'] => {
  if (zone === 'cold_chilled') return 'Chilled Walk-In (2°C–4°C)';
  if (zone === 'freezer') return 'Deep Freeze (-20°C)';
  return 'Ambient Dry';
};

export const FlashSaleClearanceModal: React.FC<FlashSaleClearanceModalProps> = ({
  isOpen,
  onClose,
  theme,
  batch,
  inventory = [],
  racks = [],
  activeStaffSession = null,
  onCompleted,
  onShowToast,
}) => {
  const { dict, language } = useTranslation();
  const inv = dict.inventory;
  const tf = dict.fefo;
  const canonicalRole = activeStaffSession ? normalizeEnterpriseRole(activeStaffSession.userRole) : 'super_admin';
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const isWarehouseStaff = canonicalRole === 'warehouse' && !canViewValuation;

  const [rotateToFrontRack, setRotateToFrontRack] = useState<boolean>(true);
  const [targetBinInput, setTargetBinInput] = useState<string>('');
  const [routingTarget, setRoutingTarget] = useState<string>(tf.markdownReqRoutingManager);
  const [notifyPosOnApproval, setNotifyPosOnApproval] = useState<boolean>(true);
  const [suggestedDiscountPercent, setSuggestedDiscountPercent] = useState<number>(50);
  const [conditionNote, setConditionNote] = useState<string>('');
  const [readyForFrontRack, setReadyForFrontRack] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [copiedPromo, setCopiedPromo] = useState<boolean>(false);

  useEffect(() => {
    if (!batch) return;
    setTargetBinInput(batch.markdownRequest?.targetRackBinCode || '');
    setRoutingTarget(batch.markdownRequest?.routingTarget || tf.markdownReqRoutingManager);
    setNotifyPosOnApproval(batch.markdownRequest?.notifyPosOnApproval ?? true);
    setSuggestedDiscountPercent(batch.markdownRequest?.suggestedDiscountPercent || 50);
    setConditionNote(batch.markdownRequest?.conditionNote || '');
    setReadyForFrontRack(batch.markdownRequest?.readyForFrontRack ?? true);
  }, [batch?.batchId, tf.markdownReqRoutingManager]);

  if (!isOpen || !batch || typeof document === 'undefined') return null;

  const isExpired = batch.daysUntilExpiry <= 0 || batch.status === 'expired';
  const countdownText =
    batch.daysUntilExpiry <= 0
      ? inv.flashExpiredLabel
      : batch.daysUntilExpiry === 1
      ? inv.flash24hLabel
      : `${inv.flashDaysRemainingPrefix} ${batch.daysUntilExpiry} ${inv.flashDaysRemainingSuffix}`;

  const defaultFrontBin = (() => {
    const prefix =
      batch.storeId.replace('store-', '').split('-').pop()?.toUpperCase().slice(0, 3) || 'STR';
    const zoneCode =
      batch.storageZone === 'cold_chilled' ? 'CHL' : batch.storageZone === 'freezer' ? 'FRZ' : 'AMB';
    return `${prefix}-${zoneCode}-FRONT-01`;
  })();
  const resolvedTargetBin = targetBinInput.trim() || defaultFrontBin;

  // =========================================================================
  // ADMIN GUDANG / WAREHOUSE MODE: FORMULIR PENGAJUAN OBRAL & ROTASI RAK
  // Strictly ZERO Rupiah prices, ZERO POS promo codes, ZERO direct POS change
  // =========================================================================
  if (isWarehouseStaff) {
    const handleSubmitMarkdownRequest = async () => {
      setIsProcessing(true);
      try {
        const res = await apiClient.submitWarehouseRackRotationRequest({
          batchId: batch.batchId,
          targetRackBinCode: resolvedTargetBin,
          requestMarkdownApproval: !isExpired,
          suggestedDiscountPercent,
          routingTarget,
          notifyPosOnApproval,
          conditionNote: conditionNote.trim() || undefined,
          readyForFrontRack,
        });
        onShowToast(tf.markdownReqSuccessTitle, res.message);
        await onCompleted();
        onClose();
      } catch (err: unknown) {
        onShowToast(
          inv.rackRotationErrorTitle,
          err instanceof Error ? err.message : dict.common.error
        );
      } finally {
        setIsProcessing(false);
      }
    };

    return createPortal(
      <div
        className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade`}
      >
        <div
          data-testid="warehouse-markdown-request-modal"
          className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-[#1A312A]/80 bg-white dark:bg-[#0B1714] text-slate-900 dark:text-slate-100 p-5 sm:p-6 space-y-4 shadow-2xl my-auto transition-colors gm-modal-pop"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1A312A]/80">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-[#164E29] text-white dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50">
                  <Tag className="w-3 h-3" />
                  {tf.btnRequestMarkdown}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {batch.batchId}
                </span>
              </div>
              <h3 className="text-base font-bold mt-1 text-slate-900 dark:text-slate-100">
                {tf.markdownReqModalTitle}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {tf.markdownReqModalSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
              aria-label={dict.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Operational Batch Info Card (Zero Prices, Zero Promo Codes) */}
          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                  {batch.productName}
                </div>
                <div className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                  SKU: {batch.sku} · Lot: {batch.lotNumber}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  isExpired || batch.daysUntilExpiry <= 2
                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {countdownText}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200/80 dark:border-emerald-800/50 text-xs">
              <div className="p-2 rounded-lg bg-white/90 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {inv.rackRotationPhysicalQty}
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[#164E29] dark:text-emerald-400 mt-0.5">
                  {batch.currentStock} {dict.common.units}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/90 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {inv.rackRotationExpiryLabel}
                </div>
                <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">
                  {batch.expiryDate.split('T')[0]}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/90 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {inv.rackRotationSourceBin}
                </div>
                <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1 truncate">
                  {batch.rackBinCode || 'Rak Utama'}
                </div>
              </div>
            </div>
          </div>

          {/* Operational Recommendation Form */}
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tf.markdownReqRoutingLabel}
                </label>
                <select
                  value={routingTarget}
                  onChange={(e) => setRoutingTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#06100D] text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F4C3A]"
                >
                  <option value={tf.markdownReqRoutingManager}>{tf.markdownReqRoutingManager}</option>
                  <option value={tf.markdownReqRoutingHead}>{tf.markdownReqRoutingHead}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tf.markdownReqSuggestedTier}
                </label>
                <select
                  value={suggestedDiscountPercent}
                  onChange={(e) => setSuggestedDiscountPercent(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#06100D] text-xs font-bold font-mono text-[#0F4C3A] dark:text-emerald-400 focus:outline-none focus:border-[#0F4C3A]"
                >
                  <option value={30}>30% ({language === 'id' ? 'Rekomendasi Awal' : 'Early Clearance'})</option>
                  <option value={50}>50% ({language === 'id' ? 'Prioritas Kritis H-1/H-2' : 'Critical Priority D-1/D-2'})</option>
                </select>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
              {tf.markdownReqTierHint}
            </p>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tf.markdownReqConditionLabel}
              </label>
              <textarea
                rows={2}
                value={conditionNote}
                onChange={(e) => setConditionNote(e.target.value)}
                placeholder={tf.markdownReqConditionPlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1A312A] bg-white dark:bg-[#06100D] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C3A]"
              />
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1A312A] bg-slate-50/80 dark:bg-[#06100D] space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={readyForFrontRack}
                  onChange={(e) => setReadyForFrontRack(e.target.checked)}
                  className="mt-0.5 rounded accent-[#164E29]"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tf.markdownReqFrontRackCheck}
                  </div>
                  {readyForFrontRack && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#164E29] dark:text-emerald-400 shrink-0" />
                      <input
                        type="text"
                        value={targetBinInput}
                        onChange={(e) => setTargetBinInput(e.target.value)}
                        placeholder={defaultFrontBin}
                        className="w-full px-2.5 py-1 rounded-md bg-white dark:bg-[#0B1714] border border-emerald-400/70 dark:border-emerald-700/70 font-mono text-xs font-bold text-[#164E29] dark:text-emerald-300 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </label>

              <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-[#1A312A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyPosOnApproval}
                  onChange={(e) => setNotifyPosOnApproval(e.target.checked)}
                  className="rounded accent-[#164E29]"
                />
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {tf.markdownReqNotifyPos}
                </span>
              </label>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#1A312A]/80">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#0B1714]/90 cursor-pointer"
            >
              {dict.common.cancel}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSubmitMarkdownRequest}
              data-testid="warehouse-submit-markdown-request-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isProcessing ? inv.flashProcessing : tf.markdownReqSubmitBtn}</span>
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // =========================================================================
  // OWNER & BRANCH MANAGER MODE: FULL 1-CLICK FLASH SALE GENERATOR (INTACT)
  // Resolve retail price with SKU master fallback so BAT-2026-042 never shows Rp 0
  // =========================================================================
  const skuMaster = inventory.find((i) => i.sku === batch.sku);
  const resolvedUnitCost =
    Number(batch.unitCost) > 0 ? Number(batch.unitCost) : Number(skuMaster?.unitCost || 0);
  const normalPrice =
    Number(batch.sellingPrice) > 0
      ? Number(batch.sellingPrice)
      : Number(skuMaster?.sellingPrice) > 0
      ? Number(skuMaster?.sellingPrice)
      : Math.round(resolvedUnitCost * 1.35);
  const activeDiscountPct =
    batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL' && batch.markdownRequest?.suggestedDiscountPercent
      ? batch.markdownRequest.suggestedDiscountPercent
      : 50;
  const flashSalePrice = Math.round(normalPrice * (1 - activeDiscountPct / 100));
  const potentialRecovery = Math.round(flashSalePrice * batch.currentStock);
  const promoCode = `KILAT${activeDiscountPct}-${batch.sku.replace(/[^A-Z0-9]/g, '').slice(-4)}-${batch.batchId.slice(-3)}`;

  const handleCopyPromo = () => {
    const caption = `OBRAL KILAT ${activeDiscountPct}% GROCEMART! ${batch.productName} (Lot ${batch.lotNumber}) ${formatIDR(flashSalePrice)} (${inv.flashNormalPrice} ${formatIDR(normalPrice)}). ${inv.flashPromoCodeLabel}: ${promoCode}. ${batch.currentStock} ${dict.common.units}.`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(caption).catch(() => {});
    }
    setCopiedPromo(true);
    window.setTimeout(() => setCopiedPromo(false), 1800);
    onShowToast(inv.flashCopiedTitle, inv.flashCopiedDesc);
  };

  const handleConfirmFlashSale = async () => {
    setIsProcessing(true);
    try {
      const mdRes = await apiClient.applyDynamicBatchMarkdowns([batch.batchId], activeDiscountPct);

      let rotationNote = '';
      if (mdRes.appliedCount > 0 && rotateToFrontRack && !isExpired) {
        try {
          const invItem = inventory.find((i) => i.sku === batch.sku);
          const isNonHalal = invItem?.halalStatus === 'NON_HALAL';
          const targetHalalZone = isNonHalal ? 'NON_HALAL_SEGREGATED' : 'HALAL_DEDICATED';
          const desiredStorageZone = mapBatchZone(batch.storageZone);
          const storeRacks =
            racks.length > 0
              ? racks.filter((r) => r.storeId === batch.storeId)
              : (await apiClient.getWarehouseRacks(batch.storeId)).racks || [];

          const isFront = (code: string, notes?: string) =>
            /FRONT|DISP|R01|B01/i.test(code) || /front|display|primary|depan/i.test(notes || '');

          let targetRack = storeRacks.find(
            (r) =>
              r.rackBinCode !== batch.rackBinCode &&
              r.storageZone === desiredStorageZone &&
              (isNonHalal ? r.rackHalalZone === 'NON_HALAL_SEGREGATED' : r.rackHalalZone !== 'NON_HALAL_SEGREGATED') &&
              isFront(r.rackBinCode, r.notes)
          );

          if (!targetRack) {
            const existing = storeRacks.find((r) => r.rackBinCode === defaultFrontBin);
            if (existing) {
              targetRack = existing;
            } else {
              const saved = await apiClient.saveWarehouseRack({
                rackBinCode: defaultFrontBin,
                storeId: batch.storeId,
                storageZone: desiredStorageZone,
                rotationPolicy: 'STRICT_FEFO',
                maxCapacity: 250,
                rackHalalZone: targetHalalZone,
                notes: 'Rak Depan Prioritas Obral Kilat 50% (FEFO Clearance)',
              });
              targetRack = saved.rack;
            }
          }

          if (targetRack && targetRack.rackBinCode !== batch.rackBinCode) {
            await apiClient.assignSkuBatchToRack({
              storeId: batch.storeId,
              sku: batch.sku,
              rackBinCode: targetRack.rackBinCode,
              rotationStrategy: 'FEFO',
              batchId: batch.batchId,
            });
            rotationNote = ` (${targetRack.rackBinCode})`;
          }
        } catch (rackErr) {
          console.warn('[FlashSaleClearance] Optional front-rack rotation skipped:', rackErr);
        }
      }

      if (mdRes.appliedCount > 0) {
        onShowToast(
          inv.flashActivatedTitle,
          `${batch.productName} (${batch.lotNumber}) → ${formatIDR(flashSalePrice)} POS${rotationNote}.`
        );
      } else {
        onShowToast('HACCP Safety Guard', mdRes.message);
      }

      await Promise.resolve(onCompleted());
      onClose();
    } catch (err: unknown) {
      onShowToast(
        inv.flashFailedTitle,
        err instanceof Error ? err.message : dict.common.error
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return createPortal(
    <div className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade`}>
      <div
        data-testid="manager-flash-sale-modal"
        className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-[#1A312A]/80 bg-white dark:bg-[#0B1714] text-slate-900 dark:text-slate-100 p-5 sm:p-6 space-y-4 shadow-2xl my-auto transition-colors gm-modal-pop"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1A312A]/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-[#164E29] text-white dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50">
                <Zap className="w-3 h-3" />
                {inv.flashModalBadge}
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {batch.batchId}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold mt-1 text-slate-900 dark:text-slate-100">
              {inv.flashModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
            aria-label={dict.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pending Warehouse Markdown Request Banner for Manager/Owner Approval */}
        {batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL' && batch.markdownRequest && (
          <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/30 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 font-bold text-amber-900 dark:text-amber-300">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {tf.markdownReqPendingBanner}
              </span>
              <span className="font-mono px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/60 text-[10px]">
                -{batch.markdownRequest.suggestedDiscountPercent}%
              </span>
            </div>
            <div className="text-[11px] text-amber-800 dark:text-amber-200/90">
              {batch.markdownRequest.requestedBy} → {batch.markdownRequest.routingTarget}
              {batch.markdownRequest.conditionNote ? ` · "${batch.markdownRequest.conditionNote}"` : ''}
            </div>
          </div>
        )}

        {/* Generated Promotional Poster / Shelf Badge Preview */}
        <div className="rounded-xl border-2 border-dashed border-[#164E29]/40 dark:border-[#22C55E]/40 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#164E29] dark:bg-[#22C55E] text-white dark:text-slate-950 text-xs font-extrabold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              {inv.flashPosterTag}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                isExpired || batch.daysUntilExpiry <= 2
                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {countdownText}
            </span>
          </div>

          <div>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
              {batch.productName}
            </div>
            <div className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-0.5">
              SKU: {batch.sku} · Lot: {batch.lotNumber} · {batch.currentStock} {dict.common.units}
            </div>
          </div>

          <div className="flex items-end justify-between gap-3 pt-2 border-t border-emerald-200 dark:border-emerald-800/60">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-through font-mono">
                {inv.flashNormalPrice} {formatIDR(normalPrice)}
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-[#164E29] dark:text-[#22C55E]">
                {formatIDR(flashSalePrice)}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {inv.flashPromoCodeLabel}
              </div>
              <div className="font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-white dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 text-slate-900 dark:text-slate-100 mt-0.5">
                {promoCode}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#164E29] dark:text-[#22C55E]" />
              {batch.storeName} ({batch.rackBinCode || 'Rak Utama'})
            </span>
            <span className="font-mono font-semibold">
              {inv.flashPotentialRecovery} {formatIDR(potentialRecovery)}
            </span>
          </div>
        </div>

        {/* Rotation Option */}
        {!isExpired && (
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#1A312A]/80 bg-slate-50/80 dark:bg-[#06100D] cursor-pointer">
            <input
              type="checkbox"
              checked={rotateToFrontRack}
              onChange={(e) => setRotateToFrontRack(e.target.checked)}
              className="mt-0.5 rounded accent-[#164E29]"
            />
            <div className="text-xs">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#164E29] dark:text-[#22C55E]" />
                {inv.flashRotateCheckboxTitle}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {inv.flashRotateCheckboxHint}
              </div>
            </div>
          </label>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1A312A]/80">
          <button
            type="button"
            onClick={handleCopyPromo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B1714]/90 transition-colors cursor-pointer"
          >
            {copiedPromo ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPromo ? inv.flashCopiedBtn : inv.flashCopyBtn}</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#0B1714]/90 transition-colors cursor-pointer"
            >
              {dict.common.cancel}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleConfirmFlashSale}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-md shadow-amber-900/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>
                {isProcessing
                  ? inv.flashProcessing
                  : isExpired
                  ? inv.flashVerifyHaccpCta
                  : inv.flashActivateCta}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
