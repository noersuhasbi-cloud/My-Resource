import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { InfoTooltip } from '../InfoTooltip';
import type {
  WasteRecord,
  InventoryItem,
  InventoryBatch,
  WasteReason,
  WasteAction,
  WeightToleranceConfig,
  NaturalShrinkageAdjustment,
  VendorCreditNote,
  WasteDisposition,
  StoreOutletSchedule,
  StaffShiftSession,
  StandardWasteReasonCode,
  WasteApprovalStatusCode,
} from '../../types/index.ts';
import { apiClient, isAbortError } from '../../services/apiClient';
import { generateRmaNumber } from '../../utils/groceryEngine.ts';
import { usePrint } from '../../context/PrintContext';
import { useTranslation } from '../../i18n/I18nContext';
import {
  normalizeEnterpriseRole,
  isOwnerRoleCode,
  canSessionViewValuation,
} from '../../utils/rbac';
import {
  Trash2,
  TrendingDown,
  Plus,
  RefreshCw,
  Search,
  FileText,
  CheckCircle2,
  X,
  FileCheck2,
  Scale,
  Droplets,
  ShieldCheck,
  AlertTriangle,
  Printer,
  PackageCheck,
  RotateCcw,
  Truck,
  Camera,
  Clock,
  Check,
  XCircle,
  Eye,
  Filter,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlignJustify,
  Rows3,
} from 'lucide-react';

const STANDARD_WASTE_REASONS: StandardWasteReasonCode[] = [
  'EXPIRED',
  'DAMAGED',
  'MOISTURE_LOSS',
  'MISSING_DISCREPANCY',
];

function resolveCanonicalReasonCode(record: WasteRecord): StandardWasteReasonCode {
  const explicit = record.standardReason || record.reasonCode;
  if (explicit && STANDARD_WASTE_REASONS.includes(explicit)) {
    return explicit;
  }
  const raw = String(record.reason || '').toUpperCase();
  if (raw === 'EXPIRED') return 'EXPIRED';
  if (raw === 'MOISTURE_LOSS' || raw.includes('MOISTURE')) return 'MOISTURE_LOSS';
  if (raw === 'MISSING_DISCREPANCY' || raw.includes('MISSING') || raw.includes('THEFT')) {
    return 'MISSING_DISCREPANCY';
  }
  return 'DAMAGED';
}

function resolveApprovalStatus(record: WasteRecord): WasteApprovalStatusCode {
  if (record.status) return record.status;
  if (record.approvalStatus) return record.approvalStatus;
  return 'AUTO_APPROVED';
}

interface WasteModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  inventory: InventoryItem[];
  batches?: InventoryBatch[];
  storeOutlets?: StoreOutletSchedule[];
  activeStaffSession?: StaffShiftSession | null;
  weightTolerances?: WeightToleranceConfig[];
  onRefreshData?: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const WasteModule: React.FC<WasteModuleProps> = ({
  theme,
  selectedStore,
  inventory,
  batches = [],
  storeOutlets = [],
  activeStaffSession,
  weightTolerances = [],
  onRefreshData,
  onShowToast,
}) => {
  const { triggerPrint } = usePrint();
  const { language, dict, formatRp, formatNumber } = useTranslation();
  const tw = dict.waste;
  const dateLocale = language === 'id' ? 'id-ID' : 'en-US';

  const normalizedRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const isWarehouseRole = normalizedRole === 'warehouse';
  const canViewFinancialLoss = !isWarehouseRole && canSessionViewValuation(activeStaffSession);
  const canApproveWaste =
    !isWarehouseRole &&
    (isOwnerRoleCode(activeStaffSession?.roleCode) ||
      normalizedRole === 'super_admin' ||
      normalizedRole === 'store_manager' ||
      activeStaffSession?.roleCode === 'STORE_MANAGER');

  // Navigation View: Standard Scrap vs Pending Approval Queue vs RTV Claims (non-warehouse) vs Natural Moisture Loss
  const [activeView, setActiveView] = useState<'spoilage' | 'pending_approval' | 'rtv' | 'natural_shrinkage'>('spoilage');

  useEffect(() => {
    if (isWarehouseRole && activeView === 'rtv') {
      setActiveView('spoilage');
    }
  }, [isWarehouseRole, activeView]);

  // Existing Spoilage Records State
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>([]);
  const [vendorCreditNotes, setVendorCreditNotes] = useState<VendorCreditNote[]>([]);
  const [selectedRmaForDetail, setSelectedRmaForDetail] = useState<VendorCreditNote | null>(null);
  const [previewPhotoRecord, setPreviewPhotoRecord] = useState<WasteRecord | null>(null);
  const [inspectedRecord, setInspectedRecord] = useState<WasteRecord | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<{
    totalShrinkageCost: number;
    pendingShrinkageCost?: number;
    pendingApprovalCount?: number;
    count: number;
    byReason: { [reason: string]: number };
    byStore: { [store: string]: number };
  }>({
    totalShrinkageCost: 0,
    pendingShrinkageCost: 0,
    pendingApprovalCount: 0,
    count: 0,
    byReason: {},
    byStore: {},
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [reasonFilter, setReasonFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');
  const [page, setPage] = useState<number>(1);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Spoilage & 3-Way Disposition Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalSku, setModalSku] = useState<string>(inventory[0]?.sku || 'SKU-PRD-001');
  const [modalStoreId, setModalStoreId] = useState<string>(
    selectedStore && selectedStore !== 'CONSOLIDATED' && selectedStore !== 'ALL'
      ? selectedStore
      : 'store-jkt-senopati'
  );
  const [modalBatchId, setModalBatchId] = useState<string>('');
  const [modalQty, setModalQty] = useState<number>(1);
  const [modalDisposition, setModalDisposition] = useState<WasteDisposition>('unsalvageable_scrap');
  const [modalSupplierName, setModalSupplierName] = useState<string>('PT Agro Fresh Nusantara');
  const [modalRtvReason, setModalRtvReason] = useState<'spoiled_on_delivery' | 'broken_seal' | 'cold_chain_breach' | 'pest_defect' | 'wrong_grade'>('spoiled_on_delivery');
  const [modalReasonCode, setModalReasonCode] = useState<StandardWasteReasonCode | ''>('');
  const [modalAction, setModalAction] = useState<WasteAction>('bio_compost');
  const [modalPhotoDataUrl, setModalPhotoDataUrl] = useState<string>('');
  const [modalPhotoFilename, setModalPhotoFilename] = useState<string>('');
  const [modalValidationError, setModalValidationError] = useState<string>('');
  const [modalReporter, setModalReporter] = useState<string>(activeStaffSession?.userName || 'Staf Gudang');
  const [modalNotes, setModalNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Natural Shrinkage & Weight Loss State
  const [tolerances, setTolerances] = useState<WeightToleranceConfig[]>(weightTolerances);
  const [naturalAdjustments, setNaturalAdjustments] = useState<NaturalShrinkageAdjustment[]>([]);
  const [isNaturalModalOpen, setIsNaturalModalOpen] = useState<boolean>(false);
  const [naturalSku, setNaturalSku] = useState<string>(inventory[0]?.sku || 'SKU-PRD-001');
  const [naturalStoreId, setNaturalStoreId] = useState<string>('store-jkt-senopati');
  const [recordedGrossWeight, setRecordedGrossWeight] = useState<number>(1000);
  const [actualScaleWeight, setActualScaleWeight] = useState<number>(960);
  const [naturalBatchId, setNaturalBatchId] = useState<string>('BATCH-AVO-2026-088');
  const [naturalNotes, setNaturalNotes] = useState<string>('Pemeriksaan ulang susut timbang produk segar');
  const [isSubmittingNatural, setIsSubmittingNatural] = useState<boolean>(false);

  // Editing Category Tolerance Modal
  const [editingCategory, setEditingCategory] = useState<WeightToleranceConfig | null>(null);
  const [editTolerancePercent, setEditTolerancePercent] = useState<number>(5.0);

  const isLight = theme === 'light';

  const isMountedRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterOpen(false);
        setInspectedRecord(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const loadWasteData = async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const scope = selectedStore === 'CONSOLIDATED' ? 'ALL' : selectedStore;
      const [wasteRes, tolRes, natRes, rtvRes] = await Promise.all([
        apiClient.getWasteRecords(scope, signal),
        apiClient.getWeightTolerances().catch(() => weightTolerances),
        apiClient.getNaturalShrinkageAdjustments(selectedStore === 'CONSOLIDATED' ? undefined : selectedStore).catch(() => []),
        isWarehouseRole
          ? Promise.resolve<VendorCreditNote[]>([])
          : apiClient.getVendorCreditNotes(scope).catch(() => []),
      ]);
      if (signal?.aborted || !isMountedRef.current) return;
      setWasteRecords(wasteRes.records);
      setMetrics(wasteRes.metrics);
      setTolerances(tolRes.length > 0 ? tolRes : weightTolerances);
      setNaturalAdjustments(natRes);
      setVendorCreditNotes(rtvRes);
    } catch (e) {
      if (signal?.aborted || isAbortError(e) || !isMountedRef.current) return;
      console.warn('Transient waste records fetch error:', e);
      onShowToast(dict.common.error, language === 'id' ? 'Gagal memuat catatan susut' : 'Failed to retrieve waste logs');
    } finally {
      if (!signal?.aborted && isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadWasteData(controller.signal);
    return () => controller.abort();
  }, [selectedStore, isWarehouseRole]);

  useEffect(() => {
    if (selectedStore && selectedStore !== 'CONSOLIDATED' && selectedStore !== 'ALL') {
      setModalStoreId(selectedStore);
    }
  }, [selectedStore]);

  useEffect(() => {
    if (activeStaffSession?.userName) {
      setModalReporter(activeStaffSession.userName);
    }
  }, [activeStaffSession?.userName]);

  const selectedItem = inventory.find((i) => i.sku === modalSku);
  const calculatedLoss = (selectedItem?.unitCost || 0) * modalQty;

  const matchingBatches = batches.filter(
    (b) => b.sku === modalSku && b.currentStock > 0 && (!modalStoreId || b.storeId === modalStoreId)
  );
  const activeModalBatch =
    matchingBatches.find((b) => b.batchId === modalBatchId) || matchingBatches[0];
  const modalBatchStock = Math.max(
    1,
    activeModalBatch?.currentStock || selectedItem?.currentStock || 1
  );
  const modalShrinkagePct = Number(((modalQty / modalBatchStock) * 100).toFixed(2));
  const modalCatKey = String(selectedItem?.category || 'produce').toLowerCase();
  const modalCategoryTolerance =
    tolerances.find((t) => t.category.toLowerCase() === modalCatKey)
      ?.maxEvaporationTolerancePercent ?? 5.0;
  const modalExceedsTolerance = modalShrinkagePct > modalCategoryTolerance;

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setModalPhotoDataUrl('');
      setModalPhotoFilename('');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setModalValidationError(tw.photoInvalidTypeErr);
      setModalPhotoDataUrl('');
      setModalPhotoFilename('');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setModalValidationError(tw.photoTooLargeErr);
      setModalPhotoDataUrl('');
      setModalPhotoFilename('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setModalPhotoDataUrl(String(reader.result || ''));
      setModalPhotoFilename(file.name);
      setModalValidationError('');
    };
    reader.readAsDataURL(file);
  };

  const handleApprovalDecision = async (
    recordId: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (!canApproveWaste || approvingId) return;
    setApprovingId(recordId);
    try {
      const res = await apiClient.approveWasteRecord(recordId, decision);
      onShowToast(
        decision === 'APPROVED' ? tw.statuses.APPROVED : tw.statuses.REJECTED,
        res.message
      );
      await loadWasteData();
      onRefreshData?.();
    } catch (err: any) {
      onShowToast('Approval Error', err?.message || String(err));
    } finally {
      setApprovingId(null);
    }
  };

  const handleCreateWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalSku || modalQty <= 0) return;

    if (modalDisposition === 'unsalvageable_scrap') {
      if (!modalReasonCode) {
        setModalValidationError(tw.reasonRequiredErr);
        return;
      }
      if (!modalPhotoDataUrl) {
        setModalValidationError(tw.evidencePhotoRequiredErr);
        return;
      }
    }

    setModalValidationError('');
    setIsSubmitting(true);
    try {
      if (modalDisposition === 'vendor_rtv_claim') {
        const rmaNum = generateRmaNumber();
        const rtvRes = await apiClient.createVendorCreditNote({
          rmaNumber: rmaNum,
          supplierName: modalSupplierName,
          storeId: modalStoreId,
          sku: modalSku,
          productName: selectedItem?.productName || 'Perishable Inventory',
          quantityReturned: modalQty,
          unit: selectedItem?.unit || 'kg',
          unitCost: selectedItem?.unitCost || 0,
          totalCreditIDR: calculatedLoss,
          reason: modalRtvReason,
          status: 'pending_pickup',
          notes: modalNotes || `RTV claim logged for ${modalQty} units due to ${modalRtvReason}.`,
        });

        onShowToast(
          tw.dispositionRtv,
          `${rtvRes.creditNote.creditNoteId} (RMA: ${rmaNum}) · ${formatRp(calculatedLoss)}`
        );
      } else if (modalDisposition === 'customer_return_restock') {
        const storeNameLookup: Record<string, string> = {
          'store-jkt-senopati': 'GroceMart Senopati Flagship',
          'store-jkt-pik': 'GroceMart PIK 2 The Avenue',
          'store-jkt-menteng': 'GroceMart Menteng Heritage',
          'store-bdg-dago': 'GroceMart Dago Green Market',
          'store-sby-gubeng': 'GroceMart Gubeng Central Hub',
          'store-bali-canggu': 'GroceMart Batu Bolong Organic',
        };
        const rmaRes = await apiClient.createComplianceRma({
          sourceChannel: 'POS',
          sourceReferenceId: `RESTOCK-${Date.now().toString().slice(-6)}`,
          storeId: modalStoreId,
          storeName: storeNameLookup[modalStoreId] || 'GroceMart Senopati Flagship',
          customerName: 'Store Counter Customer Return',
          refundMethod: 'STORE_CREDIT',
          items: [
            {
              sku: modalSku,
              productName: selectedItem?.productName || modalSku,
              category: selectedItem?.category,
              quantity: modalQty,
              unitPriceIDR: selectedItem?.sellingPrice || selectedItem?.unitCost || 0,
              unitCostIDR: selectedItem?.unitCost || 0,
              disposition: 'RESTOCK_ATP',
              reason: modalNotes || 'Returned in sealed, sellable condition.',
            },
          ],
          notes: modalNotes || `Customer return restock (${modalQty} units).`,
        });

        onShowToast(
          tw.dispositionRestock,
          `${modalQty} ${selectedItem?.productName || modalSku} (${rmaRes.rma.notaReturNumber})`
        );
      } else {
        const legacyReasonMap: Record<StandardWasteReasonCode, WasteReason> = {
          EXPIRED: 'expired',
          DAMAGED: 'damaged_in_transit',
          MOISTURE_LOSS: 'NATURAL_MOISTURE_SHRINKAGE',
          MISSING_DISCREPANCY: 'pest_spoilage',
        };
        const chosenCode = modalReasonCode as StandardWasteReasonCode;
        const res = await apiClient.logWaste({
          sku: modalSku,
          storeId: modalStoreId,
          batchId: modalBatchId || activeModalBatch?.batchId,
          quantityScrapped: modalQty,
          reason: legacyReasonMap[chosenCode],
          standardReason: chosenCode,
          reasonCode: chosenCode,
          evidencePhotoUrl: modalPhotoDataUrl,
          evidencePhotoName: modalPhotoFilename || 'evidence.jpg',
          actionTaken: modalAction,
          reportedBy: modalReporter,
          notes: modalNotes,
        });

        const statusCode = resolveApprovalStatus(res.wasteRecord);
        onShowToast(
          tw.statuses[statusCode],
          res.message || `${res.wasteRecord.productName} (${tw.statuses[statusCode]})`
        );
      }

      setIsModalOpen(false);
      setModalQty(1);
      setModalNotes('');
      setModalBatchId('');
      setModalReasonCode('');
      setModalPhotoDataUrl('');
      setModalPhotoFilename('');
      setModalValidationError('');
      await loadWasteData();
      onRefreshData?.();
    } catch (err: any) {
      const msg = err?.message || String(err);
      setModalValidationError(msg);
      onShowToast('Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // MODULE 1: Handle Natural Evaporation Audit Submission
  const handleCreateNaturalShrinkage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!naturalSku || recordedGrossWeight <= 0 || actualScaleWeight <= 0) return;
    setIsSubmittingNatural(true);
    try {
      const res = await apiClient.logNaturalShrinkage({
        sku: naturalSku,
        storeId: naturalStoreId,
        recordedGrossWeightGrams: recordedGrossWeight,
        actualAuditWeightGrams: actualScaleWeight,
        batchId: naturalBatchId,
        auditorNotes: naturalNotes,
      });

      onShowToast(
        'Natural Shrinkage Logged',
        `Recorded ${res.adjustment.weightLossGrams}g (${res.adjustment.weightLossPercent}%) evaporation. Non-theft GL journal entry posted (${res.journalEntryIds.join(', ')}).`
      );

      setIsNaturalModalOpen(false);
      loadWasteData();
    } catch (err) {
      onShowToast('Natural Shrinkage Audit Failed', String(err));
    } finally {
      setIsSubmittingNatural(false);
    }
  };

  // MODULE 1: Handle Tolerance Config Update
  const handleSaveTolerance = async () => {
    if (!editingCategory) return;
    try {
      await apiClient.updateWeightTolerance(editingCategory.category, {
        maxEvaporationTolerancePercent: editTolerancePercent,
      });
      onShowToast(
        'Tolerance Threshold Updated',
        `Category '${editingCategory.categoryLabel}' tolerance updated to ${editTolerancePercent}%.`
      );
      setEditingCategory(null);
      loadWasteData();
    } catch (err) {
      onShowToast('Tolerance Update Failed', String(err));
    }
  };

  // Selected item for Natural Shrinkage live math
  const selectedNaturalItem = inventory.find((i) => i.sku === naturalSku);
  const naturalItemCategory = selectedNaturalItem?.category || 'produce';
  const categoryTolerance = tolerances.find((t) => t.category === naturalItemCategory)?.maxEvaporationTolerancePercent || 5.0;
  const liveLossGrams = Math.max(0, recordedGrossWeight - actualScaleWeight);
  const liveLossPercent = recordedGrossWeight > 0 ? Number(((liveLossGrams / recordedGrossWeight) * 100).toFixed(2)) : 0;
  const isLiveWithinTolerance = liveLossPercent <= categoryTolerance;

  const pendingRecords = wasteRecords.filter(
    (r) => resolveApprovalStatus(r) === 'PENDING_APPROVAL'
  );
  const approvedRecords = wasteRecords.filter((r) => {
    const st = resolveApprovalStatus(r);
    return st === 'APPROVED' || st === 'AUTO_APPROVED';
  });
  const needsPhotoAuditCount = wasteRecords.filter((r) => !r.evidencePhotoUrl).length;

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wasteRecords.filter((r) => {
      const code = resolveCanonicalReasonCode(r);
      const st = resolveApprovalStatus(r);
      const matchesReason = reasonFilter === 'ALL' || code === reasonFilter;
      const matchesStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'APPROVED'
          ? st === 'APPROVED' || st === 'AUTO_APPROVED'
          : st === statusFilter;
      const matchesSearch =
        !q ||
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.reportedBy.toLowerCase().includes(q);
      return matchesReason && matchesStatus && matchesSearch;
    });
  }, [wasteRecords, reasonFilter, statusFilter, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [reasonFilter, statusFilter, searchQuery, selectedStore]);

  const PAGE_SIZE = 25;
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, safePage]);

  const filteredNaturalAdjustments = naturalAdjustments.filter((a) => {
    return (
      a.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.id.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const activeFilterCount = (reasonFilter !== 'ALL' ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0);
  const cellPadY = density === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-3" data-testid="waste-module-workspace">
      {/* =====================================================================
          COMPACT 2-STRIP ODOO WORKSPACE HEADER (NO DUPLICATE REFRESH, SINGLE '+')
         ===================================================================== */}
      <div
        className={`rounded-xl border transition-colors ${
          isLight ? 'bg-white border-slate-200/90 shadow-2xs' : 'bg-[#12141C] border-slate-800/80'
        }`}
      >
        {/* Strip 1: Underline Tabs + Primary CTA */}
        <div className="px-3 sm:px-4 pt-2 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveView('spoilage')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'spoilage'
                  ? 'border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{tw.tabSpoilage}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {wasteRecords.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('pending_approval')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'pending_approval'
                  ? 'border-amber-600 text-amber-700 dark:border-amber-400 dark:text-amber-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{tw.tabPendingQueue}</span>
              {pendingRecords.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  {pendingRecords.length}
                </span>
              )}
            </button>

            {/* RTV / Vendor Credit Notes tab strictly hidden for WAREHOUSE */}
            {!isWarehouseRole && (
              <button
                type="button"
                data-testid="waste-tab-rtv"
                onClick={() => setActiveView('rtv')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeView === 'rtv'
                    ? 'border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{tw.tabRtv}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {vendorCreditNotes.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveView('natural_shrinkage')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'natural_shrinkage'
                  ? 'border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Droplets className="w-3.5 h-3.5 shrink-0" />
              <span>{tw.tabNaturalShrinkage}</span>
            </button>

            <div className="pl-1 pb-1 shrink-0">
              <InfoTooltip text={tw.tooltip} />
            </div>
          </div>

          <div className="flex items-center gap-2 pb-2 shrink-0">
            <button
              type="button"
              data-testid="waste-primary-cta"
              onClick={() => {
                setModalDisposition('unsalvageable_scrap');
                setModalValidationError('');
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{tw.primaryCta}</span>
            </button>
          </div>
        </div>

        {/* Strip 2: Role-Aware Compact Interactive KPI Strip */}
        <div className="px-3 sm:px-4 py-2 grid grid-cols-2 lg:grid-cols-4 gap-2">
          {/* KPI 1: Realized Loss (Authorized) OR Operational Total Logs (Warehouse) */}
          {canViewFinancialLoss ? (
            <button
              type="button"
              data-testid="waste-kpi-realized-loss"
              onClick={() => {
                setActiveView('spoilage');
                setStatusFilter('ALL');
              }}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] border-l-rose-500 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-rose-50/40 border-slate-200/80'
                  : 'bg-[#090A0F]/60 hover:bg-rose-950/20 border-slate-800/80'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tw.kpiRealizedLoss}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight mt-0.5 truncate">
                  {formatRp(metrics.totalShrinkageCost)}
                </div>
              </div>
              <TrendingDown className="w-4 h-4 text-rose-500 shrink-0 opacity-85" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="waste-kpi-wh-total"
              onClick={() => {
                setActiveView('spoilage');
                setStatusFilter('ALL');
              }}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] border-l-[#0F4C3A] transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80'
                  : 'bg-[#090A0F]/60 hover:bg-emerald-950/20 border-slate-800/80'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tw.kpiTotalLogs}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                  {formatNumber(wasteRecords.length)}
                </div>
              </div>
              <Trash2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-85" />
            </button>
          )}

          {/* KPI 2: Pending Approval */}
          <button
            type="button"
            onClick={() => {
              setActiveView('spoilage');
              setStatusFilter((prev) => (prev === 'PENDING_APPROVAL' ? 'ALL' : 'PENDING_APPROVAL'));
            }}
            className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
              statusFilter === 'PENDING_APPROVAL' && activeView === 'spoilage'
                ? isLight
                  ? 'bg-amber-50 border-amber-300 border-l-amber-600'
                  : 'bg-amber-950/40 border-amber-800 border-l-amber-500'
                : isLight
                ? 'bg-slate-50/60 hover:bg-amber-50/40 border-slate-200/80 border-l-amber-500'
                : 'bg-[#090A0F]/60 hover:bg-amber-950/20 border-slate-800/80 border-l-amber-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {tw.kpiPendingApproval}
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-tight">
                  {formatNumber(pendingRecords.length)}
                </span>
                {canViewFinancialLoss && (
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {formatRp(
                      metrics.pendingShrinkageCost ??
                        pendingRecords.reduce((s, r) => s + (r.estimatedLossIDR ?? r.totalShrinkageCost), 0)
                    )}
                  </span>
                )}
              </div>
            </div>
            <Clock className="w-4 h-4 text-amber-500 shrink-0 opacity-85" />
          </button>

          {/* KPI 3: Approved / Auto-Approved */}
          <button
            type="button"
            onClick={() => {
              setActiveView('spoilage');
              setStatusFilter((prev) => (prev === 'APPROVED' ? 'ALL' : 'APPROVED'));
            }}
            className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
              statusFilter === 'APPROVED' && activeView === 'spoilage'
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 border-l-[#0F4C3A]'
                  : 'bg-emerald-950/40 border-emerald-800 border-l-emerald-400'
                : isLight
                ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80 border-l-emerald-500'
                : 'bg-[#090A0F]/60 hover:bg-emerald-950/20 border-slate-800/80 border-l-emerald-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {tw.kpiApprovedCount}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                {formatNumber(approvedRecords.length)}
              </div>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 opacity-85" />
          </button>

          {/* KPI 4: Vendor Credit Notes (Authorized) OR Needs Photo/Audit (Warehouse) */}
          {canViewFinancialLoss ? (
            <button
              type="button"
              data-testid="waste-kpi-rtv-credits"
              onClick={() => setActiveView('rtv')}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] border-l-[#0F4C3A] transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-emerald-50/50 border-slate-200/80'
                  : 'bg-[#090A0F]/60 hover:bg-emerald-950/20 border-slate-800/80'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tw.kpiRtvCredits}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0F4C3A] dark:text-emerald-400 leading-tight mt-0.5 truncate">
                  {formatRp(vendorCreditNotes.reduce((acc, c) => acc + c.totalCreditIDR, 0))}
                </div>
              </div>
              <RotateCcw className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-85" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="waste-kpi-wh-photo-audit"
              onClick={() => setActiveView('pending_approval')}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] border-l-sky-500 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-sky-50/40 border-slate-200/80'
                  : 'bg-[#090A0F]/60 hover:bg-sky-950/20 border-slate-800/80'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tw.kpiNeedsPhotoAudit}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                  {formatNumber(needsPhotoAuditCount)}
                </div>
              </div>
              <Camera className="w-4 h-4 text-sky-500 shrink-0 opacity-85" />
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: GENERAL SPOILAGE TABLE (STICKY OMNI-SEARCH + ZERO HORIZONTAL SCROLL)
         ===================================================================== */}
      {activeView === 'spoilage' && (
        <div className="space-y-2.5">
          {/* Sticky Unified Control Panel */}
          <div
            className={`sticky top-[54px] z-20 px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
              isLight
                ? 'bg-white/95 border-slate-200/90 backdrop-blur-md shadow-2xs'
                : 'bg-[#12141C]/95 border-slate-800/80 backdrop-blur-md'
            }`}
          >
            <div className="flex items-center gap-1.5 flex-1 min-w-[240px] flex-wrap">
              <div
                className={`flex items-center gap-1.5 flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 focus-within:bg-white focus-within:border-[#0F4C3A]'
                    : 'bg-[#090A0F] border-slate-800/80 focus-within:border-emerald-500'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {statusFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold whitespace-nowrap">
                    {statusFilter === 'PENDING_APPROVAL'
                      ? tw.statusChipPending
                      : statusFilter === 'APPROVED'
                      ? tw.statusChipApproved
                      : tw.statusChipRejected}
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {reasonFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-emerald-500/20 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
                    {tw.reasons[reasonFilter as StandardWasteReasonCode]}
                    <button
                      type="button"
                      onClick={() => setReasonFilter('ALL')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                <input
                  type="text"
                  placeholder={tw.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && paginatedRecords.length > 0) {
                      e.preventDefault();
                      setInspectedRecord(paginatedRecords[0]);
                    }
                  }}
                  className="w-full bg-transparent text-xs outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400 py-0.5"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Popover */}
              <div className="relative" ref={filterPopoverRef}>
                <button
                  type="button"
                  onClick={() => setIsFilterOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    activeFilterCount > 0
                      ? 'bg-[#0F4C3A]/10 border-[#0F4C3A]/30 text-[#0F4C3A] dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      : 'bg-[#090A0F] border-slate-800/80 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>{tw.filterPopoverTitle}</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 rounded-full text-[10px] font-mono bg-[#0F4C3A] text-white">
                      {activeFilterCount}
                    </span>
                  )}
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {isFilterOpen && (
                  <div
                    className={`absolute left-0 mt-1.5 w-64 rounded-xl border p-3 shadow-xl z-40 space-y-3 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-[#12141C] border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {tw.colStatus}
                      </label>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${
                          isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-[#090A0F] border-slate-800 text-slate-100'
                        }`}
                      >
                        <option value="ALL">{tw.filterAllStatuses}</option>
                        <option value="PENDING_APPROVAL">{tw.statusChipPending}</option>
                        <option value="APPROVED">{tw.statusChipApproved}</option>
                        <option value="REJECTED">{tw.statusChipRejected}</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {tw.reasonLabel}
                      </label>
                      <select
                        value={reasonFilter}
                        onChange={(e) => setReasonFilter(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${
                          isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-[#090A0F] border-slate-800 text-slate-100'
                        }`}
                      >
                        <option value="ALL">{tw.filterAllReasons}</option>
                        {STANDARD_WASTE_REASONS.map((code) => (
                          <option key={code} value={code}>
                            {tw.reasons[code]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReasonFilter('ALL');
                          setStatusFilter('ALL');
                          setIsFilterOpen(false);
                        }}
                        className="w-full py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                      >
                        {tw.resetFilters}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Density Toggle + Pagination */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center rounded-lg border p-0.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090A0F] border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDensity('compact')}
                  title={tw.densityCompact}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    density === 'compact' ? 'bg-[#0F4C3A] text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDensity('comfortable')}
                  title={tw.densityComfortable}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    density === 'comfortable' ? 'bg-[#0F4C3A] text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                <span>
                  {filteredRecords.length === 0
                    ? '0'
                    : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredRecords.length)}`}{' '}
                  / {filteredRecords.length}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Zero-Horizontal-Scroll Spoilage Table */}
          <div
            className={`rounded-xl border overflow-hidden ${
              isLight ? 'bg-white border-slate-200/90 shadow-2xs' : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <table className="w-full table-fixed text-left text-xs border-collapse" data-testid="waste-records-table">
              <thead
                className={`border-b text-[11px] uppercase tracking-wider ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
                }`}
              >
                <tr>
                  <th className={`py-2.5 px-3 font-semibold ${canViewFinancialLoss ? 'w-[14%]' : 'w-[18%]'}`}>
                    {tw.colDocument}
                  </th>
                  <th className={`py-2.5 px-2.5 font-semibold ${canViewFinancialLoss ? 'w-[22%]' : 'w-[30%]'}`}>
                    {tw.colProduct}
                  </th>
                  <th className={`py-2.5 px-2.5 font-semibold ${canViewFinancialLoss ? 'w-[12%]' : 'w-[16%]'}`}>
                    {tw.colQtyAndPct}
                  </th>
                  <th className={`py-2.5 px-2.5 font-semibold ${canViewFinancialLoss ? 'w-[16%]' : 'w-[20%]'}`}>
                    {tw.colReasonAndProof}
                  </th>
                  {canViewFinancialLoss && (
                    <th className="py-2.5 px-2.5 font-semibold text-right w-[12%]">{tw.colLossValue}</th>
                  )}
                  <th className={`py-2.5 px-2.5 font-semibold ${canViewFinancialLoss ? 'w-[11%]' : 'w-[16%] text-right px-3'}`}>
                    {tw.colStatus}
                  </th>
                  {canViewFinancialLoss && (
                    <th className="py-2.5 px-3 font-semibold text-right w-[13%]">{tw.colApprover}</th>
                  )}
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
                {paginatedRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canViewFinancialLoss ? 7 : 5}
                      className="py-10 text-center text-slate-500 dark:text-slate-400 font-medium"
                    >
                      {dict.common.emptyStateTitle}
                    </td>
                  </tr>
                ) : (
                  paginatedRecords.map((r) => {
                    const reasonCode = resolveCanonicalReasonCode(r);
                    const statusCode = resolveApprovalStatus(r);
                    const isPending = statusCode === 'PENDING_APPROVAL';
                    const isRejected = statusCode === 'REJECTED';
                    const edgeColor = isPending
                      ? 'border-l-amber-500'
                      : isRejected
                      ? 'border-l-rose-500'
                      : 'border-l-emerald-500';

                    return (
                      <tr
                        key={r.id}
                        onClick={() => setInspectedRecord(r)}
                        className={`border-l-[3px] ${edgeColor} cursor-pointer transition-colors ${
                          isLight ? 'hover:bg-slate-50/90' : 'hover:bg-slate-900/60'
                        }`}
                      >
                        <td className={`${cellPadY} px-3 align-middle overflow-hidden`}>
                          <div className="font-semibold text-rose-600 dark:text-rose-400 font-mono truncate">
                            {r.id}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {new Date(r.reportedAt).toLocaleDateString(dateLocale)} · {r.reportedBy}
                          </div>
                        </td>

                        <td className={`${cellPadY} px-2.5 align-middle overflow-hidden`}>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate" title={r.productName}>
                            {r.productName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                            {r.sku}
                            {r.batchId ? ` · ${r.batchId}` : ''} · {r.storeName}
                          </div>
                        </td>

                        <td className={`${cellPadY} px-2.5 align-middle font-mono tabular-nums overflow-hidden`}>
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {formatNumber(r.quantityScrapped)} {r.unit}
                          </div>
                          {typeof r.shrinkagePercent === 'number' && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {r.shrinkagePercent}%{' '}
                              {typeof (r.categoryTolerancePercent ?? r.toleranceLimitPercent) === 'number'
                                ? `(${tw.toleranceShort} ${r.categoryTolerancePercent ?? r.toleranceLimitPercent}%)`
                                : ''}
                            </div>
                          )}
                        </td>

                        <td
                          className={`${cellPadY} px-2.5 align-middle overflow-hidden`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex max-w-full truncate items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
                              {tw.reasons[reasonCode]}
                            </span>
                            {r.evidencePhotoUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhotoRecord(r)}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F4C3A] dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{tw.viewPhoto}</span>
                              </button>
                            )}
                          </div>
                        </td>

                        {canViewFinancialLoss && (
                          <td className={`${cellPadY} px-2.5 align-middle text-right font-mono tabular-nums font-bold overflow-hidden`}>
                            <div className={isPending || isRejected ? 'text-slate-400 truncate' : 'text-rose-600 dark:text-rose-400 truncate'}>
                              {formatRp(r.totalShrinkageCost)}
                            </div>
                            {isPending && (r.estimatedLossIDR || 0) > 0 && (
                              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-normal truncate">
                                Est. {formatRp(r.estimatedLossIDR || 0)}
                              </div>
                            )}
                          </td>
                        )}

                        <td className={`${cellPadY} ${canViewFinancialLoss ? 'px-2.5' : 'px-3 text-right'} align-middle`}>
                          <span
                            className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                              isPending
                                ? 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50'
                                : isRejected
                                ? 'bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50'
                            }`}
                          >
                            {tw.statuses[statusCode]}
                          </span>
                        </td>

                        {canViewFinancialLoss && (
                          <td
                            className={`${cellPadY} px-3 align-middle text-right`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isPending && canApproveWaste ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  disabled={approvingId === r.id}
                                  onClick={() => handleApprovalDecision(r.id, 'APPROVED')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{tw.approveBtn}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={approvingId === r.id}
                                  onClick={() => handleApprovalDecision(r.id, 'REJECTED')}
                                  className="p-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                                  title={tw.rejectBtn}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate block">
                                {r.approvedBy || (isPending ? '—' : 'Auto')}
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 1B: PENDING APPROVAL QUEUE */}
      {activeView === 'pending_approval' && (
        <div
          className={`rounded-xl border overflow-hidden ${
            isLight ? 'bg-white border-slate-200/90 shadow-2xs' : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {tw.approvalQueueTitle}
              </h3>
              {!canApproveWaste && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  {tw.approvalOnlyManagerHint}
                </p>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {pendingRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {tw.approvalQueueEmpty}
              </div>
            ) : (
              pendingRecords.map((r) => {
                const reasonCode = resolveCanonicalReasonCode(r);
                return (
                  <div
                    key={r.id}
                    className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                  >
                    <div className="flex items-start gap-3">
                      {r.evidencePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoRecord(r)}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                        >
                          <img
                            src={r.evidencePhotoUrl}
                            alt={r.productName}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-rose-600">{r.id}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            {tw.statuses.PENDING_APPROVAL}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {tw.reasons[reasonCode]}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {r.productName} ({r.sku}) · {formatNumber(r.quantityScrapped)} {r.unit}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {r.storeName} · {r.shrinkagePercent ?? 0}% ({tw.toleranceShort}{' '}
                          {r.categoryTolerancePercent ?? r.toleranceLimitPercent ?? 0}%)
                          {canViewFinancialLoss && (
                            <>
                              {' '}
                              · Est.{' '}
                              <strong className="font-mono text-amber-700 dark:text-amber-300">
                                {formatRp(r.estimatedLossIDR ?? 0)}
                              </strong>
                            </>
                          )}
                        </div>
                        {r.notes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">{r.notes}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {r.evidencePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoRecord(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {tw.viewPhoto}
                        </button>
                      )}
                      {canApproveWaste && (
                        <>
                          <button
                            type="button"
                            disabled={approvingId === r.id}
                            onClick={() => handleApprovalDecision(r.id, 'APPROVED')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {tw.approveBtn}
                          </button>
                          <button
                            type="button"
                            disabled={approvingId === r.id}
                            onClick={() => handleApprovalDecision(r.id, 'REJECTED')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {tw.rejectBtn}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: RETURN-TO-VENDOR (RTV) & VENDOR CREDIT NOTES — Strictly Non-Warehouse */}
      {!isWarehouseRole && activeView === 'rtv' && (
        <div className="space-y-3">
          {/* RTV Metrics Banner */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div
              className={`p-3 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tw.rtvKpiTotalCredit}</span>
                <RotateCcw className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-lg font-bold mt-1 text-amber-600 font-mono tabular-nums">
                {formatRp(vendorCreditNotes.reduce((acc, c) => acc + c.totalCreditIDR, 0))}
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tw.rtvKpiActiveRma}</span>
                <FileText className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-slate-100">
                {formatNumber(vendorCreditNotes.length)}
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tw.rtvKpiPendingPickup}</span>
                <Truck className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-slate-100">
                {formatNumber(vendorCreditNotes.filter((c) => c.status === 'pending_pickup').length)}
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tw.rtvKpiTotalUnits}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-lg font-bold mt-1 text-emerald-600 font-mono tabular-nums">
                {formatRp(
                  vendorCreditNotes
                    .filter((c) => c.status === 'applied_to_bill')
                    .reduce((acc, c) => acc + c.totalCreditIDR, 0)
                )}
              </div>
            </div>
          </div>

          {/* RTV Claims Table */}
          <div
            className={`rounded-2xl border overflow-hidden transition-all ${
              isLight
                ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
                : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  Return-to-Vendor (RTV) &amp; Vendor Credit Notes Ledger
                </h3>
                <p className={`text-xs ${isLight ? 'text-zinc-500' : 'text-slate-400'}`}>
                  Audit trail of supplier return claims with RMA documentation, driver sign-off, and AP invoice offset deductions
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setModalDisposition('vendor_rtv_claim');
                    setIsModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition-all"
                >
                  <Plus className="w-4 h-4" />
                  New RTV Claim
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-b ${
                    isLight ? 'bg-slate-50 border-slate-200 text-zinc-500' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
                  }`}
                >
                  <tr>
                    <th className="py-3 px-4 font-semibold">Credit Note &amp; RMA</th>
                    <th className="py-3 px-4 font-semibold">Supplier / Vendor</th>
                    <th className="py-3 px-4 font-semibold">Product &amp; SKU</th>
                    <th className="py-3 px-4 font-semibold">Qty Returned</th>
                    <th className="py-3 px-4 font-semibold">Total Credit Value</th>
                    <th className="py-3 px-4 font-semibold">Defect / Breach Reason</th>
                    <th className="py-3 px-4 font-semibold">Claim Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
                  {vendorCreditNotes.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-600 dark:text-slate-400 font-medium">
                        No Return-to-Vendor credit notes recorded yet.
                      </td>
                    </tr>
                  ) : (
                    vendorCreditNotes.map((note) => {
                      const isApplied = note.status === 'applied_to_bill';
                      const isVerified = note.status === 'verified_by_vendor';

                      return (
                        <tr key={note.creditNoteId} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-amber-600 dark:text-amber-400 font-mono">
                              {note.creditNoteId}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                              <span>RMA: {note.rmaNumber}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{note.supplierName}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">{note.storeName}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{note.productName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{note.sku}</div>
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                            {note.quantityReturned} {note.unit}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-amber-600 dark:text-amber-400 font-mono">
                              {formatRp(note.totalCreditIDR)}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              @{formatRp(note.unitCost)} / {note.unit}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 border border-rose-500/20 capitalize">
                              {note.reason.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                isApplied
                                  ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/20'
                                  : isVerified
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/20'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/20'
                              }`}
                            >
                              {note.status.replace(/_/g, ' ')}
                            </span>
                            {note.appliedToBillId && (
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                Bill: {note.appliedToBillId}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setSelectedRmaForDetail(note)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#090A0F] dark:border dark:border-slate-800/80 dark:hover:bg-slate-900/90 text-slate-800 dark:text-slate-200 transition-all"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              RMA Slip
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: MODULE 1 NATURAL EVAPORATION & CATCH-WEIGHT TOLERANCE */}
      {activeView === 'natural_shrinkage' && (
        <div className="space-y-6">
          {/* Configurable Category Tolerances Grid */}
          <div
            className={`p-5 rounded-2xl border ${
              isLight ? 'bg-white border-gray-200 shadow-2xs' : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {dict.waste.weightToleranceHeading}
                </h3>
                <InfoTooltip text={dict.waste.weightToleranceTip} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {tolerances.map((tol) => (
                <div
                  key={tol.category}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between ${
                    isLight ? 'bg-gray-50/80 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-bold text-xs capitalize text-gray-900 dark:text-slate-100">
                        {tol.category.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-extrabold bg-sky-500/15 text-sky-700 dark:text-sky-300 font-mono">
                        &le; {tol.maxEvaporationTolerancePercent}%
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 line-clamp-2">
                      {tol.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-gray-200 dark:border-slate-800/80 flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">Audit: Every {tol.auditIntervalHours}h</span>
                    <button
                      onClick={() => {
                        setEditingCategory(tol);
                        setEditTolerancePercent(tol.maxEvaporationTolerancePercent);
                      }}
                      className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                    >
                      Configure
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Natural Shrinkage Adjustments Ledger Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isLight ? 'bg-white border-gray-200 shadow-2xs' : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <div className="px-4 py-3 border-b border-gray-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {tw.tabNaturalShrinkage}
                </h3>
                <InfoTooltip text={tw.weightToleranceTip} />
              </div>

              <button
                type="button"
                onClick={() => setIsNaturalModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tw.saveWeightAuditBtn}</span>
              </button>
            </div>

            <table className="w-full table-fixed text-left text-xs border-collapse">
              <thead
                className={`border-b text-[11px] uppercase tracking-wider ${
                  isLight ? 'bg-gray-50/70 border-gray-200 text-gray-500' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
                }`}
              >
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-[11%]">ID</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[22%]">{tw.colProduct}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[14%]">Batch</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[15%]">
                    {language === 'id' ? 'Berat Awal vs Aktual' : 'Gross vs Scale'}
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-[12%]">% ({tw.toleranceShort})</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[14%]">{tw.colStatus}</th>
                  {canViewFinancialLoss && (
                    <th className="py-2.5 px-2.5 font-semibold text-right w-[12%]">{tw.colLossValue}</th>
                  )}
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-slate-800/80'}`}>
                {filteredNaturalAdjustments.length === 0 ? (
                  <tr>
                    <td colSpan={canViewFinancialLoss ? 7 : 6} className="py-8 text-center text-slate-400">
                      {dict.common.emptyStateTitle}
                    </td>
                  </tr>
                ) : (
                  filteredNaturalAdjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-gray-50/50 dark:hover:bg-slate-900/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-sky-600 truncate">{adj.id}</td>
                      <td className="py-2.5 px-2.5 overflow-hidden">
                        <div className="font-semibold text-gray-900 dark:text-slate-100 truncate">{adj.productName}</div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">{adj.sku}</div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] text-gray-600 dark:text-slate-300 truncate">
                        {adj.batchId || '-'}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] truncate">
                        <span className="text-slate-400 line-through mr-1">{adj.recordedGrossWeightGrams}g</span>
                        <span className="font-bold text-gray-900 dark:text-slate-100">{adj.actualAuditWeightGrams}g</span>
                        <span className="text-[10px] text-rose-500 ml-1">(-{adj.weightLossGrams}g)</span>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] truncate">
                        <span className="font-bold text-sky-600">{adj.weightLossPercent}%</span>{' '}
                        <span className="text-slate-400 text-[10px]">({adj.toleranceThresholdPercent}%)</span>
                      </td>
                      <td className="py-2.5 px-2.5">
                        {adj.isWithinNaturalTolerance ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            <ShieldCheck className="w-3 h-3" /> {language === 'id' ? 'Wajar' : 'Natural'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                            <AlertTriangle className="w-3 h-3" /> {language === 'id' ? 'Anomali' : 'Anomaly'}
                          </span>
                        )}
                      </td>
                      {canViewFinancialLoss && (
                        <td className="py-2.5 px-2.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400 truncate">
                          {formatRp(adj.totalLossCost)}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE 1: Record Natural Evaporation Modal */}
      {isNaturalModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-[95vw] sm:max-w-lg rounded-2xl border shadow-2xl p-4 sm:p-5 my-auto max-h-[90vh] overflow-y-auto ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800/80 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#0F4C3A] text-white">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Scale Audit Re-Weighing Terminal</h3>
                  <p className="text-xs text-slate-400">Natural Moisture Evaporation Catch-Weight Tolerance</p>
                </div>
              </div>
              <button onClick={() => setIsNaturalModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNaturalShrinkage} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Select Product SKU</label>
                <select
                  value={naturalSku}
                  onChange={(e) => setNaturalSku(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border ${
                    isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                  }`}
                >
                  {inventory.map((item, idx) => (
                    <option key={`${item.sku}-${idx}`} value={item.sku}>
                      {item.sku} - {item.productName} ({item.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Original Gross Weight (Grams)</label>
                  <input
                    type="number"
                    min={1}
                    value={recordedGrossWeight}
                    onChange={(e) => setRecordedGrossWeight(Number(e.target.value))}
                    className={`w-full p-2.5 rounded-xl border ${
                      isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                    }`}
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Actual Scale Weight (Grams)</label>
                  <input
                    type="number"
                    min={1}
                    value={actualScaleWeight}
                    onChange={(e) => setActualScaleWeight(Number(e.target.value))}
                    className={`w-full p-2.5 rounded-xl border ${
                      isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Store Outlet</label>
                  <select
                    value={naturalStoreId}
                    onChange={(e) => setNaturalStoreId(e.target.value)}
                    className={`w-full p-2.5 rounded-xl border ${
                      isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                    }`}
                  >
                    {storeOutlets.length > 0 ? (
                      storeOutlets.map((st) => (
                        <option key={st.storeId} value={st.storeId}>
                          {st.storeName}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="store-jkt-senopati">Senopati Flagship</option>
                        <option value="store-jkt-pik">PIK 2 The Avenue</option>
                        <option value="store-jkt-menteng">Menteng Heritage</option>
                        <option value="store-bdg-dago">Dago Green Market</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Batch / Lot Identifier</label>
                  <input
                    type="text"
                    value={naturalBatchId}
                    onChange={(e) => setNaturalBatchId(e.target.value)}
                    className={`w-full p-2.5 rounded-xl border ${
                      isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                    }`}
                  />
                </div>
              </div>

              {/* Live Tolerance Evaluation Box */}
              <div
                className={`p-3 rounded-xl border ${
                  isLiveWithinTolerance
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Weight Variance: -{liveLossGrams}g ({liveLossPercent}%)</span>
                  <span>Category Limit: {categoryTolerance}%</span>
                </div>
                <div className="text-[11px] mt-1 flex items-center gap-1.5">
                  {isLiveWithinTolerance ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      Classified as <strong>Natural Evaporation / Moisture Loss</strong> (Auditor Approved, non-theft).
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Exceeds natural tolerance limit! Will flag for audit investigation.
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Auditor Notes</label>
                <textarea
                  rows={2}
                  value={naturalNotes}
                  onChange={(e) => setNaturalNotes(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border ${
                    isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNaturalModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800/80 text-xs font-semibold text-gray-500 dark:text-slate-300 hover:text-gray-700 dark:hover:text-slate-100"
                >
                  {dict.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingNatural}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F4C3A] text-white hover:bg-[#0F4C3A]/90 disabled:opacity-50"
                >
                  {isSubmittingNatural ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {dict.waste.saveWeightAuditBtn}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Configure Category Tolerance Modal */}
      {editingCategory && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-[95vw] sm:max-w-sm rounded-2xl border shadow-2xl p-4 sm:p-5 my-auto ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <h3 className="font-bold text-sm mb-1">
              Configure Category Tolerance: {editingCategory.categoryLabel}
            </h3>
            <p className="text-xs text-slate-400 mb-4">{editingCategory.description}</p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">Max Transpiration / Moisture Tolerance (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="15.0"
                  value={editTolerancePercent}
                  onChange={(e) => setEditTolerancePercent(Number(e.target.value))}
                  className={`w-full p-2.5 rounded-xl border ${
                    isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#090A0F] border-slate-800/80 text-slate-100"
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800/80 text-xs font-semibold text-gray-500 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTolerance}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#0F4C3A] text-white"
                >
                  Save Limit
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Log In-Store Scrap Modal (Existing functionality preserved) */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-[95vw] sm:max-w-lg rounded-2xl border shadow-2xl overflow-hidden my-auto max-h-[90vh] overflow-y-auto transition-all ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#0F4C3A] text-white">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">{tw.modalTitle}</h3>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWaste} className="p-5 space-y-4">
              {modalValidationError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modalValidationError}</span>
                </div>
              )}

              {/* DISPOSITION ROUTING (Hide RTV claim option for WAREHOUSE) */}
              <div>
                <label className="block text-xs font-bold mb-1.5 text-slate-800 dark:text-slate-200">
                  {tw.dispositionLabel}
                </label>
                <div className={`grid grid-cols-1 ${isWarehouseRole ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-2`}>
                  <button
                    type="button"
                    onClick={() => {
                      setModalDisposition('unsalvageable_scrap');
                      setModalAction('bio_compost');
                      setModalValidationError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      modalDisposition === 'unsalvageable_scrap'
                        ? 'border-[#0F4C3A] bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-[#0F4C3A]'
                        : isLight
                        ? 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        : 'border-slate-800/80 bg-[#090A0F] hover:bg-slate-900/90 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs text-[#0F4C3A] dark:text-emerald-400">
                      <Trash2 className="w-3.5 h-3.5" />
                      {tw.dispositionScrap}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      {tw.dispositionScrapDesc}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModalDisposition('customer_return_restock');
                      setModalAction('safe_disposal');
                      setModalValidationError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      modalDisposition === 'customer_return_restock'
                        ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
                        : isLight
                        ? 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        : 'border-slate-800/80 bg-[#090A0F] hover:bg-slate-900/90 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-600 dark:text-emerald-400">
                      <PackageCheck className="w-3.5 h-3.5" />
                      {tw.dispositionRestock}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      {tw.dispositionRestockDesc}
                    </div>
                  </button>

                  {!isWarehouseRole && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalDisposition('vendor_rtv_claim');
                        setModalAction('supplier_claim');
                        setModalValidationError('');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        modalDisposition === 'vendor_rtv_claim'
                          ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500'
                          : isLight
                          ? 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                          : 'border-slate-800/80 bg-[#090A0F] hover:bg-slate-900/90 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs text-amber-600 dark:text-amber-400">
                        <RotateCcw className="w-3.5 h-3.5" />
                        {tw.dispositionRtv}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        {tw.dispositionRtvDesc}
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {tw.selectSkuLabel}
                </label>
                <select
                  value={modalSku}
                  onChange={(e) => {
                    setModalSku(e.target.value);
                    setModalBatchId('');
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                    isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                >
                  {inventory.map((item, idx) => (
                    <option key={`${item.sku}-${idx}`} value={item.sku}>
                      {canViewFinancialLoss
                        ? `${item.sku} - ${item.productName} (${formatRp(item.unitCost)} / ${item.unit})`
                        : `${item.sku} - ${item.productName} (${item.unit})`}
                    </option>
                  ))}
                </select>
              </div>

              {modalDisposition === 'unsalvageable_scrap' && matchingBatches.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    {tw.selectBatchLabel}
                  </label>
                  <select
                    value={modalBatchId}
                    onChange={(e) => setModalBatchId(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs border transition-colors ${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    <option value="">{tw.autoFefoBatch}</option>
                    {matchingBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.batchId} ({b.lotNumber}) — {b.currentStock} {selectedItem?.unit || 'unit'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    {tw.quantityLabel} ({selectedItem?.unit || 'unit'})
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="any"
                    max={modalBatchStock || 50000}
                    value={modalQty}
                    onChange={(e) => setModalQty(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors font-mono ${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    {tw.storeOutletLabel}
                  </label>
                  <select
                    value={modalStoreId}
                    onChange={(e) => setModalStoreId(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    {storeOutlets.length > 0 ? (
                      storeOutlets.map((st) => (
                        <option key={st.storeId} value={st.storeId}>
                          {st.storeName}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="store-jkt-senopati">Senopati Flagship</option>
                        <option value="store-jkt-pik">PIK 2 The Avenue</option>
                        <option value="store-jkt-menteng">Menteng Heritage</option>
                        <option value="store-bdg-dago">Dago Green Market</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* RTV SPECIFIC FIELDS */}
              {modalDisposition === 'vendor_rtv_claim' ? (
                <div className="space-y-3 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Supplier
                      </label>
                      <select
                        value={modalSupplierName}
                        onChange={(e) => setModalSupplierName(e.target.value)}
                        className={`w-full px-3 py-1.5 rounded-lg text-xs border ${
                          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                        }`}
                      >
                        <option value="PT Agro Fresh Nusantara">PT Agro Fresh Nusantara</option>
                        <option value="PT Sumber Unggas Jaya">PT Sumber Unggas Jaya</option>
                        <option value="CV Java Dairy Prima">CV Java Dairy Prima</option>
                        <option value="PT Lautan Segar Indonesia">PT Lautan Segar Indonesia</option>
                        <option value="PT Beras Organik Nusantara">PT Beras Organik Nusantara</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        RTV Reason
                      </label>
                      <select
                        value={modalRtvReason}
                        onChange={(e) => setModalRtvReason(e.target.value as any)}
                        className={`w-full px-3 py-1.5 rounded-lg text-xs border ${
                          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                        }`}
                      >
                        <option value="spoiled_on_delivery">Spoiled on Delivery</option>
                        <option value="cold_chain_breach">Cold Chain Breach</option>
                        <option value="broken_seal">Broken Seal</option>
                        <option value="pest_defect">Pest / Defect</option>
                        <option value="wrong_grade">Wrong Grade</option>
                      </select>
                    </div>
                  </div>
                </div>
              ) : modalDisposition === 'customer_return_restock' ? (
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs text-emerald-700 dark:text-emerald-300">
                  {tw.dispositionRestockDesc}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        {tw.reasonLabel}
                      </label>
                      <select
                        required
                        value={modalReasonCode}
                        onChange={(e) => {
                          setModalReasonCode(e.target.value as StandardWasteReasonCode | '');
                          setModalValidationError('');
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                          isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                        }`}
                      >
                        <option value="">{tw.reasonPlaceholder}</option>
                        {STANDARD_WASTE_REASONS.map((code) => (
                          <option key={code} value={code}>
                            {tw.reasons[code]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        {tw.actionLabel}
                      </label>
                      <select
                        value={modalAction}
                        onChange={(e) => setModalAction(e.target.value as WasteAction)}
                        className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                          isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                        }`}
                      >
                        <option value="bio_compost">{tw.actionCompost}</option>
                        <option value="safe_disposal">{tw.actionSafeDisposal}</option>
                        <option value="donated_animal_feed">{tw.actionAnimalFeed}</option>
                      </select>
                    </div>
                  </div>

                  {/* Mandatory Photo Evidence Upload */}
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      <Camera className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400" />
                      <span>{tw.evidencePhotoLabel}</span>
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoFileChange}
                      className={`w-full px-3 py-2 rounded-xl text-xs border cursor-pointer ${
                        isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                      }`}
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">{tw.evidencePhotoHint}</p>
                    {modalPhotoDataUrl && (
                      <div className="mt-2 flex items-center gap-3 p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20">
                        <img
                          src={modalPhotoDataUrl}
                          alt={modalPhotoFilename}
                          className="w-12 h-12 rounded-lg object-cover border border-emerald-200"
                        />
                        <div className="min-w-0 flex-1 text-[11px]">
                          <div className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                            {modalPhotoFilename}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setModalPhotoDataUrl('');
                            setModalPhotoFilename('');
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Live Shrinkage % vs Category Tolerance Evaluation */}
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      modalExceedsTolerance
                        ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800/60 dark:text-amber-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800/60 dark:text-emerald-200'
                    }`}
                  >
                    <div className="font-mono font-bold flex items-center justify-between mb-1">
                      <span>{modalShrinkagePct}% / tol {modalCategoryTolerance}%</span>
                      <span className="uppercase text-[10px]">
                        {modalExceedsTolerance
                          ? tw.statuses.PENDING_APPROVAL
                          : tw.statuses.AUTO_APPROVED}
                      </span>
                    </div>
                    <p className="text-[11px]">
                      {modalExceedsTolerance ? tw.toleranceExceededNotice : tw.toleranceWithinNotice}
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {tw.reporterLabel}
                </label>
                <input
                  type="text"
                  value={modalReporter}
                  onChange={(e) => setModalReporter(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                    isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {tw.notesLabel}
                </label>
                <textarea
                  rows={2}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder={tw.notesPlaceholder}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                    isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
              </div>

              {canViewFinancialLoss && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                    isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                >
                  <div>
                    <span className="font-semibold">{tw.estimatedLossLabel}:</span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {modalQty} × {formatRp(selectedItem?.unitCost || 0)}
                    </div>
                  </div>
                  <div className="text-base font-bold font-mono text-rose-600">
                    {formatRp(calculatedLoss)}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-[#090A0F] border-slate-800/80 text-slate-200'
                  }`}
                >
                  {dict.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {isSubmitting ? tw.submittingBtn : tw.submitBtn}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* EVIDENCE PHOTO LIGHTBOX */}
      {previewPhotoRecord && previewPhotoRecord.evidencePhotoUrl && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setPreviewPhotoRecord(null)}
        >
          <div
            className={`max-w-lg w-full rounded-2xl border overflow-hidden shadow-2xl ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800 text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-bold">{previewPhotoRecord.productName}</div>
                <div className="font-mono text-slate-500">
                  {previewPhotoRecord.id} · {tw.reasons[resolveCanonicalReasonCode(previewPhotoRecord)]}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoRecord(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex justify-center bg-slate-50 dark:bg-[#090A0F]">
              <img
                src={previewPhotoRecord.evidencePhotoUrl}
                alt={previewPhotoRecord.productName}
                className="max-h-[60vh] rounded-xl object-contain"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* RMA MANIFEST & RETURN DOCUMENT MODAL */}
      {selectedRmaForDetail && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden my-auto transition-all ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Return Merchandise Authorization (RMA)</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Official Supplier Return Manifest &bull; {selectedRmaForDetail.rmaNumber}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedRmaForDetail(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090A0F] border-slate-800/80'
                }`}
              >
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Credit Note ID</div>
                  <div className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400">
                    {selectedRmaForDetail.creditNoteId}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Supplier: <strong>{selectedRmaForDetail.supplierName}</strong>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Total Credit Amount</div>
                  <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {formatRp(selectedRmaForDetail.totalCreditIDR)}
                  </div>
                  <div className="text-[10px] text-slate-400">Pemotongan Tagihan Vendor</div>
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-800/80 rounded-xl p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Returned Item:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedRmaForDetail.productName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">SKU / Lot:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{selectedRmaForDetail.sku}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Quantity Dispatched:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedRmaForDetail.quantityReturned} {selectedRmaForDetail.unit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Defect Reason:</span>
                  <span className="font-semibold text-rose-600 capitalize">{selectedRmaForDetail.reason.replace(/_/g, ' ')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Approval Date:</span>
                  <span className="text-slate-700 dark:text-slate-300">{new Date(selectedRmaForDetail.createdAt).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Authorized Officer:</span>
                  <span className="text-slate-700 dark:text-slate-300">{selectedRmaForDetail.approvedBy}</span>
                </div>
              </div>

              {/* Driver Sign-Off Slip Area */}
              <div className="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#090A0F]">
                <div className="text-[10px] text-slate-400 uppercase font-bold mb-2">Driver Pickup Verification</div>
                <div className="grid grid-cols-2 gap-4 text-[11px]">
                  <div className="border-t border-slate-300 dark:border-slate-800/80 pt-1 mt-6 text-center text-slate-600 dark:text-slate-400">
                    Store Receiving Clerk Signature
                  </div>
                  <div className="border-t border-slate-300 dark:border-slate-800/80 pt-1 mt-6 text-center text-slate-600 dark:text-slate-400">
                    Vendor Logistics Driver Signature
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    triggerPrint({
                      type: 'waste_rma_slip',
                      format: 'a4',
                      rma: selectedRmaForDetail,
                    });
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print RMA Slip
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRmaForDetail(null)}
                  className="px-4 py-1.5 rounded-xl bg-[#0F4C3A] text-white font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* SLIDE-OVER WASTE RECORD INSPECTOR */}
      {inspectedRecord &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end bg-black/45 backdrop-blur-[1px]">
            <div className="flex-1" onClick={() => setInspectedRecord(null)} />
            <div
              data-testid="waste-slideover-inspector"
              className={`w-full max-w-md h-full flex flex-col border-l shadow-2xl ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800 text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    {tw.inspectorTitle} · {inspectedRecord.id}
                  </div>
                  <h3 className="text-sm font-bold truncate mt-0.5">{inspectedRecord.productName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedRecord(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className={`p-3.5 rounded-xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090A0F] border-slate-800'}`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tw.inspectorDetailsSection}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">SKU / Batch</span>
                    <span className="font-mono font-semibold">
                      {inspectedRecord.sku}
                      {inspectedRecord.batchId ? ` · ${inspectedRecord.batchId}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tw.colQtyAndPct}</span>
                    <span className="font-mono font-bold">
                      {formatNumber(inspectedRecord.quantityScrapped)} {inspectedRecord.unit}
                      {typeof inspectedRecord.shrinkagePercent === 'number'
                        ? ` (${inspectedRecord.shrinkagePercent}%)`
                        : ''}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tw.reasonLabel}</span>
                    <span className="font-semibold">
                      {tw.reasons[resolveCanonicalReasonCode(inspectedRecord)]}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tw.colStatus}</span>
                    <span className="font-bold">{tw.statuses[resolveApprovalStatus(inspectedRecord)]}</span>
                  </div>
                  {canViewFinancialLoss && (
                    <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800 font-mono">
                      <span className="text-slate-500">{tw.colLossValue}</span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        {formatRp(inspectedRecord.totalShrinkageCost)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Evidence Photo Section */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tw.inspectorPhotoSection}
                  </div>
                  {inspectedRecord.evidencePhotoUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewPhotoRecord(inspectedRecord)}
                      className="w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 cursor-pointer block"
                    >
                      <img
                        src={inspectedRecord.evidencePhotoUrl}
                        alt={inspectedRecord.productName}
                        className="w-full max-h-52 object-cover"
                      />
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-400">
                      {tw.inspectorNoPhoto}
                    </div>
                  )}
                </div>

                {/* Audit Timeline */}
                <div className={`p-3.5 rounded-xl border space-y-1.5 ${isLight ? 'bg-white border-slate-200' : 'bg-[#090A0F] border-slate-800'}`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tw.inspectorTimelineSection}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tw.reporterLabel}</span>
                    <span className="font-semibold">{inspectedRecord.reportedBy}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{dict.common.date}</span>
                    <span className="font-mono">{new Date(inspectedRecord.reportedAt).toLocaleString(dateLocale)}</span>
                  </div>
                  {inspectedRecord.approvedBy && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tw.colApprover}</span>
                      <span className="font-semibold text-[#0F4C3A] dark:text-emerald-400">
                        {inspectedRecord.approvedBy}
                      </span>
                    </div>
                  )}
                </div>

                {inspectedRecord.notes && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {tw.inspectorNotesSection}
                    </div>
                    <p className={`p-3 rounded-xl border text-xs ${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-[#090A0F] border-slate-800 text-slate-300'}`}>
                      {inspectedRecord.notes}
                    </p>
                  </div>
                )}

                {resolveApprovalStatus(inspectedRecord) === 'PENDING_APPROVAL' && canApproveWaste && (
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <button
                      type="button"
                      disabled={approvingId === inspectedRecord.id}
                      onClick={async () => {
                        await handleApprovalDecision(inspectedRecord.id, 'APPROVED');
                        setInspectedRecord(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{tw.approveBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={approvingId === inspectedRecord.id}
                      onClick={async () => {
                        await handleApprovalDecision(inspectedRecord.id, 'REJECTED');
                        setInspectedRecord(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{tw.rejectBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
