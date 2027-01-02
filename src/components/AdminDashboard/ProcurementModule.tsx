import React, { Suspense, useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  PurchaseRequest,
  PurchaseOrder,
  GoodsReceiptRecord,
  InventoryItem,
  AutoReplenishmentConsolidatedPlan,
  AutoReplenishmentItemPlan,
  VendorBill,
  StoreOutletSchedule,
  StaffShiftSession,
  VendorScorecardResponse,
  VendorScorecardRecord,
  SupplierDebitNote,
  SupplierDebitNoteCategory,
  SupplierMasterRecord,
  LastPurchasePriceResponse,
  DemandForecastResponse,
  ProcurementFocusTarget,
  VendorBillBridgeTarget,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { canSessionViewValuation, hasModuleAccess, isOwnerRoleCode, normalizeEnterpriseRole } from '../../utils/rbac';
import { getEnterpriseSkuProfile } from '../../utils/inventorySkuHelper';
import { useTranslation } from '../../i18n/I18nContext';
import { InfoTooltip } from '../InfoTooltip';
import { CurrencyIdrInput, QuantityInput } from '../common/NumericInputs';
import {
  Truck,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCheck2,
  Thermometer,
  Scale,
  X,
  RefreshCw,
  Search,
  Filter,
  Check,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Package,
  Sparkles,
  Zap,
  BarChart3,
  Layers,
  ShieldAlert,
  ArrowRight,
  ShoppingCart,
  Receipt,
  FileCheck,
  Mail,
  MessageCircle,
  Award,
  TrendingUp,
  Barcode,
  Camera,
  History,
  ExternalLink,
  RotateCcw,
  Printer,
  Eye,
  AlignJustify,
  Rows3,
  MoreHorizontal,
  Building2,
  Edit3,
} from 'lucide-react';
import { VendorBillModule } from './VendorBillModule';
import { DocumentDispatchModal } from './DocumentDispatchModal';
import { VendorScorecardTab } from './VendorScorecardTab';
import { SmartDemandForecastTab } from './SmartDemandForecastTab';
import { QuickBarcodeScannerBar } from './QuickBarcodeScannerBar';
import { GoodsReceiptPrintModal } from './GoodsReceiptPrintModal';

const MobileBarcodeScannerModal = React.lazy(() =>
  import('../MobileBarcodeScannerModal').then((m) => ({ default: m.MobileBarcodeScannerModal }))
);

const formatPoRef = (id?: string | null): string => {
  const clean = String(id || '').trim();
  if (!clean) return '';
  return /^PO-/i.test(clean) ? `#${clean}` : `PO #${clean}`;
};

const NON_VENDOR_PSEUDO_LABELS = new Set<string>([
  'manual stock adjustment',
  'master catalog registration',
  'opening balance / bulk import',
  'bulk import',
]);

const isRealVendorName = (name?: string | null): boolean => {
  const clean = String(name || '').trim();
  if (!clean) return false;
  return !NON_VENDOR_PSEUDO_LABELS.has(clean.toLowerCase());
};

interface ProcurementModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  inventory: InventoryItem[];
  purchaseRequests: PurchaseRequest[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceiptRecord[];
  vendorBills?: VendorBill[];
  storeOutlets?: StoreOutletSchedule[];
  activeStaffSession?: StaffShiftSession | null;
  focusTarget?: ProcurementFocusTarget | null;
  onClearFocusTarget?: () => void;
  vendorBillBridgeTarget?: VendorBillBridgeTarget | null;
  onClearVendorBillBridge?: () => void;
  onNavigateToVendorBill?: (bridge: Omit<VendorBillBridgeTarget, 'triggerNonce'>) => void;
  onNavigateToDoc?: (subTab: 'pr' | 'po' | 'gr', docId: string) => void;
  onRefreshData: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const ProcurementModule: React.FC<ProcurementModuleProps> = ({
  theme,
  selectedStore,
  inventory,
  purchaseRequests,
  purchaseOrders,
  goodsReceipts,
  vendorBills = [],
  storeOutlets = [],
  activeStaffSession,
  focusTarget,
  onClearFocusTarget,
  vendorBillBridgeTarget,
  onClearVendorBillBridge,
  onNavigateToVendorBill,
  onNavigateToDoc,
  onRefreshData,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { language, dict, formatRp, formatNumber } = useTranslation();
  const tp = dict.procurement;
  const dateLocale = language === 'id' ? 'id-ID' : 'en-US';

  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const isWarehouseRole = canonicalRole === 'warehouse';
  const canManagePrPo = !isWarehouseRole && ['purchasing', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canApprovePrPo =
    !isWarehouseRole &&
    (hasModuleAccess(activeStaffSession, 'procurement', 'approve') ||
      ['store_manager', 'coo', 'super_admin'].includes(canonicalRole));
  const canReceiveGR = ['warehouse', 'purchasing', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canCreateVendorBill =
    !isWarehouseRole &&
    (activeStaffSession?.modulePermissions
      ? Boolean(
          isOwnerRoleCode(activeStaffSession.roleCode) ||
            (activeStaffSession.modulePermissions.accounting?.view &&
              activeStaffSession.modulePermissions.accounting?.canAccessAP &&
              activeStaffSession.modulePermissions.accounting?.create)
        )
      : ['admin', 'coo', 'super_admin'].includes(canonicalRole));
  const canViewVendorBill =
    !isWarehouseRole &&
    (activeStaffSession?.modulePermissions
      ? Boolean(
          isOwnerRoleCode(activeStaffSession.roleCode) ||
            (activeStaffSession.modulePermissions.accounting?.view &&
              activeStaffSession.modulePermissions.accounting?.canAccessAP) ||
            activeStaffSession.modulePermissions.procurement?.approve
        )
      : ['purchasing', 'admin', 'coo', 'super_admin'].includes(canonicalRole));
  const canViewValuation = !isWarehouseRole && canSessionViewValuation(activeStaffSession);
  const canViewAccountingPreview =
    !isWarehouseRole &&
    (isOwnerRoleCode(activeStaffSession?.roleCode) ||
      ['super_admin', 'coo', 'finance', 'admin'].includes(canonicalRole) ||
      Boolean(activeStaffSession?.modulePermissions?.accounting?.view));
  const canIssuePurchaseReturn =
    !isWarehouseRole &&
    (!activeStaffSession?.roleCode ||
      ['PURCHASING_HEAD', 'WAREHOUSE_HEAD', 'AP_STAFF', 'STORE_MANAGER', 'CLIENT_OWNER', 'PLATFORM_OWNER', 'SUPER_ADMIN'].includes(
        activeStaffSession.roleCode
      ));
  const [approvingPoId, setApprovingPoId] = useState<string | null>(null);
  const [highlightedDocId, setHighlightedDocId] = useState<string | null>(null);

  // Odoo Workspace UI State (More Tabs Dropdown, GR Control Panel, Slide-Over Inspector, Open-PO Picker, GR Print Preview)
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState<boolean>(false);
  const [moreMenuPos, setMoreMenuPos] = useState<{ top: number; left: number } | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuBtnRef = useRef<HTMLButtonElement>(null);
  const moreMenuPopupRef = useRef<HTMLDivElement>(null);
  const [grShipmentFilter, setGrShipmentFilter] = useState<'ALL' | 'partial' | 'full' | 'cold'>('ALL');
  const [isGrFilterOpen, setIsGrFilterOpen] = useState<boolean>(false);
  const grFilterRef = useRef<HTMLDivElement>(null);
  const [grDensity, setGrDensity] = useState<'compact' | 'comfortable'>('compact');
  const [grPage, setGrPage] = useState<number>(1);
  const [inspectedGr, setInspectedGr] = useState<GoodsReceiptRecord | null>(null);
  const [printingGr, setPrintingGr] = useState<GoodsReceiptRecord | null>(null);
  const [lastRecordedGr, setLastRecordedGr] = useState<GoodsReceiptRecord | null>(null);
  const [isPoPickerOpen, setIsPoPickerOpen] = useState<boolean>(false);

  const updateMoreMenuPosition = React.useCallback(() => {
    const trigger = moreMenuBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.min(240, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.left));
    const top = rect.bottom + 4;
    setMoreMenuPos({ top, left });
  }, []);

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    updateMoreMenuPosition();
    const handleReposition = () => updateMoreMenuPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isMoreMenuOpen, updateMoreMenuPosition]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !moreMenuRef.current?.contains(target) &&
        !moreMenuBtnRef.current?.contains(target) &&
        !moreMenuPopupRef.current?.contains(target)
      ) {
        setIsMoreMenuOpen(false);
      }
      if (grFilterRef.current && target && !grFilterRef.current.contains(target)) {
        setIsGrFilterOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreMenuOpen(false);
        setIsGrFilterOpen(false);
        setInspectedGr(null);
        setIsPoPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Purchase Return & Debit Note (NRP) Modal State
  const [returnTargetGr, setReturnTargetGr] = useState<GoodsReceiptRecord | null>(null);
  const [returnSku, setReturnSku] = useState<string>('');
  const [returnQty, setReturnQty] = useState<number>(1);
  const [returnLot, setReturnLot] = useState<string>('');
  const [returnReason, setReturnReason] = useState<string>('Damaged / Spoiled on Goods Receipt');
  const [isSubmittingPurchaseReturn, setIsSubmittingPurchaseReturn] = useState<boolean>(false);

  const openPurchaseReturnModal = (gr: GoodsReceiptRecord) => {
    const firstItem = gr.items[0];
    setReturnTargetGr(gr);
    setReturnSku(firstItem?.sku || '');
    setReturnQty(firstItem ? Math.min(1, firstItem.quantityReceived) : 1);
    setReturnLot(firstItem?.batchNumber || '');
    setReturnReason('Damaged / Spoiled on Goods Receipt');
  };

  const handleSubmitPurchaseReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTargetGr || !returnSku) return;
    const grLine = returnTargetGr.items.find((it) => it.sku === returnSku);
    if (!grLine) {
      onShowToast('Invalid Item', 'Selected SKU is not present on this Goods Receipt.');
      return;
    }
    const qty = Number(returnQty || 0);
    if (!Number.isFinite(qty) || qty <= 0 || qty > grLine.quantityReceived) {
      onShowToast(
        'Invalid Return Quantity',
        `Return quantity must be > 0 and <= GR received quantity (${grLine.quantityReceived}).`
      );
      return;
    }
    setIsSubmittingPurchaseReturn(true);
    try {
      const res = await apiClient.createPurchaseReturn({
        grId: returnTargetGr.id,
        poId: returnTargetGr.poId,
        vendorBillId: returnTargetGr.linkedVendorBillId || returnTargetGr.linkedVendorBillIds?.[0],
        supplierName: returnTargetGr.vendorName,
        storeId: returnTargetGr.storeId,
        storeName: returnTargetGr.storeName,
        sku: grLine.sku,
        productName: grLine.productName,
        lotNumber: returnLot.trim() || grLine.batchNumber,
        quantityReturned: qty,
        reason: returnReason.trim() || 'Damaged / Spoiled on Goods Receipt',
      });
      onShowToast('Debit Note Issued', res.message);
      setReturnTargetGr(null);
      onRefreshData();
    } catch (err: any) {
      onShowToast('Purchase Return Error', err.message || 'Failed to issue Purchase Return Debit Note');
    } finally {
      setIsSubmittingPurchaseReturn(false);
    }
  };

  const primaryStoreId = useMemo(() => {
    if (selectedStore && selectedStore !== 'CONSOLIDATED') return selectedStore;
    return storeOutlets.find((s) => s.isActive !== false)?.storeId || storeOutlets[0]?.storeId || '';
  }, [selectedStore, storeOutlets]);

  // Modal States
  const [isCreatingPR, setIsCreatingPR] = useState<boolean>(false);
  const [prStoreId, setPrStoreId] = useState<string>(primaryStoreId);
  const [selectedPrSku, setSelectedPrSku] = useState<string>('');
  const [prQuantity, setPrQuantity] = useState<number>(30);
  const [prReason, setPrReason] = useState<'low_stock_trigger' | 'manual_request' | 'bulk_restock'>('manual_request');
  const [prPriority, setPrPriority] = useState<'normal' | 'high' | 'urgent'>('high');

  // Receiving Modal State
  const [activeReceivingPO, setActiveReceivingPO] = useState<PurchaseOrder | null>(null);
  const [deliveryNoteInput, setDeliveryNoteInput] = useState<string>('');
  const [receivedByInput, setReceivedByInput] = useState<string>('');
  const [receiverNotesInput, setReceiverNotesInput] = useState<string>('');
  const [isSubmittingGR, setIsSubmittingGR] = useState<boolean>(false);
  const [grModalError, setGrModalError] = useState<string | null>(null);
  const grSubmitLockRef = useRef<boolean>(false);
  const grIdempotencyKeyRef = useRef<string | null>(null);

  // State Machine Guard: Force Close PO with Written Adjustment Notes
  const [forceClosingPO, setForceClosingPO] = useState<PurchaseOrder | null>(null);
  const [forceCloseNotes, setForceCloseNotes] = useState<string>('');
  const [isSubmittingClosePO, setIsSubmittingClosePO] = useState<boolean>(false);

  const [receivingItemsState, setReceivingItemsState] = useState<
    Record<
      string,
      {
        quantityReceived: number;
        bonusQty: number;
        batchNumber: string;
        expiryDate: string;
        qualityCondition: 'Cold-Chain Verified' | 'Passed - Grade A' | 'Minor Discrepancy';
        tempCheckCelsius: number;
      }
    >
  >({});

  // Cross-Dock Direct Fulfillment State (inside Receive Goods Modal)
  const [receiveMode, setReceiveMode] = useState<'standard' | 'cross_dock'>('standard');
  const [crossDockDriver, setCrossDockDriver] = useState<string>('Budi Santoso');
  const [crossDockPlate, setCrossDockPlate] = useState<string>('B 9124 KXC');
  const [crossDockAllocations, setCrossDockAllocations] = useState<Record<string, Record<string, number>>>({});

  // Advanced Landed Cost & Import Allocation State (inside Stock-in / GR Modal)
  const [grFreightCost, setGrFreightCost] = useState<number>(0);
  const [grInsuranceCost, setGrInsuranceCost] = useState<number>(0);
  const [grCustomsDuty, setGrCustomsDuty] = useState<number>(0);
  const [grColdChainCost, setGrColdChainCost] = useState<number>(0);
  const [grLandedMethod, setGrLandedMethod] = useState<'BY_QUANTITY' | 'BY_VALUE'>('BY_QUANTITY');
  const [grUnloadingLaborFee, setGrUnloadingLaborFee] = useState<number>(0);
  const [grUnloadingPayerCoa, setGrUnloadingPayerCoa] = useState<'1011' | '1010' | '2010'>('1011');
  const [grCapitalizedToLandedCost, setGrCapitalizedToLandedCost] = useState<boolean>(false);
  const [isLandedCostExpanded, setIsLandedCostExpanded] = useState<boolean>(false);

  // Direct Purchase Order Modal State
  const [isCreatingDirectPO, setIsCreatingDirectPO] = useState<boolean>(false);
  const [directPoStoreId, setDirectPoStoreId] = useState<string>(primaryStoreId);
  const [directPoSupplier, setDirectPoSupplier] = useState<string>('');
  const [directPoSku, setDirectPoSku] = useState<string>('');
  const [directPoQty, setDirectPoQty] = useState<number>(25);
  const [directPoBonusQty, setDirectPoBonusQty] = useState<number>(0);
  const [directPoExpectedDate, setDirectPoExpectedDate] = useState<string>(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]
  );
  const [directPoPaymentTerms, setDirectPoPaymentTerms] = useState<'Net 30' | 'COD' | 'Advance Payment'>('Net 30');
  const [directPoNotes, setDirectPoNotes] = useState<string>('');
  const [directPoIsConsignment, setDirectPoIsConsignment] = useState<boolean>(false);
  const [directPoCommissionPct, setDirectPoCommissionPct] = useState<number>(20);
  const [directPoPurchaseUom, setDirectPoPurchaseUom] = useState<string>('');
  const [directPoUomFactor, setDirectPoUomFactor] = useState<number>(1);
  const [directPoPackPrice, setDirectPoPackPrice] = useState<string>('');
  const [isSubmittingDirectPO, setIsSubmittingDirectPO] = useState<boolean>(false);
  const [showGrScanner, setShowGrScanner] = useState<boolean>(false);
  const [showGrCameraScanner, setShowGrCameraScanner] = useState<boolean>(false);
  const [highlightedGrSku, setHighlightedGrSku] = useState<string | null>(null);
  const grRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const grQtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [lastPriceInfo, setLastPriceInfo] = useState<LastPurchasePriceResponse | null>(null);
  const [isLoadingLastPrice, setIsLoadingLastPrice] = useState<boolean>(false);
  const [reorderSuggestions, setReorderSuggestions] = useState<DemandForecastResponse | null>(null);
  const [isCreatingQuickPR, setIsCreatingQuickPR] = useState<string | null>(null);
  const [showReorderWidget, setShowReorderWidget] = useState<boolean>(true);

  // Vendor Scorecard (SRM) State
  const [scorecardData, setScorecardData] = useState<VendorScorecardResponse | null>(null);
  const [isLoadingScorecard, setIsLoadingScorecard] = useState<boolean>(false);

  // Master Supplier Directory & CRUD Modal State
  const [masterSuppliers, setMasterSuppliers] = useState<SupplierMasterRecord[]>([]);
  const [isLoadingSuppliers, setIsLoadingSuppliers] = useState<boolean>(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState<boolean>(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierMasterRecord | null>(null);
  const [supplierSearch, setSupplierSearch] = useState<string>('');
  const [supFormCode, setSupFormCode] = useState<string>('');
  const [supFormName, setSupFormName] = useState<string>('');
  const [supFormPhone, setSupFormPhone] = useState<string>('');
  const [supFormEmail, setSupFormEmail] = useState<string>('');
  const [supFormAddress, setSupFormAddress] = useState<string>('');
  const [supFormNpwp, setSupFormNpwp] = useState<string>('');
  const [supFormTerms, setSupFormTerms] = useState<SupplierMasterRecord['defaultPaymentTerms']>('Net 30');
  const [supFormConsignment, setSupFormConsignment] = useState<boolean>(false);
  const [supFormActive, setSupFormActive] = useState<boolean>(true);
  const [isSavingSupplier, setIsSavingSupplier] = useState<boolean>(false);

  // Supplier Rafaksi & Trading Term Debit Notes (Nota Debet) State
  const [debitNotesList, setDebitNotesList] = useState<SupplierDebitNote[]>([]);
  const [isLoadingDebitNotes, setIsLoadingDebitNotes] = useState<boolean>(false);
  const [isSubmittingDebitNote, setIsSubmittingDebitNote] = useState<boolean>(false);
  const [dnSupplierName, setDnSupplierName] = useState<string>('');
  const [dnCategory, setDnCategory] = useState<SupplierDebitNoteCategory>('RAFAKSI_HARGA');
  const [dnVendorBillId, setDnVendorBillId] = useState<string>('');
  const [dnSku, setDnSku] = useState<string>('');
  const [dnAmountIDR, setDnAmountIDR] = useState<number>(250000);
  const [dnDescription, setDnDescription] = useState<string>('');

  // Active Module Sub-Tab
  const [activeTab, setActiveTab] = useState<'auto_replenishment' | 'smart_forecast' | 'pr' | 'po' | 'gr' | 'vendor_bills' | 'vendor_scorecard' | 'debit_notes'>(
    canonicalRole === 'warehouse' ? 'gr' : 'auto_replenishment'
  );
  const [preselectedPoId, setPreselectedPoId] = useState<string>('');
  const [preselectedGrId, setPreselectedGrId] = useState<string>('');

  React.useEffect(() => {
    if (isWarehouseRole && activeTab !== 'gr') {
      setActiveTab('gr');
    }
  }, [isWarehouseRole, activeTab]);

  const jumpToSubDoc = React.useCallback((subTab: 'pr' | 'po' | 'gr', docId: string) => {
    React.useEffect(() => {
    if (!activeReceivingPO || isSubmittingGR || showGrCameraScanner) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveReceivingPO(null);
        setGrModalError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeReceivingPO, isSubmittingGR, showGrCameraScanner]);
    if (isWarehouseRole && subTab !== 'gr') return;
    setActiveTab(subTab);
    setPrFilter('ALL');
    setPoFilter('ALL');
    setSearchQuery('');
    setHighlightedDocId(docId);
    window.setTimeout(() => {
      const row = document.querySelector(`tr[data-doc-id="${docId}"]`);
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => {
      setHighlightedDocId((prev) => (prev === docId ? null : prev));
    }, 4500);
    if (onNavigateToDoc) {
      onNavigateToDoc(subTab, docId);
    }
  }, [onNavigateToDoc, isWarehouseRole]);

  React.useEffect(() => {
    if (!focusTarget) return;
    if (isWarehouseRole && focusTarget.subTab !== 'gr') {
      onClearFocusTarget?.();
      return;
    }
    setActiveTab(focusTarget.subTab);
    setPrFilter('ALL');
    setPoFilter('ALL');
    setSearchQuery('');
    if (focusTarget.docId) {
      setHighlightedDocId(focusTarget.docId);
      window.setTimeout(() => {
        const row = document.querySelector(`tr[data-doc-id="${focusTarget.docId}"]`);
        row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
      window.setTimeout(() => {
        setHighlightedDocId((prev) => (prev === focusTarget.docId ? null : prev));
      }, 4500);
    }
    onClearFocusTarget?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget?.triggerNonce]);

  const openVendorBillCreate = (poId: string, grId?: string, grIds?: string[]) => {
    if (onNavigateToVendorBill) {
      onNavigateToVendorBill({ mode: 'create', poId, grId, grIds });
      return;
    }
    setPreselectedPoId(poId);
    if (grId) setPreselectedGrId(grId);
    setActiveTab('vendor_bills');
  };

  const openVendorBillView = (billId: string, poId?: string) => {
    if (onNavigateToVendorBill) {
      onNavigateToVendorBill({ mode: 'view', billId, poId });
      return;
    }
    setActiveTab('vendor_bills');
  };

  // Auto-Replenishment & Min-Max Stock Planning State
  const [replenishmentPlan, setReplenishmentPlan] = useState<AutoReplenishmentConsolidatedPlan | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState<boolean>(false);
  const [isPlanSpinning, setIsPlanSpinning] = useState<boolean>(false);
  useEffect(() => {
    if (isLoadingPlan) {
      setIsPlanSpinning(true);
      return;
    }
    if (!isPlanSpinning) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setIsPlanSpinning(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsPlanSpinning(false);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [isLoadingPlan, isPlanSpinning]);
  const handlePlanSpinIteration = React.useCallback(() => {
    if (!isLoadingPlan) {
      setIsPlanSpinning(false);
    }
  }, [isLoadingPlan]);
  const [isGeneratingDraftPOs, setIsGeneratingDraftPOs] = useState<boolean>(false);
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | 'CRITICAL_OUT_OF_STOCK' | 'BELOW_SAFETY_STOCK' | 'HEALTHY_STOCK' | 'OVERSTOCKED'>('ALL');
  const [selectedReplenishmentSkus, setSelectedReplenishmentSkus] = useState<string[]>([]);

  // Filters
  const [prFilter, setPrFilter] = useState<'ALL' | 'pending' | 'approved'>('ALL');
  const [poFilter, setPoFilter] = useState<'ALL' | 'Pending' | 'Partially Received' | 'Completed'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dispatchDoc, setDispatchDoc] = useState<{
    channel: 'email' | 'whatsapp';
    docType: 'PR' | 'PO' | 'GR';
    docId: string;
    docNumber: string;
    docSummary: string;
    recipientName: string;
    recipientEmail?: string;
    recipientPhone?: string;
  } | null>(null);

  // Fetch Auto-Replenishment Plan (strictly skipped for WAREHOUSE)
  const loadReplenishmentPlan = React.useCallback(async () => {
    if (isWarehouseRole) return;
    setIsLoadingPlan(true);
    try {
      const plan = await apiClient.getReplenishmentPlan(selectedStore);
      setReplenishmentPlan(plan);
    } catch (e: any) {
      console.warn('Could not load auto-replenishment plan:', e);
    } finally {
      setIsLoadingPlan(false);
    }
  }, [selectedStore, isWarehouseRole]);

  React.useEffect(() => {
    if (!isWarehouseRole) {
      loadReplenishmentPlan();
    }
  }, [loadReplenishmentPlan, isWarehouseRole]);

  // Fetch Vendor Scorecard (SRM) (strictly skipped for WAREHOUSE)
  const loadVendorScorecard = React.useCallback(async () => {
    if (isWarehouseRole) return;
    setIsLoadingScorecard(true);
    try {
      const res = await apiClient.getVendorScorecard();
      setScorecardData(res);
    } catch (e: any) {
      console.warn('Could not load vendor scorecard:', e);
    } finally {
      setIsLoadingScorecard(false);
    }
  }, [isWarehouseRole]);

  React.useEffect(() => {
    if (!isWarehouseRole) {
      loadVendorScorecard();
    }
  }, [loadVendorScorecard, isWarehouseRole, purchaseOrders.length, goodsReceipts.length, vendorBills.length]);

  useEffect(() => {
    if (!primaryStoreId) return;
    setPrStoreId((prev) =>
      prev && (storeOutlets.length === 0 || storeOutlets.some((s) => s.storeId === prev))
        ? prev
        : primaryStoreId
    );
    setDirectPoStoreId((prev) =>
      prev && (storeOutlets.length === 0 || storeOutlets.some((s) => s.storeId === prev))
        ? prev
        : primaryStoreId
    );
  }, [primaryStoreId, storeOutlets]);

  const loadMasterSuppliers = React.useCallback(async () => {
    if (isWarehouseRole) return;
    setIsLoadingSuppliers(true);
    try {
      const res = await apiClient.getSuppliers();
      if (Array.isArray(res?.suppliers)) {
        setMasterSuppliers(res.suppliers);
      }
    } catch (e) {
      console.warn('Could not load master suppliers:', e);
    } finally {
      setIsLoadingSuppliers(false);
    }
  }, [isWarehouseRole]);

  React.useEffect(() => {
    if (!isWarehouseRole) {
      void loadMasterSuppliers();
    }
  }, [loadMasterSuppliers, isWarehouseRole]);

  const resetSupplierForm = () => {
    setEditingSupplier(null);
    setSupFormCode('');
    setSupFormName('');
    setSupFormPhone('');
    setSupFormEmail('');
    setSupFormAddress('');
    setSupFormNpwp('');
    setSupFormTerms('Net 30');
    setSupFormConsignment(false);
    setSupFormActive(true);
  };

  const openSupplierModal = (sup?: SupplierMasterRecord) => {
    if (sup) {
      setEditingSupplier(sup);
      setSupFormCode(sup.code || '');
      setSupFormName(sup.name || '');
      setSupFormPhone(sup.phone || '');
      setSupFormEmail(sup.email || '');
      setSupFormAddress(sup.address || '');
      setSupFormNpwp(sup.npwpNik || '');
      setSupFormTerms(sup.defaultPaymentTerms || 'Net 30');
      setSupFormConsignment(Boolean(sup.isConsignment));
      setSupFormActive(sup.isActive !== false);
    } else {
      resetSupplierForm();
    }
    setIsSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = supFormName.trim();
    if (!cleanName) {
      onShowToast(tp.supToastValidationTitle, tp.supToastNameRequired);
      return;
    }
    setIsSavingSupplier(true);
    try {
      let savedSupplier: SupplierMasterRecord;
      if (editingSupplier) {
        const res = await apiClient.updateSupplier(editingSupplier.id, {
          ...(supFormCode.trim() ? { code: supFormCode.trim() } : {}),
          name: cleanName,
          phone: supFormPhone.trim(),
          email: supFormEmail.trim(),
          address: supFormAddress.trim(),
          npwpNik: supFormNpwp.trim(),
          defaultPaymentTerms: supFormTerms,
          isConsignment: supFormConsignment,
          isActive: supFormActive,
        });
        savedSupplier = res.supplier;
        onShowToast(
          tp.supToastUpdatedTitle,
          res.message || tp.supToastUpdatedDesc.replace('{name}', cleanName)
        );
      } else {
        const res = await apiClient.createSupplier({
          ...(supFormCode.trim() ? { code: supFormCode.trim() } : {}),
          name: cleanName,
          phone: supFormPhone.trim() || undefined,
          email: supFormEmail.trim() || undefined,
          address: supFormAddress.trim() || undefined,
          npwpNik: supFormNpwp.trim() || undefined,
          defaultPaymentTerms: supFormTerms,
          isConsignment: supFormConsignment,
          isActive: supFormActive,
        });
        savedSupplier = res.supplier;
        onShowToast(
          tp.supToastAddedTitle,
          res.message || tp.supToastAddedDesc.replace('{name}', cleanName)
        );
      }
      await loadMasterSuppliers();
      await loadVendorScorecard();
      if (savedSupplier?.isActive !== false && isCreatingDirectPO) {
        setDirectPoSupplier(savedSupplier.name);
        setDirectPoIsConsignment(Boolean(savedSupplier.isConsignment));
      }
      resetSupplierForm();
    } catch (err: any) {
      onShowToast(tp.supToastSaveFailedTitle, err?.message || tp.supToastSaveFailedDesc);
    } finally {
      setIsSavingSupplier(false);
    }
  };

  const supplierOptions = useMemo(() => {
    const names = new Set<string>();
    masterSuppliers.forEach((s) => {
      if (s.isActive !== false && isRealVendorName(s.name)) {
        names.add(s.name.trim());
      }
    });
    (scorecardData?.scorecards || []).forEach((s) => {
      if (isRealVendorName(s.supplierName)) names.add(s.supplierName.trim());
    });
    inventory.forEach((it) => {
      if (isRealVendorName(it.supplierName)) names.add(it.supplierName!.trim());
    });
    purchaseOrders.forEach((po) => {
      if (isRealVendorName(po.supplierName)) names.add(po.supplierName.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [masterSuppliers, scorecardData, inventory, purchaseOrders]);

  const getSrmRecord = React.useCallback(
    (supplierName?: string): VendorScorecardRecord | null => {
      if (!supplierName || !scorecardData?.scorecards?.length) return null;
      const normalize = (v: string) =>
        v
          .toLowerCase()
          .replace(/eco-farm/g, '')
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
      const target = normalize(supplierName);
      if (!target) return null;
      return (
        scorecardData.scorecards.find((s) => {
          const cand = normalize(s.supplierName);
          return cand === target || cand.includes(target) || target.includes(cand);
        }) || null
      );
    },
    [scorecardData]
  );

  const openDirectPoModal = (preselectedSupplier?: string) => {
    const cleanedPreselected = isRealVendorName(preselectedSupplier) ? preselectedSupplier!.trim() : '';
    const fallbackSupplier = cleanedPreselected || supplierOptions[0] || '';
    const firstToken = fallbackSupplier ? fallbackSupplier.toLowerCase().split(' ')[0] : '';
    const matchingInv =
      (firstToken
        ? inventory.find((i) => isRealVendorName(i.supplierName) && i.supplierName!.toLowerCase().includes(firstToken))
        : undefined) || inventory[0];
    setDirectPoStoreId(primaryStoreId);
    setDirectPoSupplier(fallbackSupplier);
    setDirectPoSku(matchingInv?.sku || '');
    setDirectPoQty(25);
    setDirectPoBonusQty(0);
    setDirectPoExpectedDate(new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]);
    setDirectPoPaymentTerms('Net 30');
    setDirectPoNotes('');
    setIsCreatingDirectPO(true);
  };

  const loadDebitNotes = React.useCallback(async () => {
    if (isWarehouseRole) return;
    setIsLoadingDebitNotes(true);
    try {
      const notes = await apiClient.getSupplierDebitNotes(selectedStore);
      setDebitNotesList(notes);
    } catch {
      // keep existing list
    } finally {
      setIsLoadingDebitNotes(false);
    }
  }, [isWarehouseRole, selectedStore]);

  React.useEffect(() => {
    if (activeTab === 'debit_notes') {
      loadDebitNotes();
    }
  }, [activeTab, loadDebitNotes]);

  React.useEffect(() => {
    if (!isCreatingDirectPO || !directPoSku) {
      setLastPriceInfo(null);
      return;
    }
    let cancelled = false;
    setIsLoadingLastPrice(true);
    apiClient
      .getLastPurchasePrice(directPoSku, directPoSupplier || undefined)
      .then((res) => {
        if (!cancelled) setLastPriceInfo(res);
      })
      .catch(() => {
        if (!cancelled) setLastPriceInfo(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLastPrice(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isCreatingDirectPO, directPoSku, directPoSupplier]);

  const loadReorderSuggestions = React.useCallback(async () => {
    if (isWarehouseRole) return;
    try {
      const res = await apiClient.getDemandForecast({
        storeId: selectedStore !== 'CONSOLIDATED' ? selectedStore : undefined,
      });
      setReorderSuggestions(res);
    } catch {
      // silent fallback
    }
  }, [isWarehouseRole, selectedStore]);

  React.useEffect(() => {
    if ((activeTab === 'pr' || activeTab === 'po') && !isWarehouseRole) {
      void loadReorderSuggestions();
    }
  }, [activeTab, isWarehouseRole, loadReorderSuggestions]);

  const handleOneClickReorderPR = async (
    itemsToOrder: Array<{ sku: string; quantity?: number; supplierName?: string }>,
    keyLabel: string
  ) => {
    if (!itemsToOrder.length) return;
    setIsCreatingQuickPR(keyLabel);
    try {
      const res = await apiClient.createSmartForecastPRs({
        storeId: selectedStore !== 'CONSOLIDATED' ? selectedStore : undefined,
        items: itemsToOrder,
      });
      onShowToast(
        'Draft PR Created',
        res.message || `Generated ${res.purchaseRequests.length} Draft PR(s) with top-SRM vendor routing.`
      );
      onRefreshData();
      await loadReorderSuggestions();
    } catch (err: unknown) {
      onShowToast('Auto-PR Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreatingQuickPR(null);
    }
  };

  const getLocalLastPoPrice = React.useCallback(
    (
      sku: string,
      supplierHint?: string
    ): { price: number; date: string; docRef: string; vendorName: string; matchedSameSupplier: boolean } | null => {
      const hintNorm = (supplierHint || '').toLowerCase().trim();
      const hintToken = hintNorm.split(' ').filter((w) => w.length > 2 && w !== 'pt' && w !== 'cv')[0] || hintNorm;
      const matchesSup = (vendor: string) =>
        Boolean(hintNorm && vendor.toLowerCase().includes(hintToken));

      const records: Array<{ price: number; date: string; docRef: string; vendorName: string; sameSup: boolean }> = [];

      for (const gr of goodsReceipts) {
        if (!gr.items.some((it) => it.sku === sku)) continue;
        const linkedPo = purchaseOrders.find((p) => p.id === gr.poId);
        const line = linkedPo?.items.find((it) => it.sku === sku);
        if (!line || !(line.unitCost > 0)) continue;
        const vendor = gr.vendorName || linkedPo?.supplierName || '';
        records.push({
          price: line.unitCost,
          date: gr.receivedAt.split('T')[0],
          docRef: gr.id,
          vendorName: vendor,
          sameSup: matchesSup(vendor),
        });
      }

      for (const po of purchaseOrders) {
        if (po.status === 'Cancelled') continue;
        const line = po.items.find((it) => it.sku === sku);
        if (!line || !(line.unitCost > 0)) continue;
        records.push({
          price: line.unitCost,
          date: (po.issueDate || po.createdAt).split('T')[0],
          docRef: po.id,
          vendorName: po.supplierName || '',
          sameSup: matchesSup(po.supplierName || ''),
        });
      }

      records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const sameSup = hintNorm ? records.filter((r) => r.sameSup) : [];
      const chosen = sameSup[0] || records[0];
      if (!chosen) return null;
      return {
        price: chosen.price,
        date: chosen.date,
        docRef: chosen.docRef,
        vendorName: chosen.vendorName,
        matchedSameSupplier: hintNorm ? sameSup.length > 0 : true,
      };
    },
    [goodsReceipts, purchaseOrders]
  );

  const handleCreateDirectPO = async () => {
    if (!directPoSupplier || !directPoSku || directPoQty <= 0) {
      onShowToast('Missing Order Fields', 'Select a Supplier, Product SKU, and positive quantity.');
      return;
    }
    setIsSubmittingDirectPO(true);
    try {
      const factor = Math.max(0.01, Number(directPoUomFactor) || 1);
      const parsedPackPrice = directPoPackPrice.trim() !== '' ? Number(directPoPackPrice) : undefined;
      const res = await apiClient.createDirectPurchaseOrder({
        storeId: directPoStoreId,
        supplierName: directPoSupplier,
        sku: directPoSku,
        quantity: directPoQty,
        bonusQty: directPoBonusQty > 0 ? directPoBonusQty : undefined,
        expectedDeliveryDate: directPoExpectedDate,
        paymentTerms: directPoPaymentTerms,
        notes: directPoNotes,
        purchaseUom: directPoPurchaseUom.trim() || undefined,
        uomConversionFactor: factor,
        ...(parsedPackPrice && Number.isFinite(parsedPackPrice) && parsedPackPrice > 0
          ? { packUnitPrice: parsedPackPrice }
          : {}),
        ...(directPoIsConsignment
          ? {
              isConsignment: true,
              consignmentSupplier: directPoSupplier,
              consignmentCommissionPercent: Math.min(100, Math.max(0, Number(directPoCommissionPct) || 0)),
            }
          : { isConsignment: false }),
      });
      setIsCreatingDirectPO(false);
      setDirectPoIsConsignment(false);
      setDirectPoCommissionPct(20);
      setDirectPoPurchaseUom('');
      setDirectPoUomFactor(1);
      setDirectPoPackPrice('');
      onShowToast(
        res.requiresApproval
          ? language === 'id'
            ? 'PO Menunggu Persetujuan'
            : 'PO Queued for Approval'
          : language === 'id'
          ? 'Purchase Order Diterbitkan'
          : 'Direct Purchase Order Issued',
        res.message || `PO ${res.purchaseOrder.id} created.`
      );
      onRefreshData();
      await loadVendorScorecard();
      setActiveTab('po');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Direct PO Failed', msg);
    } finally {
      setIsSubmittingDirectPO(false);
    }
  };

  // Filtered Auto-Replenishment Items
  const filteredReplenishmentItems = useMemo(() => {
    if (!replenishmentPlan?.items) return [];
    return replenishmentPlan.items.filter((item) => {
      if (urgencyFilter !== 'ALL' && item.urgencyLevel !== urgencyFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          item.sku.toLowerCase().includes(q) ||
          item.productName.toLowerCase().includes(q) ||
          item.supplierName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [replenishmentPlan, urgencyFilter, searchQuery]);

  // Handler: 1-Click Generate Draft Purchase Orders from Replenishment
  const handleGenerateAutoPOs = async () => {
    setIsGeneratingDraftPOs(true);
    try {
      const res = await apiClient.generateReplenishmentPO({
        storeId: selectedStore,
        selectedSkus: selectedReplenishmentSkus.length > 0 ? selectedReplenishmentSkus : undefined,
      });
      if (res.success) {
        onShowToast(
          'Draft Purchase Orders Generated',
          res.message || `Created ${res.generatedOrders?.length || 0} vendor purchase orders.`
        );
        onRefreshData();
        await loadReplenishmentPlan();
        setSelectedReplenishmentSkus([]);
        setActiveTab('po');
      }
    } catch (e: any) {
      onShowToast('Error Generating POs', e.message || 'Failed to auto-generate POs');
    } finally {
      setIsGeneratingDraftPOs(false);
    }
  };

  // Toggle SKU selection
  const handleToggleSelectSku = (sku: string) => {
    setSelectedReplenishmentSkus((prev) =>
      prev.includes(sku) ? prev.filter((s) => s !== sku) : [...prev, sku]
    );
  };

  const handleSelectAllReorder = () => {
    if (!replenishmentPlan?.items) return;
    const reorderSkus = replenishmentPlan.items
      .filter((i) => i.isReorderTriggered)
      .map((i) => i.sku);
    if (selectedReplenishmentSkus.length === reorderSkus.length) {
      setSelectedReplenishmentSkus([]);
    } else {
      setSelectedReplenishmentSkus(reorderSkus);
    }
  };

  // Calculations
  const filteredPRs = useMemo(() => {
    return purchaseRequests.filter((pr) => {
      if (selectedStore !== 'CONSOLIDATED' && pr.storeId && pr.storeId !== selectedStore) return false;
      if (prFilter !== 'ALL' && pr.status !== prFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          pr.id.toLowerCase().includes(q) ||
          pr.productName.toLowerCase().includes(q) ||
          pr.sku.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [purchaseRequests, selectedStore, prFilter, searchQuery]);

  const filteredPOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (selectedStore !== 'CONSOLIDATED' && po.storeId && po.storeId !== selectedStore) return false;
      if (poFilter !== 'ALL') {
        if (poFilter === 'Pending') {
          if (!['Pending', 'Sent', 'Draft', 'pending_approval', 'PENDING_APPROVAL', 'APPROVED'].includes(po.status)) return false;
        } else if (po.status !== poFilter) {
          return false;
        }
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          po.id.toLowerCase().includes(q) ||
          po.supplierName.toLowerCase().includes(q) ||
          po.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [purchaseOrders, selectedStore, poFilter, searchQuery]);

  const filteredGRs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return goodsReceipts.filter((gr) => {
      if (selectedStore !== 'CONSOLIDATED' && gr.storeId && gr.storeId !== selectedStore) return false;
      if (grShipmentFilter === 'partial' && !gr.isPartial) return false;
      if (grShipmentFilter === 'full' && gr.isPartial) return false;
      if (grShipmentFilter === 'cold' && !gr.items.some((it) => typeof it.tempCheckCelsius === 'number')) {
        return false;
      }
      if (q) {
        return (
          gr.id.toLowerCase().includes(q) ||
          gr.deliveryNoteNumber.toLowerCase().includes(q) ||
          gr.poId.toLowerCase().includes(q) ||
          gr.vendorName.toLowerCase().includes(q) ||
          gr.receivedBy.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [goodsReceipts, selectedStore, searchQuery, grShipmentFilter]);

  useEffect(() => {
    setGrPage(1);
  }, [searchQuery, grShipmentFilter, selectedStore]);

  const GR_PAGE_SIZE = 25;
  const grTotalPages = Math.max(1, Math.ceil(filteredGRs.length / GR_PAGE_SIZE));
  const safeGrPage = Math.min(grPage, grTotalPages);
  const paginatedGRs = useMemo(() => {
    const start = (safeGrPage - 1) * GR_PAGE_SIZE;
    return filteredGRs.slice(start, start + GR_PAGE_SIZE);
  }, [filteredGRs, safeGrPage]);

  const openDeliverablePOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (selectedStore !== 'CONSOLIDATED' && po.storeId && po.storeId !== selectedStore) return false;
      if (
        po.status === 'Completed' ||
        po.status === 'Cancelled' ||
        po.status === 'PENDING_APPROVAL' ||
        po.status === 'pending_approval' ||
        po.status === 'REJECTED'
      ) {
        return false;
      }
      const remaining = po.items.reduce(
        (s, it) => s + Math.max(0, it.remainingBackorder ?? (it.orderedQuantity - (it.receivedQuantity || 0))),
        0
      );
      return remaining > 0;
    });
  }, [purchaseOrders, selectedStore]);

  const totalPOValue = purchaseOrders.reduce((sum, po) => sum + po.totalCost, 0);
  const pendingPRCount = purchaseRequests.filter((p) => p.status === 'pending').length;
  const partialPOCount = purchaseOrders.filter((p) => p.status === 'Partially Received').length;
  const partialGrCount = goodsReceipts.filter((g) => g.isPartial).length;
  const coldChainVerifiedGrCount = goodsReceipts.filter((g) =>
    g.items.some((it) => typeof it.tempCheckCelsius === 'number')
  ).length;

  const handlePrintGrSlip = (gr: GoodsReceiptRecord) => {
    setPrintingGr(gr);
  };

  // Actions
  const handleCreatePR = async () => {
    if (!selectedPrSku) {
      onShowToast('Missing Item', 'Please select a product SKU to restock.');
      return;
    }
    try {
      const selectedItem = inventory.find((i) => i.sku === selectedPrSku);
      const res = await apiClient.createPurchaseRequest({
        sku: selectedPrSku,
        suggestedQuantity: prQuantity,
        reason: prReason,
        priority: prPriority,
        requestedBy: 'Store Operations Admin',
        storeId: prStoreId,
      });
      setIsCreatingPR(false);
      setSelectedPrSku('');
      onRefreshData();
      onShowToast(
        'Purchase Request Created',
        `PR ${res.purchaseRequest.id} generated for ${selectedItem?.productName || selectedPrSku}.`
      );
    } catch (err) {
      onShowToast('PR Failed', String(err));
    }
  };

  const handleApprovePR = async (prId: string) => {
    try {
      const res = await apiClient.approvePurchaseRequest(prId);
      onRefreshData();
      onShowToast(
        'PR Approved → PO Generated',
        `Purchase Order ${res.purchaseOrder.id} generated with automated supplier routing.`
      );
    } catch (err) {
      onShowToast('Approval Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleApprovePO = async (poId: string) => {
    if (approvingPoId) return;
    setApprovingPoId(poId);
    try {
      const res = await apiClient.approvePurchaseOrder(poId);
      await Promise.resolve(onRefreshData());
      onShowToast(
        'Purchase Order Approved',
        res.message || `${formatPoRef(poId)} approved and released for Goods Receipt.`
      );
    } catch (err) {
      await Promise.resolve(onRefreshData());
      onShowToast('PO Approval Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setApprovingPoId(null);
    }
  };

  useEffect(() => {
    if (
      activeReceivingPO &&
      selectedStore !== 'CONSOLIDATED' &&
      activeReceivingPO.storeId &&
      activeReceivingPO.storeId !== selectedStore
    ) {
      setActiveReceivingPO(null);
    }
  }, [selectedStore, activeReceivingPO]);

  const crossDockTargetBranches = useMemo(() => {
    if (storeOutlets && storeOutlets.length > 0) {
      const branches = storeOutlets.filter((s) => s.storeId !== primaryStoreId);
      if (branches.length > 0) {
        return branches.map((b) => ({ storeId: b.storeId, storeName: b.storeName }));
      }
      return storeOutlets.map((b) => ({ storeId: b.storeId, storeName: b.storeName }));
    }
    return [];
  }, [storeOutlets, primaryStoreId]);

  const openReceivingModal = (po: PurchaseOrder) => {
    setActiveReceivingPO(po);
    setGrModalError(null);
    setHighlightedGrSku(null);
    setReceiveMode('standard');
    setDeliveryNoteInput(`SJ-VND-${Date.now().toString().slice(-5)}`);
    setReceivedByInput('Siti Rahmawati (Receiving Clerk)');
    setReceiverNotesInput('');
    setGrFreightCost(0);
    setGrInsuranceCost(0);
    setGrCustomsDuty(0);
    setGrColdChainCost(0);
    setGrLandedMethod('BY_QUANTITY');
    setGrUnloadingLaborFee(0);
    setGrUnloadingPayerCoa('1011');
    setGrCapitalizedToLandedCost(false);

    const initialMap: typeof receivingItemsState = {};
    const initialCdMap: Record<string, Record<string, number>> = {};
    po.items.forEach((item) => {
      initialMap[item.sku] = {
        quantityReceived: item.remainingBackorder > 0 ? item.remainingBackorder : item.orderedQuantity,
        bonusQty: item.bonusQty || 0,
        batchNumber: `BAT-${Date.now().toString().slice(-6)}`,
        expiryDate: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().split('T')[0],
        qualityCondition: 'Cold-Chain Verified',
        tempCheckCelsius: 3.8,
      };
      const allocRow: Record<string, number> = {};
      crossDockTargetBranches.forEach((b, bIdx) => {
        allocRow[b.storeId] =
          bIdx === 0 ? (item.remainingBackorder > 0 ? item.remainingBackorder : item.orderedQuantity) : 0;
      });
      initialCdMap[item.sku] = allocRow;
    });
    setReceivingItemsState(initialMap);
    setCrossDockAllocations(initialCdMap);
  };

  const handleSubmitPartialGR = async () => {
    if (!activeReceivingPO || isSubmittingGR || grSubmitLockRef.current) return;
    setGrModalError(null);

    // Strict State Machine Guard: Verify no line item exceeds remaining open backorder
    for (const item of activeReceivingPO.items) {
      const inputQty = receivingItemsState[item.sku]?.quantityReceived || 0;
      if (inputQty > item.remainingBackorder) {
        const validationMsg = `Received quantity (${inputQty}) exceeds remaining open backorder (${item.remainingBackorder}) for ${item.productName}.`;
        setGrModalError(validationMsg);
        onShowToast('Validation Error: Over-Receipt Disallowed', validationMsg);
        return;
      }
    }

    grSubmitLockRef.current = true;
    setIsSubmittingGR(true);
    const grIdempotencyKey =
      grIdempotencyKeyRef.current ||
      `GR-KEY-${activeReceivingPO.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    grIdempotencyKeyRef.current = grIdempotencyKey;
    try {
      if (receiveMode === 'cross_dock') {
        const cdItems = activeReceivingPO.items
          .map((item) => {
            const itemState = receivingItemsState[item.sku];
            const branchMap = crossDockAllocations[item.sku] || {};
            const allocations = Object.entries(branchMap)
              .filter(([, q]) => Number(q) > 0)
              .map(([targetStoreId, qty]) => ({
                targetStoreId,
                targetStoreName:
                  crossDockTargetBranches.find((b) => b.storeId === targetStoreId)?.storeName || targetStoreId,
                qty: Number(qty),
              }));
            return {
              sku: item.sku,
              batchNumber: itemState?.batchNumber,
              expiryDate: itemState?.expiryDate,
              tempCheckCelsius: itemState?.tempCheckCelsius,
              allocations,
            };
          })
          .filter((it) => it.allocations.length > 0);

        if (cdItems.length === 0) {
          onShowToast('Cross-Dock Allocations Needed', 'Allocate at least 1 unit to a destination branch.');
          setIsSubmittingGR(false);
          return;
        }

        const res = await apiClient.executeCrossDock({
          poId: activeReceivingPO.id,
          deliveryNoteNumber: deliveryNoteInput,
          receivedBy: receivedByInput,
          driverName: crossDockDriver,
          vehiclePlateNumber: crossDockPlate,
          receiverNotes: receiverNotesInput,
          items: cdItems,
        });

        onShowToast('Cross-Dock Dispatched (Zero CDC Putaway)', res.message);
        setActiveReceivingPO(null);
        await Promise.resolve(onRefreshData());
        return;
      }

      const itemsPayload = Object.entries(receivingItemsState).map(([sku, data]) => ({
        sku,
        quantityReceived: data.quantityReceived,
        bonusQty: data.bonusQty || 0,
        receivedUnit: 'BASE' as const,
        batchNumber: data.batchNumber,
        expiryDate: data.expiryDate,
        qualityCondition: data.qualityCondition,
        tempCheckCelsius: data.tempCheckCelsius,
      }));

      const totalExtras =
        (Number(grFreightCost) || 0) +
        (Number(grInsuranceCost) || 0) +
        (Number(grCustomsDuty) || 0) +
        (Number(grColdChainCost) || 0);

      const res = await apiClient.receivePartialGoods({
        poId: activeReceivingPO.id,
        deliveryNoteNumber: deliveryNoteInput,
        receivedBy: receivedByInput,
        receiverNotes: receiverNotesInput,
        warehouseZoneId: activeReceivingPO.warehouseZoneId || 'WH-JKT-SEN-COLD',
        items: itemsPayload,
        ...(totalExtras > 0
          ? {
              landedCostAllocation: {
                freightCostIDR: Number(grFreightCost) || 0,
                insuranceCostIDR: Number(grInsuranceCost) || 0,
                customsDutyIDR: Number(grCustomsDuty) || 0,
                coldChainLogisticsIDR: Number(grColdChainCost) || 0,
                allocationMethod: grLandedMethod,
              },
            }
          : {}),
        ...(Number(grUnloadingLaborFee) > 0
          ? {
              unloadingLaborFeeIDR: Number(grUnloadingLaborFee),
              unloadingFeePayerCoa: grUnloadingPayerCoa,
              capitalizedToLandedCost: grCapitalizedToLandedCost,
            }
          : {}),
        idempotencyKey: grIdempotencyKey,
      });

      const landedNote =
        canViewAccountingPreview && res.landedCostSummary
          ? ` Landed Cost ${formatIDR(res.landedCostSummary.totalLandedCostIDR)} capitalized into FEFO batch HPP.`
          : '';
      const unloadingNote =
        canViewAccountingPreview && res.unloadingLaborSummary
          ? ` Biaya bongkar muat ${formatIDR(res.unloadingLaborSummary.unloadingLaborFeeIDR)} (${
              res.unloadingLaborSummary.capitalizedToLandedCost ? 'dikapitalisasi ke HPP' : 'dicatat sebagai beban'
            }).`
          : '';

      if (isWarehouseRole) {
        onShowToast(
          res.isPartial
            ? (language === 'id' ? 'Penerimaan Parsial Tercatat' : 'Partial Goods Receipt Recorded')
            : (language === 'id' ? 'Penerimaan Barang (GR) Tercatat' : 'Goods Receipt Recorded'),
          language === 'id'
            ? `Resi ${res.goodsReceipt.id} berhasil disimpan (${res.remainingBackorder} unit sisa backorder). Siap cetak resi untuk tanda tangan supir.`
            : `Receipt ${res.goodsReceipt.id} recorded (${res.remainingBackorder} units backorder remaining). Ready to print slip for driver sign-off.`
        );
      } else {
        onShowToast(
          res.isPartial ? 'Partial Goods Receipt Recorded' : 'PO 100% Fulfilled',
          `GR #${res.goodsReceipt.id} processed. ${res.remainingBackorder} units backorder remaining. GL #${res.journalEntryIds[0] || 'GLE-Posted'} auto-posted.${landedNote}${unloadingNote}`
        );
      }

      if (res.goodsReceipt) {
        setLastRecordedGr(res.goodsReceipt);
      }
      grIdempotencyKeyRef.current = null;
      setGrModalError(null);
      setActiveReceivingPO(null);
      await Promise.resolve(onRefreshData());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setGrModalError(msg);
      await Promise.resolve(onRefreshData());
      onShowToast('Goods Receipt Failed', msg);
    } finally {
      grSubmitLockRef.current = false;
      setIsSubmittingGR(false);
    }
  };

  const handleForceClosePO = async () => {
    if (!forceClosingPO) return;
    if (!forceCloseNotes.trim()) {
      onShowToast('Mandatory Notes Missing', 'Please enter written adjustment notes explaining why this PO is being prematurely closed.');
      return;
    }
    setIsSubmittingClosePO(true);
    try {
      const res = await apiClient.updatePurchaseOrderStatus(forceClosingPO.id, 'Completed', forceCloseNotes);
      onShowToast('Purchase Order Closed', res.message || `${formatPoRef(forceClosingPO.id)} marked as closed with written adjustment notes.`);
      setForceClosingPO(null);
      setForceCloseNotes('');
      await Promise.resolve(onRefreshData());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await Promise.resolve(onRefreshData());
      onShowToast('Closure Rejected', msg);
    } finally {
      setIsSubmittingClosePO(false);
    }
  };

  const isMoreTabActive =
    activeTab === 'auto_replenishment' ||
    activeTab === 'smart_forecast' ||
    activeTab === 'vendor_bills' ||
    activeTab === 'debit_notes';

  return (
    <div className="space-y-3" data-testid="procurement-module-workspace">
      {/* =====================================================================
          COMPACT 2-STRIP ODOO WORKSPACE HEADER (ROLE-AWARE: WAREHOUSE GR MODE vs FULL PROCUREMENT)
         ===================================================================== */}
      <div
        className={`rounded-xl border transition-colors duration-200 ease-out ${
          isLight ? 'bg-white border-slate-200/80! shadow-2xs' : 'bg-[#0B1714] border-white/10'
        }`}
      >
        {/* Strip 1: Single-Row Underline Tabs + Contextual Primary CTA (Zero Horizontal Scrollbar, No Duplicate Sync) */}
        <div className="px-3 sm:px-4 pt-2 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/10">
          {isWarehouseRole ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300 whitespace-nowrap">
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span>{tp.warehouseTitle}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300">
                  {goodsReceipts.length}
                </span>
              </div>
              <div className="pb-1 shrink-0">
                <InfoTooltip text={tp.warehouseTooltip} />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'pr'}
                  onClick={() => setActiveTab('pr')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'pr'
                      ? 'gm-theme-tab-active'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{tp.tabPr}</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[var(--theme-card-elevated)] text-[var(--theme-text-muted)]">
                    {pendingPRCount}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'po'}
                  onClick={() => setActiveTab('po')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'po'
                      ? 'gm-theme-tab-active'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{tp.tabPo}</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[var(--theme-card-elevated)] text-[var(--theme-text-muted)]">
                    {purchaseOrders.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'gr'}
                  onClick={() => setActiveTab('gr')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'gr'
                      ? 'gm-theme-tab-active'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>{tp.tabGr}</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[var(--theme-card-elevated)] text-[var(--theme-text-muted)]">
                    {goodsReceipts.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'vendor_scorecard'}
                  data-testid="proc-tab-srm"
                  onClick={() => setActiveTab('vendor_scorecard')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'vendor_scorecard'
                      ? 'gm-theme-tab-active'
                      : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                  }`}
                >
                  <Award className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                  <span>{tp.tabSrm}</span>
                  {scorecardData && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                      {scorecardData.summary.totalVendors}
                    </span>
                  )}
                </button>
              </div>

              {/* More ▾ Dropdown & InfoTooltip OUTSIDE overflow-x-auto so nothing is clipped */}
              <div className="flex items-center gap-1 shrink-0">
                <div className="relative" ref={moreMenuRef}>
                  <button
                    ref={moreMenuBtnRef}
                    type="button"
                    data-testid="proc-more-tabs-btn"
                    aria-expanded={isMoreMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      if (!isMoreMenuOpen) updateMoreMenuPosition();
                      setIsMoreMenuOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      isMoreTabActive
                        ? 'gm-theme-tab-active'
                        : 'border-transparent text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)]'
                    }`}
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                    <span>{tp.tabMore}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-70 transition-transform duration-150 ${
                        isMoreMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isMoreMenuOpen &&
                    moreMenuPos &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        ref={moreMenuPopupRef}
                        role="menu"
                        data-testid="proc-more-tabs-menu"
                        style={{ top: moreMenuPos.top, left: moreMenuPos.left }}
                        className="gm-theme-card fixed w-60 max-w-[calc(100vw-24px)] rounded-xl border p-1.5 shadow-xl z-[9999] space-y-0.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('auto_replenishment');
                            setIsMoreMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            activeTab === 'auto_replenishment'
                              ? 'bg-[#0F4C3A] text-white'
                              : isLight
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-200 hover:bg-[#132822]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            {tp.tabAutoReplenishment}
                          </span>
                          {replenishmentPlan && replenishmentPlan.skusNeedingRestockCount > 0 && (
                            <span className="px-1.5 rounded-full text-[10px] bg-rose-500 text-white">
                              {replenishmentPlan.skusNeedingRestockCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('smart_forecast');
                            setIsMoreMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            activeTab === 'smart_forecast'
                              ? 'bg-[#0F4C3A] text-white'
                              : isLight
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-200 hover:bg-[#132822]'
                          }`}
                        >
                          <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{tp.tabSmartForecast}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setPreselectedPoId('');
                            setPreselectedGrId('');
                            setActiveTab('vendor_bills');
                            setIsMoreMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            activeTab === 'vendor_bills'
                              ? 'bg-[#0F4C3A] text-white'
                              : isLight
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-200 hover:bg-[#132822]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <Receipt className="w-3.5 h-3.5 text-indigo-500" />
                            {tp.tabVendorBills}
                          </span>
                          {vendorBills.length > 0 && (
                            <span className="px-1.5 rounded-full text-[10px] font-mono bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                              {vendorBills.length}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('debit_notes');
                            setIsMoreMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            activeTab === 'debit_notes'
                              ? 'bg-[#0F4C3A] text-white'
                              : isLight
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-200 hover:bg-[#132822]'
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5 text-rose-500" />
                          <span>{tp.tabDebitNotes}</span>
                        </button>
                      </div>,
                      document.body
                    )}
                </div>

                <div className="pl-1 pb-1 shrink-0">
                  <InfoTooltip text={tp.tooltip} />
                </div>
              </div>
            </div>
          )}

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 pb-2 shrink-0">
            {isWarehouseRole ? (
              <button
                type="button"
                data-testid="wh-record-gr-btn"
                onClick={() => setIsPoPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{tp.btnRecordGr}</span>
              </button>
            ) : (
              canManagePrPo && (
                <>
                  <button
                    type="button"
                    data-testid="open-master-supplier-btn"
                    onClick={() => openSupplierModal()}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        : 'bg-[#06100D] border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{tp.btnMasterSupplier} ({masterSuppliers.filter((s) => s.isActive !== false).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDirectPoModal()}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-white border-[#0F4C3A]/30 text-[#0F4C3A] hover:bg-emerald-50'
                        : 'bg-[#06100D] border-emerald-500/40 text-emerald-300 hover:bg-[#132822]'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{tp.btnDirectPo}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreatingPR(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{tp.btnNewPr}</span>
                  </button>
                </>
              )
            )}
          </div>
        </div>

        {/* Strip 2: Role-Aware Compact Interactive KPI Strip */}
        {isWarehouseRole ? (
          <div className="px-3 sm:px-4 py-2 grid grid-cols-2 lg:grid-cols-4 gap-2.5" data-testid="wh-gr-kpi-strip">
            <button
              type="button"
              onClick={() => setIsPoPickerOpen(true)}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-[#0F4C3A] transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-emerald-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiWhIncomingToday}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                  {formatNumber(openDeliverablePOs.length)}
                </div>
              </div>
              <Truck className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => setGrShipmentFilter((prev) => (prev === 'partial' ? 'ALL' : 'partial'))}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                grShipmentFilter === 'partial'
                  ? isLight
                    ? 'bg-amber-50 border-amber-300 border-l-amber-600'
                    : 'bg-amber-950/40 border-amber-800 border-l-amber-500'
                  : isLight
                  ? 'bg-slate-50/60 hover:bg-amber-50/40 border-slate-200/80 border-l-amber-500'
                  : 'bg-[#0F1F1B]/60 hover:bg-amber-950/20 border-white/10 border-l-amber-500'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiWhPartialDeliveries}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-tight mt-0.5">
                  {formatNumber(partialGrCount)}
                </div>
              </div>
              <Clock className="w-4 h-4 text-amber-500 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => setGrShipmentFilter('ALL')}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-emerald-500 transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-emerald-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiWhVerifiedGr}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">
                  {formatNumber(goodsReceipts.length)}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => setGrShipmentFilter((prev) => (prev === 'cold' ? 'ALL' : 'cold'))}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                grShipmentFilter === 'cold'
                  ? isLight
                    ? 'bg-sky-50 border-sky-300 border-l-sky-600'
                    : 'bg-sky-950/40 border-sky-800 border-l-sky-500'
                  : isLight
                  ? 'bg-slate-50/60 hover:bg-sky-50/40 border-slate-200/80 border-l-sky-500'
                  : 'bg-[#0F1F1B]/60 hover:bg-sky-950/20 border-white/10 border-l-sky-500'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiWhColdChainChecks}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 leading-tight mt-0.5">
                  {formatNumber(coldChainVerifiedGrCount)}
                </div>
              </div>
              <Thermometer className="w-4 h-4 text-sky-500 shrink-0 opacity-85" />
            </button>
          </div>
        ) : (
          <div className="px-3 sm:px-4 py-2 grid grid-cols-2 lg:grid-cols-4 gap-2.5" data-testid="proc-commercial-kpi-strip">
            <button
              type="button"
              onClick={() => setActiveTab('pr')}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-amber-500 transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-amber-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-amber-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiPendingPr}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                  {formatNumber(pendingPRCount)}
                </div>
              </div>
              <Clock className="w-4 h-4 text-amber-500 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              data-testid="proc-kpi-po-value"
              onClick={() => setActiveTab('po')}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-[#0F4C3A] transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-emerald-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiActivePoValue}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0F4C3A] dark:text-emerald-400 leading-tight mt-0.5 truncate">
                  {formatRp(totalPOValue)}
                </div>
              </div>
              <FileCheck2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('po');
                setPoFilter('Partially Received');
              }}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-sky-500 transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-sky-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-sky-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiPartialDeliveries}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 leading-tight mt-0.5">
                  {formatNumber(partialPOCount)}
                </div>
              </div>
              <Package className="w-4 h-4 text-sky-500 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('gr')}
              className={`text-left px-3 py-2 rounded-xl border border-l-[3px] border-l-emerald-500 transition-all duration-200 ease-out hover:shadow-sm active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50/60 hover:bg-emerald-50/40 border-slate-200/80' : 'bg-[#0F1F1B]/60 hover:bg-emerald-950/20 border-white/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tp.kpiGoodsReceipts}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">
                  {formatNumber(goodsReceipts.length)}
                </div>
              </div>
              <Truck className="w-4 h-4 text-emerald-500 shrink-0 opacity-85" />
            </button>
          </div>
        )}
      </div>

      <div key={activeTab} className="gm-tab-enter">
      {/* SECTION 0: PREDICTIVE AUTO-REPLENISHMENT & MIN-MAX PLANNING */}
      {!isWarehouseRole && activeTab === 'auto_replenishment' && (
        <div
          className={`rounded-xl border transition-all duration-200 ease-out overflow-hidden ${
            isLight
              ? 'bg-white border-slate-200/80! shadow-2xs'
              : 'bg-[#0B1714] border-white/10'
          }`}
        >
          {/* Header */}
          <div className={`px-3.5 sm:px-4 py-3 border-b ${isLight ? 'border-slate-200/80 bg-gray-50/50' : 'border-white/10 bg-[#06100D]'}`}>
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  {tp.tabAutoReplenishment}
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">
                  · {selectedStore === 'CONSOLIDATED' ? dict.common.allBranches : selectedStore}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={loadReplenishmentPlan}
                  disabled={isLoadingPlan}
                  className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold border transition-all duration-200 ease-out active:scale-[0.98] cursor-pointer ${
                    isLight ? 'bg-white border-slate-200/80! text-gray-700 hover:bg-gray-100' : 'bg-[#0B1714]/90 border-white/10 text-slate-200 hover:bg-[#132822]'
                  }`}
                >
                  <RefreshCw
                    onAnimationIteration={handlePlanSpinIteration}
                    className={`w-3.5 h-3.5 ${isPlanSpinning ? 'gm-spin-smooth' : ''}`}
                  />
                  <span>Recalculate Stock</span>
                </button>

                <button
                  type="button"
                  onClick={handleSelectAllReorder}
                  className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors duration-200 ease-out cursor-pointer ${
                    isLight ? 'bg-white border-slate-200/80! text-gray-700 hover:bg-gray-100' : 'bg-[#0B1714]/90 border-white/10 text-slate-200 hover:bg-[#132822]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {selectedReplenishmentSkus.length > 0 ? `Selected (${selectedReplenishmentSkus.length})` : 'Select All Reorder'}
                  </span>
                </button>

                {canManagePrPo && (
                  <button
                    type="button"
                    onClick={handleGenerateAutoPOs}
                    disabled={isGeneratingDraftPOs || (replenishmentPlan?.skusNeedingRestockCount === 0 && selectedReplenishmentSkus.length === 0)}
                    className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold text-white transition-all duration-200 ease-out active:scale-[0.98] cursor-pointer shadow-sm ${
                      isGeneratingDraftPOs || (replenishmentPlan?.skusNeedingRestockCount === 0 && selectedReplenishmentSkus.length === 0)
                        ? 'bg-zinc-400 cursor-not-allowed opacity-60'
                        : 'bg-gradient-to-r from-emerald-700 to-[#0F4C3A] hover:brightness-110'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>{isGeneratingDraftPOs ? 'Generating Draft POs...' : '⚡ Generate Draft Purchase Orders'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* KPI Summary Cards */}
            {replenishmentPlan && (
              <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10 transition-opacity duration-200 ${isLoadingPlan ? 'opacity-75' : 'opacity-100'}`}>
                <div className={`px-3 py-2.5 rounded-xl border transition-all duration-200 ease-out hover:shadow-xs ${isLight ? 'bg-white border-slate-200/80!' : 'bg-[#0B1714] border-white/10'}`}>
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Evaluated Catalog SKUs</div>
                  <div className={`text-base sm:text-lg font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} mt-0.5`}>
                    {replenishmentPlan.totalSkusEvaluated} Items
                  </div>
                  <div className="text-[10px] text-slate-400">Inventory tiers active</div>
                </div>

                <div className={`px-3 py-2.5 rounded-xl border transition-all duration-200 ease-out hover:shadow-xs ${
                  replenishmentPlan.skusNeedingRestockCount > 0
                    ? 'bg-rose-500/10 border-rose-500/30'
                    : isLight ? 'bg-white border-slate-200/80!' : 'bg-[#0B1714] border-white/10'
                }`}>
                  <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center justify-between">
                    <span>Reorder Triggered</span>
                    <AlertTriangle className="w-3 h-3" />
                  </div>
                  <div className="text-base sm:text-lg font-bold text-rose-600 dark:text-rose-300 mt-0.5">
                    {replenishmentPlan.skusNeedingRestockCount} SKUs
                  </div>
                  <div className="text-[10px] text-rose-500">Stock ≤ Reorder Point</div>
                </div>

                <div className={`px-3 py-2.5 rounded-xl border transition-all duration-200 ease-out hover:shadow-xs ${
                  replenishmentPlan.criticalSkusCount > 0
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : isLight ? 'bg-white border-slate-200/80!' : 'bg-[#0B1714] border-white/10'
                }`}>
                  <div className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center justify-between">
                    <span>Critical Out of Stock</span>
                    <ShieldAlert className="w-3 h-3" />
                  </div>
                  <div className="text-base sm:text-lg font-bold text-amber-600 dark:text-amber-300 mt-0.5">
                    {replenishmentPlan.criticalSkusCount} SKUs
                  </div>
                  <div className="text-[10px] text-amber-500">Available stock = 0</div>
                </div>

                <div className={`px-3 py-2.5 rounded-xl border transition-all duration-200 ease-out hover:shadow-xs ${isLight ? 'bg-white border-slate-200/80!' : 'bg-[#0B1714] border-white/10'}`}>
                  <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Total Suggested Restock</div>
                  <div className={`text-base sm:text-lg font-bold text-[#0F4C3A] dark:text-emerald-400 font-mono mt-0.5`}>
                    {formatIDR(replenishmentPlan.totalSuggestedCostIDR)}
                  </div>
                  <div className="text-[10px] text-slate-400">{replenishmentPlan.bySupplier.length} Supplier batches</div>
                </div>
              </div>
            )}

            {/* Supplier Consolidation Previews */}
            {replenishmentPlan && replenishmentPlan.bySupplier.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-2">
                  Draft PO Vendor Grouping Preview ({replenishmentPlan.bySupplier.length} Vendors):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {replenishmentPlan.bySupplier.map((sup) => {
                    const srm = getSrmRecord(sup.supplierName);
                    return (
                      <div
                        key={sup.suggestedPoId || `${sup.supplierId}-${sup.supplierName}`}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all duration-200 ease-out ${
                          isLight ? 'bg-white/80 border-slate-200/80!' : 'bg-[#0B1714] border-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[170px]">
                            {sup.supplierName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {sup.suggestedPoId} • {sup.skuCount} SKUs ({sup.totalOrderQty} units)
                          </div>
                          {srm && (
                            <div
                              className={`text-[10px] font-semibold mt-0.5 truncate ${
                                srm.grade === 'A'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : srm.grade === 'B'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              SRM {srm.compositeScore}/100 ({srm.gradeLabel})
                            </div>
                          )}
                        </div>
                        <div className="text-right font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 text-xs shrink-0">
                          {formatIDR(sup.totalAmountIDR)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filter bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'ALL', label: 'All Items' },
                    { id: 'CRITICAL_OUT_OF_STOCK', label: 'Critical (0 Stock)' },
                    { id: 'BELOW_SAFETY_STOCK', label: 'Below Safety Stock' },
                    { id: 'HEALTHY_STOCK', label: 'Healthy Stock' },
                    { id: 'OVERSTOCKED', label: 'Overstocked' },
                  ] as const
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setUrgencyFilter(u.id)}
                    className={`py-1.5 px-3 text-xs font-semibold rounded-lg transition-colors duration-200 ease-out cursor-pointer ${
                      urgencyFilter === u.id
                        ? 'bg-[#0F4C3A] text-white shadow-xs'
                        : isLight
                        ? 'text-gray-600 hover:bg-gray-100'
                        : 'text-slate-400 hover:bg-[#132822]'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search SKU, product or vendor..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border focus:outline-none ${
                    isLight
                      ? 'bg-white border-slate-200/80 text-gray-900 focus:border-[#0F4C3A]'
                      : 'bg-[#06100D] border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className={`overflow-x-auto transition-opacity duration-200 ${isLoadingPlan && replenishmentPlan ? 'opacity-75' : 'opacity-100'}`}>
            <table className="gm-compact-table w-full min-w-[850px] text-left text-xs">
              <thead>
                <tr className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                  isLight ? 'border-slate-200/80 bg-gray-50/70 text-gray-500' : 'border-white/10 bg-[#06100D] text-slate-400'
                }`}>
                  <th className="py-2 px-3 text-center w-10">Select</th>
                  <th className="py-2 px-3">SKU &amp; Product Details</th>
                  <th className="py-2 px-3">Category / Zone</th>
                  <th className="py-2 px-3 text-center">Available / Safety</th>
                  <th className="py-2 px-3 text-center">Velocity &amp; Lead</th>
                  <th className="py-2 px-3 text-center">Reorder Point</th>
                  <th className="py-2 px-3 text-center">Suggested PO Qty</th>
                  <th className="py-2 px-3">Est. Restock Cost</th>
                  <th className="py-2 px-3 text-center">Urgency</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200/80' : 'divide-white/10'}`}>
                {filteredReplenishmentItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      {isLoadingPlan ? 'Calculating replenishment algorithm...' : 'No inventory items match the selected filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredReplenishmentItems.map((item) => {
                    const isSelected = selectedReplenishmentSkus.includes(item.sku);
                    return (
                      <tr
                        key={item.sku}
                        className={`transition-colors ${
                          isSelected
                            ? isLight ? 'bg-emerald-50/70' : 'bg-emerald-950/20'
                            : item.isReorderTriggered
                            ? isLight ? 'bg-rose-50/30 hover:bg-rose-50/60' : 'bg-rose-950/10 hover:bg-rose-950/20'
                            : isLight ? 'hover:bg-gray-50' : 'hover:bg-[#0B1714]/60'
                        }`}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectSku(item.sku)}
                            className="rounded border-gray-300 text-[#0F4C3A] focus:ring-[#0F4C3A] cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <div className={`font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                            {item.productName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {item.sku} • {item.supplierName}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="capitalize font-semibold text-slate-600 dark:text-slate-300">
                            {item.category.replace('_', ' ')}
                          </span>
                          <div className="text-[10px] text-slate-400">Zone {item.warehouseZoneId}</div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`font-mono font-bold ${
                            item.availableStock === 0 ? 'text-rose-600 font-black' : item.availableStock < item.safetyStockBuffer ? 'text-amber-600' : ''
                          }`}>
                            {item.availableStock}
                          </span>
                          <span className="text-slate-400 text-[11px]"> / {item.safetyStockBuffer} min</span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="font-mono text-xs font-semibold">
                            {item.dailySalesVelocity} <span className="text-[10px] text-slate-400">units/day</span>
                          </div>
                          <div className="text-[10px] text-slate-400">Lead: {item.supplierLeadTimeDays}d</div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-gray-100 dark:bg-[#0B1714]/90 text-slate-700 dark:text-slate-300">
                            {item.reorderPoint}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`font-mono font-black text-sm ${item.suggestedOrderQty > 0 ? 'text-[#0F4C3A] dark:text-emerald-400' : 'text-slate-400'}`}>
                            {item.suggestedOrderQty > 0 ? `+${item.suggestedOrderQty}` : '0'}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                          {canViewValuation ? (
                            <>
                              {formatIDR(item.estimatedOrderCostIDR)}
                              <div className="text-[10px] text-slate-400 font-normal">
                                @{formatIDR(item.unitCost)}/unit
                              </div>
                              {(() => {
                                const hist = getLocalLastPoPrice(item.sku, item.supplierName);
                                if (!hist) return null;
                                const diffPct =
                                  hist.price > 0 ? Math.round(((item.unitCost - hist.price) / hist.price) * 100) : 0;
                                return (
                                  <div
                                    className={`text-[10px] font-normal mt-0.5 ${
                                      diffPct > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                                    }`}
                                    title={`Last bought from ${hist.vendorName || item.supplierName} (${hist.docRef})`}
                                  >
                                    Last bought: {formatIDR(hist.price)} on {hist.date}
                                    {diffPct > 0 ? ` (+${diffPct}%)` : diffPct < 0 ? ` (${diffPct}%)` : ''}
                                  </div>
                                );
                              })()}
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {item.urgencyLevel === 'CRITICAL_OUT_OF_STOCK' && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                              <AlertTriangle className="w-3 h-3" /> Critical 0
                            </span>
                          )}
                          {item.urgencyLevel === 'BELOW_SAFETY_STOCK' && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <ShieldAlert className="w-3 h-3" /> Below Safety
                            </span>
                          )}
                          {item.urgencyLevel === 'HEALTHY_STOCK' && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                              <CheckCircle2 className="w-3 h-3" /> Healthy Stock
                            </span>
                          )}
                          {item.urgencyLevel === 'OVERSTOCKED' && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                              <Clock className="w-3 h-3" /> Overstocked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 1: PURCHASE REQUESTS (PR) — Strictly Non-Warehouse */}
      {!isWarehouseRole && activeTab === 'pr' && (
      <div className="space-y-4">
        {!isWarehouseRole && reorderSuggestions && (() => {
          const urgentItems = reorderSuggestions.items
            .filter((f) => f.urgencyStatus === 'STOCKOUT_IMMINENT' || f.urgencyStatus === 'REORDER_SOON')
            .slice(0, 6);
          if (urgentItems.length === 0) return null;
          return (
            <div
              className={`rounded-xl border p-3.5 space-y-2.5 transition-all duration-200 ease-out ${
                isLight ? 'bg-amber-50/50 border-amber-200/80' : 'bg-amber-950/15 border-amber-800/40'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <h4 className={`text-xs font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                      One-Click Reorder Recommendations ({urgentItems.length} SKUs at/below safety stock)
                    </h4>
                    <p className={`text-[11px] ${isLight ? 'text-gray-600' : 'text-slate-400'}`}>
                      Based on 30-day average daily sales velocity &amp; lead time — routes automatically to top-graded SRM vendor.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {canManagePrPo && (
                    <button
                      type="button"
                      disabled={isCreatingQuickPR !== null}
                      onClick={() =>
                        handleOneClickReorderPR(
                          urgentItems.map((u) => ({
                            sku: u.sku,
                            quantity: u.recommendedReorderQty,
                            supplierName: u.recommendedSupplierName,
                          })),
                          'ALL'
                        )
                      }
                      className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-[11px] font-bold transition-colors duration-200 ease-out disabled:opacity-50 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      {isCreatingQuickPR === 'ALL' ? 'Generating...' : `Generate All ${urgentItems.length} Draft PRs`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowReorderWidget((v) => !v)}
                    className={`py-1.5 px-3 rounded-xl text-[11px] font-semibold border transition-colors duration-200 ease-out cursor-pointer ${
                      isLight ? 'bg-white border-amber-200/80 text-gray-700' : 'bg-[#0B1714]/90 border-white/10 text-slate-200 hover:bg-[#132822]'
                    }`}
                  >
                    {showReorderWidget ? 'Collapse' : 'Show'}
                  </button>
                </div>
              </div>

              {showReorderWidget && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {urgentItems.map((item) => (
                    <div
                      key={item.sku}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all duration-200 ease-out ${
                        isLight ? 'bg-white border-amber-200/80' : 'bg-[#0B1714] border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              item.urgencyStatus === 'STOCKOUT_IMMINENT'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {item.urgencyStatus === 'STOCKOUT_IMMINENT' ? 'Critical' : 'Reorder Soon'}
                          </span>
                          <span className="font-mono text-[10px] text-gray-500 dark:text-slate-400">{item.sku}</span>
                        </div>
                        <div className={`text-xs font-bold truncate mt-0.5 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                          {item.productName}
                        </div>
                        <div className={`text-[10px] font-mono ${isLight ? 'text-gray-600' : 'text-slate-300'}`}>
                          ATP {item.availableStock} • Avg {item.adjustedDailySales}/day • Sugg: +{item.recommendedReorderQty}
                        </div>
                      </div>
                      {canManagePrPo && (
                        <button
                          type="button"
                          disabled={isCreatingQuickPR !== null}
                          onClick={() =>
                            handleOneClickReorderPR(
                              [
                                {
                                  sku: item.sku,
                                  quantity: item.recommendedReorderQty,
                                  supplierName: item.recommendedSupplierName,
                                },
                              ],
                              item.sku
                            )
                          }
                          className="py-1.5 px-3 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors duration-200 ease-out disabled:opacity-50 cursor-pointer"
                        >
                          {isCreatingQuickPR === item.sku ? 'Creating...' : 'Create Draft PR'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      <div
        className={`rounded-xl border transition-all duration-200 ease-out overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200/80! shadow-2xs'
            : 'bg-[#0B1714] border-white/10'
        }`}
      >
        <div className={`p-3.5 sm:p-4 border-b ${isLight ? 'border-slate-200/80 bg-gray-50/50' : 'border-white/10 bg-[#06100D]'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
                <Clock className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                Purchase Requests (PR) Restock Triggers
              </h3>
              <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>
                Automated threshold monitoring &amp; manual store manager replenishment requests
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                {(['ALL', 'pending', 'approved'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => setPrFilter(status)}
                    className={`py-1.5 px-3 text-xs font-semibold rounded-lg transition-colors duration-200 ease-out capitalize cursor-pointer ${
                      prFilter === status
                        ? 'bg-[#0F4C3A] text-white shadow-xs'
                        : isLight
                        ? 'text-gray-600 hover:bg-gray-100'
                        : 'text-slate-400 hover:bg-[#0B1714]/90'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                isLight ? 'border-gray-200 bg-gray-50/70 text-gray-500' : 'border-[#1A312A]/80 bg-[#06100D] text-slate-400'
              }`}>
                <th className="py-2 px-3">PR Number</th>
                <th className="py-2 px-3">Outlet Hub</th>
                <th className="py-2 px-3">Requested Item</th>
                <th className="py-2 px-3 text-center">Quantity</th>
                <th className="py-2 px-3">Est. Cost</th>
                <th className="py-2 px-3">Trigger / Priority</th>
                <th className="py-2 px-3 text-right">Status / Action</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-[#1A312A]/80'}`}>
              {filteredPRs.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-8 text-center text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                    No purchase requests matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredPRs.map((pr) => {
                  const linkedPoIds = Array.from(
                    new Set([...(pr.linkedPoIds || []), ...(pr.poId ? [pr.poId] : [])].filter(Boolean))
                  );
                  const isRowHighlighted = highlightedDocId === pr.id;
                  return (
                  <tr
                    key={pr.id}
                    data-doc-id={pr.id}
                    className={`gm-table-row transition-colors ${
                      isRowHighlighted ? 'gm-selected-row' : ''
                    }`}
                  >
                    <td className="py-2 px-3 font-mono font-bold gm-theme-link">
                      <div>{pr.id}</div>
                      {linkedPoIds.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {linkedPoIds.map((poId) => (
                            <button
                              key={poId}
                              type="button"
                              onClick={() => jumpToSubDoc('po', poId)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                isLight
                                  ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                  : 'bg-sky-950/40 border-sky-800/60 text-sky-300 hover:bg-sky-900/60'
                              }`}
                              title={`Jump to ${poId}`}
                            >
                              {poId}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={`py-2 px-3 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                      {pr.storeName || 'Senopati Flagship'}
                    </td>
                    <td className="py-2 px-3">
                      <div className={`font-semibold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                        {pr.productName}
                      </div>
                      <div className={`font-mono text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                        {pr.sku}
                      </div>
                    </td>
                    <td className={`py-2 px-3 text-center font-mono font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                      {pr.suggestedQuantity}
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-[#0F4C3A] dark:text-emerald-400">
                      <div>{formatIDR(pr.totalEstimatedCost)}</div>
                      {(() => {
                        const hist = getLocalLastPoPrice(pr.sku);
                        if (!hist || pr.suggestedQuantity <= 0) return null;
                        const estUnit = Math.round(pr.totalEstimatedCost / pr.suggestedQuantity);
                        const diffPct = hist.price > 0 ? Math.round(((estUnit - hist.price) / hist.price) * 100) : 0;
                        return (
                          <div className={`text-[10px] font-normal mt-0.5 ${diffPct > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-500 dark:text-slate-400'}`}>
                            Last: {formatIDR(hist.price)} ({hist.date}) {diffPct > 0 ? `▲+${diffPct}%` : diffPct < 0 ? `▼${diffPct}%` : ''}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          pr.priority === 'high'
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                            : pr.priority === 'medium'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                            : isLight
                            ? 'bg-gray-100 text-gray-700'
                            : 'bg-[#0B1714]/90 text-slate-300 border border-[#1A312A]/80'
                        }`}>
                          {pr.priority}
                        </span>
                        <span className={`text-[11px] capitalize ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                          {pr.reason.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {pr.status === 'pending' ? (
                          canApprovePrPo ? (
                            <button
                              onClick={() => handleApprovePR(pr.id)}
                              className="px-3 py-1 bg-[#0F4C3A] hover:bg-[#0b382b] text-white font-semibold text-xs rounded-lg transition-all shadow-xs"
                            >
                              Approve → PO
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              Pending Approval
                            </span>
                          )
                        ) : linkedPoIds.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => jumpToSubDoc('po', linkedPoIds[0])}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {formatPoRef(linkedPoIds[0])}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDispatchDoc({
                              channel: 'email',
                              docType: 'PR',
                              docId: pr.id,
                              docNumber: pr.id,
                              docSummary: `Item: ${pr.sku} — ${pr.productName}\nQty: ${pr.suggestedQuantity} units | Est. Total: ${formatIDR(pr.totalEstimatedCost)}`,
                              recipientName: pr.requestedBy || 'Procurement Manager',
                              recipientEmail: 'procurement@grocemart.co.id',
                            })
                          }
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isLight ? 'border-gray-200 text-indigo-700 hover:bg-indigo-50' : 'border-[#1A312A]/80 text-indigo-300 hover:bg-[#132822]'
                          }`}
                          title="Email Purchase Request"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDispatchDoc({
                              channel: 'whatsapp',
                              docType: 'PR',
                              docId: pr.id,
                              docNumber: pr.id,
                              docSummary: `Item: ${pr.sku} — ${pr.productName}\nQty: ${pr.suggestedQuantity} units | Est. Total: ${formatIDR(pr.totalEstimatedCost)}`,
                              recipientName: pr.requestedBy || 'Procurement Manager',
                              recipientPhone: '081190001122',
                            })
                          }
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isLight ? 'border-gray-200 text-emerald-700 hover:bg-emerald-50' : 'border-[#1A312A]/80 text-emerald-400 hover:bg-[#132822]'
                          }`}
                          title="Send Purchase Request via WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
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

      {/* SECTION 2: PURCHASE ORDERS WITH PARTIAL SHIPMENT SUPPORT */}
      {!isWarehouseRole && activeTab === 'po' && (
      <div
        className={`rounded-xl border transition-all duration-200 ease-out overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200/80! shadow-2xs'
            : 'bg-[#0B1714] border-white/10'
        }`}
      >
        <div className={`px-3.5 sm:px-4 py-3 border-b ${isLight ? 'border-slate-200/80 bg-gray-50/50' : 'border-white/10 bg-[#06100D]'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <h3 className={`text-sm font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'} flex items-center gap-2`}>
              <FileCheck2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
              {tp.tabPo}
            </h3>

            <div className="flex items-center gap-1 flex-wrap">
              {(['ALL', 'Pending', 'Partially Received', 'Completed'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setPoFilter(status)}
                  className={`py-1.5 px-3 text-xs font-semibold rounded-lg transition-colors duration-200 ease-out cursor-pointer ${
                    poFilter === status
                      ? 'bg-[#0F4C3A] text-white shadow-xs'
                      : isLight
                      ? 'text-gray-600 hover:bg-gray-100'
                      : 'text-slate-400 hover:bg-[#0B1714]/90'
                  }`}
                >
                  {status === 'ALL' ? tp.filterAll : status}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                isLight ? 'border-gray-200 bg-gray-50/70 text-gray-500' : 'border-[#1A312A]/80 bg-[#06100D] text-slate-400'
              }`}>
                <th className="py-2 px-3">PO Number</th>
                <th className="py-2 px-3">Vendor &amp; Destination</th>
                <th className="py-2 px-3">Ordered Items</th>
                <th className="py-2 px-3">Fulfillment Progress</th>
                <th className="py-2 px-3">Total Value</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-[#1A312A]/80'}`}>
              {filteredPOs.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-8 text-center text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                    No purchase orders matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredPOs.map((po) => {
                  const totalOrdered = po.items.reduce((s, i) => s + i.orderedQuantity, 0);
                  const totalReceived = po.items.reduce((s, i) => s + (i.receivedQuantity || 0), 0);
                  const totalBackorder = po.items.reduce((s, i) => s + (i.remainingBackorder || 0), 0);
                  const percent = totalOrdered > 0 ? Math.round((totalReceived / totalOrdered) * 100) : 0;
                  const poPrId = po.sourcePrId || po.prId;
                  const poGrs = goodsReceipts.filter((g) => g.poId === po.id);
                  const linkedGrIds = Array.from(
                    new Set([...(po.linkedGrIds || []), ...(po.goodsReceiptIds || []), ...poGrs.map((g) => g.id)].filter(Boolean))
                  );
                  const activeBillsForPo = vendorBills.filter((b) => b.status !== 'VOID' && b.poId === po.id);
                  const poTotalReceivedQty = poGrs.reduce(
                    (s, g) => s + g.items.reduce((isum, it) => isum + it.quantityReceived, 0),
                    0
                  );
                  const poTotalBilledQty = activeBillsForPo.reduce(
                    (s, b) => s + b.items.reduce((isum, it) => isum + (it.billedQuantity || 0), 0),
                    0
                  );
                  const poHasUnbilledGrQty = poGrs.length > 0 && poTotalReceivedQty > poTotalBilledQty;
                  const poApprovedOrReceived = !['Draft', 'PENDING_APPROVAL', 'pending_approval', 'REJECTED', 'Cancelled'].includes(
                    po.status
                  );
                  const isRowHighlighted = highlightedDocId === po.id;

                  return (
                    <tr
                      key={po.id}
                      data-doc-id={po.id}
                      className={`transition-colors ${
                        isRowHighlighted
                          ? isLight
                            ? 'bg-emerald-50/90 ring-1 ring-inset ring-emerald-500/60'
                            : 'bg-emerald-950/35 ring-1 ring-inset ring-emerald-500/60'
                          : isLight
                          ? 'hover:bg-gray-50/80'
                          : 'hover:bg-[#0B1714]/60'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                          {po.id}
                        </span>
                        <div className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                          Expected: {po.expectedDeliveryDate}
                        </div>
                        {(poPrId || linkedGrIds.length > 0 || (canViewVendorBill && activeBillsForPo.length > 0)) && (
                          <div className="flex flex-wrap gap-1 mt-1.5 font-mono">
                            {poPrId && (
                              <button
                                type="button"
                                onClick={() => jumpToSubDoc('pr', poPrId)}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                  isLight
                                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                                    : 'bg-[#0B1714]/90 border-slate-700/80 text-slate-300 hover:bg-[#132822]'
                                }`}
                                title={`Jump to PR ${poPrId}`}
                              >
                                {poPrId}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            )}
                            {linkedGrIds.map((grId) => (
                              <button
                                key={grId}
                                type="button"
                                onClick={() => jumpToSubDoc('gr', grId)}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                  isLight
                                    ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A] hover:bg-emerald-100'
                                    : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300 hover:bg-emerald-900/60'
                                }`}
                                title={`Jump to GR ${grId}`}
                              >
                                {grId}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            ))}
                            {canViewVendorBill &&
                              activeBillsForPo.map((bill) => (
                                <button
                                  key={bill.id}
                                  type="button"
                                  onClick={() => openVendorBillView(bill.id, po.id)}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                    isLight
                                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                      : 'bg-indigo-950/40 border-indigo-800/60 text-indigo-300 hover:bg-indigo-900/60'
                                  }`}
                                  title={`Open Vendor Bill ${bill.id}`}
                                >
                                  {bill.id}
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              ))}
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-3">
                        <div className={`font-semibold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                          {po.supplierName}
                        </div>
                        <div className={`text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                          {po.storeName}
                        </div>
                      </td>

                      <td className="py-2 px-3 max-w-xs">
                        {po.items.map((item, idx) => (
                          <div key={idx} className="text-[11px]">
                            <span className={`font-medium ${isLight ? 'text-gray-800' : 'text-slate-200'}`}>
                              {item.productName}
                            </span>
                            <span className={`ml-1 font-mono ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                              ({item.receivedQuantity}/{item.orderedQuantity} rcvd)
                            </span>
                          </div>
                        ))}
                      </td>

                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-24 h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200/80' : 'bg-slate-800'}`}>
                            <div
                              className={`h-full rounded-full transition-all ${
                                po.status === 'Completed'
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[var(--theme-primary)]'
                              }`}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <span className={`font-mono text-xs font-semibold ${isLight ? 'text-[#0F172A]' : 'text-slate-200'}`}>
                            {percent}%
                          </span>
                        </div>
                        {totalBackorder > 0 && (
                          <div className="text-[10px] text-[#D97706] dark:text-amber-400 font-mono mt-0.5">
                            {totalBackorder} units backorder
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-3 font-mono font-semibold text-[#0F172A] dark:text-slate-100">
                        {formatIDR(po.totalCost)}
                      </td>

                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            po.status === 'Completed' || po.status === 'APPROVED'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : po.status === 'Partially Received'
                              ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30'
                              : po.status === 'REJECTED' || po.status === 'Cancelled'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                              : po.status === 'PENDING_APPROVAL' || po.status === 'pending_approval'
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              : isLight
                              ? 'bg-gray-100 text-gray-700 border-gray-300'
                              : 'bg-[#0B1714]/90 text-slate-300 border-[#1A312A]/80'
                          }`}
                        >
                          {po.status}
                        </span>
                      </td>

                      <td className="py-2 px-3 text-right">
                        {po.status !== 'Completed' && po.status !== 'Cancelled' && po.status !== 'REJECTED' ? (
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {canApprovePrPo && (po.status === 'PENDING_APPROVAL' || po.status === 'pending_approval' || po.status === 'Draft') && (
                              <button
                                type="button"
                                disabled={approvingPoId === po.id}
                                onClick={() => handleApprovePO(po.id)}
                                className="px-3 py-1 bg-[#0F4C3A] hover:bg-[#0b382b] text-white font-semibold text-xs rounded-lg transition-all shadow-xs disabled:opacity-60 cursor-pointer"
                              >
                                {approvingPoId === po.id ? 'Approving...' : 'Approve PO'}
                              </button>
                            )}
                            {canReceiveGR && po.status !== 'PENDING_APPROVAL' && po.status !== 'pending_approval' && (
                              <button
                                onClick={() => openReceivingModal(po)}
                                className="px-3 py-1 bg-[#0F4C3A] hover:bg-[#0b382b] text-white font-semibold text-xs rounded-lg transition-all shadow-xs"
                              >
                                Receive GR
                              </button>
                            )}
                            {canCreateVendorBill && poApprovedOrReceived && poHasUnbilledGrQty && (
                              <button
                                type="button"
                                onClick={() => openVendorBillCreate(po.id, poGrs[0]?.id, poGrs.map((g) => g.id))}
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 transition-colors cursor-pointer"
                                title="Create Vendor Bill for unbilled received goods"
                              >
                                Create Vendor Bill
                              </button>
                            )}
                            {canViewVendorBill && activeBillsForPo.length > 0 && (
                              <button
                                type="button"
                                onClick={() => openVendorBillView(activeBillsForPo[0].id, po.id)}
                                className={`px-2 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-emerald-50 text-[#0F4C3A] border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60'
                                }`}
                                title={`View Vendor Bill #${activeBillsForPo[0].id}`}
                              >
                                View Bill (#{activeBillsForPo[0].id})
                              </button>
                            )}
                            {canManagePrPo && totalBackorder > 0 && (
                              <button
                                onClick={() => {
                                  setForceClosingPO(po);
                                  setForceCloseNotes('');
                                }}
                                className={`px-2 py-1 text-xs font-semibold rounded-lg border transition-all ${
                                  isLight
                                    ? 'bg-white hover:bg-gray-100 text-gray-700 border-gray-300 shadow-2xs'
                                    : 'bg-[#0B1714]/90 hover:bg-[#132822] text-slate-300 border-[#1A312A]/80'
                                }`}
                                title="Close unfulfilled backorder balance with written adjustment notes"
                              >
                                Close PO
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchDoc({
                                  channel: 'email',
                                  docType: 'PO',
                                  docId: po.id,
                                  docNumber: po.poNumber || po.id,
                                  docSummary: `Supplier: ${po.supplierName}\nDestination: ${po.storeName}\nTotal Cost: ${formatIDR(po.totalCost)} (${po.items.length} items)`,
                                  recipientName: po.supplierName,
                                  recipientEmail: po.supplierContact?.includes('@') ? po.supplierContact : 'orders@vendor-partner.co.id',
                                  recipientPhone: po.supplierContact && !po.supplierContact.includes('@') ? po.supplierContact : '081288001122',
                                })
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLight ? 'border-gray-200 text-indigo-700 hover:bg-indigo-50' : 'border-[#1A312A]/80 text-indigo-300 hover:bg-[#132822]'
                              }`}
                              title="Email Purchase Order to Supplier"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchDoc({
                                  channel: 'whatsapp',
                                  docType: 'PO',
                                  docId: po.id,
                                  docNumber: po.poNumber || po.id,
                                  docSummary: `Supplier: ${po.supplierName}\nDestination: ${po.storeName}\nTotal Cost: ${formatIDR(po.totalCost)} (${po.items.length} items)`,
                                  recipientName: po.supplierName,
                                  recipientEmail: po.supplierContact?.includes('@') ? po.supplierContact : 'orders@vendor-partner.co.id',
                                  recipientPhone: po.supplierContact && !po.supplierContact.includes('@') ? po.supplierContact : '081288001122',
                                })
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLight ? 'border-gray-200 text-emerald-700 hover:bg-emerald-50' : 'border-[#1A312A]/80 text-emerald-400 hover:bg-[#132822]'
                              }`}
                              title="Send Purchase Order via WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            {!canReceiveGR && !canCreateVendorBill && !canManagePrPo && (
                              <span className="text-[11px] text-gray-400 font-mono">View Only</span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <div>
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block">
                                Completed
                              </span>
                              {po.closureNotes && (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 block max-w-xs truncate" title={po.closureNotes}>
                                  Note: {po.closureNotes}
                                </span>
                              )}
                            </div>
                            {canCreateVendorBill && poApprovedOrReceived && poHasUnbilledGrQty && (
                              <button
                                type="button"
                                onClick={() => openVendorBillCreate(po.id, poGrs[0]?.id, poGrs.map((g) => g.id))}
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 transition-colors cursor-pointer"
                                title="Create Vendor Bill for unbilled received goods"
                              >
                                Create Vendor Bill
                              </button>
                            )}
                            {canViewVendorBill && activeBillsForPo.length > 0 && (
                              <button
                                type="button"
                                onClick={() => openVendorBillView(activeBillsForPo[0].id, po.id)}
                                className={`px-2 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-emerald-50 text-[#0F4C3A] border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60'
                                }`}
                                title={`View Vendor Bill #${activeBillsForPo[0].id}`}
                              >
                                View Bill (#{activeBillsForPo[0].id})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchDoc({
                                  channel: 'email',
                                  docType: 'PO',
                                  docId: po.id,
                                  docNumber: po.poNumber || po.id,
                                  docSummary: `Supplier: ${po.supplierName}\nDestination: ${po.storeName}\nTotal Cost: ${formatIDR(po.totalCost)} (Completed)`,
                                  recipientName: po.supplierName,
                                  recipientEmail: po.supplierContact?.includes('@') ? po.supplierContact : 'orders@vendor-partner.co.id',
                                  recipientPhone: po.supplierContact && !po.supplierContact.includes('@') ? po.supplierContact : '081288001122',
                                })
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLight ? 'border-gray-200 text-indigo-700 hover:bg-indigo-50' : 'border-[#1A312A]/80 text-indigo-300 hover:bg-[#132822]'
                              }`}
                              title="Email Purchase Order"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchDoc({
                                  channel: 'whatsapp',
                                  docType: 'PO',
                                  docId: po.id,
                                  docNumber: po.poNumber || po.id,
                                  docSummary: `Supplier: ${po.supplierName}\nDestination: ${po.storeName}\nTotal Cost: ${formatIDR(po.totalCost)} (Completed)`,
                                  recipientName: po.supplierName,
                                  recipientEmail: po.supplierContact?.includes('@') ? po.supplierContact : 'orders@vendor-partner.co.id',
                                  recipientPhone: po.supplierContact && !po.supplierContact.includes('@') ? po.supplierContact : '081288001122',
                                })
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLight ? 'border-gray-200 text-emerald-700 hover:bg-emerald-50' : 'border-[#1A312A]/80 text-emerald-400 hover:bg-[#132822]'
                              }`}
                              title="Send Purchase Order via WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* SECTION 3: GOODS RECEIPTS (GR) LOG — STICKY OMNI-SEARCH + ZERO HORIZONTAL SCROLL */}
      {activeTab === 'gr' && (
        <div className="space-y-2.5">
          {/* Sticky Unified Control Panel */}
          <div
            className={`sticky top-[54px] z-20 px-3 py-2 rounded-xl border transition-colors duration-200 ease-out flex flex-wrap items-center justify-between gap-2 ${
              isLight
                ? 'bg-white/95 border-slate-200/80 backdrop-blur-md shadow-2xs'
                : 'bg-[#0B1714]/95 border-white/10 backdrop-blur-md'
            }`}
          >
            <div className="flex items-center gap-1.5 flex-1 min-w-[240px] flex-wrap">
              <div
                className={`flex items-center gap-1.5 flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 focus-within:bg-white focus-within:border-[#0F4C3A]'
                    : 'bg-[#06100D] border-[#1A312A]/80 focus-within:border-emerald-500'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {grShipmentFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-emerald-500/20 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
                    {grShipmentFilter === 'partial'
                      ? tp.filterPartialOnly
                      : grShipmentFilter === 'full'
                      ? tp.filterFullOnly
                      : tp.filterColdVerified}
                    <button
                      type="button"
                      onClick={() => setGrShipmentFilter('ALL')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && paginatedGRs.length > 0) {
                      e.preventDefault();
                      setInspectedGr(paginatedGRs[0]);
                    }
                  }}
                  placeholder={isWarehouseRole ? tp.whSearchPlaceholder : tp.searchPlaceholder}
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

              <div className="relative" ref={grFilterRef}>
                <button
                  type="button"
                  onClick={() => setIsGrFilterOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    grShipmentFilter !== 'ALL'
                      ? 'bg-[#0F4C3A]/10 border-[#0F4C3A]/30 text-[#0F4C3A] dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300 hover:bg-[#0B1714]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>{dict.common.filter}</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {isGrFilterOpen && (
                  <div
                    className={`absolute left-0 mt-1.5 w-56 rounded-xl border p-2 shadow-xl z-40 space-y-1 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]'
                    }`}
                  >
                    {(
                      [
                        ['ALL', tp.filterAll],
                        ['partial', tp.filterPartialOnly],
                        ['full', tp.filterFullOnly],
                        ['cold', tp.filterColdVerified],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setGrShipmentFilter(val);
                          setIsGrFilterOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          grShipmentFilter === val
                            ? 'bg-[#0F4C3A] text-white'
                            : isLight
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-200 hover:bg-[#132822]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center rounded-lg border p-0.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setGrDensity('compact')}
                  title={tp.densityCompact}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    grDensity === 'compact' ? 'bg-[#0F4C3A] text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setGrDensity('comfortable')}
                  title={tp.densityComfortable}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    grDensity === 'comfortable' ? 'bg-[#0F4C3A] text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                <span>
                  {filteredGRs.length === 0
                    ? '0'
                    : `${(safeGrPage - 1) * GR_PAGE_SIZE + 1}–${Math.min(safeGrPage * GR_PAGE_SIZE, filteredGRs.length)}`}{' '}
                  / {filteredGRs.length}
                </span>
                <button
                  type="button"
                  disabled={safeGrPage <= 1}
                  onClick={() => setGrPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-[#1A312A] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safeGrPage >= grTotalPages}
                  onClick={() => setGrPage((p) => Math.min(grTotalPages, p + 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-[#1A312A] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Zero-Horizontal-Scroll Goods Receipts Table */}
          <div
            className={`rounded-xl border transition-all duration-200 ease-out overflow-hidden ${
              isLight ? 'bg-white border-slate-200/80! shadow-2xs' : 'bg-[#0B1714] border-white/10'
            }`}
          >
            <table className="w-full table-fixed text-left text-xs border-collapse" data-testid="proc-gr-table">
              <thead>
                <tr
                  className={`border-b text-[11px] uppercase font-semibold tracking-wider ${
                    isLight ? 'border-slate-200/80 bg-slate-50 text-slate-500' : 'border-white/10 bg-[#06100D] text-slate-400'
                  }`}
                >
                  <th className="py-2.5 px-3 w-[13%]">{tp.colGrNumber}</th>
                  <th className="py-2.5 px-2.5 w-[13%]">{tp.colSuratJalan}</th>
                  <th className="py-2.5 px-2.5 w-[11%]">{tp.colPoRef}</th>
                  <th className={`py-2.5 px-2.5 ${isWarehouseRole ? 'w-[19%]' : 'w-[16%]'}`}>{tp.colVendorBranch}</th>
                  <th className="py-2.5 px-2.5 w-[10%]">{tp.colShipmentType}</th>
                  <th className="py-2.5 px-2.5 w-[13%]">{tp.colOfficerTemp}</th>
                  {isWarehouseRole ? (
                    <>
                      <th className="py-2.5 px-2.5 w-[10%]">{tp.colStatus}</th>
                      <th className="py-2.5 px-3 text-right w-[11%]">{tp.colActions}</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-2.5 w-[11%]">{tp.colGlVoucher}</th>
                      <th className="py-2.5 px-3 text-right w-[13%]">{tp.colApActions}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {paginatedGRs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      {tp.emptyGr}
                    </td>
                  </tr>
                ) : (
                  paginatedGRs.map((gr) => {
                    const activeBillsForGr = !isWarehouseRole
                      ? vendorBills.filter(
                          (b) =>
                            b.status !== 'VOID' &&
                            b.poId === gr.poId &&
                            (b.goodsReceiptId === gr.id || (b.linkedGrIds || []).includes(gr.id))
                        )
                      : [];
                    const grTotalReceived = gr.items.reduce((s, it) => s + it.quantityReceived, 0);
                    const activeBillsForPo = !isWarehouseRole
                      ? vendorBills.filter((b) => b.status !== 'VOID' && b.poId === gr.poId)
                      : [];
                    const poGrs = goodsReceipts.filter((g) => g.poId === gr.poId);
                    const poReceivedQty = poGrs.reduce(
                      (s, g) => s + g.items.reduce((isum, it) => isum + it.quantityReceived, 0),
                      0
                    );
                    const poBilledQty = activeBillsForPo.reduce(
                      (s, b) => s + b.items.reduce((isum, it) => isum + (it.billedQuantity || 0), 0),
                      0
                    );
                    const grHasUnbilledQty =
                      !isWarehouseRole && activeBillsForGr.length === 0 && grTotalReceived > 0 && poReceivedQty > poBilledQty;
                    const isRowHighlighted = highlightedDocId === gr.id;
                    const rowPad = grDensity === 'compact' ? 'py-2' : 'py-3';
                    const edgeColor = gr.isPartial ? 'border-l-amber-500' : 'border-l-emerald-500';

                    return (
                      <tr
                        key={gr.id}
                        data-doc-id={gr.id}
                        onClick={() => setInspectedGr(gr)}
                        className={`border-l-[3px] ${edgeColor} cursor-pointer transition-colors ${
                          isRowHighlighted
                            ? isLight
                              ? 'bg-emerald-50/90 ring-1 ring-inset ring-emerald-500/60'
                              : 'bg-emerald-950/35 ring-1 ring-inset ring-emerald-500/60'
                            : isLight
                            ? 'hover:bg-slate-50/90'
                            : 'hover:bg-[#0B1714]/60'
                        }`}
                      >
                        {/* GR Number */}
                        <td className={`${rowPad} px-3 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 align-middle overflow-hidden`}>
                          <div className="truncate">{gr.id}</div>
                          {!isWarehouseRole && canViewVendorBill && activeBillsForGr.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5" onClick={(e) => e.stopPropagation()}>
                              {activeBillsForGr.map((bill) => (
                                <button
                                  key={bill.id}
                                  type="button"
                                  onClick={() => openVendorBillView(bill.id, gr.poId)}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border text-[10px] font-semibold cursor-pointer ${
                                    isLight
                                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                      : 'bg-indigo-950/40 border-indigo-800/60 text-indigo-300 hover:bg-indigo-900/60'
                                  }`}
                                >
                                  <span className="truncate max-w-[112px]">{bill.id}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                </button>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Surat Jalan */}
                        <td className={`${rowPad} px-2.5 font-mono text-slate-800 dark:text-slate-200 align-middle truncate`}>
                          {gr.deliveryNoteNumber}
                        </td>

                        {/* PO Ref */}
                        <td
                          className={`${rowPad} px-2.5 font-mono align-middle overflow-hidden`}
                          onClick={(e) => {
                            if (!isWarehouseRole) e.stopPropagation();
                          }}
                        >
                          {!isWarehouseRole && purchaseOrders.some((p) => p.id === gr.poId) ? (
                            <button
                              type="button"
                              onClick={() => jumpToSubDoc('po', gr.poId)}
                              className={`inline-flex items-center gap-0.5 max-w-full truncate px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                                isLight
                                  ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                  : 'bg-sky-950/40 border-sky-800/60 text-sky-300 hover:bg-sky-900/60'
                              }`}
                            >
                              <span className="truncate">{gr.poId}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate block">
                              {gr.poId}
                            </span>
                          )}
                        </td>

                        {/* Vendor & Store */}
                        <td className={`${rowPad} px-2.5 align-middle overflow-hidden`}>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate" title={gr.vendorName}>
                            {gr.vendorName}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {gr.storeName}
                          </div>
                        </td>

                        {/* Shipment Type */}
                        <td className={`${rowPad} px-2.5 align-middle`}>
                          <span
                            className={`inline-flex whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              gr.isPartial
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {gr.isPartial ? tp.shipmentPartial : tp.shipmentFull}
                          </span>
                        </td>

                        {/* Officer & Temp */}
                        <td className={`${rowPad} px-2.5 align-middle overflow-hidden`}>
                          <div className="text-slate-800 dark:text-slate-200 truncate">{gr.receivedBy}</div>
                          <div className="text-[10px] text-sky-600 dark:text-sky-400 flex items-center gap-1 truncate">
                            <Thermometer className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {gr.items[0]?.tempCheckCelsius
                                ? `${gr.items[0].tempCheckCelsius}°C ${tp.tempVerifiedSuffix}`
                                : tp.tempOk}
                            </span>
                          </div>
                        </td>

                        {/* Role-Split Tail Columns */}
                        {isWarehouseRole ? (
                          <>
                            <td className={`${rowPad} px-2.5 align-middle`}>
                              <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                                <CheckCircle2 className="w-3 h-3" />
                                {tp.statusVerified}
                              </span>
                            </td>
                            <td
                              className={`${rowPad} px-3 align-middle text-right`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setInspectedGr(gr)}
                                  title={tp.actionVerifyPhysical}
                                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                    isLight
                                      ? 'border-emerald-200 text-[#0F4C3A] hover:bg-emerald-50'
                                      : 'border-emerald-800/60 text-emerald-300 hover:bg-emerald-950/40'
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePrintGrSlip(gr)}
                                  title={tp.actionPrintGr}
                                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                    isLight
                                      ? 'border-slate-200 text-slate-700 hover:bg-slate-100'
                                      : 'border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                                  }`}
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className={`${rowPad} px-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 align-middle truncate`}>
                              {gr.glEntryId || 'GLE-Posted'}
                            </td>
                            <td
                              className={`${rowPad} px-3 align-middle text-right`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1 flex-wrap">
                                {canCreateVendorBill && grHasUnbilledQty ? (
                                  <button
                                    type="button"
                                    onClick={() => openVendorBillCreate(gr.poId, gr.id, [gr.id])}
                                    className="px-2 py-1 text-[10px] font-semibold rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
                                  >
                                    {tp.actionCreateBill}
                                  </button>
                                ) : canViewVendorBill && activeBillsForGr.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => openVendorBillView(activeBillsForGr[0].id, gr.poId)}
                                    className={`px-2 py-1 text-[10px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                                      isLight
                                        ? 'bg-emerald-50 text-[#0F4C3A] border-emerald-200 hover:bg-emerald-100'
                                        : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60'
                                    }`}
                                  >
                                    {tp.actionViewBill}
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                    {tp.statusVerified}
                                  </span>
                                )}

                                {canIssuePurchaseReturn && gr.items.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openPurchaseReturnModal(gr)}
                                    title={tp.actionReturnDebit}
                                    className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                      isLight
                                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                        : 'bg-rose-950/40 text-rose-300 border-rose-800/60 hover:bg-rose-900/60'
                                    }`}
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setDispatchDoc({
                                      channel: 'email',
                                      docType: 'GR',
                                      docId: gr.id,
                                      docNumber: gr.id,
                                      docSummary: `PO Ref: ${gr.poId} | Vendor: ${gr.vendorName}\nDelivery Note: ${gr.deliveryNoteNumber} | Received By: ${gr.receivedBy}`,
                                      recipientName: gr.vendorName,
                                      recipientEmail: 'receiving-ack@vendor-partner.co.id',
                                    })
                                  }
                                  className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                    isLight ? 'border-slate-200 text-indigo-700 hover:bg-indigo-50' : 'border-[#1A312A] text-indigo-300 hover:bg-[#132822]'
                                  }`}
                                  title="Email GR"
                                >
                                  <Mail className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`gr-print-btn-${gr.id}`}
                                  onClick={() => handlePrintGrSlip(gr)}
                                  className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                    isLight ? 'border-slate-200 text-slate-700 hover:bg-slate-100' : 'border-[#1A312A] text-slate-300 hover:bg-[#132822]'
                                  }`}
                                  title={tp.actionPrintGr}
                                >
                                  <Printer className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDispatchDoc({
                                      channel: 'whatsapp',
                                      docType: 'GR',
                                      docId: gr.id,
                                      docNumber: gr.id,
                                      docSummary: `PO Ref: ${gr.poId} | Vendor: ${gr.vendorName}\nDelivery Note: ${gr.deliveryNoteNumber} | Received By: ${gr.receivedBy}`,
                                      recipientName: gr.vendorName,
                                      recipientPhone: '081288001122',
                                    })
                                  }
                                  className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                    isLight ? 'border-slate-200 text-emerald-700 hover:bg-emerald-50' : 'border-[#1A312A] text-emerald-400 hover:bg-[#132822]'
                                  }`}
                                  title="WhatsApp GR"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          </>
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

      {/* SECTION 4: VENDOR BILLS (3-Way Match AP) — Strictly Non-Warehouse */}
      {activeTab === 'vendor_bills' && !isWarehouseRole && (
        <VendorBillModule
          theme={theme}
          selectedStore={selectedStore}
          vendorBills={vendorBills}
          purchaseOrders={purchaseOrders}
          goodsReceipts={goodsReceipts}
          onRefreshData={onRefreshData}
          onShowToast={onShowToast}
          initialPreselectedPoId={preselectedPoId}
          initialPreselectedGrId={preselectedGrId}
          activeStaffSession={activeStaffSession}
          bridgeTarget={vendorBillBridgeTarget}
          onClearBridgeTarget={onClearVendorBillBridge}
          onNavigateToProcurementDoc={jumpToSubDoc}
        />
      )}

      {/* SECTION 5: AUTOMATED VENDOR SCORECARD & SRM INTELLIGENCE — Strictly Non-Warehouse */}
      {activeTab === 'vendor_scorecard' && !isWarehouseRole && (
        <VendorScorecardTab
          theme={theme}
          data={scorecardData}
          isLoading={isLoadingScorecard}
          canCreateDirectPO={canManagePrPo}
          onRefresh={loadVendorScorecard}
          onIssueDirectPO={(supName) => openDirectPoModal(supName)}
        />
      )}

      {/* SECTION 6: VELOCITY & SEASONALITY SMART DEMAND FORECAST */}
      {activeTab === 'smart_forecast' && !isWarehouseRole && (
        <SmartDemandForecastTab
          theme={theme}
          selectedStore={selectedStore}
          canGeneratePR={canManagePrPo}
          onShowToast={onShowToast}
          onRefreshData={onRefreshData}
          onPRCreated={() => setActiveTab('pr')}
        />
      )}

      {/* SECTION 7: SUPPLIER RAFAKSI & TRADING TERM DEBIT NOTES (NOTA DEBET) */}
      {activeTab === 'debit_notes' && !isWarehouseRole && (
        <div
          className={`rounded-2xl border p-5 space-y-5 ${
            isLight
              ? 'bg-white border-gray-200/90 shadow-[0_4px_12px_rgba(0,0,0,0.03)]'
              : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-[#1A312A]/80 pb-4">
            <div>
              <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                Supplier Rafaksi &amp; Trading Term Debit Notes (Nota Debet)
              </h3>
              <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                Ajukan klaim rafaksi harga atau rabat sewa gondola untuk memotong saldo tagihan pemasok secara otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={loadDebitNotes}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                isLight ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50' : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-200 hover:bg-[#132822]'
              }`}
            >
              {isLoadingDebitNotes ? 'Syncing...' : 'Refresh Nota Debet'}
            </button>
          </div>

          {canManagePrPo && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const supplier = dnSupplierName || supplierOptions[0] || '';
                if (!supplier || dnAmountIDR <= 0 || !dnDescription.trim()) {
                  onShowToast('Missing Debit Note Fields', 'Select supplier, enter amount > 0, and provide description.');
                  return;
                }
                setIsSubmittingDebitNote(true);
                try {
                  const res = await apiClient.createSupplierDebitNote({
                    storeId: primaryStoreId || undefined,
                    supplierName: supplier,
                    category: dnCategory,
                    vendorBillId: dnVendorBillId || undefined,
                    sku: dnSku || undefined,
                    amountIDR: dnAmountIDR,
                    description: dnDescription.trim(),
                  });
                  onShowToast('Nota Debet Issued', res.message);
                  setDnDescription('');
                  setDnVendorBillId('');
                  setDnSku('');
                  await loadDebitNotes();
                  onRefreshData();
                } catch (err: unknown) {
                  onShowToast('Debit Note Failed', err instanceof Error ? err.message : String(err));
                } finally {
                  setIsSubmittingDebitNote(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end p-4 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50/70 dark:bg-[#06100D]"
            >
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Supplier
                </label>
                <select
                  value={dnSupplierName || supplierOptions[0] || ''}
                  onChange={(e) => setDnSupplierName(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                >
                  {supplierOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Claim Category
                </label>
                <select
                  value={dnCategory}
                  onChange={(e) => setDnCategory(e.target.value as SupplierDebitNoteCategory)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                >
                  <option value="RAFAKSI_HARGA">Rafaksi Harga (Potongan HPP)</option>
                  <option value="GONDOLA_REBATE">Rabat Gondola / Listing</option>
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Offset Vendor Bill (Optional)
                </label>
                <select
                  value={dnVendorBillId}
                  onChange={(e) => setDnVendorBillId(e.target.value)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                >
                  <option value="">-- Open AP General --</option>
                  {vendorBills
                    .filter((b) => b.status !== 'VOID' && b.remainingDue > 0)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.billNumber} ({b.supplierName}) · Due {formatIDR(b.remainingDue * b.exchangeRate)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Amount (IDR)
                </label>
                <CurrencyIdrInput
                  min={1000}
                  value={dnAmountIDR}
                  onChange={(val) => setDnAmountIDR(Math.max(1, val))}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs font-mono border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Claim Description / Memo
                </label>
                <input
                  type="text"
                  value={dnDescription}
                  onChange={(e) => setDnDescription(e.target.value)}
                  placeholder="e.g. Rafaksi harga promo minyak Q2"
                  className={`w-full px-2.5 py-2 rounded-lg text-xs border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingDebitNote}
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer disabled:opacity-50"
              >
                {isSubmittingDebitNote ? 'Posting...' : 'Post Nota Debet'}
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className={`border-b ${isLight ? 'bg-gray-50 border-gray-200 text-gray-600' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-400'}`}>
                <tr>
                  <th className="py-2 px-3 font-semibold">Nota Debet #</th>
                  <th className="py-2 px-3 font-semibold">Supplier</th>
                  <th className="py-2 px-3 font-semibold">Category</th>
                  <th className="py-2 px-3 font-semibold">Linked Bill</th>
                  <th className="py-2 px-3 font-semibold">Credit Account</th>
                  <th className="py-2 px-3 font-semibold">Amount (IDR)</th>
                  <th className="py-2 px-3 font-semibold">Audit &amp; Memo</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-gray-100' : 'divide-[#1A312A]/80'}`}>
                {debitNotesList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-gray-500 dark:text-slate-400">
                      No supplier Rafaksi or Trading Term Debit Notes posted yet.
                    </td>
                  </tr>
                ) : (
                  debitNotesList.map((dn) => (
                    <tr key={dn.id} className="hover:bg-[#0B1714]/40">
                      <td className="py-2 px-3 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{dn.id}</td>
                      <td className="py-2 px-3 font-semibold">{dn.supplierName}</td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                          {dn.category.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">{dn.vendorBillId || 'General AP'}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">DR 2010 / CR {dn.category === 'GONDOLA_REBATE' ? '4080' : '1040'}</td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatIDR(dn.amountIDR)}</td>
                      <td className="py-2 px-3">
                        <div className="text-xs">{dn.description}</div>
                        <div className="text-[10px] text-gray-400 font-mono">{dn.glEntryIds.join(', ')} · {dn.issuedBy}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* MODAL: INTERACTIVE PARTIAL GOODS RECEIPT (SPACIOUS 2-ROW BILINGUAL LAYOUT + STRICT RBAC) */}
      {activeReceivingPO && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto gm-backdrop-fade">
          <div
            data-testid="receive-goods-modal"
            className={`border rounded-2xl w-full max-w-4xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto gm-modal-pop ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            {/* Sticky Header */}
            <div className={`px-5 sm:px-6 py-4 flex items-center justify-between border-b shrink-0 ${isLight ? 'border-gray-200 bg-white' : 'border-[#1A312A]/80 bg-[#0B1714]'}`}>
              <div className="min-w-0">
                <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  <Truck className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{tp.receiveModalTitle}: {formatPoRef(activeReceivingPO.id)}</span>
                </h3>
                <p className={`text-xs mt-0.5 truncate ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                  {tp.receiveVendorLabel}: <strong>{activeReceivingPO.supplierName}</strong> • {tp.receiveDestLabel}: <strong>{activeReceivingPO.storeName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveReceivingPO(null);
                  setGrModalError(null);
                }}
                className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822] transition-colors cursor-pointer shrink-0 ${
                  isLight ? 'text-gray-500' : 'text-slate-400'
                }`}
                aria-label={dict.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Smooth Internal Vertical Scroll Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4 sm:space-y-5">
              {/* Receiving Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50/70 dark:bg-[#06100D]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setReceiveMode('standard')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      receiveMode === 'standard'
                        ? 'bg-[#0F4C3A] text-white shadow-xs'
                        : isLight
                        ? 'bg-white text-gray-700 border border-gray-200'
                        : 'bg-[#0B1714]/90 text-slate-300 border border-[#1A312A]/80'
                    }`}
                  >
                    {tp.receiveModeStandard}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiveMode('cross_dock')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      receiveMode === 'cross_dock'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isLight
                        ? 'bg-white text-gray-700 border border-gray-200'
                        : 'bg-[#0B1714]/90 text-slate-300 border border-[#1A312A]/80'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{tp.receiveModeCrossDock}</span>
                  </button>
                </div>
                {activeReceivingPO.items.some((it) => it.isConsignment) && (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {tp.receiveConsignmentBadge}
                  </span>
                )}
              </div>

              {receiveMode === 'cross_dock' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-indigo-900 dark:text-indigo-200">
                      {tp.receiveDriverLabel}
                    </label>
                    <input
                      type="text"
                      value={crossDockDriver}
                      onChange={(e) => setCrossDockDriver(e.target.value)}
                      className={`w-full px-3 py-1.5 text-xs rounded-lg border ${
                        isLight ? 'bg-white border-indigo-200 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-indigo-900 dark:text-indigo-200">
                      {tp.receivePlateLabel}
                    </label>
                    <input
                      type="text"
                      value={crossDockPlate}
                      onChange={(e) => setCrossDockPlate(e.target.value)}
                      className={`w-full px-3 py-1.5 text-xs rounded-lg border font-mono ${
                        isLight ? 'bg-white border-indigo-200 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                      }`}
                    />
                  </div>
                </div>
              )}

              {/* Surat Jalan & Receiving Officer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                    {tp.receiveSuratJalanLabel}
                  </label>
                  <input
                    type="text"
                    value={deliveryNoteInput}
                    onChange={(e) => setDeliveryNoteInput(e.target.value)}
                    placeholder={tp.receiveSuratJalanPlaceholder}
                    className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                    {tp.receiveOfficerLabel}
                  </label>
                  <input
                    type="text"
                    value={receivedByInput}
                    onChange={(e) => setReceivedByInput(e.target.value)}
                    className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              {/* Items Section with Single-Row Inline Scanner Toolbar */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                    {receiveMode === 'cross_dock'
                      ? tp.receiveItemsHeadingCrossDock
                      : tp.receiveItemsHeadingStandard}
                  </h4>
                  {receiveMode === 'standard' && (
                    <div className="flex items-center gap-2 shrink-0 flex-nowrap">
                      <button
                        type="button"
                        onClick={() => setShowGrCameraScanner(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'bg-white border-[#0F4C3A] text-[#0F4C3A] hover:bg-emerald-50'
                            : 'bg-[#06100D] border-emerald-700/70 text-emerald-300 hover:bg-[#0B1714]'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{tp.receiveScanCameraBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowGrScanner((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          showGrScanner
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : isLight
                            ? 'bg-white border-emerald-300 text-[#0F4C3A] hover:bg-emerald-50'
                            : 'bg-[#0B1714]/90 border-emerald-800/50 text-emerald-300 hover:bg-[#132822]'
                        }`}
                      >
                        <Barcode className="w-3.5 h-3.5" />
                        <span>{showGrScanner ? tp.receiveQuickScanHideBtn : tp.receiveQuickScanShowBtn}</span>
                      </button>
                    </div>
                  )}
                </div>

                {showGrScanner && receiveMode === 'standard' && (
                  <QuickBarcodeScannerBar
                    theme={theme}
                    title={language === 'id' ? 'Scanner Dus / Karton Penerimaan (+1 Unit)' : 'Goods Receipt Box / Carton Scanner (+1 Unit)'}
                    placeholder={
                      language === 'id'
                        ? 'Scan barcode EAN-13 atau SKU untuk menambah qty terima (Enter)...'
                        : 'Scan item EAN-13 barcode or SKU to increment received qty (Enter)...'
                    }
                    allowDecrement={false}
                    sampleCodes={activeReceivingPO.items.slice(0, 4).map((it) => {
                      const invMatch = inventory.find((i) => i.sku === it.sku);
                      return {
                        label: it.productName.split(' ').slice(0, 2).join(' '),
                        code: invMatch?.barcode || it.sku,
                      };
                    })}
                    onScan={(code) => {
                      const q = code.toLowerCase();
                      const poItem = activeReceivingPO.items.find((it) => {
                        const invMatch = inventory.find((i) => i.sku === it.sku);
                        return (
                          it.sku.toLowerCase() === q ||
                          (invMatch?.barcode && invMatch.barcode.toLowerCase() === q)
                        );
                      });
                      if (!poItem) {
                        return { matched: false, detail: `Barcode "${code}" is not on PO ${activeReceivingPO.id}` };
                      }
                      const currentItem = receivingItemsState[poItem.sku];
                      const curQty = currentItem ? currentItem.quantityReceived : 0;
                      if (curQty >= poItem.remainingBackorder) {
                        return {
                          matched: false,
                          detail: `${poItem.productName} already reached max remaining qty (${poItem.remainingBackorder})`,
                        };
                      }
                      const nextQty = curQty + 1;
                      setReceivingItemsState((prev) => ({
                        ...prev,
                        [poItem.sku]: {
                          ...(prev[poItem.sku] || {
                            quantityReceived: 0,
                            bonusQty: poItem.bonusQty || 0,
                            batchNumber: `BAT-${Date.now().toString().slice(-6)}`,
                            expiryDate: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().split('T')[0],
                            qualityCondition: 'Cold-Chain Verified' as const,
                            tempCheckCelsius: 3.8,
                          }),
                          quantityReceived: nextQty,
                        },
                      }));
                      return {
                        matched: true,
                        label: `${poItem.productName} (${poItem.sku})`,
                        detail: `Qty = ${nextQty} / ${poItem.remainingBackorder}`,
                      };
                    }}
                  />
                )}

                {activeReceivingPO.items.map((item, idx) => {
                  const invItem = inventory.find((i) => i.sku === item.sku);
                  const baseUnit = invItem?.unit || 'pcs';
                  const itemState = receivingItemsState[item.sku] || {
                    quantityReceived: item.remainingBackorder,
                    bonusQty: item.bonusQty || 0,
                    batchNumber: 'BAT-NEW',
                    expiryDate: '',
                    qualityCondition: 'Cold-Chain Verified' as const,
                    tempCheckCelsius: 4.0,
                  };

                  const currentBackorder = Math.max(0, item.remainingBackorder - itemState.quantityReceived);

                  return (
                    <div
                      key={`${item.sku}-${idx}`}
                      ref={(el) => {
                        grRowRefs.current[item.sku] = el;
                      }}
                      data-testid={`gr-receive-item-card-${item.sku}`}
                      className={`border p-4 rounded-xl space-y-3.5 transition-all ${
                        highlightedGrSku === item.sku
                          ? 'ring-2 ring-[#0F4C3A] dark:ring-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 border-[#0F4C3A] dark:border-emerald-500'
                          : isLight
                          ? 'bg-slate-50/50 border-gray-200 shadow-2xs'
                          : 'bg-[#06100D] border-[#1A312A]/80'
                      }`}
                    >
                      {/* Item Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-[#1A312A]/80">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h5 className={`font-bold text-xs sm:text-[13px] ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                              {item.productName}
                            </h5>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 font-mono text-[10px] font-semibold text-[#0F4C3A] dark:text-emerald-300 whitespace-nowrap">
                              {tp.receiveRackZoneLabel}: {activeReceivingPO.warehouseZoneId || 'WH-JKT-SEN-COLD'}
                            </span>
                          </div>
                          <span className={`font-mono text-[11px] ${isLight ? 'text-gray-500' : 'text-slate-400'}`}>
                            {item.sku}
                          </span>
                        </div>
                        <div className={`text-xs font-mono whitespace-nowrap ${isLight ? 'text-gray-600' : 'text-slate-300'}`}>
                          {tp.receiveOrderedLabel}: <strong>{item.orderedQuantity}</strong>
                          {(item.bonusQty || 0) > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                              +{item.bonusQty} FOC
                            </span>
                          )}{' '}
                          | {tp.receiveRemainingLabel}: <strong className="text-amber-600 dark:text-amber-400">{item.remainingBackorder}</strong>
                        </div>
                      </div>

                      {/* Breathable 2-Row Responsive Operational Grid (Zero Clipping on Date & QC Status) */}
                      <div className="space-y-3">
                        {/* Input Row A (3 generous columns): Qty Received, Bonus/FOC, Batch/Lot */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveQtyNowLabel} ({baseUnit})
                            </label>
                            <QuantityInput
                              ref={(el) => {
                                grQtyInputRefs.current[item.sku] = el;
                              }}
                              allowDecimal={(() => {
                                const u = String(invItem?.unit || '').toLowerCase();
                                return Boolean((invItem as any)?.isWeighted || ['kg', 'g', 'gr', 'gram', 'liter', 'l', 'oz'].includes(u));
                              })()}
                              min={0}
                              max={item.remainingBackorder}
                              value={itemState.quantityReceived}
                              onChange={(val) => {
                                if (grModalError) setGrModalError(null);
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, quantityReceived: val },
                                }));
                              }}
                              className={`w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border text-[#0F4C3A] dark:text-emerald-400 ${
                                isLight
                                  ? 'bg-white border-slate-300 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80'
                              }`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveBonusFocLabel} ({baseUnit})
                            </label>
                            <QuantityInput
                              min={0}
                              value={itemState.bonusQty || 0}
                              onChange={(val) => {
                                if (grModalError) setGrModalError(null);
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, bonusQty: Math.max(0, val) },
                                }));
                              }}
                              className={`w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border text-emerald-700 dark:text-emerald-300 ${
                                isLight
                                  ? 'bg-white border-slate-300 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80'
                              }`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveBatchLotLabel}
                            </label>
                            <input
                              type="text"
                              value={itemState.batchNumber}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, batchNumber: val },
                                }));
                              }}
                              className={`w-full px-3 py-2 text-xs font-mono rounded-lg border ${
                                isLight
                                  ? 'bg-white border-slate-300 text-slate-900 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            />
                          </div>
                        </div>

                        {/* Input Row B (3 generous columns): Expiry Date (min-w-165px), Cold Temp, Quality Status */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="min-w-[165px]">
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveExpiryDateLabel}
                            </label>
                            <input
                              type="date"
                              value={itemState.expiryDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, expiryDate: val },
                                }));
                              }}
                              className={`w-full min-w-[165px] px-3 py-2 text-xs font-mono rounded-lg border ${
                                isLight
                                  ? 'bg-white border-slate-300 text-slate-900 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveColdTempLabel}
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={itemState.tempCheckCelsius}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, tempCheckCelsius: val },
                                }));
                              }}
                              className={`w-full px-3 py-2 text-xs font-mono rounded-lg border text-sky-700 dark:text-sky-300 ${
                                isLight
                                  ? 'bg-white border-slate-300 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80'
                              }`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                              {tp.receiveQualityStatusLabel}
                            </label>
                            <select
                              value={itemState.qualityCondition}
                              onChange={(e) => {
                                const val = e.target.value as any;
                                setReceivingItemsState((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...itemState, qualityCondition: val },
                                }));
                              }}
                              className={`w-full px-3 py-2 text-xs rounded-lg border ${
                                isLight
                                  ? 'bg-white border-slate-300 text-slate-900 focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A]'
                                  : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            >
                              <option value="Cold-Chain Verified">{tp.receiveQcColdVerified}</option>
                              <option value="Passed - Grade A">{tp.receiveQcPassedGradeA}</option>
                              <option value="Minor Discrepancy">{tp.receiveQcQuarantine}</option>
                              <option value="Rejected / Damaged">{tp.receiveQcRejected}</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {receiveMode === 'cross_dock' && (
                        <div className="pt-2 border-t border-indigo-200/70 dark:border-[#1A312A]/80 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                            <span>{tp.receiveItemsHeadingCrossDock}:</span>
                            <span className="font-mono">
                              {Object.values(crossDockAllocations[item.sku] || {}).reduce(
                                (sum, v) => sum + (Number(v) || 0),
                                0
                              )}{' '}
                              / {item.remainingBackorder} max
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {crossDockTargetBranches.map((br) => (
                              <div key={br.storeId}>
                                <label className="block text-[10px] truncate opacity-80 mb-0.5">{br.storeName}</label>
                                <QuantityInput
                                  min={0}
                                  max={item.remainingBackorder}
                                  value={crossDockAllocations[item.sku]?.[br.storeId] ?? 0}
                                  onChange={(q) => {
                                    setCrossDockAllocations((prev) => ({
                                      ...prev,
                                      [item.sku]: {
                                        ...(prev[item.sku] || {}),
                                        [br.storeId]: Math.max(0, q),
                                      },
                                    }));
                                  }}
                                  className={`w-full px-2 py-1 text-xs font-mono font-bold rounded-lg border ${
                                    isLight ? 'bg-white border-indigo-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                                  }`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60 dark:border-[#1A312A]/60">
                        <span className={isLight ? 'text-gray-500' : 'text-slate-400'}>
                          {tp.receiveResultingBackorder}:
                        </span>
                        <span className={`font-mono font-semibold ${currentBackorder > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {currentBackorder > 0 ? `${currentBackorder} ${tp.receiveBackorderPartial}` : tp.receiveBackorderFulfilled}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Advanced Landed Cost & Import Allocation — Strictly Hidden for WAREHOUSE */}
              {!isWarehouseRole && receiveMode === 'standard' && (() => {
                const totalLandedExtras =
                  Math.max(0, Number(grFreightCost) || 0) +
                  Math.max(0, Number(grInsuranceCost) || 0) +
                  Math.max(0, Number(grCustomsDuty) || 0) +
                  Math.max(0, Number(grColdChainCost) || 0);
                const ownedTotalQty = activeReceivingPO.items.reduce((sum, it) => {
                  if (it.isConsignment) return sum;
                  const st = receivingItemsState[it.sku];
                  const q = (Number(st?.quantityReceived) || 0) + (Number(st?.bonusQty) || 0);
                  return sum + q;
                }, 0);
                const ownedTotalBaseCost = activeReceivingPO.items.reduce((sum, it) => {
                  if (it.isConsignment) return sum;
                  const st = receivingItemsState[it.sku];
                  return sum + (Number(st?.quantityReceived) || 0) * it.unitCost;
                }, 0);
                const avgExtraPerUnit = ownedTotalQty > 0 ? Math.round(totalLandedExtras / ownedTotalQty) : 0;

                const hasAnyLandedCost = totalLandedExtras > 0 || (Number(grUnloadingLaborFee) || 0) > 0;
                const landedOpen = isLandedCostExpanded || hasAnyLandedCost;

                return (
                  <div
                    className={`rounded-xl border overflow-hidden ${
                      isLight
                        ? 'bg-slate-50/90 border-slate-200'
                        : 'bg-[#06100D] border-[#1A312A]/80'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid="gr-landed-cost-toggle"
                      aria-expanded={landedOpen}
                      onClick={() => setIsLandedCostExpanded((prev) => !prev)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 dark:hover:bg-[#0B1714]/70 transition-colors"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                          Import &amp; Landed Cost Allocation (Opsional — Freight, Insurance, Customs, Cold-Chain)
                        </span>
                        {hasAnyLandedCost && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
                            +{formatIDR(totalLandedExtras + (Number(grUnloadingLaborFee) || 0))}
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        } ${landedOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {landedOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/70 dark:border-[#1A312A]/80 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        Optional freight, insurance, customs &amp; cold-chain costs update FEFO batch HPP without altering selling price.
                      </p>
                      <select
                        value={grLandedMethod}
                        onChange={(e) => setGrLandedMethod(e.target.value as 'BY_QUANTITY' | 'BY_VALUE')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border shrink-0 ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-800'
                            : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-200'
                        }`}
                      >
                        <option value="BY_QUANTITY">Allocate by Quantity</option>
                        <option value="BY_VALUE">Allocate by Value</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Freight (IDR)
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          allowEmpty
                          value={grFreightCost}
                          placeholder="0"
                          onChange={(val) => setGrFreightCost(Math.max(0, val))}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Insurance (IDR)
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          allowEmpty
                          value={grInsuranceCost}
                          placeholder="0"
                          onChange={(val) => setGrInsuranceCost(Math.max(0, val))}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Import Duties (IDR)
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          allowEmpty
                          value={grCustomsDuty}
                          placeholder="0"
                          onChange={(val) => setGrCustomsDuty(Math.max(0, val))}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Cold Chain Logistics (IDR)
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          allowEmpty
                          value={grColdChainCost}
                          placeholder="0"
                          onChange={(val) => setGrColdChainCost(Math.max(0, val))}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Biaya Bongkar Muat SPSI */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-[#1A312A]/80 items-end">
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Biaya Bongkar Muat SPSI (IDR)
                        </label>
                        <CurrencyIdrInput
                          min={0}
                          allowEmpty
                          value={grUnloadingLaborFee}
                          placeholder="0"
                          onChange={(val) => setGrUnloadingLaborFee(Math.max(0, val))}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                          }`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[10px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          Sumber Pembayaran Bongkar Muat
                        </label>
                        <select
                          value={grUnloadingPayerCoa}
                          onChange={(e) => setGrUnloadingPayerCoa(e.target.value as '1011' | '1010' | '2010')}
                          className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                          }`}
                        >
                          <option value="1011">Kas Kecil / Laci Kasir</option>
                          <option value="1010">Kas Bank Utama</option>
                          <option value="2010">Hutang Usaha (AP)</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 pb-1.5 cursor-pointer text-[11px] font-semibold">
                        <input
                          type="checkbox"
                          checked={grCapitalizedToLandedCost}
                          onChange={(e) => setGrCapitalizedToLandedCost(e.target.checked)}
                          className="rounded accent-[#0F4C3A]"
                        />
                        <span>Kapitalisasi ke HPP Persediaan</span>
                      </label>
                    </div>

                    {totalLandedExtras > 0 && (
                      <div
                        className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
                          isLight ? 'border-slate-200 text-slate-700' : 'border-[#1A312A]/80 text-slate-300'
                        }`}
                      >
                        <span>
                          Total Extras: <strong className="text-emerald-600 dark:text-emerald-400">{formatIDR(totalLandedExtras)}</strong>
                          {' '}({ownedTotalQty} owned units)
                        </span>
                        <span>
                          Avg Landed +/Unit: <strong className="text-amber-600 dark:text-amber-400">+{formatIDR(avgExtraPerUnit)}</strong>
                        </span>
                        <span>
                          Actual Landed Cost Basis:{' '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {ownedTotalQty > 0
                              ? `${formatIDR(Math.round((ownedTotalBaseCost + totalLandedExtras) / ownedTotalQty))}/unit`
                              : 'Rp 0'}
                          </strong>
                        </span>
                      </div>
                    )}
                    </div>
                    )}
                  </div>
                );
              })()}

              {/* Receiving Remarks */}
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  {tp.receiveRemarksLabel}
                </label>
                <input
                  type="text"
                  value={receiverNotesInput}
                  onChange={(e) => setReceiverNotesInput(e.target.value)}
                  placeholder={tp.receiveRemarksPlaceholder}
                  className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                    isLight
                      ? 'bg-white border-gray-300 text-gray-900'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                  }`}
                />
              </div>

              {/* Automated Double-Entry Accounting Posting — STRICTLY HIDDEN from ADMIN GUDANG / non-Finance (Anti-Fraud) */}
              {canViewAccountingPreview && (
                <div
                  data-testid="gr-accounting-posting-preview"
                  className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                    isLight ? 'bg-emerald-50/60 border-emerald-200 text-gray-700' : 'bg-emerald-950/30 border-emerald-800/50 text-slate-300'
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5 text-[#0F4C3A] dark:text-emerald-400">
                    <Scale className="w-3.5 h-3.5" />
                    {receiveMode === 'cross_dock'
                      ? 'Cross-Dock GL & Logistics Automation:'
                      : activeReceivingPO.items.every((it) => it.isConsignment)
                      ? 'Consignment (Titip Jual) Zero-Valuation Entry:'
                      : 'Automated Inventory & Payable Recording:'}
                  </p>
                  {receiveMode === 'cross_dock' ? (
                    <>
                      <p>• <strong>Bypass CDC Putaway</strong>: Creates GR + auto-issues Inter-Warehouse Transfers (`in_transit`) &amp; Surat Jalan directly to destination branches.</p>
                      <p>• <strong>Owned Goods Valuation</strong>: Recorded automatically for owned stock (skipped for consignment SKUs).</p>
                    </>
                  ) : activeReceivingPO.items.every((it) => it.isConsignment) ? (
                    <p>• <strong>Consignment Tracking</strong>: Items enter physical shelf tracking only; vendor payable is recognized only when sold at POS.</p>
                  ) : (
                    <>
                      <p>• <strong>Inventory Value</strong>: +Value of received items added to store warehouse stock</p>
                      <p>• <strong>Supplier Payable</strong>: +Amount recognized for vendor settlement</p>
                    </>
                  )}
                </div>
              )}
            </div>

            {grModalError && (
              <div
                role="alert"
                data-testid="receive-goods-error-banner"
                className={`mx-5 sm:mx-6 my-2.5 px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 shrink-0 ${
                  isLight
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-red-950/50 border-red-800/70 text-red-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0 break-words">{grModalError}</div>
                <button
                  type="button"
                  onClick={() => setGrModalError(null)}
                  className="p-0.5 rounded hover:bg-red-500/10 shrink-0 cursor-pointer"
                  aria-label={dict.common.close}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Sticky Footer */}
            <div className={`px-5 sm:px-6 py-3.5 flex justify-end gap-2 border-t shrink-0 ${isLight ? 'border-gray-200 bg-white' : 'border-[#1A312A]/80 bg-[#0B1714]'}`}>
              <button
                type="button"
                onClick={() => {
                  setActiveReceivingPO(null);
                  setGrModalError(null);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 shadow-2xs'
                    : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                }`}
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleSubmitPartialGR}
                disabled={isSubmittingGR}
                data-testid="confirm-receive-goods-btn"
                className={`px-5 py-2 text-xs font-semibold text-white rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer ${
                  receiveMode === 'cross_dock'
                    ? 'bg-indigo-600 hover:bg-indigo-500'
                    : 'bg-[#0F4C3A] hover:bg-[#0b382b]'
                }`}
              >
                {isSubmittingGR
                  ? tp.receiveProcessingBtn
                  : receiveMode === 'cross_dock'
                  ? tp.receiveConfirmCrossDockBtn
                  : tp.receiveConfirmBtn}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: CREATE RESTOCK PR */}
      {isCreatingPR && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 gm-backdrop-fade">
          <div
            className={`border rounded-2xl w-full max-w-[95vw] sm:max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl gm-modal-pop ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className={`px-5 py-3.5 flex items-center justify-between border-b shrink-0 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
              <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                New Purchase Request (PR)
              </h3>
              <button
                onClick={() => setIsCreatingPR(false)}
                className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822] transition-colors cursor-pointer ${
                  isLight ? 'text-gray-500' : 'text-slate-400'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Target Store Hub
              </label>
              <select
                value={prStoreId}
                onChange={(e) => setPrStoreId(e.target.value)}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight
                    ? 'bg-white border-gray-300 text-gray-900'
                    : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                {storeOutlets.length > 0 ? (
                  storeOutlets.map((st) => (
                    <option key={st.storeId} value={st.storeId}>
                      {st.storeName} ({st.city})
                    </option>
                  ))
                ) : (
                  <option value="">
                    {language === 'id' ? '-- Belum ada outlet aktif --' : '-- No active outlet configured --'}
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Select Product / SKU to Restock
              </label>
              <select
                value={selectedPrSku}
                onChange={(e) => setSelectedPrSku(e.target.value)}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight
                    ? 'bg-white border-gray-300 text-gray-900'
                    : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                <option value="">-- Choose Item from Inventory --</option>
                {inventory.map((item, idx) => (
                  <option key={`${item.sku}-${idx}`} value={item.sku}>
                    {item.productName} ({item.sku}) - Stock: {item.currentStock}
                  </option>
                ))}
              </select>
              {(() => {
                const selectedInv = inventory.find((i) => i.sku === selectedPrSku);
                const srm = getSrmRecord(selectedInv?.supplierName);
                if (!selectedInv?.supplierName) return null;
                return (
                  <p
                    className={`mt-1.5 text-[11px] font-medium ${
                      srm?.grade === 'C'
                        ? 'text-rose-600 dark:text-rose-400'
                        : srm?.grade === 'B'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    Vendor: {selectedInv.supplierName}
                    {srm ? ` · SRM Score: ${srm.compositeScore}/100 (${srm.gradeLabel})` : ''}
                  </p>
                );
              })()}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Requested Qty
                </label>
                <QuantityInput
                  min={1}
                  value={prQuantity}
                  onChange={(val) => setPrQuantity(Math.max(1, val))}
                  className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] font-mono ${
                    isLight
                      ? 'bg-white border-gray-300 text-gray-900'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Priority Level
                </label>
                <select
                  value={prPriority}
                  onChange={(e) => setPrPriority(e.target.value as any)}
                  className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                    isLight
                      ? 'bg-white border-gray-300 text-gray-900'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Trigger Reason
              </label>
              <select
                value={prReason}
                onChange={(e) => setPrReason(e.target.value as any)}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight
                    ? 'bg-white border-gray-300 text-gray-900'
                    : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                <option value="manual_request">Manual Store Manager Request</option>
                <option value="low_stock_trigger">Automated Low Stock Threshold Trigger</option>
                <option value="bulk_restock">Weekend Promotional Bulk Restock</option>
              </select>
            </div>

            </div>

            <div className={`px-5 py-3 flex justify-end gap-2 border-t shrink-0 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
              <button
                onClick={() => setIsCreatingPR(false)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  isLight
                    ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 shadow-2xs'
                    : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleCreatePR}
                disabled={!selectedPrSku}
                className="px-4 py-2 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-sm transition-all disabled:opacity-50"
              >
                Submit Purchase Request
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: CREATE DIRECT PURCHASE ORDER */}
      {isCreatingDirectPO && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 gm-backdrop-fade">
          <div
            className={`border rounded-2xl w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl gm-modal-pop ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className={`px-5 py-3.5 flex items-center justify-between border-b shrink-0 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
              <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                <FileCheck2 className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                Create Direct Purchase Order (PO)
              </h3>
              <button
                onClick={() => setIsCreatingDirectPO(false)}
                className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822] transition-colors cursor-pointer ${
                  isLight ? 'text-gray-500' : 'text-slate-400'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Destination Store / Hub
              </label>
              <select
                value={directPoStoreId}
                onChange={(e) => setDirectPoStoreId(e.target.value)}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                {storeOutlets.length > 0 ? (
                  storeOutlets.map((st) => (
                    <option key={st.storeId} value={st.storeId}>
                      {st.storeName} ({st.city})
                    </option>
                  ))
                ) : (
                  <option value="">
                    {language === 'id' ? '-- Belum ada outlet aktif --' : '-- No active outlet configured --'}
                  </option>
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={`block text-xs font-semibold ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  {tp.directPoVendorLabel}
                </label>
                <button
                  type="button"
                  onClick={() => openSupplierModal()}
                  className="text-[11px] font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {tp.directPoManageSupplier}
                </button>
              </div>
              <select
                value={directPoSupplier}
                onChange={(e) => setDirectPoSupplier(e.target.value)}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                <option value="">
                  {tp.directPoSelectSupplier}
                </option>
                {supplierOptions.map((supName) => (
                  <option key={supName} value={supName}>
                    {supName}
                  </option>
                ))}
              </select>
              {(() => {
                const srm = getSrmRecord(directPoSupplier);
                if (!srm) return null;
                return (
                  <p
                    className={`mt-1.5 text-[11px] font-semibold ${
                      srm.grade === 'C'
                        ? 'text-rose-600 dark:text-rose-400'
                        : srm.grade === 'B'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    SRM Score: {srm.compositeScore}/100 ({srm.gradeLabel})
                    {srm.grade === 'C' ? ' — Probation Warning: Review SLA & QC before ordering' : ''}
                  </p>
                );
              })()}
            </div>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Product / SKU
              </label>
              <select
                value={directPoSku}
                onChange={(e) => {
                  const nextSku = e.target.value;
                  setDirectPoSku(nextSku);
                  const matched = inventory.find((it) => it.sku === nextSku);
                  if (
                    matched?.uomConversion?.wholesaleUnitLabel &&
                    Number(matched.uomConversion.unitsPerCarton) > 1
                  ) {
                    setDirectPoPurchaseUom(matched.uomConversion.wholesaleUnitLabel);
                    setDirectPoUomFactor(Number(matched.uomConversion.unitsPerCarton));
                  } else {
                    setDirectPoPurchaseUom(matched?.unit || '');
                    setDirectPoUomFactor(1);
                  }
                  setDirectPoPackPrice('');
                  if (matched?.isConsignment) {
                    setDirectPoIsConsignment(true);
                    setDirectPoCommissionPct(matched.consignmentCommissionPercent ?? 20);
                  } else {
                    setDirectPoIsConsignment(false);
                    setDirectPoCommissionPct(20);
                  }
                }}
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] focus:ring-1 focus:ring-[#0F4C3A] ${
                  isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                }`}
              >
                <option value="">-- Choose Product SKU --</option>
                {inventory.map((item, idx) => (
                  <option key={`${item.sku}-${idx}`} value={item.sku}>
                    {item.productName} ({item.sku}){item.isConsignment ? ' · Consignment' : ''}{canViewValuation ? ` · ${formatIDR(item.unitCost || item.consignmentCostIDR || 25000)}` : ' · —'}
                  </option>
                ))}
              </select>

              {/* Smart Price Comparison / Last Purchase Price Tracker */}
              {directPoSku && (() => {
                const selectedInv = inventory.find((i) => i.sku === directPoSku);
                const currentUnitCost = selectedInv?.unitCost || 25000;
                const localHist = getLocalLastPoPrice(directPoSku, directPoSupplier);
                const resolved = lastPriceInfo?.found
                  ? {
                      found: true,
                      price: lastPriceInfo.lastUnitCostIDR || currentUnitCost,
                      date: lastPriceInfo.lastOrderDate ? lastPriceInfo.lastOrderDate.split('T')[0] : '',
                      docRef: lastPriceInfo.lastPoId || '',
                      supplier: lastPriceInfo.lastVendorName || directPoSupplier,
                      matchedSameSupplier: directPoSupplier ? lastPriceInfo.matchedSameSupplier : true,
                      diffPct: lastPriceInfo.priceVariancePercent ?? 0,
                    }
                  : localHist
                  ? {
                      found: true,
                      price: localHist.price,
                      date: localHist.date,
                      docRef: localHist.docRef,
                      supplier: localHist.vendorName || directPoSupplier,
                      matchedSameSupplier: localHist.matchedSameSupplier,
                      diffPct: localHist.price > 0 ? Math.round(((currentUnitCost - localHist.price) / localHist.price) * 1000) / 10 : 0,
                    }
                  : null;

                if (isLoadingLastPrice && !resolved) {
                  return (
                    <p className="mt-1.5 text-[11px] text-gray-400 flex items-center gap-1">
                      <History className="w-3 h-3 animate-pulse" />
                      Checking historical GR/PO purchase price...
                    </p>
                  );
                }
                if (!resolved) {
                  return (
                    <p className="mt-1.5 text-[11px] text-gray-500 dark:text-slate-400 flex items-center gap-1">
                      <History className="w-3 h-3" />
                      No prior GR/PO price record found for this SKU yet.
                    </p>
                  );
                }
                const isMarkup = resolved.diffPct > 0;
                return (
                  <p
                    title={`Reference: ${resolved.docRef}${resolved.supplier ? ` · Supplier: ${resolved.supplier}` : ''}`}
                    className={`mt-1.5 text-[11px] flex items-center justify-between gap-2 ${
                      isMarkup
                        ? 'text-amber-600 dark:text-amber-400'
                        : resolved.diffPct < 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isLight
                        ? 'text-gray-600'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3 h-3 shrink-0" />
                      <span>
                        Last bought: <strong className="font-mono">{formatIDR(resolved.price)}</strong> on{' '}
                        <span className="font-mono">{resolved.date}</span>
                        {!resolved.matchedSameSupplier && resolved.supplier ? ` (via ${resolved.supplier})` : ` (${resolved.docRef})`}
                      </span>
                    </span>
                    <span className="font-mono font-semibold shrink-0">
                      {isMarkup
                        ? `▲ +${resolved.diffPct}% vs last`
                        : resolved.diffPct < 0
                        ? `▼ ${resolved.diffPct}% lower`
                        : 'Same price'}
                    </span>
                  </p>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Order Qty (Paid)
                </label>
                <QuantityInput
                  min={1}
                  value={directPoQty}
                  onChange={(val) => setDirectPoQty(Math.max(1, val))}
                  className={`w-full px-3 py-2 text-xs font-mono rounded-xl border focus:outline-none focus:border-[#0F4C3A] ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  FOC Bonus Qty (Free)
                </label>
                <QuantityInput
                  min={0}
                  value={directPoBonusQty}
                  onChange={(val) => setDirectPoBonusQty(Math.max(0, val))}
                  className={`w-full px-3 py-2 text-xs font-mono rounded-xl border focus:outline-none focus:border-[#0F4C3A] ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                  title="Free-of-charge bonus units dilute Moving Average Cost cleanly"
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Expected ETA
                </label>
                <input
                  type="date"
                  value={directPoExpectedDate}
                  onChange={(e) => setDirectPoExpectedDate(e.target.value)}
                  className={`w-full px-3 py-2 text-xs font-mono rounded-xl border focus:outline-none focus:border-[#0F4C3A] ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                  Payment Terms
                </label>
                <select
                  value={directPoPaymentTerms}
                  onChange={(e) => setDirectPoPaymentTerms(e.target.value as 'Net 30' | 'COD' | 'Advance Payment')}
                  className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                >
                  <option value="Net 30">Net 30</option>
                  <option value="COD">COD</option>
                  <option value="Advance Payment">Advance Payment</option>
                </select>
              </div>
            </div>

            {/* Compact Optional Multi-UOM Conversion */}
            {(() => {
              const selectedInv = inventory.find((i) => i.sku === directPoSku);
              const baseUomLabel = selectedInv?.unit || 'unit';
              const defaultBaseCost = Math.max(
                1000,
                Math.round(selectedInv?.unitCost || selectedInv?.consignmentCostIDR || 25000)
              );
              const factor = Math.max(0.01, Number(directPoUomFactor) || 1);
              const parsedPackPrice =
                directPoPackPrice.trim() !== '' && Number(directPoPackPrice) > 0
                  ? Math.round(Number(directPoPackPrice))
                  : Math.round(defaultBaseCost * factor);
              const baseQtyPreview = Math.round(directPoQty * factor * 100) / 100;
              const baseCostPreview = Math.round(parsedPackPrice / factor);
              const estTotalWithTax = Math.round(parsedPackPrice * directPoQty * 1.11);
              const uomLabel = directPoPurchaseUom.trim() || baseUomLabel;
              return (
                <div
                  className={`rounded-xl border p-3 space-y-2 ${
                    isLight
                      ? 'bg-emerald-50/40 border-emerald-200/70'
                      : 'bg-[#06100D] border-[#1A312A]/80'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                        {language === 'id' ? 'Satuan Beli (UOM)' : 'Purchase UOM'}
                      </label>
                      <input
                        type="text"
                        list="direct-po-uom-options"
                        value={directPoPurchaseUom}
                        onChange={(e) => setDirectPoPurchaseUom(e.target.value)}
                        placeholder={baseUomLabel}
                        className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-[#0F4C3A] ${
                          isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-slate-700/80 text-slate-100'
                        }`}
                      />
                      <datalist id="direct-po-uom-options">
                        <option value="unit" />
                        <option value="pcs" />
                        <option value="Pack" />
                        <option value="Box" />
                        <option value="Carton" />
                        <option value="Sack" />
                        <option value="Crate" />
                        <option value="Kg" />
                      </datalist>
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                        {language === 'id' ? `Isi/Pack (${baseUomLabel})` : `Units/Pack (${baseUomLabel})`}
                      </label>
                      <QuantityInput
                        allowDecimal
                        min={0.01}
                        value={directPoUomFactor}
                        onChange={(val) => setDirectPoUomFactor(val > 0 ? val : 1)}
                        className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border focus:outline-none focus:border-[#0F4C3A] ${
                          isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-slate-700/80 text-slate-100'
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                        {language === 'id' ? 'Harga/Pack (Opsional)' : 'Pack Price (Optional)'}
                      </label>
                      <CurrencyIdrInput
                        min={0}
                        allowEmpty
                        value={directPoPackPrice.trim() !== '' ? Number(directPoPackPrice) || 0 : 0}
                        onChange={(val) => setDirectPoPackPrice(val > 0 ? String(val) : '')}
                        placeholder={Math.round(defaultBaseCost * factor).toLocaleString('id-ID')}
                        className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border focus:outline-none focus:border-[#0F4C3A] ${
                          isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-slate-700/80 text-slate-100'
                        }`}
                      />
                    </div>
                  </div>
                  {directPoSku && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
                      <span className={isLight ? 'text-emerald-900/90' : 'text-emerald-300/90'}>
                        {language === 'id' ? 'Konversi Stok:' : 'Stock Conversion:'}{' '}
                        <strong className="font-mono">
                          {directPoQty} {uomLabel} × {factor} = {baseQtyPreview} {baseUomLabel}
                        </strong>
                        {canViewValuation && (
                          <>
                            {' '}@ <strong className="font-mono">{formatIDR(baseCostPreview)}</strong>/{baseUomLabel}
                          </>
                        )}
                      </span>
                      {canViewValuation && estTotalWithTax > 10000000 && (
                        <span className={`font-medium ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                          {language === 'id'
                            ? '⚠ > Rp 10 jt · Masuk antrean Approvals'
                            : '⚠ > Rp 10M · Routed to Approvals'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Consignment (Titip Jual) Ownership Option */}
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                directPoIsConsignment
                  ? isLight
                    ? 'bg-teal-50/60 border-teal-200'
                    : 'bg-teal-950/25 border-teal-800/50'
                  : isLight
                  ? 'bg-slate-50/70 border-gray-200'
                  : 'bg-[#06100D] border-[#1A312A]/80'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={directPoIsConsignment}
                    onChange={(e) => setDirectPoIsConsignment(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span className={isLight ? 'text-gray-900' : 'text-slate-100'}>
                    Consignment (Titip Jual)
                  </span>
                </label>
                {directPoIsConsignment && (
                  <div className="flex items-center gap-1.5">
                    <label className={`text-[11px] font-medium ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
                      Commission %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={directPoCommissionPct}
                      onChange={(e) => setDirectPoCommissionPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                      className={`w-20 px-2 py-1 text-xs font-mono rounded-lg border focus:outline-none focus:border-teal-600 ${
                        isLight ? 'bg-white border-teal-300 text-gray-900' : 'bg-[#0B1714] border-teal-800/70 text-slate-100'
                      }`}
                    />
                  </div>
                )}
              </div>
              {directPoIsConsignment && (
                <p className={`text-[11px] leading-snug ${isLight ? 'text-teal-800/90' : 'text-teal-300/90'}`}>
                  Goods Receipt will track physical qty &amp; FEFO batch with Rp 0 owned inventory valuation. Vendor payable accrues only when sold.
                </p>
              )}
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-gray-700' : 'text-slate-300'}`}>
                Commercial Notes (Optional)
              </label>
              <input
                type="text"
                value={directPoNotes}
                onChange={(e) => setDirectPoNotes(e.target.value)}
                placeholder="e.g. Maintain cold chain ≤4°C on arrival"
                className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:border-[#0F4C3A] ${
                  isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                }`}
              />
            </div>

            </div>

            <div className={`px-5 py-3 flex justify-end gap-2 border-t shrink-0 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
              <button
                type="button"
                onClick={() => setIsCreatingDirectPO(false)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  isLight ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50' : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300 hover:bg-[#132822]'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateDirectPO}
                disabled={isSubmittingDirectPO || !directPoSupplier || !directPoSku}
                className="px-4 py-2 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingDirectPO ? 'Issuing PO...' : 'Issue Direct Purchase Order'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {dispatchDoc && (
        <DocumentDispatchModal
          isOpen={Boolean(dispatchDoc)}
          onClose={() => setDispatchDoc(null)}
          theme={theme}
          initialChannel={dispatchDoc.channel}
          docType={dispatchDoc.docType}
          docId={dispatchDoc.docId}
          docNumber={dispatchDoc.docNumber}
          docSummary={dispatchDoc.docSummary}
          defaultRecipientName={dispatchDoc.recipientName}
          defaultRecipientEmail={dispatchDoc.recipientEmail}
          defaultRecipientPhone={dispatchDoc.recipientPhone}
          onShowToast={onShowToast}
        />
      )}

      {/* MODAL: PURCHASE RETURN TO VENDOR & CORETAX DEBIT NOTE (NRP) */}
      {returnTargetGr &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
            onClick={() => setReturnTargetGr(null)}
          >
            <div
              className={`border rounded-2xl w-full max-w-lg p-5 sm:p-6 space-y-4 shadow-2xl my-auto gm-modal-pop ${
                isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`flex items-start justify-between gap-3 border-b pb-3 ${isLight ? 'border-gray-200' : 'border-[#1A312A]/80'}`}>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Purchase Return &amp; Debit Note (NRP)</h3>
                    <p className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
                      GR #{returnTargetGr.id} · {formatPoRef(returnTargetGr.poId)} · {returnTargetGr.vendorName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReturnTargetGr(null)}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitPurchaseReturn} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Goods Receipt Line Item</label>
                  <select
                    value={returnSku}
                    onChange={(e) => {
                      const nextSku = e.target.value;
                      setReturnSku(nextSku);
                      const line = returnTargetGr.items.find((it) => it.sku === nextSku);
                      if (line) {
                        setReturnLot(line.batchNumber || '');
                        setReturnQty(Math.min(1, line.quantityReceived));
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    {returnTargetGr.items.map((it) => (
                      <option key={it.sku} value={it.sku}>
                        {it.productName} ({it.sku}) — Received: {it.quantityReceived} · Lot: {it.batchNumber}
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const selectedLine = returnTargetGr.items.find((it) => it.sku === returnSku);
                  const maxQty = selectedLine?.quantityReceived || 1;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">
                          Return Quantity (Max {maxQty})
                        </label>
                        <QuantityInput
                          allowDecimal
                          min={0.01}
                          max={maxQty}
                          required
                          value={returnQty}
                          onChange={(val) => setReturnQty(Math.max(0, val))}
                          className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                            isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Batch / Lot Number</label>
                        <input
                          type="text"
                          value={returnLot}
                          onChange={(e) => setReturnLot(e.target.value)}
                          placeholder="Batch / Lot #"
                          className={`w-full px-3 py-2 rounded-xl border font-mono ${
                            isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <label className="block font-semibold mb-1">Return Reason &amp; Quality Notes</label>
                  <input
                    type="text"
                    required
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div
                  className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                    isLight ? 'bg-amber-50/70 border-amber-200 text-amber-900' : 'bg-amber-950/25 border-amber-800/50 text-amber-200'
                  }`}
                >
                  Mengurangi stok persediaan &amp; PPN Masukan serta memotong tagihan pemasok (atau mencatat uang muka pemasok bila tagihan sudah lunas) dan menerbitkan Nota Retur Pembelian (<span className="font-mono font-bold">NRP-*</span>).
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#1A312A]/80">
                  <button
                    type="button"
                    onClick={() => setReturnTargetGr(null)}
                    className={`px-4 py-2 rounded-xl border font-semibold cursor-pointer ${
                      isLight ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50' : 'bg-[#0B1714]/90 border-[#1A312A]/80 text-slate-300'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingPurchaseReturn}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {isSubmittingPurchaseReturn ? 'Issuing Debit Note...' : 'Issue Purchase Return (NRP)'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {showGrCameraScanner && activeReceivingPO && (
        <Suspense fallback={null}>
          <MobileBarcodeScannerModal
            isOpen={showGrCameraScanner}
            onClose={() => setShowGrCameraScanner(false)}
            theme={theme}
            mode="goods_receipt"
            title={`Scan Barcode GR — ${formatPoRef(activeReceivingPO.id)}`}
            subtitle={`Vendor: ${activeReceivingPO.supplierName} · Scan barcode dus/produk untuk menyorot item PO.`}
            catalogItems={activeReceivingPO.items.map((it) => {
              const invMeta = inventory.find((i) => i.sku === it.sku);
              const profile = getEnterpriseSkuProfile(
                it.sku,
                invMeta?.category || 'produce',
                invMeta?.unit || 'pcs'
              );
              return {
                sku: it.sku,
                productName: it.productName,
                unit: invMeta?.unit || 'pcs',
                barcode: invMeta?.barcode,
                outerBoxBarcode: profile.outerBoxBarcode,
                binLocation: activeReceivingPO.warehouseZoneId || profile.defaultBinLocation,
                currentCount: receivingItemsState[it.sku]?.quantityReceived ?? 0,
                maxAllowedQty: it.remainingBackorder,
              };
            })}
            onCaptureScan={({ code }) => {
              const q = code.trim().toLowerCase();
              const poItem = activeReceivingPO.items.find((it) => {
                const invMeta = inventory.find((i) => i.sku === it.sku);
                const profile = getEnterpriseSkuProfile(
                  it.sku,
                  invMeta?.category || 'produce',
                  invMeta?.unit || 'pcs'
                );
                return (
                  it.sku.toLowerCase() === q ||
                  (invMeta?.barcode && invMeta.barcode.toLowerCase() === q) ||
                  (profile.outerBoxBarcode && profile.outerBoxBarcode.toLowerCase() === q)
                );
              });

              if (!poItem) {
                return {
                  ok: false,
                  title: 'Barcode Tidak Terdaftar di PO',
                  detail: `Kode "${code}" tidak ada pada ${formatPoRef(activeReceivingPO.id)}`,
                };
              }

              setHighlightedGrSku(poItem.sku);
              onShowToast(
                'Item PO Cocok',
                `${poItem.productName} (${poItem.sku}) — Isi Qty Diterima / Expired Date (Sisa PO: ${poItem.remainingBackorder}).`
              );
              window.setTimeout(() => {
                grRowRefs.current[poItem.sku]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                grQtyInputRefs.current[poItem.sku]?.focus();
                grQtyInputRefs.current[poItem.sku]?.select();
              }, 120);
              window.setTimeout(() => {
                setHighlightedGrSku((prev) => (prev === poItem.sku ? null : prev));
              }, 4500);

              return {
                ok: true,
                title: `${poItem.productName} (${poItem.sku})`,
                detail: `Sisa PO: ${poItem.remainingBackorder} · Zona: ${activeReceivingPO.warehouseZoneId || 'WH-JKT-SEN-COLD'}`,
                closeAfter: true,
              };
            }}
          />
        </Suspense>
      )}
      {/* MODAL: OPERATIONAL OPEN-PO PICKER FOR WAREHOUSE (+ Catat GR, ZERO PRICES) */}
      {isPoPickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div
              data-testid="wh-open-po-picker-modal"
              className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold">{tp.selectPoModalTitle}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tp.selectPoModalSubtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPoPickerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A312A]">
                {openDeliverablePOs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {tp.emptyOpenPo}
                  </div>
                ) : (
                  openDeliverablePOs.map((po) => {
                    const remainingUnits = po.items.reduce(
                      (s, it) => s + Math.max(0, it.remainingBackorder ?? (it.orderedQuantity - (it.receivedQuantity || 0))),
                      0
                    );
                    return (
                      <div
                        key={po.id}
                        className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#0B1714]/50"
                      >
                        <div className="min-w-0 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">{po.id}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                              {formatNumber(remainingUnits)} {tp.itemsRemainingLabel}
                            </span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {po.supplierName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {po.storeName} · {po.items.length} SKU
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPoPickerOpen(false);
                            openReceivingModal(po);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>{tp.selectPoReceiveBtn}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SLIDE-OVER INSPECTOR: GOODS RECEIPT DETAIL DRAWER */}
      {inspectedGr &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end bg-black/45 backdrop-blur-[1px]">
            <div className="flex-1" onClick={() => setInspectedGr(null)} />
            <div
              data-testid="proc-gr-inspector"
              className={`w-full max-w-md h-full flex flex-col border-l shadow-2xl ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                    {tp.inspectorTitle} · {inspectedGr.id}
                  </div>
                  <h3 className="text-sm font-bold truncate mt-0.5">{inspectedGr.vendorName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedGr(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className={`p-3.5 rounded-xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tp.inspectorDeliverySection}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tp.colSuratJalan}</span>
                    <span className="font-mono font-bold">{inspectedGr.deliveryNoteNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tp.colPoRef}</span>
                    <span className="font-mono font-semibold">{inspectedGr.poId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tp.colVendorBranch}</span>
                    <span className="font-semibold text-right">{inspectedGr.storeName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tp.colOfficerTemp}</span>
                    <span className="font-medium">{inspectedGr.receivedBy}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{dict.common.date}</span>
                    <span className="font-mono">{new Date(inspectedGr.receivedAt).toLocaleString(dateLocale)}</span>
                  </div>
                </div>

                {/* Received Items (Zero prices for WAREHOUSE) */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tp.inspectorItemsSection} ({inspectedGr.items.length})
                  </div>
                  <div className="space-y-1.5">
                    {inspectedGr.items.map((item, idx) => (
                      <div
                        key={`${item.sku}-${idx}`}
                        className={`p-3 rounded-xl border space-y-1 ${isLight ? 'bg-white border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.productName}
                          </span>
                          <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 whitespace-nowrap">
                            +{formatNumber(item.quantityReceived)} {dict.common.units}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>{item.sku}{item.batchNumber ? ` · ${item.batchNumber}` : ''}</span>
                          {typeof item.tempCheckCelsius === 'number' && (
                            <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                              <Thermometer className="w-3 h-3" />
                              {item.tempCheckCelsius}°C
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Accounting Reference — Strictly Hidden for WAREHOUSE */}
                {!isWarehouseRole && (
                  <div className={`p-3.5 rounded-xl border space-y-1.5 ${isLight ? 'bg-emerald-50/40 border-emerald-200' : 'bg-emerald-950/20 border-emerald-800/50'}`}>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                      {tp.inspectorAccountingSection}
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-500">{tp.colGlVoucher}</span>
                      <span className="font-bold">{inspectedGr.glEntryId || 'GLE-Posted'}</span>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintGrSlip(inspectedGr)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] text-white font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{tp.actionPrintGr}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* POST-GR INSTANT PRINT RECEIPT BAR (FOR IMMEDIATE DRIVER SIGN-OFF) */}
      {lastRecordedGr && typeof document !== 'undefined' && createPortal(
        <div className="fixed bottom-4 right-4 z-[95] max-w-md w-[calc(100vw-2rem)] rounded-2xl border border-emerald-300 dark:border-emerald-700/70 bg-white dark:bg-[#0B1714] shadow-2xl p-4 flex items-center justify-between gap-3 gm-toast-enter">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{lastRecordedGr.id} · {tp.statusVerified}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
              {lastRecordedGr.deliveryNoteNumber} · {lastRecordedGr.vendorName}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="post-gr-print-btn"
              onClick={() => {
                setPrintingGr(lastRecordedGr);
                setLastRecordedGr(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tp.receiveSuccessPrintCta}</span>
            </button>
            <button
              type="button"
              onClick={() => setLastRecordedGr(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
              aria-label={dict.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* MASTER SUPPLIER DIRECTORY & CREATE/EDIT MODAL */}
      {isSupplierModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
            onClick={() => setIsSupplierModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto gm-modal-pop ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-bold flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                    <span>{tp.supModalTitle} ({masterSuppliers.length})</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tp.supModalSubtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Create / Edit Form */}
                <form
                  onSubmit={handleSaveSupplier}
                  className={`lg:col-span-5 p-4 rounded-xl border space-y-3 ${
                    isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#1A312A]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                      {editingSupplier ? `${tp.supFormEditPrefix} (${editingSupplier.code})` : tp.supFormAddNew}
                    </span>
                    {editingSupplier && (
                      <button
                        type="button"
                        onClick={resetSupplierForm}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        {tp.supFormCancelEdit}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldNameLabel}</label>
                      <input
                        type="text"
                        required
                        value={supFormName}
                        onChange={(e) => setSupFormName(e.target.value)}
                        placeholder={tp.supFieldNamePlaceholder}
                        className={`w-full px-3 py-2 rounded-xl border text-xs ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldCodeLabel}</label>
                      <input
                        type="text"
                        value={supFormCode}
                        onChange={(e) => setSupFormCode(e.target.value.toUpperCase())}
                        placeholder={tp.supFieldCodePlaceholder}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-mono uppercase ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldPhoneLabel}</label>
                      <input
                        type="text"
                        value={supFormPhone}
                        onChange={(e) => setSupFormPhone(e.target.value)}
                        placeholder={tp.supFieldPhonePlaceholder}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldEmailLabel}</label>
                      <input
                        type="email"
                        value={supFormEmail}
                        onChange={(e) => setSupFormEmail(e.target.value)}
                        placeholder={tp.supFieldEmailPlaceholder}
                        className={`w-full px-3 py-2 rounded-xl border text-xs ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldNpwpLabel}</label>
                      <input
                        type="text"
                        value={supFormNpwp}
                        onChange={(e) => setSupFormNpwp(e.target.value)}
                        placeholder={tp.supFieldNpwpPlaceholder}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{tp.supFieldTermsLabel}</label>
                      <select
                        value={supFormTerms}
                        onChange={(e) =>
                          setSupFormTerms(e.target.value as SupplierMasterRecord['defaultPaymentTerms'])
                        }
                        className={`w-full px-3 py-2 rounded-xl border text-xs ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                        }`}
                      >
                        <option value="COD">COD</option>
                        <option value="Net 7">Net 7</option>
                        <option value="Net 14">Net 14</option>
                        <option value="Net 30">Net 30</option>
                        <option value="Net 60">Net 60</option>
                        <option value="Advance Payment">Advance Payment</option>
                      </select>
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block text-[11px] font-semibold mb-1">{tp.supFieldAddressLabel}</label>
                    <input
                      type="text"
                      value={supFormAddress}
                      onChange={(e) => setSupFormAddress(e.target.value)}
                      placeholder={tp.supFieldAddressPlaceholder}
                      className={`w-full px-3 py-2 rounded-xl border text-xs ${
                        isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                      }`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={supFormConsignment}
                        onChange={(e) => setSupFormConsignment(e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{tp.supCheckConsignment}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={supFormActive}
                        onChange={(e) => setSupFormActive(e.target.checked)}
                        className="w-4 h-4 rounded text-[#0F4C3A]"
                      />
                      <span>{tp.supCheckActive}</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSupplier}
                    className="w-full py-2.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingSupplier
                      ? tp.supBtnSaving
                      : editingSupplier
                      ? tp.supBtnSaveEdit
                      : tp.supBtnRegister}
                  </button>
                </form>

                {/* Registered Suppliers List */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={supplierSearch}
                        onChange={(e) => setSupplierSearch(e.target.value)}
                        placeholder={tp.supSearchPlaceholder}
                        className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs ${
                          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#06100D] border-[#1A312A] text-slate-100'
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadMasterSuppliers()}
                      disabled={isLoadingSuppliers}
                      className={`p-2 rounded-xl border cursor-pointer ${
                        isLight ? 'bg-white border-slate-300 hover:bg-slate-50' : 'bg-[#06100D] border-[#1A312A] hover:bg-[#132822]'
                      }`}
                      title={tp.supRefreshTitle}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSuppliers ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {masterSuppliers
                      .filter((s) => {
                        const q = supplierSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          s.name.toLowerCase().includes(q) ||
                          s.code.toLowerCase().includes(q) ||
                          (s.phone || '').toLowerCase().includes(q) ||
                          (s.email || '').toLowerCase().includes(q)
                        );
                      })
                      .map((sup) => (
                        <div
                          key={sup.id}
                          className={`p-3 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                            isLight ? 'bg-white border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0B1714] text-slate-600 dark:text-slate-300">
                                {sup.code}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-slate-100">{sup.name}</span>
                              {sup.isConsignment && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                  {tp.supBadgeConsignment}
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  sup.isActive !== false
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                                }`}
                              >
                                {sup.isActive !== false ? tp.supBadgeActive : tp.supBadgeInactive}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {tp.supTermsPrefix} <strong>{sup.defaultPaymentTerms}</strong>
                              {sup.phone ? ` · ${sup.phone}` : ''}
                              {sup.email ? ` · ${sup.email}` : ''}
                              {sup.npwpNik ? ` · NPWP/NIK: ${sup.npwpNik}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openSupplierModal(sup)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                              isLight ? 'bg-white border-slate-300 hover:bg-slate-50' : 'bg-[#0B1714] border-slate-700 hover:bg-[#132822]'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{tp.supBtnEdit}</span>
                          </button>
                        </div>
                      ))}
                    {masterSuppliers.length === 0 && (
                      <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-300 dark:border-[#1A312A] rounded-xl">
                        {tp.supEmptyList}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* DEDICATED GOODS RECEIPT PRINT PREVIEW & PRINT ENGINE (A4 & 80MM THERMAL) */}
      <GoodsReceiptPrintModal
        gr={printingGr}
        linkedPo={printingGr ? purchaseOrders.find((p) => p.id === printingGr.poId) || null : null}
        isWarehouseRole={isWarehouseRole}
        theme={theme}
        onClose={() => setPrintingGr(null)}
      />
    </div>
  );
};
