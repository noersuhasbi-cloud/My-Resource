import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type {
  PickerOrder,
  PickerOrderItem,
  InventoryItem,
  SubstitutionPromptRecord,
  StorageZoneType,
  StaffShiftSession,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { InfoTooltip } from '../InfoTooltip';
import { useTranslation } from '../../i18n/I18nContext';
import { canSessionViewValuation, normalizeEnterpriseRole } from '../../utils/rbac';
import {
  organizePickListByZone,
  detectCrossContaminationRisks,
} from '../../utils/groceryEngine.ts';
import {
  Scan,
  Scale,
  RefreshCw,
  CheckCircle2,
  MapPin,
  Check,
  X,
  Sparkles,
  ShoppingBag,
  Thermometer,
  ShieldCheck,
  MessageCircle,
  Send,
  ThumbsUp,
  ThumbsDown,
  Snowflake,
  Sun,
  ShieldAlert,
  Clock,
} from 'lucide-react';

interface PickerModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  inventory: InventoryItem[];
  activeStaffSession?: StaffShiftSession | null;
  onShowToast: (title: string, message: string) => void;
}

export const PickerModule: React.FC<PickerModuleProps> = ({
  theme,
  selectedStore,
  inventory,
  activeStaffSession = null,
  onShowToast,
}) => {
  const { dict, language } = useTranslation();
  const tp = dict.picker;
  const dateLocale = language === 'en' ? 'en-US' : 'id-ID';
  const canonicalRole = activeStaffSession ? normalizeEnterpriseRole(activeStaffSession.userRole) : 'super_admin';
  const isWarehouseStaff = canonicalRole === 'warehouse' && !canSessionViewValuation(activeStaffSession);
  const canViewPricing = !isWarehouseStaff;

  const [activeView, setActiveView] = useState<'queue' | 'prompts'>('queue');
  const [orders, setOrders] = useState<PickerOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<PickerOrder | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCompletingOrder, setIsCompletingOrder] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Catch Weight Modal State
  const [catchWeightItem, setCatchWeightItem] = useState<PickerOrderItem | null>(null);
  const [scaleGramsInput, setScaleGramsInput] = useState<number>(300);

  // Substitution & Customer Prompt Engine State
  const [substitutionPrompts, setSubstitutionPrompts] = useState<SubstitutionPromptRecord[]>([]);
  const [subItem, setSubItem] = useState<PickerOrderItem | null>(null);
  const [subOrder, setSubOrder] = useState<PickerOrder | null>(null);
  const [replacementSku, setReplacementSku] = useState<string>('');
  const [promptChannel, setPromptChannel] = useState<'WhatsApp' | 'InAppPush' | 'SMS'>('WhatsApp');
  const [absorbPriceDifference, setAbsorbPriceDifference] = useState<boolean>(true);
  const [isSubmittingSub, setIsSubmittingSub] = useState<boolean>(false);
  const [isSimulatingCustomerResponse, setIsSimulatingCustomerResponse] = useState<string | null>(null);
  const [subSuggestions, setSubSuggestions] = useState<
    Array<{
      sku: string;
      productName: string;
      category: string;
      sellingPrice: number;
      availableAtp: number;
      sameCategory: boolean;
      priceDelta: number;
    }>
  >([]);

  // Zone-Based Picking & HACCP Cross-Contamination
  const [selectedZoneFilter, setSelectedZoneFilter] = useState<'ALL' | StorageZoneType>('ALL');
  const [barrierBaggingVerifiedOrders, setBarrierBaggingVerifiedOrders] = useState<Record<string, boolean>>({});
  const [orderAssetType, setOrderAssetType] = useState<string>('COLD_CHAIN_THERMAL_BOX');
  const [orderAssetIds, setOrderAssetIds] = useState<string>('');
  const [orderAssetQty, setOrderAssetQty] = useState<number>(0);

  const isLight = theme === 'light';

  const formatZoneBadgeLabel = (zone?: StorageZoneType | string) => {
    if (zone === 'freezer') return tp.badgeFrozenShort;
    if (zone === 'cold_chilled') return tp.badgeChilledShort;
    return tp.badgeAmbientShort;
  };

  const formatPickerStatus = (status: string) => {
    if (status === 'assigned') return tp.statusAssigned;
    if (status === 'in_progress') return tp.statusInProgress;
    if (status === 'ready_for_packing' || status === 'completed') return tp.statusReadyToPack;
    if (status === 'dispatched') return tp.statusDispatched;
    return status.replace(/_/g, ' ');
  };

  const loadPickerData = async () => {
    setIsLoading(true);
    try {
      const [ordersRes, promptsRes] = await Promise.all([
        apiClient.getPickerOrders(
          selectedStore === 'CONSOLIDATED' ? 'ALL' : selectedStore,
          statusFilter === 'ALL' ? undefined : statusFilter
        ),
        apiClient
          .getSubstitutionPrompts(
            undefined,
            selectedStore === 'CONSOLIDATED' ? undefined : selectedStore
          )
          .catch(() => []),
      ]);

      setOrders(ordersRes);
      setSubstitutionPrompts(promptsRes);

      if (ordersRes.length > 0) {
        setSelectedOrder((prev) =>
          prev ? ordersRes.find((o) => o.orderId === prev.orderId) || ordersRes[0] : ordersRes[0]
        );
      } else {
        setSelectedOrder(null);
      }
    } catch (e) {
      console.error('Failed to load picker data:', e);
      onShowToast(dict.common.error, tp.emptyQueue);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPickerData();
  }, [selectedStore, statusFilter]);

  // Handle Scan Barcode
  const handleConfirmScan = async (item: PickerOrderItem) => {
    if (!selectedOrder) return;
    try {
      await apiClient.pickOrderItem(selectedOrder.orderId, item.id, item.barcode);
      onShowToast(tp.statusPicked, `${item.productName} (${item.sku})`);
      loadPickerData();
    } catch (err) {
      onShowToast(dict.common.error, String(err));
    }
  };

  // Handle Catch Weight Scale Save (NEVER leak price in toast for WAREHOUSE)
  const handleSaveCatchWeight = async () => {
    if (!selectedOrder || !catchWeightItem || scaleGramsInput <= 0) return;
    try {
      const res = await apiClient.recordCatchWeight(selectedOrder.orderId, catchWeightItem.id, scaleGramsInput);
      const targetGrams = catchWeightItem.estimatedWeightGrams || 300;
      const msg = canViewPricing
        ? `${catchWeightItem.productName}: ${scaleGramsInput}g (${tp.scaleTargetLabel} ${targetGrams}g) · ${tp.adjustedPriceLabel} ${formatIDR(res.item.finalPrice)}`
        : `${catchWeightItem.productName}: ${tp.scaleVerifiedLabel} ${scaleGramsInput}g (${tp.scaleTargetLabel} ${targetGrams}g)`;
      onShowToast(tp.scaleModalTitle, msg);
      setCatchWeightItem(null);
      loadPickerData();
    } catch (err) {
      onShowToast(dict.common.error, String(err));
    }
  };

  // Dispatch Quick Substitution Prompt to Customer
  const handleDispatchSubstitutionPrompt = async () => {
    const activeTargetOrder = subOrder || selectedOrder;
    if (!activeTargetOrder || !subItem || !replacementSku) return;
    setIsSubmittingSub(true);
    try {
      const res = await apiClient.requestSubstitutionPrompt({
        orderId: activeTargetOrder.orderId,
        itemId: subItem.id,
        replacementSku,
        channel: promptChannel,
        absorbPriceDifference,
      });

      onShowToast(tp.subModalTitle, `${res.prompt.customerName} (${res.prompt.channel})`);
      setSubItem(null);
      setSubOrder(null);
      loadPickerData();
    } catch (err) {
      onShowToast(dict.common.error, String(err));
    } finally {
      setIsSubmittingSub(false);
    }
  };

  // Smart OOS Substitution
  const handleExecuteSmartSubstitution = async () => {
    const activeTargetOrder = subOrder || selectedOrder;
    if (!activeTargetOrder || !subItem) return;
    setIsSubmittingSub(true);
    try {
      const res = await apiClient.proposeFulfillmentSubstitute(activeTargetOrder.orderId, {
        itemId: subItem.id,
        originalSku: subItem.sku,
        replacementSku: replacementSku || 'AUTO',
        reason: 'Out of Stock during Cold-Chain Picking',
        absorbPriceDelta: absorbPriceDifference,
        channel: promptChannel === 'WhatsApp' ? 'whatsapp' : 'email',
      });
      onShowToast(tp.subModalTitle, res.message);
      setSubItem(null);
      setSubOrder(null);
      loadPickerData();
    } catch (err: any) {
      onShowToast(dict.common.error, err?.message || String(err));
    } finally {
      setIsSubmittingSub(false);
    }
  };

  // Simulate Customer Decision
  const handleSimulateCustomerResponse = async (promptId: string, action: 'approve' | 'decline') => {
    setIsSimulatingCustomerResponse(promptId);
    try {
      const res = await apiClient.respondSubstitutionPrompt(promptId, action);
      onShowToast(action === 'approve' ? tp.btnApprove : tp.btnDecline, res.message);
      loadPickerData();
    } catch (err) {
      onShowToast(dict.common.error, String(err));
    } finally {
      setIsSimulatingCustomerResponse(null);
    }
  };

  // Handle Complete Order
  const handleCompleteOrder = async () => {
    if (!selectedOrder || isCompletingOrder) return;
    setIsCompletingOrder(true);
    try {
      const res = await apiClient.completeFulfillmentOrder(selectedOrder.orderId, {
        items: selectedOrder.items.map((it) => ({
          itemId: it.id,
          sku: it.sku,
          pickedQty: it.pickedQty > 0 ? it.pickedQty : it.orderedQty,
          actualWeightGrams: it.actualWeighedGrams,
        })),
        ...(orderAssetQty > 0
          ? {
              returnableAsset: {
                assetType: orderAssetType,
                assetIds: orderAssetIds.trim() || undefined,
                quantity: orderAssetQty,
              },
            }
          : {}),
      });
      const retMsg = res.returnableAssetRecord
        ? ` · ${res.returnableAssetRecord.qtyIssued}x ${res.returnableAssetRecord.containerLabel}`
        : '';
      onShowToast(tp.completeAndSealCta, `${res.message}${retMsg}`);
      setOrderAssetIds('');
      setOrderAssetQty(0);
      await loadPickerData();
    } catch (err: any) {
      onShowToast(dict.common.error, err?.message || String(err));
    } finally {
      setIsCompletingOrder(false);
    }
  };

  // Live price delta calculations (used ONLY when canViewPricing === true)
  const targetReplacementItem = inventory.find((i) => i.sku === replacementSku);
  const subQtyMult = Math.max(1, Number(subItem?.orderedQty) || 1);
  const originalItemPrice = subItem?.finalPrice ?? (subItem?.pricePerUnit || 0) * subQtyMult;
  const replacementPrice = (targetReplacementItem?.sellingPrice || 0) * subQtyMult;
  const priceDelta = replacementPrice - originalItemPrice;

  // Zone grouping & HACCP cross-contamination check
  const zoneGroups = useMemo(() => {
    if (!selectedOrder) return [];
    return organizePickListByZone(selectedOrder.items);
  }, [selectedOrder]);

  const haccpAlert = useMemo(() => {
    if (!selectedOrder) return { hasRisk: false, rawProteinItems: [], readyToEatItems: [], advisory: '' };
    return detectCrossContaminationRisks(selectedOrder.items);
  }, [selectedOrder]);

  const isBarrierVerified = selectedOrder ? Boolean(barrierBaggingVerifiedOrders[selectedOrder.orderId]) : false;

  const filteredOrderItems = useMemo(() => {
    if (!selectedOrder) return [];
    if (selectedZoneFilter === 'ALL') return selectedOrder.items;
    const group = zoneGroups.find((g) => g.zone === selectedZoneFilter);
    return group ? group.items : [];
  }, [selectedOrder, selectedZoneFilter, zoneGroups]);

  return (
    <div className="space-y-3">
      {/* Compact Odoo Sub-Navigation Strip */}
      <div
        className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] shadow-2xs' : 'bg-[#0B1714] border-[#1A312A]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <div className="flex items-center gap-1.5">
            <h2 className={`text-sm font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
              {tp.title}
            </h2>
            <InfoTooltip text={tp.tooltip} />
          </div>

          <div className="flex items-center gap-1 border-l border-[#CFDAD4] dark:border-[#1A312A] pl-2.5">
            <button
              type="button"
              onClick={() => setActiveView('queue')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'queue'
                  ? 'bg-[#0F4C3A] text-white shadow-2xs'
                  : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-[#132822]'
              }`}
            >
              <Scan className="w-3.5 h-3.5 shrink-0" />
              <span>{tp.tabQueue} ({orders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('prompts')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'prompts'
                  ? 'bg-[#0F4C3A] text-white shadow-2xs'
                  : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-[#132822]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{tp.tabPrompts} ({substitutionPrompts.length})</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={loadPickerData}
          disabled={isLoading}
          title={tp.refreshQueue}
          aria-label={tp.refreshQueue}
          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors shrink-0 cursor-pointer ${
            isLight
              ? 'bg-[#F8FAF9] border-[#CFDAD4] text-slate-700 hover:bg-slate-100'
              : 'bg-[#0F1F1B] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* VIEW 1: ACTIVE ORDER QUEUE & CATCH WEIGHT */}
      {activeView === 'queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Order Queue Column */}
          <div className="lg:col-span-4 space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className={`font-bold text-[11px] uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {tp.assignedQueueTitle}
              </h3>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={`px-2 py-1 rounded-lg text-xs border font-medium ${
                  isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-slate-700' : 'bg-[#0F1F1B] border-[#1A312A] text-slate-200'
                }`}
              >
                <option value="ALL">{tp.statusAll}</option>
                <option value="assigned">{tp.statusAssigned}</option>
                <option value="in_progress">{tp.statusInProgress}</option>
                <option value="ready_for_packing">{tp.statusReadyToPack}</option>
                <option value="dispatched">{tp.statusDispatched}</option>
              </select>
            </div>

            <div className="space-y-1.5 max-h-[680px] overflow-y-auto pr-0.5">
              {orders.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-[#CFDAD4] dark:border-[#1A312A] rounded-xl">
                  {tp.emptyQueue}
                </div>
              ) : (
                orders.map((order) => {
                  const isSelected = selectedOrder?.orderId === order.orderId;
                  const percentPicked = Math.round((order.pickedItems / Math.max(1, order.totalItems)) * 100);

                  return (
                    <div
                      key={order.orderId}
                      onClick={() => setSelectedOrder(order)}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-500/8 dark:bg-[#132822] shadow-xs ring-1 ring-emerald-600/40'
                          : isLight
                          ? 'bg-[#F8FAF9] border-[#CFDAD4] hover:bg-slate-50'
                          : 'bg-[#0B1714] border-[#1A312A] hover:bg-[#132822]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F4C3A] dark:text-emerald-400 truncate">
                          {order.orderId}
                        </span>
                        <span
                          className={`inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase border shrink-0 ${
                            order.priority === 'express_30min'
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              : 'bg-emerald-500/10 text-slate-600 dark:text-slate-300 border-[#CFDAD4] dark:border-[#1A312A]'
                          }`}
                        >
                          {order.priority.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {order.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{order.storeName}</span>
                      </div>

                      {/* Progress Bar */}
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-[10.5px] mb-1">
                          <span className="text-slate-600 dark:text-slate-300 font-semibold">
                            {order.pickedItems}/{order.totalItems} {tp.itemsPickedLabel}
                          </span>
                          <span
                            className={`font-bold font-mono ${
                              percentPicked >= 100 ? 'text-[#16A34A] dark:text-emerald-400' : 'gm-theme-link'
                            }`}
                          >
                            {percentPicked}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-200/80 dark:bg-[#06100D] h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              percentPicked >= 100 ? 'bg-[#16A34A]' : 'bg-[var(--theme-primary)]'
                            }`}
                            style={{ width: `${percentPicked}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Order Items Column */}
          <div className="lg:col-span-8 space-y-2.5 min-w-0">
            {selectedOrder ? (
              <div
                className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                  isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] shadow-2xs' : 'bg-[#0B1714] border-[#1A312A]'
                }`}
              >
                {/* Order Header */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 pb-2.5 border-b border-[#CFDAD4]/80 dark:border-[#1A312A]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                        {tp.orderHeadingPrefix}{selectedOrder.orderId}
                      </h3>
                      <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-emerald-500/15 dark:text-emerald-400">
                        {formatPickerStatus(selectedOrder.pickerStatus)}
                      </span>
                      {selectedOrder.stockReserved && (
                        <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          {tp.stockReservedBadge}
                        </span>
                      )}
                      {selectedOrder.suratJalanNumber && (
                        <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                          {selectedOrder.suratJalanNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                      {tp.customerLabel}{' '}
                      <strong className="text-slate-900 dark:text-slate-100 font-semibold">
                        {selectedOrder.customerName}
                      </strong>{' '}
                      ({selectedOrder.customerPhone}) &bull; {tp.targetLabel}{' '}
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {selectedOrder.targetDispatchTime}
                      </span>
                    </p>
                  </div>

                  {(selectedOrder.fulfillmentStatus === 'PENDING_PICKING' ||
                    (selectedOrder.pickerStatus !== 'ready_for_packing' &&
                      selectedOrder.pickerStatus !== 'completed')) &&
                  selectedOrder.fulfillmentStatus !== 'COMPLETED' &&
                  selectedOrder.fulfillmentStatus !== 'READY_FOR_PICKUP' ? (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedOrder.items.some(
                        (it) =>
                          it.storageZone === 'cold_chilled' ||
                          it.storageZone === 'freezer' ||
                          it.isCatchWeight
                      ) && (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-white/80 dark:bg-[#0F1F1B]">
                          <select
                            value={orderAssetType}
                            onChange={(e) => setOrderAssetType(e.target.value)}
                            className="bg-transparent text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
                          >
                            <option value="COLD_CHAIN_THERMAL_BOX">{tp.coldBoxOption}</option>
                            <option value="KRAT_PLASTIK_BUAH">{tp.plasticCrateOption}</option>
                          </select>
                          <input
                            type="text"
                            value={orderAssetIds}
                            onChange={(e) => setOrderAssetIds(e.target.value)}
                            placeholder={tp.assetIdsPlaceholder}
                            className="w-20 bg-transparent text-[10.5px] font-mono text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                          />
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={orderAssetQty || ''}
                            placeholder={tp.qtyPlaceholder}
                            onChange={(e) => setOrderAssetQty(Math.max(0, Number(e.target.value) || 0))}
                            className="w-9 bg-transparent text-[10.5px] font-mono font-bold text-center text-emerald-700 dark:text-emerald-400 focus:outline-none"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleCompleteOrder}
                        disabled={isCompletingOrder}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {isCompletingOrder ? tp.sealingAndSyncing : tp.completeAndSealCta}
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {selectedOrder.fulfillmentStatus === 'READY_FOR_PICKUP'
                        ? tp.readyForPickupBadge
                        : selectedOrder.suratJalanNumber
                        ? `${tp.sjIssuedPrefix} ${selectedOrder.suratJalanNumber}`
                        : tp.readyForDeliveryBadge}
                    </span>
                  )}
                </div>

                {/* COLD CHAIN ROUTE SEQUENCER (Unified Nocturnal Emerald Surface) */}
                <div className="mt-2.5 p-2.5 rounded-xl border border-[#CFDAD4] dark:border-[#1A312A] bg-emerald-50/40 dark:bg-[#0F1F1B] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {tp.coldChainRouteTitle}
                      </span>
                    </div>
                    <span className="inline-flex items-center whitespace-nowrap text-[10.5px] font-mono text-emerald-800 dark:text-emerald-300 font-semibold bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-md">
                      {tp.coldChainRouteTag}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                    <div className="px-2 py-1.5 rounded-lg bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A]">
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 uppercase font-bold flex items-center justify-center gap-1">
                        <Sun className="w-3 h-3 text-amber-500 shrink-0" /> {tp.stage1Title}
                      </div>
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-[11px] mt-0.5">{tp.stage1Sub}</div>
                    </div>
                    <div className="px-2 py-1.5 rounded-lg bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A]">
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 uppercase font-bold flex items-center justify-center gap-1">
                        <Thermometer className="w-3 h-3 text-emerald-500 shrink-0" /> {tp.stage2Title}
                      </div>
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-[11px] mt-0.5">{tp.stage2Sub}</div>
                    </div>
                    <div className="px-2 py-1.5 rounded-lg bg-[#F8FAF9] dark:bg-[#0B1714] border border-[#CFDAD4] dark:border-[#1A312A]">
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 uppercase font-bold flex items-center justify-center gap-1">
                        <Snowflake className="w-3 h-3 text-sky-500 shrink-0" /> {tp.stage3Title}
                      </div>
                      <div className="font-bold text-slate-800 dark:text-slate-200 text-[11px] mt-0.5">{tp.stage3Sub}</div>
                    </div>
                  </div>
                </div>

                {/* HACCP CROSS-CONTAMINATION HAZARD ALERT */}
                {haccpAlert.hasRisk && (
                  <div className="mt-2.5 p-2.5 rounded-xl border border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                            {tp.haccpAlertTitle}
                          </div>
                          <div className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>
                              {tp.rawItemsLabel} <strong>{haccpAlert.rawProteinItems?.join(', ') || '—'}</strong>
                            </span>
                            <span>&bull;</span>
                            <span>
                              {tp.readyToEatLabel} <strong>{haccpAlert.readyToEatItems?.join(', ') || '—'}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setBarrierBaggingVerifiedOrders((prev) => ({
                            ...prev,
                            [selectedOrder.orderId]: !prev[selectedOrder.orderId],
                          }));
                          onShowToast(
                            isBarrierVerified ? tp.verifyBarrierBtn : tp.barrierVerifiedBtn,
                            selectedOrder.orderId
                          );
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                          isBarrierVerified
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>{isBarrierVerified ? tp.barrierVerifiedBtn : tp.verifyBarrierBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* MULTI-TOTE BAGGING ASSIGNMENT BAR */}
                <div
                  data-testid="tote-packing-stations"
                  className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs"
                >
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap mr-0.5">
                    {tp.toteStationsLabel}
                  </span>
                  {zoneGroups.map((zg) => (
                    <div
                      key={zg.zone}
                      className="px-2 py-0.5 rounded-lg border border-[#CFDAD4] dark:border-[#1A312A] bg-slate-50 dark:bg-[#0F1F1B] text-[10.5px] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {zg.tote?.toteBarcode || `TOTE-${zg.zone.toUpperCase()}`}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        ({zg.items.length} {tp.itemsCountSuffix} &bull; {formatZoneBadgeLabel(zg.zone)})
                      </span>
                      {zg.tote?.gelPackVerified && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9.5px] font-bold">
                          {tp.icePackBadge}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* ZONE FILTER TABS */}
                <div className="mt-3 flex items-center gap-1.5 border-b border-slate-200 dark:border-[#1A312A]/80 pb-2.5 flex-wrap">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mr-0.5">
                    {tp.filterByZone}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedZoneFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      selectedZoneFilter === 'ALL'
                        ? 'bg-[#0F4C3A] text-white shadow-2xs'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-[#0B1714]/90 text-slate-300 hover:bg-[#132822] border border-[#1A312A]/80'
                    }`}
                  >
                    {tp.allZones} ({selectedOrder.items.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedZoneFilter('ambient')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      selectedZoneFilter === 'ambient'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-[#0B1714]/90 text-slate-300 hover:bg-[#132822] border border-[#1A312A]/80'
                    }`}
                  >
                    {tp.zoneAmbient} ({zoneGroups.find((g) => g.zone === 'ambient')?.items.length || 0})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedZoneFilter('cold_chilled')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      selectedZoneFilter === 'cold_chilled'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-[#0B1714]/90 text-slate-300 hover:bg-[#132822] border border-[#1A312A]/80'
                    }`}
                  >
                    {tp.zoneChilled} ({zoneGroups.find((g) => g.zone === 'cold_chilled')?.items.length || 0})
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedZoneFilter('freezer')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      selectedZoneFilter === 'freezer'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-[#0B1714]/90 text-slate-300 hover:bg-[#132822] border border-[#1A312A]/80'
                    }`}
                  >
                    {tp.zoneFrozen} ({zoneGroups.find((g) => g.zone === 'freezer')?.items.length || 0})
                  </button>
                </div>

                {/* CLEAN 2-ROW PICKING ITEM CARDS (ZERO CRUSHED METADATA, ZERO WRAPPING BUTTONS) */}
                <div className="space-y-2.5 mt-3.5">
                  {filteredOrderItems.map((item) => {
                    const isPicked = item.status === 'picked';
                    const isSubstituted = item.status === 'substituted';
                    const targetGrams = item.estimatedWeightGrams || 300;

                    return (
                      <div
                        key={item.id}
                        data-testid={`picker-item-card-${item.sku}`}
                        className={`p-3.5 rounded-xl border transition-all space-y-2 ${
                          isPicked
                            ? 'bg-emerald-50/45 dark:bg-emerald-950/20 border-emerald-500/35'
                            : isSubstituted
                            ? 'bg-purple-50/45 dark:bg-purple-950/20 border-purple-500/35'
                            : isLight
                            ? 'bg-slate-50/70 border-slate-200'
                            : 'bg-[#06100D] border-[#1A312A]/80'
                        }`}
                      >
                        {/* ROW 1: Product Name + whitespace-nowrap Badges + Right-Aligned Status Pill */}
                        <div className="flex items-center justify-between gap-2.5 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="font-bold text-xs sm:text-[13px] text-slate-900 dark:text-slate-100">
                              {item.productName}
                            </span>
                            {item.isCatchWeight && (
                              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25">
                                {tp.badgeCatchWeight}
                              </span>
                            )}
                            {isSubstituted && (
                              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/25">
                                {tp.badgeSubstituted}
                              </span>
                            )}
                            {Boolean(item.isConsignment || inventory.find((inv) => inv.sku === item.sku)?.isConsignment) && (
                              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold bg-teal-500/15 text-teal-800 dark:text-teal-300 border border-teal-500/25">
                                Consignment
                              </span>
                            )}
                            {item.storageZone && (
                              <span
                                className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  item.storageZone === 'freezer'
                                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25'
                                    : item.storageZone === 'cold_chilled'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                }`}
                              >
                                {formatZoneBadgeLabel(item.storageZone)}
                              </span>
                            )}
                          </div>

                          {/* Crisp Right-Aligned Status Pill */}
                          {isPicked ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                              <Check className="w-3 h-3 shrink-0" />
                              {tp.statusPicked}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/80 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300">
                              <Clock className="w-3 h-3 shrink-0" />
                              {tp.statusPending}
                            </span>
                          )}
                        </div>

                        {/* ROW 2: Horizontal SKU/Aisle/Shelf Breadcrumb (Left) + Single-Line Action Buttons (Right) */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1 border-t border-slate-200/60 dark:border-[#1A312A]/70">
                          <div className="space-y-1 min-w-0">
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium">
                              <span className="font-mono whitespace-nowrap">SKU: {item.sku}</span>
                              <span>&bull;</span>
                              <span className="whitespace-nowrap">
                                {tp.aisleLabel}: <strong className="text-slate-800 dark:text-slate-200">{item.aisleLocation}</strong>
                              </span>
                              <span>&bull;</span>
                              <span className="whitespace-nowrap">
                                {tp.shelfLabel}: <strong className="text-slate-800 dark:text-slate-200">{item.shelfLocation}</strong>
                              </span>
                            </div>

                            {/* Catch-Weight Verified Readout — STRICTLY HIDE Adjusted Rp for WAREHOUSE */}
                            {item.isCatchWeight && item.actualWeighedGrams && (
                              <div
                                data-testid={`picker-weight-readout-${item.sku}`}
                                className="text-[11px] font-mono text-amber-700 dark:text-amber-300 font-semibold"
                              >
                                {tp.scaleVerifiedLabel} {item.actualWeighedGrams}g ({tp.scaleTargetLabel} {targetGrams}g)
                                {canViewPricing && (item.finalPrice || 0) > 0 && (
                                  <span>
                                    {' '}&bull; {tp.adjustedPriceLabel} {formatIDR(item.finalPrice)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Single-Line Action Buttons */}
                          {!isPicked && (
                            <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap shrink-0">
                              {item.isCatchWeight && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCatchWeightItem(item);
                                    setScaleGramsInput(item.actualWeighedGrams || targetGrams);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Scale className="w-3.5 h-3.5 shrink-0" />
                                  <span>{tp.btnWeigh}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleConfirmScan(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Scan className="w-3.5 h-3.5 shrink-0" />
                                <span>{tp.btnScanBarcode}</span>
                              </button>

                              {!isSubstituted && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setSubItem(item);
                                    setSubOrder(selectedOrder);
                                    setSubSuggestions([]);
                                    const fallbackSku = inventory.find((i) => i.sku !== item.sku)?.sku || 'SKU-PRD-002';
                                    setReplacementSku(fallbackSku);
                                    try {
                                      const sug = await apiClient.getFulfillmentSubstituteSuggestions(
                                        selectedOrder.orderId,
                                        item.sku
                                      );
                                      if (sug.suggestions.length > 0) {
                                        setSubSuggestions(sug.suggestions);
                                        setReplacementSku(sug.suggestions[0].sku);
                                      }
                                    } catch {
                                      // Keep inventory dropdown fallback
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    isLight
                                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                      : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
                                  }`}
                                >
                                  <span>{tp.btnProposeSub}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className={`p-12 text-center rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]/80'}`}>
                <ShoppingBag className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                <h3 className="font-bold text-sm text-slate-700 dark:text-slate-200">{tp.selectOrderPrompt}</h3>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: REAL-TIME SUBSTITUTION & BUYER PROMPTS */}
      {activeView === 'prompts' && (
        <div
          className={`p-4 sm:p-5 rounded-xl border ${
            isLight ? 'bg-white border-slate-200 shadow-2xs' : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
              {tp.promptsTitle}
            </h3>
            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              {substitutionPrompts.filter((p) => p.promptStatus === 'pending_customer_approval').length}{' '}
              {tp.pendingBuyerDecision}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {substitutionPrompts.length === 0 ? (
              <div className="col-span-full py-10 text-center text-slate-500 dark:text-slate-400 text-xs border border-slate-200 dark:border-[#1A312A]/80 rounded-xl">
                {tp.emptyPrompts}
              </div>
            ) : (
              substitutionPrompts.map((prompt) => {
                const isPending = prompt.promptStatus === 'pending_customer_approval';
                const isApproved =
                  prompt.promptStatus === 'approved_by_customer' ||
                  prompt.promptStatus === 'auto_timeout_approved';

                return (
                  <div
                    key={prompt.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                      isPending
                        ? 'border-amber-400/80 bg-amber-500/5 shadow-xs'
                        : isApproved
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-rose-500/40 bg-rose-500/5'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100">
                          {prompt.id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase whitespace-nowrap ${
                            isPending
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              : isApproved
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {prompt.promptStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {tp.orderHeadingPrefix}{prompt.orderId} &bull; {prompt.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                        <MessageCircle className="w-3 h-3 text-emerald-500" />
                        {prompt.channel} ({prompt.customerPhone})
                      </div>

                      <div className="mt-3 p-3 rounded-xl bg-white dark:bg-[#06100D] border border-slate-100 dark:border-[#1A312A]/80 space-y-2 text-xs">
                        <div>
                          <span className="text-[10px] text-rose-500 font-semibold block uppercase">{tp.outOfStockLabel}</span>
                          <div className="font-medium text-slate-700 dark:text-slate-300">
                            {prompt.originalProductName} ({prompt.originalSku})
                          </div>
                          {canViewPricing && (prompt.originalPrice || 0) > 0 && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {formatIDR(prompt.originalPrice)}
                            </div>
                          )}
                        </div>

                        <div className="border-t border-slate-100 dark:border-[#1A312A]/80 pt-1.5">
                          <span className="text-[10px] text-emerald-600 font-semibold block uppercase">{tp.suggestedUpgradeLabel}</span>
                          <div className="font-bold text-emerald-700 dark:text-emerald-300">
                            {prompt.replacementProductName} ({prompt.replacementSku})
                          </div>
                          {canViewPricing && (prompt.replacementPrice || 0) > 0 && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {formatIDR(prompt.replacementPrice)}{' '}
                              {prompt.absorbPriceDifference ? (
                                <span className="text-emerald-600 font-semibold">({tp.storeAbsorbedLabel})</span>
                              ) : (
                                <span className="text-amber-600 font-semibold">({formatIDR(prompt.priceDelta)})</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#1A312A]/80">
                      {isPending ? (
                        <div className="space-y-1.5">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase block">
                            {tp.simulateDecisionLabel}
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleSimulateCustomerResponse(prompt.id, 'approve')}
                              disabled={isSimulatingCustomerResponse === prompt.id}
                              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              {tp.btnApprove}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulateCustomerResponse(prompt.id, 'decline')}
                              disabled={isSimulatingCustomerResponse === prompt.id}
                              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              {tp.btnDecline}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">{tp.decidedLabel}</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {prompt.decidedAt ? new Date(prompt.decidedAt).toLocaleTimeString(dateLocale) : tp.resolvedLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Catch-Weight Scale Modal */}
      {catchWeightItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto`}>
            <div
              className={`w-full max-w-[95vw] sm:max-w-md rounded-2xl border shadow-2xl p-4 sm:p-5 my-auto ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1A312A]/80 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500 text-white">
                    <Scale className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base">{tp.scaleModalTitle}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tp.scaleModalSub}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCatchWeightItem(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 text-xs">
                  <div className="font-semibold">{catchWeightItem.productName}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tp.estimatedWeightLabel} {catchWeightItem.estimatedWeightGrams || 300}g
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {tp.scaleReadingLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={scaleGramsInput}
                    onChange={(e) => setScaleGramsInput(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl text-sm border font-mono font-bold ${
                      isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                {/* STRICTLY HIDE RECALCULATED PRICE FROM WAREHOUSE */}
                {canViewPricing && (
                  <div className="p-3 rounded-xl border text-xs flex items-center justify-between bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25">
                    <span>{tp.recalculatedPriceLabel}</span>
                    <span className="font-mono font-bold text-base">
                      {formatIDR(
                        Math.round(
                          (scaleGramsInput / 100) *
                            (catchWeightItem.pricePer100g || 40000) *
                            Math.max(1, catchWeightItem.pickedQty || catchWeightItem.orderedQty || 1)
                        )
                      )}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCatchWeightItem(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-[#1A312A]/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
                  >
                    {dict.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCatchWeight}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                  >
                    {tp.captureScaleCta}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Quick Substitution & Customer Prompt Dispatch Modal */}
      {subItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={`${theme === 'dark' ? 'dark' : ''} fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto`}>
            <div
              className={`w-full max-w-[95vw] sm:max-w-lg rounded-2xl border shadow-2xl p-4 sm:p-5 my-auto max-h-[90vh] overflow-y-auto ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1A312A]/80 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-600 text-white">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base">{tp.subModalTitle}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tp.subModalSub}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubItem(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25">
                  <span className="font-bold text-rose-900 dark:text-rose-300">
                    {tp.outOfStockLabel} {subItem.productName} ({subItem.sku})
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {tp.orderedUnitsPrefix} {subItem.orderedQty} {dict.common.units}
                    {canViewPricing && originalItemPrice > 0 && ` • ${formatIDR(originalItemPrice)}`}
                  </p>
                </div>

                <div>
                  <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">
                    {tp.selectReplacementLabel}
                  </label>
                  <select
                    value={replacementSku}
                    onChange={(e) => setReplacementSku(e.target.value)}
                    className={`w-full p-2.5 rounded-xl border ${
                      isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    {subSuggestions.length > 0
                      ? subSuggestions.map((s) => (
                          <option key={s.sku} value={s.sku}>
                            {s.sameCategory ? tp.sameCategoryTag : ''}
                            {s.productName} ({s.sku})
                            {canViewPricing ? ` — ${formatIDR(s.sellingPrice)}` : ''} (ATP: {s.availableAtp})
                          </option>
                        ))
                      : inventory
                          .filter((i) => i.sku !== subItem.sku)
                          .map((item, idx) => (
                            <option key={`${item.sku}-${idx}`} value={item.sku}>
                              {item.productName} ({item.sku})
                              {canViewPricing ? ` — ${formatIDR(item.sellingPrice)}` : ''} ({item.currentStock} {dict.common.units})
                            </option>
                          ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">
                      {tp.pushChannelLabel}
                    </label>
                    <select
                      value={promptChannel}
                      onChange={(e) => setPromptChannel(e.target.value as any)}
                      className={`w-full p-2.5 rounded-xl border ${
                        isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                      }`}
                    >
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="InAppPush">In-App Push</option>
                      <option value="SMS">SMS</option>
                    </select>
                  </div>

                  {canViewPricing && (
                    <div className="flex flex-col justify-end">
                      <label className="flex items-center gap-2 cursor-pointer p-2.5 rounded-xl border border-slate-200 dark:border-[#1A312A]/80 bg-slate-50 dark:bg-[#06100D]">
                        <input
                          type="checkbox"
                          checked={absorbPriceDifference}
                          onChange={(e) => setAbsorbPriceDifference(e.target.checked)}
                          className="rounded text-emerald-600"
                        />
                        <span className="font-semibold text-[11px]">{tp.storeAbsorbsDeltaLabel}</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Price Delta Preview — STRICTLY HIDDEN FOR WAREHOUSE */}
                {canViewPricing && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1A312A]/80 bg-slate-50 dark:bg-[#06100D] flex items-center justify-between">
                    <div>
                      <span className="font-semibold">{tp.priceDeltaTitle}</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatIDR(originalItemPrice)} &rarr; {formatIDR(replacementPrice)}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      {priceDelta >= 0 ? `+${formatIDR(priceDelta)}` : formatIDR(priceDelta)}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSubItem(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-[#1A312A]/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
                  >
                    {dict.common.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingSub}
                    onClick={handleDispatchSubstitutionPrompt}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-blue-500/40 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/10 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {tp.btnPromptOnly}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingSub}
                    onClick={handleExecuteSmartSubstitution}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingSub ? <RefreshCw className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                    {tp.btnSwapAndNotify}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
