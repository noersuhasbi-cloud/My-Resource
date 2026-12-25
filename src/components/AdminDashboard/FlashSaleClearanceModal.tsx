import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  Check,
  Copy,
  MapPin,
  PackageCheck,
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
  const { dict } = useTranslation();
  const inv = dict.inventory;
  const canonicalRole = activeStaffSession ? normalizeEnterpriseRole(activeStaffSession.userRole) : 'super_admin';
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const isWarehouseStaff = canonicalRole === 'warehouse' && !canViewValuation;

  const [rotateToFrontRack, setRotateToFrontRack] = useState<boolean>(true);
  const [requestMarkdownApproval, setRequestMarkdownApproval] = useState<boolean>(true);
  const [targetBinInput, setTargetBinInput] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [copiedPromo, setCopiedPromo] = useState<boolean>(false);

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
  // WAREHOUSE (PICKER/CHECKER) MODE: PHYSICAL ROTATION & CLEARANCE RELOCATION
  // Strictly ZERO Rupiah prices, ZERO POS promo codes, ZERO POS activation
  // =========================================================================
  if (isWarehouseStaff) {
    const handleConfirmWarehouseRotation = async () => {
      setIsProcessing(true);
      try {
        const res = await apiClient.submitWarehouseRackRotationRequest({
          batchId: batch.batchId,
          targetRackBinCode: resolvedTargetBin,
          requestMarkdownApproval: !isExpired && requestMarkdownApproval,
        });
        onShowToast(inv.rackRotationSuccessTitle, res.message);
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
          data-testid="warehouse-rack-rotation-modal"
          className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#12141C] text-slate-900 dark:text-slate-100 p-5 sm:p-6 space-y-4 shadow-2xl my-auto transition-colors gm-modal-pop"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800/80">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-[#164E29] text-white dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50">
                  <ArrowRightLeft className="w-3 h-3" />
                  {inv.rackRotationBadge}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {batch.batchId}
                </span>
              </div>
              <h3 className="text-base font-bold mt-1 text-slate-900 dark:text-slate-100">
                {inv.rackRotationTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={dict.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Operational Batch Summary (Zero Prices, Zero Promo Codes) */}
          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 space-y-3">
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

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-emerald-200/80 dark:border-emerald-800/50 text-xs">
              <div className="p-2.5 rounded-lg bg-white/90 dark:bg-[#090A0F] border border-slate-200 dark:border-slate-800/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {inv.rackRotationPhysicalQty}
                </div>
                <div className="text-base font-black font-mono tabular-nums text-[#164E29] dark:text-emerald-400 mt-0.5">
                  {batch.currentStock} {dict.common.units}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/90 dark:bg-[#090A0F] border border-slate-200 dark:border-slate-800/80">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {inv.rackRotationExpiryLabel}
                </div>
                <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">
                  {batch.expiryDate.split('T')[0]}
                </div>
              </div>
            </div>

            {/* Source Bin -> Target Front Clearance Bin */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  {inv.rackRotationSourceBin}
                </label>
                <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#090A0F] border border-slate-200 dark:border-slate-800 font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{batch.rackBinCode || 'Rak Utama'}</span>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  {inv.rackRotationTargetBin}
                </label>
                <input
                  type="text"
                  value={targetBinInput}
                  onChange={(e) => setTargetBinInput(e.target.value)}
                  placeholder={defaultFrontBin}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#090A0F] border border-emerald-400/70 dark:border-emerald-700/70 font-mono text-xs font-bold text-[#164E29] dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#164E29]"
                />
              </div>
            </div>
          </div>

          {/* Optional Request to Branch Manager (Never modifies POS directly) */}
          {!isExpired && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-[#090A0F] cursor-pointer">
              <input
                type="checkbox"
                checked={requestMarkdownApproval}
                onChange={(e) => setRequestMarkdownApproval(e.target.checked)}
                className="mt-0.5 rounded accent-[#164E29]"
              />
              <div className="text-xs">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {inv.rackRotationCheckboxRequest}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {inv.rackRotationCheckboxHint}
                </div>
              </div>
            </label>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/90 cursor-pointer"
            >
              {dict.common.cancel}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleConfirmWarehouseRotation}
              data-testid="warehouse-confirm-rack-rotation-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>
                {isProcessing
                  ? inv.flashProcessing
                  : !isExpired && requestMarkdownApproval
                  ? inv.rackRotationRequestCta
                  : inv.rackRotationConfirmCta}
              </span>
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // =========================================================================
  // OWNER & BRANCH MANAGER MODE: FULL 1-CLICK FLASH SALE GENERATOR (INTACT)
  // =========================================================================
  const normalPrice = batch.sellingPrice || Math.round(batch.unitCost * 1.35);
  const flashSalePrice = Math.round(normalPrice * 0.5);
  const potentialRecovery = Math.round(flashSalePrice * batch.currentStock);
  const promoCode = `KILAT50-${batch.sku.replace(/[^A-Z0-9]/g, '').slice(-4)}-${batch.batchId.slice(-3)}`;

  const handleCopyPromo = () => {
    const caption = `OBRAL KILAT 50% GROCEMART! ${batch.productName} (Lot ${batch.lotNumber}) ${formatIDR(flashSalePrice)} (${inv.flashNormalPrice} ${formatIDR(normalPrice)}). ${inv.flashPromoCodeLabel}: ${promoCode}. ${batch.currentStock} ${dict.common.units}.`;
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
      const mdRes = await apiClient.applyDynamicBatchMarkdowns([batch.batchId], 50);

      let rotationNote = '';
      if (rotateToFrontRack && !isExpired) {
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
      }

      if (mdRes.appliedCount > 0) {
        onShowToast(
          inv.flashActivatedTitle,
          `${batch.productName} (${batch.lotNumber}) → ${formatIDR(flashSalePrice)} POS${rotationNote}.`
        );
      } else {
        onShowToast('HACCP Safety Guard', mdRes.message);
      }

      await onCompleted();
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
        className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#12141C] text-slate-900 dark:text-slate-100 p-5 sm:p-6 space-y-4 shadow-2xl my-auto transition-colors gm-modal-pop"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800/80">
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
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={dict.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
              <div className="font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-white dark:bg-[#090A0F] border border-slate-200 dark:border-slate-800/80 text-slate-900 dark:text-slate-100 mt-0.5">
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
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-[#090A0F] cursor-pointer">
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
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
          <button
            type="button"
            onClick={handleCopyPromo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/90 transition-colors cursor-pointer"
          >
            {copiedPromo ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPromo ? inv.flashCopiedBtn : inv.flashCopyBtn}</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/90 transition-colors cursor-pointer"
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
