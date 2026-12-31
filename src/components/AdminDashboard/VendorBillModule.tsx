import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  VendorBill,
  VendorBillStatus,
  VendorBillPaymentStatus,
  VendorBillPaymentMethod,
  PurchaseOrder,
  GoodsReceiptRecord,
  SupportedCurrency,
  VendorCreditNote,
  StaffShiftSession,
  VendorBillBridgeTarget,
  VendorBillPoPrefillResponse,
} from '../../types/index.ts';
import { formatIDR } from '../../utils/formatters';
import { apiClient } from '../../services/apiClient';
import { isOwnerRoleCode, normalizeEnterpriseRole } from '../../utils/rbac';
import { usePrint } from '../../context/PrintContext';
import { useI18n } from '../../i18n/I18nContext';
import { CurrencyIdrInput, QuantityInput } from '../common/NumericInputs';
import {
  FileText,
  Search,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  DollarSign,
  Building2,
  Calendar,
  CreditCard,
  Printer,
  X,
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
  Percent,
  TrendingDown,
  Check,
  Eye,
  FileCheck,
  Sparkles,
  Receipt,
  Truck,
  ExternalLink,
  RotateCcw,
  Ban,
  HelpCircle,
} from 'lucide-react';

const FX_RATES: Record<SupportedCurrency, { symbol: string; rate: number; label: string }> = {
  IDR: { symbol: 'Rp', rate: 1, label: 'IDR (Base)' },
  USD: { symbol: '$', rate: 16000, label: 'USD ($)' },
  EUR: { symbol: '€', rate: 17200, label: 'EUR (€)' },
  AUD: { symbol: 'A$', rate: 10400, label: 'AUD (A$)' },
};

interface VendorBillModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  vendorBills: VendorBill[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceiptRecord[];
  onRefreshData: () => void;
  onShowToast: (title: string, message: string) => void;
  // If opened directly with a preselected PO or GR for quick creation:
  initialPreselectedPoId?: string;
  initialPreselectedGrId?: string;
  activeStaffSession?: StaffShiftSession | null;
  bridgeTarget?: VendorBillBridgeTarget | null;
  onClearBridgeTarget?: () => void;
  onNavigateToProcurementDoc?: (subTab: 'pr' | 'po' | 'gr', docId: string) => void;
}

export const VendorBillModule: React.FC<VendorBillModuleProps> = ({
  theme,
  selectedStore,
  vendorBills,
  purchaseOrders,
  goodsReceipts,
  onRefreshData,
  onShowToast,
  initialPreselectedPoId,
  initialPreselectedGrId,
  activeStaffSession,
  bridgeTarget,
  onClearBridgeTarget,
  onNavigateToProcurementDoc,
}) => {
  const isLight = theme === 'light';
  const { triggerPrint } = usePrint();
  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canCreateVendorBill = activeStaffSession?.modulePermissions
    ? Boolean(
        isOwnerRoleCode(activeStaffSession.roleCode) ||
          (activeStaffSession.modulePermissions.accounting?.view &&
            activeStaffSession.modulePermissions.accounting?.canAccessAP &&
            activeStaffSession.modulePermissions.accounting?.create)
      )
    : ['admin', 'coo', 'super_admin'].includes(canonicalRole);
  const canApprovePayVoidBill = activeStaffSession?.modulePermissions
    ? Boolean(
        isOwnerRoleCode(activeStaffSession.roleCode) ||
          (activeStaffSession.modulePermissions.accounting?.view &&
            activeStaffSession.modulePermissions.accounting?.canAccessAP &&
            activeStaffSession.modulePermissions.accounting?.approve)
      )
    : ['admin', 'coo', 'super_admin'].includes(canonicalRole);

  const { t } = useI18n();

  // State Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID' | 'APPROVED' | 'VARIANCE'>('ALL');
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrency | 'ALL'>('ALL');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(Boolean(initialPreselectedPoId || initialPreselectedGrId));
  const [selectedBillForDetail, setSelectedBillForDetail] = useState<VendorBill | null>(null);
  const [highlightedBillId, setHighlightedBillId] = useState<string | null>(null);
  const [billToPay, setBillToPay] = useState<VendorBill | null>(null);
  const [billToVoid, setBillToVoid] = useState<VendorBill | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState<string>('Cancelled / Duplicate supplier invoice');
  const [isVoidingBill, setIsVoidingBill] = useState<boolean>(false);

  // Return-to-Vendor (RTV) Credit Notes state
  const [vendorCreditNotes, setVendorCreditNotes] = useState<VendorCreditNote[]>([]);
  const [isApplyingCreditNote, setIsApplyingCreditNote] = useState<string | null>(null);

  const loadCreditNotes = async () => {
    try {
      const data = await apiClient.getVendorCreditNotes();
      setVendorCreditNotes(data);
    } catch {}
  };

  useEffect(() => {
    loadCreditNotes();
  }, []);

  const handleApplyCreditNote = async (creditNoteId: string, billId: string) => {
    setIsApplyingCreditNote(creditNoteId);
    try {
      await apiClient.applyCreditNoteToBill(creditNoteId, billId);
      const targetNote = vendorCreditNotes.find((c) => c.creditNoteId === creditNoteId);
      const creditAmt = targetNote ? targetNote.totalCreditIDR : 0;

      onShowToast(
        'RTV Credit Note Applied',
        `Successfully applied ${creditNoteId} (${formatIDR(creditAmt)}) deduction to bill. Remaining balance reduced.`
      );

      setVendorCreditNotes((prev) =>
        prev.map((cn) =>
          cn.creditNoteId === creditNoteId
            ? { ...cn, status: 'applied_to_bill', appliedToBillId: billId }
            : cn
        )
      );

      if (billToPay && billToPay.id === billId) {
        const newDue = Math.max(0, billToPay.remainingDue - creditAmt);
        setBillToPay({
          ...billToPay,
          remainingDue: newDue,
          amountPaid: billToPay.amountPaid + creditAmt,
        });
        setPayAmountInput(newDue);
      }
      onRefreshData();
    } catch (err) {
      onShowToast('Offset Failed', String(err));
    } finally {
      setIsApplyingCreditNote(null);
    }
  };

  // Form State for Creating Vendor Bill
  const [selectedPoId, setSelectedPoId] = useState<string>(initialPreselectedPoId || '');
  const [selectedGrId, setSelectedGrId] = useState<string>(initialPreselectedGrId || '');
  const [selectedGrIds, setSelectedGrIds] = useState<string[]>(initialPreselectedGrId ? [initialPreselectedGrId] : []);
  const [poPrefill, setPoPrefill] = useState<VendorBillPoPrefillResponse | null>(null);
  const [isLoadingPrefill, setIsLoadingPrefill] = useState<boolean>(false);
  const [invoiceNumberInput, setInvoiceNumberInput] = useState<string>('');
  const [billDateInput, setBillDateInput] = useState<string>(new Date().toISOString().split('T')[0]);
  const [paymentTermsInput, setPaymentTermsInput] = useState<'COD' | 'Net 7' | 'Net 14' | 'Net 30' | 'Net 60'>('Net 30');
  const [currencyInput, setCurrencyInput] = useState<SupportedCurrency>('IDR');
  const [taxPercentInput, setTaxPercentInput] = useState<number>(11);
  const [billNotesInput, setBillNotesInput] = useState<string>('');
  const [isNonCreditableVatInput, setIsNonCreditableVatInput] = useState<boolean>(false);
  const [autoApproveInput, setAutoApproveInput] = useState<boolean>(canApprovePayVoidBill);
  const [isSubmittingBill, setIsSubmittingBill] = useState(false);

  useEffect(() => {
    setAutoApproveInput(canApprovePayVoidBill);
  }, [canApprovePayVoidBill]);

  // Line items state for draft bill creation
  const [itemBilledOverrides, setItemBilledOverrides] = useState<
    Record<string, { billedQty: number; unitCost: number; notes: string }>
  >({});

  // Payment Form State
  const [payAmountInput, setPayAmountInput] = useState<number>(0);
  const [payMethodInput, setPayMethodInput] = useState<VendorBillPaymentMethod>('BANK_TRANSFER');
  const [payRefInput, setPayRefInput] = useState<string>('');
  const [payNotesInput, setPayNotesInput] = useState<string>('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [approvingBillId, setApprovingBillId] = useState<string | null>(null);

  // Auto-populate when PO / GR changes in Create Modal
  const activeSelectedPO = useMemo(() => {
    return purchaseOrders.find((p) => p.id === selectedPoId) || null;
  }, [purchaseOrders, selectedPoId]);

  const activeSelectedGR = useMemo(() => {
    return goodsReceipts.find((g) => g.id === (selectedGrIds[0] || selectedGrId)) || null;
  }, [goodsReceipts, selectedGrIds, selectedGrId]);

  // When PO is chosen, list its GRs
  const availableGRsForPO = useMemo(() => {
    if (!selectedPoId) return goodsReceipts;
    return goodsReceipts.filter((g) => g.poId === selectedPoId);
  }, [goodsReceipts, selectedPoId]);

  const loadPoPrefill = async (poId: string, preferredGrIds?: string[]) => {
    if (!poId) {
      setPoPrefill(null);
      return;
    }
    setIsLoadingPrefill(true);
    try {
      const prefill = await apiClient.getVendorBillPoPrefill(poId);
      setPoPrefill(prefill);
      setTaxPercentInput(prefill.suggestedTaxPercent ?? 11);
      const unbilledIds = prefill.unbilledGrs.map((g) => g.grId);
      let nextGrIds: string[] = [];
      if (preferredGrIds && preferredGrIds.length > 0) {
        nextGrIds = preferredGrIds.filter((id) => unbilledIds.includes(id));
      }
      if (nextGrIds.length === 0) {
        nextGrIds = unbilledIds;
      }
      if (nextGrIds.length === 0) {
        const fallback = goodsReceipts.filter((g) => g.poId === poId).map((g) => g.id);
        nextGrIds = preferredGrIds?.length ? preferredGrIds : fallback.slice(0, 1);
      }
      setSelectedGrIds(nextGrIds);
      setSelectedGrId(nextGrIds[0] || '');
    } catch {
      setPoPrefill(null);
      const matchingGrs = goodsReceipts.filter((g) => g.poId === poId);
      const nextIds =
        preferredGrIds && preferredGrIds.length > 0
          ? preferredGrIds
          : matchingGrs.length > 0
          ? [matchingGrs[0].id]
          : [];
      setSelectedGrIds(nextIds);
      setSelectedGrId(nextIds[0] || '');
    } finally {
      setIsLoadingPrefill(false);
    }
  };

  const handleSelectPO = (poId: string) => {
    setSelectedPoId(poId);
    setItemBilledOverrides({});
    const matchingGrs = goodsReceipts.filter((g) => g.poId === poId);
    const defaultGrIds = matchingGrs.length > 0 ? [matchingGrs[0].id] : [];
    setSelectedGrIds(defaultGrIds);
    setSelectedGrId(defaultGrIds[0] || '');
    void loadPoPrefill(poId);
  };

  const handleToggleGrSelection = (grId: string) => {
    setItemBilledOverrides({});
    setSelectedGrIds((prev) => {
      const next = prev.includes(grId) ? prev.filter((id) => id !== grId) : [...prev, grId];
      setSelectedGrId(next[0] || '');
      return next;
    });
  };

  useEffect(() => {
    if (initialPreselectedPoId || initialPreselectedGrId) {
      const targetPo =
        initialPreselectedPoId ||
        goodsReceipts.find((g) => g.id === initialPreselectedGrId)?.poId ||
        '';
      if (targetPo) {
        setSelectedPoId(targetPo);
        const prefGrs = initialPreselectedGrId ? [initialPreselectedGrId] : undefined;
        void loadPoPrefill(targetPo, prefGrs);
      }
      setItemBilledOverrides({});
      setIsCreateModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPreselectedPoId, initialPreselectedGrId]);

  useEffect(() => {
    if (!bridgeTarget) return;
    if (bridgeTarget.mode === 'view' && bridgeTarget.billId) {
      setStatusFilter('ALL');
      setDisplayCurrency('ALL');
      setSearchQuery('');
      const targetBill =
        vendorBills.find((b) => b.id === bridgeTarget.billId || b.billNumber === bridgeTarget.billId) || null;
      if (targetBill) {
        setHighlightedBillId(targetBill.id);
        setSelectedBillForDetail(targetBill);
        window.setTimeout(() => {
          const rowEl = document.querySelector(`tr[data-bill-id="${targetBill.id}"]`);
          rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
        window.setTimeout(() => setHighlightedBillId(null), 4500);
      } else {
        onShowToast('Vendor Bill Not Found', `Bill ${bridgeTarget.billId} is not available in current scope.`);
      }
      onClearBridgeTarget?.();
      return;
    }
    if (bridgeTarget.mode === 'create') {
      const targetPo =
        bridgeTarget.poId ||
        (bridgeTarget.grId ? goodsReceipts.find((g) => g.id === bridgeTarget.grId)?.poId : '') ||
        '';
      if (targetPo) {
        setSelectedPoId(targetPo);
        const prefGrs =
          bridgeTarget.grIds && bridgeTarget.grIds.length > 0
            ? bridgeTarget.grIds
            : bridgeTarget.grId
            ? [bridgeTarget.grId]
            : undefined;
        setItemBilledOverrides({});
        setIsCreateModalOpen(true);
        void loadPoPrefill(targetPo, prefGrs);
      }
      onClearBridgeTarget?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridgeTarget?.triggerNonce]);

  const grItemMetricsBySku = useMemo(() => {
    const map: Record<string, { receivedQty: number; unbilledQty: number }> = {};
    if (!activeSelectedPO) return map;
    const effectiveGrIds = selectedGrIds.length > 0 ? selectedGrIds : selectedGrId ? [selectedGrId] : [];
    const selectedGrSet = new Set(effectiveGrIds);
    const matchingPrefillGrs =
      poPrefill && poPrefill.poId === activeSelectedPO.id
        ? poPrefill.unbilledGrs.filter((g) => selectedGrSet.has(g.grId))
        : [];
    for (const poItem of activeSelectedPO.items) {
      let receivedQty = 0;
      let unbilledQty = 0;
      if (matchingPrefillGrs.length > 0) {
        for (const pgr of matchingPrefillGrs) {
          const line = pgr.items.find((x) => x.sku === poItem.sku);
          if (line) {
            receivedQty += line.receivedQty;
            unbilledQty += line.unbilledQty;
          }
        }
      } else {
        for (const gr of goodsReceipts) {
          if (!selectedGrSet.has(gr.id)) continue;
          const grLine = gr.items.find((g) => g.sku === poItem.sku);
          if (grLine) {
            receivedQty += grLine.quantityReceived;
            unbilledQty += grLine.quantityReceived;
          }
        }
      }
      map[poItem.sku] = { receivedQty, unbilledQty };
    }
    return map;
  }, [activeSelectedPO, selectedGrIds, selectedGrId, poPrefill, goodsReceipts]);

  const draftTotals = useMemo(() => {
    if (!activeSelectedPO) return { subtotal: 0, taxAmount: 0, grandTotal: 0, grandTotalIDR: 0 };
    const hasSelectedGrs = selectedGrIds.length > 0 || Boolean(selectedGrId);
    const subtotal = activeSelectedPO.items.reduce((sum, it) => {
      const metrics = grItemMetricsBySku[it.sku];
      const defaultQty = hasSelectedGrs ? (metrics ? metrics.unbilledQty : 0) : it.orderedQuantity;
      const override = itemBilledOverrides[it.sku];
      const billedQty = override !== undefined ? override.billedQty : defaultQty;
      const defaultCost = currencyInput === 'IDR' ? it.unitCost : it.unitCost / FX_RATES[currencyInput].rate;
      const unitCost = override !== undefined ? override.unitCost : defaultCost;
      return sum + billedQty * unitCost;
    }, 0);
    const taxAmount =
      currencyInput === 'IDR'
        ? Math.round(subtotal * (taxPercentInput / 100))
        : Math.round(subtotal * (taxPercentInput / 100) * 100) / 100;
    const grandTotal = subtotal + taxAmount;
    const grandTotalIDR = Math.round(grandTotal * (FX_RATES[currencyInput]?.rate || 1));
    return { subtotal, taxAmount, grandTotal, grandTotalIDR };
  }, [activeSelectedPO, selectedGrIds, selectedGrId, grItemMetricsBySku, itemBilledOverrides, currencyInput, taxPercentInput]);

  // Format currency helper
  const formatAmount = (amount: number, curr: SupportedCurrency) => {
    if (curr === 'IDR') return formatIDR(amount);
    const info = FX_RATES[curr] || FX_RATES.USD;
    return `${info.symbol}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Filtered Bills List
  const filteredBills = useMemo(() => {
    return vendorBills.filter((bill) => {
      // Store filter
      if (selectedStore !== 'CONSOLIDATED' && bill.storeId !== selectedStore) {
        return false;
      }
      // Status filter
      if (statusFilter === 'UNPAID') {
        if (bill.paymentStatus !== 'UNPAID' && bill.paymentStatus !== 'PARTIALLY_PAID') return false;
      } else if (statusFilter === 'PAID') {
        if (bill.paymentStatus !== 'PAID') return false;
      } else if (statusFilter === 'APPROVED') {
        if (bill.status !== 'APPROVED') return false;
      } else if (statusFilter === 'VARIANCE') {
        if (bill.status !== 'PRICE_VARIANCE' && bill.status !== 'QTY_VARIANCE') return false;
      }
      // Currency filter
      if (displayCurrency !== 'ALL' && bill.currency !== displayCurrency) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesBill = bill.billNumber.toLowerCase().includes(q) || bill.id.toLowerCase().includes(q);
        const matchesSupplier = bill.supplierName.toLowerCase().includes(q);
        const matchesPo = bill.poId.toLowerCase().includes(q);
        const matchesGr = bill.goodsReceiptId.toLowerCase().includes(q);
        return matchesBill || matchesSupplier || matchesPo || matchesGr;
      }
      return true;
    });
  }, [vendorBills, selectedStore, statusFilter, displayCurrency, searchQuery]);

  // Aggregate KPIs
  const stats = useMemo(() => {
    let totalApIDR = 0;
    let unpaidCount = 0;
    let paidTotalIDR = 0;
    let varianceCount = 0;
    let activeBillCount = 0;

    vendorBills.forEach((b) => {
      if (selectedStore === 'CONSOLIDATED' || b.storeId === selectedStore) {
        if (b.status === 'VOID') return;
        activeBillCount += 1;
        if (b.paymentStatus === 'UNPAID' || b.paymentStatus === 'PARTIALLY_PAID') {
          totalApIDR += b.remainingDue * b.exchangeRate;
          unpaidCount += 1;
        }
        if (b.paymentStatus === 'PAID') {
          paidTotalIDR += b.grandTotalIDR;
        }
        if (b.status === 'PRICE_VARIANCE' || b.status === 'QTY_VARIANCE') {
          varianceCount += 1;
        }
      }
    });

    return { totalApIDR, unpaidCount, paidTotalIDR, varianceCount, activeBillCount };
  }, [vendorBills, selectedStore]);

  // Handle Create Vendor Bill
  const handleCreateVendorBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingBill) return;
    const effectiveGrIds = selectedGrIds.length > 0 ? selectedGrIds : selectedGrId ? [selectedGrId] : [];
    const primaryGrId = effectiveGrIds[0] || '';
    if (!selectedPoId || !primaryGrId || !invoiceNumberInput.trim()) {
      onShowToast('Missing Fields', 'Please select a PO, at least one Goods Receipt, and provide the Supplier Invoice Number.');
      return;
    }

    setIsSubmittingBill(true);
    try {
      const itemsPayload = (activeSelectedPO?.items || []).map((poItem) => {
        const metrics = grItemMetricsBySku[poItem.sku];
        const defaultQty = metrics ? metrics.unbilledQty : poItem.orderedQuantity;
        const defaultCost = currencyInput === 'IDR' ? poItem.unitCost : poItem.unitCost / FX_RATES[currencyInput].rate;

        const override = itemBilledOverrides[poItem.sku];
        return {
          sku: poItem.sku,
          productName: poItem.productName,
          billedQuantity: override ? override.billedQty : defaultQty,
          unitCost: override ? override.unitCost : defaultCost,
          notes: override ? override.notes : '',
        };
      });

      const selectedGrObjs = goodsReceipts.filter((g) => effectiveGrIds.includes(g.id));
      const combinedSjNotes = selectedGrObjs
        .map((g) => g.deliveryNoteNumber)
        .filter(Boolean)
        .join(', ');

      const res = await apiClient.createVendorBill({
        billNumber: invoiceNumberInput.trim(),
        poId: selectedPoId,
        goodsReceiptId: primaryGrId,
        linkedGrIds: effectiveGrIds,
        supplierName: activeSelectedPO?.supplierName,
        supplierContact: activeSelectedPO?.supplierContact,
        storeId: activeSelectedPO?.storeId,
        storeName: activeSelectedPO?.storeName,
        deliveryNoteNumber: combinedSjNotes || activeSelectedGR?.deliveryNoteNumber,
        billDate: billDateInput,
        paymentTerms: paymentTermsInput,
        currency: currencyInput,
        exchangeRate: FX_RATES[currencyInput].rate,
        items: itemsPayload,
        taxPercent: taxPercentInput,
        isNonCreditableVat: isNonCreditableVatInput,
        notes: billNotesInput.trim(),
        autoApprove: autoApproveInput,
      });

      if (res.success) {
        onShowToast(
          'Vendor Bill Created',
          res.message || `Bill #${res.vendorBill.id} successfully recorded and linked to Accounts Payable.`
        );
        setIsCreateModalOpen(false);
        setInvoiceNumberInput('');
        setBillNotesInput('');
        setIsNonCreditableVatInput(false);
        setItemBilledOverrides({});
        setPoPrefill(null);
        onRefreshData();
      }
    } catch (err: any) {
      onShowToast('Error Creating Bill', err.message || 'Failed to process vendor bill matching');
    } finally {
      setIsSubmittingBill(false);
    }
  };

  // Handle Approve Bill
  const handleApproveBill = async (billId: string) => {
    if (approvingBillId) return;
    setApprovingBillId(billId);
    try {
      const approverName = activeStaffSession?.userName || 'Finance Lead (ERP)';
      const res = await apiClient.approveVendorBill(billId, approverName);
      if (res.success) {
        onShowToast('Bill Approved', res.message || `Vendor Bill #${billId} approved and posted to General Ledger.`);
        await Promise.resolve(onRefreshData());
      }
    } catch (err: any) {
      await Promise.resolve(onRefreshData());
      onShowToast('Approval Failed', err.message || 'Could not approve bill');
    } finally {
      setApprovingBillId(null);
    }
  };

  // Handle Open Payment Modal
  const handleOpenPayment = (bill: VendorBill) => {
    setBillToPay(bill);
    setPayAmountInput(bill.remainingDue);
    setPayMethodInput('BANK_TRANSFER');
    setPayRefInput(`TRF-BCA-${Date.now().toString().slice(-6)}`);
    setPayNotesInput('');
  };

  // Submit Payment
  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingPayment || !billToPay || payAmountInput <= 0) return;

    setIsSubmittingPayment(true);
    try {
      const res = await apiClient.payVendorBill(billToPay.id, {
        amountPaid: payAmountInput,
        paymentMethod: payMethodInput,
        paymentReference: payRefInput.trim(),
        notes: payNotesInput.trim(),
      });

      if (res.success) {
        onShowToast('Payment Recorded', res.message || 'Vendor settlement successfully posted to General Ledger.');
        setBillToPay(null);
        await Promise.resolve(onRefreshData());
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/already paid|void|approval required/i.test(msg)) {
        setBillToPay(null);
      }
      await Promise.resolve(onRefreshData());
      onShowToast('Payment Error', msg || 'Failed to record payment');
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Void Vendor Bill w/ GL Reversal
  const handleConfirmVoidBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billToVoid || isVoidingBill) return;
    setIsVoidingBill(true);
    try {
      const res = await apiClient.voidVendorBill(billToVoid.id, voidReasonInput.trim() || 'Voided by Finance');
      onShowToast(
        'Vendor Bill Voided',
        res.message || `Bill #${billToVoid.billNumber} voided with reversing GL entries posted.`
      );
      setBillToVoid(null);
      await Promise.resolve(onRefreshData());
    } catch (err: any) {
      await Promise.resolve(onRefreshData());
      onShowToast('Void Failed', err.message || 'Could not void vendor bill');
    } finally {
      setIsVoidingBill(false);
    }
  };

  useEffect(() => {
    if (
      selectedStore !== 'CONSOLIDATED' &&
      billToPay &&
      billToPay.storeId &&
      billToPay.storeId !== selectedStore
    ) {
      setBillToPay(null);
    }
    if (
      selectedStore !== 'CONSOLIDATED' &&
      billToVoid &&
      billToVoid.storeId &&
      billToVoid.storeId !== selectedStore
    ) {
      setBillToVoid(null);
    }
  }, [selectedStore, billToPay, billToVoid]);

  return (
    <div className="space-y-2.5 min-w-0">
      {/* 1. Slim Single-Row Header (~40px) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2 className={`text-sm font-bold tracking-tight truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {t('compactModules.vendorBills.title')}
          </h2>
          <span
            className={`hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-md border whitespace-nowrap shrink-0 ${
              isLight
                ? 'bg-[#EFF4F1] text-[#0F4C3A] border-[#C4D2CB]'
                : 'bg-[#0F1F1B] text-emerald-300 border-[#1A312A]'
            }`}
          >
            {t('compactModules.vendorBills.badge3Way')}
          </span>
          <div className="relative group shrink-0">
            <button
              type="button"
              aria-label={t('compactModules.vendorBills.infoAria')}
              title={t('compactModules.vendorBills.infoTooltip')}
              className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                isLight ? 'text-[#5C7269] hover:bg-[#EFF4F1] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#132822] hover:text-slate-200'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <div
              role="tooltip"
              className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                isLight
                  ? 'bg-[#F8FAF9] border-[#C4D2CB] text-[#1A2822]'
                  : 'bg-[#0F1F1B] border-[#1A312A] text-slate-200'
              }`}
            >
              {t('compactModules.vendorBills.infoTooltip')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRefreshData}
            className={`h-7 w-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-[#EFF4F1] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
                : 'bg-[#0F1F1B] border-[#1A312A] text-slate-300 hover:bg-[#132822]'
            }`}
            title={t('compactModules.vendorBills.refreshTooltip')}
            aria-label={t('compactModules.vendorBills.refreshTooltip')}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {canCreateVendorBill && (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold bg-[#0F4C3A] hover:bg-[#0c3d2e] text-white inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{t('compactModules.vendorBills.newBillBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Compact 1-Row 4-Column KPI Strip (~54px) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div
          className={`py-2 px-3 rounded-xl border min-w-0 ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[10.5px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              {t('compactModules.vendorBills.kpiTotalAp')}
            </span>
            <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className={`text-sm sm:text-base font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {formatIDR(stats.totalApIDR)}
          </div>
          <div className={`text-[10.5px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {stats.unpaidCount} {t('compactModules.vendorBills.kpiTotalApSub')} · COA #2010
          </div>
        </div>

        <div
          className={`py-2 px-3 rounded-xl border min-w-0 ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[10.5px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              {t('compactModules.vendorBills.col3WayMatch')}
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <div className={`text-sm sm:text-base font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {stats.activeBillCount > 0
              ? `${Math.max(0, Math.round(((stats.activeBillCount - stats.varianceCount) / stats.activeBillCount) * 100))}%`
              : '100%'}
          </div>
          <div className={`text-[10.5px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            PO ↔ GR ↔ Bill
          </div>
        </div>

        <div
          className={`py-2 px-3 rounded-xl border min-w-0 ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[10.5px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              {t('compactModules.vendorBills.kpiVariance')}
            </span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
          <div className={`text-sm sm:text-base font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {stats.varianceCount}
          </div>
          <div className={`text-[10.5px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.vendorBills.kpiVarianceSub')}
          </div>
        </div>

        <div
          className={`py-2 px-3 rounded-xl border min-w-0 ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[10.5px] font-medium truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
              {t('compactModules.vendorBills.kpiSettled')}
            </span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className={`text-sm sm:text-base font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {formatIDR(stats.paidTotalIDR)}
          </div>
          <div className={`text-[10.5px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            {t('compactModules.vendorBills.kpiSettledSub')} · COA #1020
          </div>
        </div>
      </div>

      {/* 3. Compact Single-Row Filter & Search Toolbar */}
      <div
        className={`px-2.5 py-1.5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-2 ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
        }`}
      >
        <div
          className={`flex items-center gap-1 overflow-x-auto p-0.5 rounded-lg border ${
            isLight ? 'bg-[#EFF4F1] border-[#D1DCD6]' : 'bg-[#0F1F1B] border-[#1A312A]'
          }`}
        >
          {[
            { id: 'ALL', label: t('compactModules.vendorBills.filterAll') },
            { id: 'UNPAID', label: t('compactModules.vendorBills.filterUnpaid') },
            { id: 'APPROVED', label: t('compactModules.vendorBills.filterApproved') },
            { id: 'PAID', label: t('compactModules.vendorBills.filterPaid') },
            { id: 'VARIANCE', label: t('compactModules.vendorBills.filterVariance') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              className={`h-7 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? isLight
                    ? 'bg-[#0F4C3A] text-white'
                    : 'bg-emerald-700/90 text-white'
                  : isLight
                  ? 'text-[#4F635B] hover:text-[#1A2822]'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Currency Switcher */}
          <select
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value as any)}
            aria-label={t('compactModules.vendorBills.allCurrencies')}
            className={`h-7 px-2 rounded-lg border text-xs font-mono font-semibold transition-colors focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
              isLight ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822]' : 'bg-[#0F1F1B] border-[#1A312A] text-slate-200'
            }`}
          >
            <option value="ALL">{t('compactModules.vendorBills.allCurrencies')} (IDR)</option>
            <option value="IDR">IDR (Rp)</option>
          </select>

          {/* Search Box */}
          <div className="relative w-full sm:w-52">
            <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('compactModules.vendorBills.searchPlaceholder')}
              className={`w-full h-7 pl-8 pr-2.5 text-xs rounded-lg border transition-colors focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                isLight
                  ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]'
                  : 'bg-[#0F1F1B] border-[#1A312A] text-slate-100 placeholder:text-slate-500'
              }`}
            />
          </div>
        </div>
      </div>

      {/* 4. Compact Vendor Bills Table (Zero Clipping at 1366x768) */}
      <div
        className={`rounded-xl border overflow-hidden ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
        }`}
      >
        <div className="w-full overflow-x-auto">
          <table className="gm-compact-table w-full text-left text-xs">
            <thead>
              <tr
                className={`border-b text-[10px] uppercase font-semibold tracking-wider ${
                  isLight
                    ? 'border-[#D1DCD6] bg-[#EFF4F1] text-[#4F635B]'
                    : 'border-[#1A312A] bg-[#0F1F1B] text-slate-400'
                }`}
              >
                <th className="py-2 px-2 whitespace-nowrap">{t('compactModules.vendorBills.colBillInvoice')}</th>
                <th className="py-2 px-2 whitespace-nowrap">{t('compactModules.vendorBills.colVendorBranch')}</th>
                <th className="py-2 px-2 whitespace-nowrap">{t('compactModules.vendorBills.colLinkedPoGr')}</th>
                <th className="py-2 px-2 whitespace-nowrap">{t('compactModules.vendorBills.colDueDate')}</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">{t('compactModules.vendorBills.colAmount')}</th>
                <th className="py-2 px-2 text-center whitespace-nowrap">{t('compactModules.vendorBills.col3WayMatch')}</th>
                <th className="py-2 px-2 text-center whitespace-nowrap">{t('compactModules.vendorBills.colStatus')}</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">{t('compactModules.vendorBills.colActions')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-[#1A312A]'}`}>
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`py-8 text-center text-xs ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    <FileText className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
                    {t('compactModules.vendorBills.emptyRecords')}
                  </td>
                </tr>
              ) : (
                filteredBills.map((bill) => {
                  const isOverdue =
                    bill.status !== 'VOID' && bill.paymentStatus !== 'PAID' && new Date(bill.dueDate) < new Date();
                  const isVarianceBlocked =
                    bill.status === 'PRICE_VARIANCE' || bill.status === 'QTY_VARIANCE';

                  const linkedGrs =
                    bill.linkedGrIds && bill.linkedGrIds.length > 0
                      ? bill.linkedGrIds
                      : bill.goodsReceiptId
                      ? [bill.goodsReceiptId]
                      : [];
                  const isHighlighted = highlightedBillId === bill.id;

                  return (
                    <tr
                      key={bill.id}
                      data-bill-id={bill.id}
                      className={`gm-table-row transition-colors ${
                        isHighlighted
                          ? 'gm-selected-row'
                          : bill.status === 'VOID'
                          ? 'opacity-60 bg-[#EFF4F1]/60 dark:bg-[#0F1F1B]/60'
                          : ''
                      }`}
                    >
                      {/* Bill ID & Official Invoice Number */}
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <div className="font-mono font-bold gm-theme-link leading-tight">
                          {bill.id}
                        </div>
                        <div className={`text-[10px] font-mono leading-tight ${isLight ? 'text-[#2F443C]' : 'text-slate-300'}`}>
                          {bill.billNumber} · {bill.billDate}
                        </div>
                      </td>

                      {/* Vendor & Store */}
                      <td className="py-1.5 px-2 max-w-[155px]">
                        <div className={`font-semibold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                          {bill.supplierName}
                        </div>
                        <div className={`text-[10px] truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                          {bill.storeName}
                        </div>
                      </td>

                      {/* PO & GR Links */}
                      <td className="py-1.5 px-2 font-mono text-[10px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {onNavigateToProcurementDoc && purchaseOrders.some((p) => p.id === bill.poId) ? (
                            <button
                              type="button"
                              onClick={() => onNavigateToProcurementDoc('po', bill.poId)}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isLight
                                  ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                  : 'bg-sky-950/40 border-sky-800/60 text-sky-300 hover:bg-sky-900/60'
                              }`}
                              title={`Open ${bill.poId} in Procurement`}
                            >
                              {bill.poId}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          ) : (
                            <span className="text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap">{bill.poId}</span>
                          )}
                          <span className="text-slate-400">→</span>
                          {linkedGrs.map((grId) => {
                            const hasMatchingGr = goodsReceipts.some((g) => g.id === grId && g.poId === bill.poId);
                            if (onNavigateToProcurementDoc && hasMatchingGr) {
                              return (
                                <button
                                  key={grId}
                                  type="button"
                                  onClick={() => onNavigateToProcurementDoc('gr', grId)}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    isLight
                                      ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A] hover:bg-emerald-100'
                                      : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300 hover:bg-emerald-900/60'
                                  }`}
                                  title={`Open ${grId} in Procurement`}
                                >
                                  {grId}
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              );
                            }
                            return (
                              <span key={grId} className="text-slate-400 text-[9.5px] whitespace-nowrap">
                                {grId}
                              </span>
                            );
                          })}
                        </div>
                        {bill.deliveryNoteNumber && (
                          <div className={`text-[9.5px] truncate max-w-[140px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                            SJ: {bill.deliveryNoteNumber}
                          </div>
                        )}
                      </td>

                      {/* Due Date & Terms */}
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span
                            className={`font-mono text-[11.5px] font-medium tabular-nums ${
                              isOverdue ? 'text-rose-600 font-bold dark:text-rose-400' : isLight ? 'text-[#1A2822]' : 'text-slate-100'
                            }`}
                          >
                            {bill.dueDate}
                          </span>
                          {isOverdue && (
                            <span className="text-[9px] font-bold text-rose-500 uppercase">
                              Overdue
                            </span>
                          )}
                        </div>
                        <div className={`text-[10px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                          {bill.paymentTerms}
                        </div>
                      </td>

                      {/* Invoice Amount (Multi-currency & Statutory IDR) */}
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        <div className={`font-mono font-bold text-[11.5px] tabular-nums ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                          {formatAmount(bill.grandTotal, bill.currency)}
                        </div>
                        {bill.currency !== 'IDR' ? (
                          <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                            ≈ {formatIDR(bill.grandTotalIDR)}
                          </div>
                        ) : (
                          <div className={`text-[10px] ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                            {bill.taxPercent > 0 ? `Incl. ${bill.taxPercent}% PPN` : '0% Tax'}
                          </div>
                        )}
                      </td>

                      {/* 3-Way Match Status */}
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {bill.status === 'VOID' ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            <Ban className="w-3 h-3" />
                            <span>Voided</span>
                          </div>
                        ) : bill.status === 'MATCHED' || bill.status === 'APPROVED' || bill.status === 'PAID' ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            <span>Matched</span>
                          </div>
                        ) : bill.status === 'QTY_VARIANCE' ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            <span>Qty Variance</span>
                          </div>
                        ) : bill.status === 'PRICE_VARIANCE' ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            <span>Price Variance</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <span>Draft</span>
                          </div>
                        )}
                      </td>

                      {/* Payment Status */}
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {bill.status === 'VOID' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30">
                            Cancelled
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              bill.paymentStatus === 'PAID'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                : bill.paymentStatus === 'PARTIALLY_PAID'
                                ? 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/30'
                                : isOverdue
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                            }`}
                          >
                            {bill.paymentStatus === 'PAID'
                              ? 'Paid'
                              : bill.paymentStatus === 'PARTIALLY_PAID'
                              ? 'Partial'
                              : isOverdue
                              ? 'Past Due'
                              : 'Unpaid'}
                          </span>
                        )}
                        {bill.status !== 'VOID' && bill.paymentStatus === 'PARTIALLY_PAID' && (
                          <div className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                            Due: {formatAmount(bill.remainingDue, bill.currency)}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canApprovePayVoidBill && bill.status !== 'APPROVED' && bill.status !== 'PAID' && bill.status !== 'VOID' && (
                            <button
                              type="button"
                              disabled={approvingBillId === bill.id}
                              onClick={() => handleApproveBill(bill.id)}
                              className="h-7 px-2 rounded-md text-[11px] font-semibold bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                              title={isVarianceBlocked ? 'Override Variance & Approve 3-Way Match' : 'Approve 3-Way Match & Post to GL'}
                            >
                              {approvingBillId === bill.id ? '...' : t('compactModules.vendorBills.btnApprove')}
                            </button>
                          )}

                          {canApprovePayVoidBill &&
                            bill.paymentStatus !== 'PAID' &&
                            bill.status !== 'VOID' &&
                            (bill.status === 'APPROVED' || bill.status === 'PARTIALLY_PAID' || isVarianceBlocked) && (
                            isVarianceBlocked ? (
                              <span
                                className="h-7 px-2 rounded-md inline-flex items-center text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-not-allowed whitespace-nowrap"
                                title="3-Way Match variance detected. Approve or resolve discrepancy before disbursement."
                              >
                                Pay Locked
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenPayment(bill)}
                                className="h-7 px-2 rounded-md text-[11px] font-semibold bg-[#0F4C3A] text-white hover:bg-[#0c3d2e] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {t('compactModules.vendorBills.btnPay')}
                              </button>
                            )
                          )}

                          {canApprovePayVoidBill && bill.paymentStatus !== 'PAID' && bill.status !== 'VOID' && (
                            <button
                              type="button"
                              onClick={() => {
                                setBillToVoid(bill);
                                setVoidReasonInput('Cancelled / Duplicate supplier invoice');
                              }}
                              className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
                                isLight ? 'hover:bg-rose-50 text-rose-600' : 'hover:bg-rose-950/50 text-rose-400'
                              }`}
                              title={t('compactModules.vendorBills.btnVoid')}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedBillForDetail(bill)}
                            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
                              isLight ? 'hover:bg-[#E6ECE9] text-[#4F635B]' : 'hover:bg-[#132822] text-slate-300'
                            }`}
                            title={t('compactModules.vendorBills.btnView')}
                          >
                            <Eye className="w-3.5 h-3.5" />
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

      {/* 5. CREATE VENDOR BILL MODAL (3-WAY MATCHING) */}
      {isCreateModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCreateModalOpen(false);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <div
            className={`w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden my-auto ${
              isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            {/* Modal Header */}
            <div className={`p-5 border-b flex items-center justify-between ${isLight ? 'border-gray-200 bg-gray-50/70' : 'border-[#1A312A]/80 bg-[#06100D]'}`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  <FileCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  New Vendor Bill (3-Way Matching Engine)
                </h3>
                <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>
                  Reconcile purchase order terms with physical goods receipt records and automate Accounts Payable liabilities
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-[#132822] text-slate-400'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateVendorBill} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {/* Step 1: Select Upstream PO & Goods Receipt */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">1. Purchase Order Reference *</label>
                  <select
                    value={selectedPoId}
                    onChange={(e) => handleSelectPO(e.target.value)}
                    required
                    className={`w-full p-2 rounded-lg border text-xs font-mono font-semibold focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="">-- Choose Purchase Order --</option>
                    {purchaseOrders.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.id} • {po.supplierName} ({po.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      2. Linked Goods Receipt(s) *
                    </label>
                    {isLoadingPrefill && (
                      <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">Loading GR balances...</span>
                    )}
                  </div>
                  <select
                    value={selectedGrId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedGrId(val);
                      setSelectedGrIds(val ? [val] : []);
                      setItemBilledOverrides({});
                    }}
                    required={selectedGrIds.length === 0}
                    className={`w-full p-2 rounded-lg border text-xs font-mono font-semibold focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="">-- Choose Goods Receipt Record --</option>
                    {availableGRsForPO.map((gr) => (
                      <option key={gr.id} value={gr.id}>
                        {gr.id} • Surat Jalan #{gr.deliveryNoteNumber} ({gr.items.length} items)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedPoId && poPrefill && poPrefill.poId === selectedPoId && (
                <div className="space-y-2.5">
                  {poPrefill.unbilledGrs.length > 0 && (
                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Unbilled Goods Receipts for {selectedPoId} ({selectedGrIds.length} selected)
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          Supports multi-GR consolidated billing
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {poPrefill.unbilledGrs.map((ugr) => {
                          const checked = selectedGrIds.includes(ugr.grId);
                          return (
                            <label
                              key={ugr.grId}
                              className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
                                checked
                                  ? isLight
                                    ? 'bg-emerald-50 border-emerald-300 text-[#0F4C3A]'
                                    : 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300'
                                  : isLight
                                  ? 'bg-white border-gray-200 text-gray-700'
                                  : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleGrSelection(ugr.grId)}
                                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span className="font-bold">{ugr.grId}</span>
                              <span className="text-[10px] opacity-80">SJ {ugr.deliveryNoteNumber}</span>
                              <span className="text-[10px] font-semibold tabular-nums">({ugr.totalUnbilledQty} unbilled)</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {poPrefill.openAdvance1150IDR > 0 && (
                    <div
                      className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                        isLight
                          ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                          : 'bg-amber-950/25 border-amber-800/50 text-amber-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 shrink-0" />
                        <span>
                          Open Vendor Down Payment (<strong>COA #1150</strong>) detected for {selectedPoId}. Approval will auto-offset AP Liability (#2010).
                        </span>
                      </div>
                      <span className="font-mono font-bold tabular-nums shrink-0 ml-3">
                        {formatIDR(poPrefill.openAdvance1150IDR)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Invoice Details & Multi-Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Supplier Invoice Number *</label>
                  <input
                    type="text"
                    required
                    value={invoiceNumberInput}
                    onChange={(e) => setInvoiceNumberInput(e.target.value)}
                    placeholder="e.g. INV-KSB-2026-088"
                    className={`w-full p-2 rounded-lg border font-mono text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Invoice Date *</label>
                  <input
                    type="date"
                    required
                    value={billDateInput}
                    onChange={(e) => setBillDateInput(e.target.value)}
                    className={`w-full p-2 rounded-lg border font-mono text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Payment Terms</label>
                  <select
                    value={paymentTermsInput}
                    onChange={(e) => setPaymentTermsInput(e.target.value as any)}
                    className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="COD">COD (Immediate Cash)</option>
                    <option value="Net 7">Net 7 Days</option>
                    <option value="Net 14">Net 14 Days</option>
                    <option value="Net 30">Net 30 Days (Standard)</option>
                    <option value="Net 60">Net 60 Days</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Currency</label>
                  <select
                    value={currencyInput}
                    onChange={(e) => setCurrencyInput(e.target.value as any)}
                    className={`w-full p-2 rounded-lg border text-xs font-mono font-semibold focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="IDR">IDR (Rp) • Indonesian Rupiah</option>
                  </select>
                </div>
              </div>

              {/* Tax & PPN Configuration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Indonesian VAT / PPN Calculation</label>
                  <select
                    value={taxPercentInput}
                    onChange={(e) => setTaxPercentInput(Number(e.target.value))}
                    className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value={11}>Standard PPN 11% (Commercial Processed)</option>
                    <option value={0}>0% Tax Exempt (Direct Farm Fresh Produce)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Auditor / Accounting Notes</label>
                  <input
                    type="text"
                    value={billNotesInput}
                    onChange={(e) => setBillNotesInput(e.target.value)}
                    placeholder="e.g. Verified cold-chain receipt dock 2"
                    className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>

              {/* Step 3: Line Item 3-Way Match Verification */}
              {activeSelectedPO && (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isLight ? 'bg-gray-50/70 border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs uppercase tracking-wider text-slate-400">
                      3-Way Line Item Match Breakdown
                    </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                      PO: <strong className="text-blue-500">{activeSelectedPO.id}</strong> • GR:{' '}
                      <strong className="text-emerald-500">
                        {selectedGrIds.length > 0 ? selectedGrIds.join(', ') : activeSelectedGR?.id || 'None'}
                      </strong>
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#1A312A]/80 text-[10px] uppercase font-semibold text-slate-400">
                          <th className="py-2">Item Description</th>
                          <th className="py-2 text-center">PO Qty</th>
                          <th className="py-2 text-center">GR Inward Qty</th>
                          <th className="py-2 text-center">Billed Qty</th>
                          <th className="py-2 text-right">Unit Cost</th>
                          <th className="py-2 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1A312A]/80">
                        {activeSelectedPO.items.map((it) => {
                          const hasSelectedGrs = selectedGrIds.length > 0 || Boolean(selectedGrId);
                          const metrics = grItemMetricsBySku[it.sku];
                          const grQty = metrics ? metrics.receivedQty : 0;
                          const unbilledGrQty = metrics ? metrics.unbilledQty : 0;
                          const defaultQty = hasSelectedGrs ? unbilledGrQty : it.orderedQuantity;
                          const override = itemBilledOverrides[it.sku];
                          const billedQty = override !== undefined ? override.billedQty : defaultQty;
                          const defaultCost = currencyInput === 'IDR' ? it.unitCost : it.unitCost / FX_RATES[currencyInput].rate;
                          const unitCost = override !== undefined ? override.unitCost : defaultCost;
                          const lineTotal = billedQty * unitCost;

                          const hasQtyMismatch = billedQty !== unbilledGrQty && unbilledGrQty > 0;

                          return (
                            <tr key={it.sku} className="py-2">
                              <td className="py-2.5">
                                <div className="font-semibold">{it.productName}</div>
                                <div className="font-mono text-[10px] text-slate-400">{it.sku}</div>
                              </td>
                              <td className="py-2.5 text-center font-mono tabular-nums">{it.orderedQuantity}</td>
                              <td className="py-2.5 text-center font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                                {grQty}
                                {unbilledGrQty !== grQty && (
                                  <span className="block text-[10px] font-normal text-slate-400">
                                    ({unbilledGrQty} unbilled)
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-center">
                                <QuantityInput
                                  allowDecimal
                                  min={0}
                                  value={billedQty}
                                  onChange={(val) => {
                                    setItemBilledOverrides((prev) => ({
                                      ...prev,
                                      [it.sku]: {
                                        billedQty: val,
                                        unitCost: prev[it.sku]?.unitCost ?? unitCost,
                                        notes: prev[it.sku]?.notes ?? '',
                                      },
                                    }));
                                  }}
                                  className={`w-16 p-1 text-center font-mono rounded border text-xs ${
                                    hasQtyMismatch ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40' : ''
                                  }`}
                                />
                              </td>
                              <td className="py-2.5 text-right font-mono">
                                {currencyInput === 'IDR' ? (
                                  <CurrencyIdrInput
                                    min={0}
                                    value={unitCost}
                                    onChange={(val) => {
                                      setItemBilledOverrides((prev) => ({
                                        ...prev,
                                        [it.sku]: {
                                          billedQty: prev[it.sku]?.billedQty ?? billedQty,
                                          unitCost: val,
                                          notes: prev[it.sku]?.notes ?? '',
                                        },
                                      }));
                                    }}
                                    className="w-28 p-1 text-right font-mono rounded border text-xs"
                                  />
                                ) : (
                                  <QuantityInput
                                    allowDecimal
                                    min={0}
                                    value={unitCost}
                                    onChange={(val) => {
                                      setItemBilledOverrides((prev) => ({
                                        ...prev,
                                        [it.sku]: {
                                          billedQty: prev[it.sku]?.billedQty ?? billedQty,
                                          unitCost: val,
                                          notes: prev[it.sku]?.notes ?? '',
                                        },
                                      }));
                                    }}
                                    className="w-28 p-1 text-right font-mono rounded border text-xs"
                                  />
                                )}
                              </td>
                              <td className="py-2.5 text-right font-mono font-bold">
                                {formatAmount(lineTotal, currencyInput)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Step 4: Live Totals & Accounting Impact Preview */}
              {activeSelectedPO && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-mono space-y-1.5 ${
                    isLight ? 'bg-gray-50 border-gray-200 text-gray-800' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-200'
                  }`}
                >
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500 dark:text-slate-400">Subtotal ({currencyInput}):</span>
                    <span className="font-semibold">{formatAmount(draftTotals.subtotal, currencyInput)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500 dark:text-slate-400">PPN Input Tax ({taxPercentInput}%):</span>
                    <span className="font-semibold">{formatAmount(draftTotals.taxAmount, currencyInput)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-gray-200 dark:border-[#1A312A]/80 text-sm font-bold text-[#0F4C3A] dark:text-emerald-400">
                    <span className="font-sans">Grand Total AP Liability:</span>
                    <span>
                      {formatAmount(draftTotals.grandTotal, currencyInput)}
                      {currencyInput !== 'IDR' ? ` (≈ ${formatIDR(draftTotals.grandTotalIDR)})` : ''}
                    </span>
                  </div>
                </div>
              )}

              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  isLight ? 'bg-emerald-50/50 border-emerald-200' : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-200'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  General Ledger Automated Mapping Preview
                </div>
                <div className="font-mono text-[11px] space-y-1">
                  <div>• <strong>Debit 1040 (Merchandise Inventory Asset)</strong>: +Subtotal Asset Value</div>
                  {taxPercentInput > 0 && (
                    isNonCreditableVatInput ? (
                      <div className="text-amber-700 dark:text-amber-300">
                        • <strong>Debit 1040 (Capitalized Input VAT &rarr; HPP / Inventory)</strong>: +Non-Creditable PPN
                      </div>
                    ) : (
                      <div>• <strong>Debit 2026 (PPN Masukan / VAT Input Creditable)</strong>: +VAT Credit Receivable</div>
                    )
                  )}
                  <div>• <strong>Credit 2010 (Trade Accounts Payable)</strong>: +Liability recognized for vendor settlement</div>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isNonCreditableVatInput}
                  onChange={(e) => setIsNonCreditableVatInput(e.target.checked)}
                  className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="font-medium text-xs">
                  PPN Masukan Tidak Dapat Dikreditkan (Kapitalisasi ke HPP)
                </span>
              </label>

              {/* Checkbox for Immediate Approval */}
              {canApprovePayVoidBill && (
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoApproveInput}
                    onChange={(e) => setAutoApproveInput(e.target.checked)}
                    className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="font-medium text-xs">
                    Auto-Approve &amp; post liability immediately to Accounts Payable (COA #2010)
                  </span>
                </label>
              )}

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className={`px-4 py-2 rounded-lg font-medium ${
                    isLight ? 'hover:bg-gray-100 text-gray-700' : 'hover:bg-[#132822] text-slate-300'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBill}
                  className="px-5 py-2 rounded-lg font-semibold bg-[#0F4C3A] hover:bg-[#0c3d2e] text-white shadow transition-all disabled:opacity-50"
                >
                  {isSubmittingBill ? 'Processing 3-Way Match...' : 'Confirm & Post Vendor Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 6. SETTLE / RECORD PAYMENT MODAL */}
      {billToPay && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setBillToPay(null);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <div
            className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden my-auto max-h-[90vh] overflow-y-auto ${
              isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className={`p-5 border-b flex items-center justify-between ${isLight ? 'border-gray-200 bg-gray-50/70' : 'border-[#1A312A]/80 bg-[#06100D]'}`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Record Vendor Payment (Disbursement)
                </h3>
                <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5`}>
                  Settling {billToPay.billNumber} • {billToPay.supplierName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBillToPay(null)}
                className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-[#132822] text-slate-400'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="p-6 space-y-4 text-xs">
              <div
                className={`p-3 rounded-lg border flex items-center justify-between ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                }`}
              >
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Total Bill Balance</div>
                  <div className="text-base font-bold font-mono">
                    {formatAmount(billToPay.grandTotal, billToPay.currency)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase">Remaining Due</div>
                  <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {formatAmount(billToPay.remainingDue, billToPay.currency)}
                  </div>
                </div>
              </div>

              {/* AVAILABLE RTV CREDIT NOTES TO OFFSET VENDOR BILL */}
              {(() => {
                const availableRtv = vendorCreditNotes.filter(
                  (c) =>
                    c.status !== 'applied_to_bill' &&
                    c.supplierName.toLowerCase() === billToPay.supplierName.toLowerCase()
                );
                if (availableRtv.length === 0) return null;

                return (
                  <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        Available Return-to-Vendor (RTV) Credit Notes ({availableRtv.length})
                      </span>
                      <span className="text-[10px] text-slate-400">Offset against AP invoice</span>
                    </div>

                    <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                      {availableRtv.map((cn) => (
                        <div
                          key={cn.creditNoteId}
                          className="flex items-center justify-between p-2 rounded-lg bg-white/80 dark:bg-[#06100D] border border-amber-200 dark:border-amber-800/50"
                        >
                          <div>
                            <div className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                              {cn.creditNoteId} &bull; {cn.productName}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              RMA: {cn.rmaNumber} &bull; Credit: {formatIDR(cn.totalCreditIDR)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isApplyingCreditNote === cn.creditNoteId}
                            onClick={() => handleApplyCreditNote(cn.creditNoteId, billToPay.id)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-all disabled:opacity-50"
                          >
                            {isApplyingCreditNote === cn.creditNoteId ? 'Applying...' : 'Apply Offset'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Settlement Payment Amount ({billToPay.currency}) *</label>
                {billToPay.currency === 'IDR' ? (
                  <CurrencyIdrInput
                    required
                    min={1}
                    max={billToPay.remainingDue}
                    value={payAmountInput}
                    onChange={(val) => setPayAmountInput(val)}
                    className={`w-full p-2.5 rounded-lg border font-mono text-sm font-bold focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                ) : (
                  <QuantityInput
                    allowDecimal
                    required
                    min={0.01}
                    max={billToPay.remainingDue}
                    value={payAmountInput}
                    onChange={(val) => setPayAmountInput(val)}
                    className={`w-full p-2.5 rounded-lg border font-mono text-sm font-bold focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Disbursement Channel</label>
                  <select
                    value={payMethodInput}
                    onChange={(e) => setPayMethodInput(e.target.value as any)}
                    className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="BANK_TRANSFER">Bank BCA Operational Clearing (1020)</option>
                    <option value="GIRO">Corporate Giro / Check Clearing</option>
                    <option value="CASH">Store Cash Float (1010)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Payment Reference / Trx ID *</label>
                  <input
                    type="text"
                    required
                    value={payRefInput}
                    onChange={(e) => setPayRefInput(e.target.value)}
                    placeholder="e.g. TRF-BCA-98124"
                    className={`w-full p-2 rounded-lg border font-mono text-xs focus:ring-1 focus:ring-emerald-500 ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Settlement Notes</label>
                <input
                  type="text"
                  value={payNotesInput}
                  onChange={(e) => setPayNotesInput(e.target.value)}
                  placeholder="e.g. Cleared via corporate online treasury"
                  className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-emerald-500 ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100 dark:placeholder:text-slate-500'
                  }`}
                />
              </div>

              {/* Double Entry Explanation */}
              <div
                className={`p-3 rounded-lg border text-[11px] font-mono space-y-1 ${
                  isLight ? 'bg-blue-50/60 border-blue-200 text-blue-950' : 'bg-blue-950/20 border-blue-800/40 text-blue-200'
                }`}
              >
                <div>• <strong>Debit 2010 (Trade Accounts Payable)</strong>: -Liability reduced</div>
                <div>• <strong>Credit {payMethodInput === 'CASH' ? '1010 (Cash on Hand)' : '1020 (Bank BCA Clearing)'}</strong>: -Cash asset disbursed</div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setBillToPay(null)}
                  className={`px-4 py-2 rounded-lg font-medium ${
                    isLight ? 'hover:bg-gray-100 text-gray-700' : 'hover:bg-[#132822] text-slate-300'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="px-5 py-2 rounded-lg font-semibold bg-[#0F4C3A] hover:bg-[#0c3d2e] text-white shadow transition-all disabled:opacity-50"
                >
                  {isSubmittingPayment ? 'Posting Disbursement...' : 'Execute Settlement'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 7. BILL DETAIL & PRINTABLE TAX INVOICE VOUCHER MODAL */}
      {selectedBillForDetail && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBillForDetail(null);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <div
            className={`w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden my-auto ${
              isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className={`p-5 border-b flex items-center justify-between ${isLight ? 'border-gray-200 bg-gray-50/70' : 'border-[#1A312A]/80 bg-[#06100D]'}`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                  <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Official Vendor Bill Audit Voucher
                </h3>
                <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-slate-400'} mt-0.5 font-mono`}>
                  {selectedBillForDetail.id} • {selectedBillForDetail.billNumber}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      type: 'vendor_bill',
                      format: 'a4',
                      bill: selectedBillForDetail,
                    })
                  }
                  className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 ${
                    isLight ? 'bg-white border-gray-300 hover:bg-gray-100' : 'bg-[#0B1714]/90 border-[#1A312A]/80 hover:bg-[#132822]'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBillForDetail(null)}
                  className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-[#132822] text-slate-400'}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Header Info */}
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-200 dark:border-[#1A312A]/80">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Vendor Supplier</div>
                  <div className="text-sm font-bold mt-0.5">{selectedBillForDetail.supplierName}</div>
                  <div className="text-[11px] text-slate-400">{selectedBillForDetail.supplierContact}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Receiving Store Outlet</div>
                  <div className="text-sm font-bold mt-0.5">{selectedBillForDetail.storeName}</div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 mt-1 font-mono text-[11px]">
                    {onNavigateToProcurementDoc && purchaseOrders.some((p) => p.id === selectedBillForDetail.poId) ? (
                      <button
                        type="button"
                        onClick={() => {
                          const targetPo = selectedBillForDetail.poId;
                          setSelectedBillForDetail(null);
                          onNavigateToProcurementDoc('po', targetPo);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                          isLight
                            ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                            : 'bg-sky-950/40 border-sky-800/60 text-sky-300 hover:bg-sky-900/60'
                        }`}
                      >
                        PO #{selectedBillForDetail.poId}
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    ) : (
                      <span className="text-slate-400">PO #{selectedBillForDetail.poId}</span>
                    )}
                    {(selectedBillForDetail.linkedGrIds && selectedBillForDetail.linkedGrIds.length > 0
                      ? selectedBillForDetail.linkedGrIds
                      : selectedBillForDetail.goodsReceiptId
                      ? [selectedBillForDetail.goodsReceiptId]
                      : []
                    ).map((grId) => {
                      const hasMatchingGr = goodsReceipts.some(
                        (g) => g.id === grId && g.poId === selectedBillForDetail.poId
                      );
                      if (onNavigateToProcurementDoc && hasMatchingGr) {
                        return (
                          <button
                            key={grId}
                            type="button"
                            onClick={() => {
                              setSelectedBillForDetail(null);
                              onNavigateToProcurementDoc('gr', grId);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                              isLight
                                ? 'bg-emerald-50 border-emerald-200 text-[#0F4C3A] hover:bg-emerald-100'
                                : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300 hover:bg-emerald-900/60'
                            }`}
                          >
                            GR #{grId}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </button>
                        );
                      }
                      return (
                        <span key={grId} className="text-slate-400 text-[10px]">
                          GR #{grId}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3-Way Match Verification Card */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                }`}
              >
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">3-Way Match Status</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {selectedBillForDetail.status}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Payment Terms</div>
                  <div className="text-sm font-bold mt-0.5">{selectedBillForDetail.paymentTerms}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Due Date</div>
                  <div className="text-sm font-mono font-bold mt-0.5">{selectedBillForDetail.dueDate}</div>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400 mb-2">Reconciled Line Items</div>
                <table className="w-full text-left text-xs border border-slate-200 dark:border-[#1A312A]/80 rounded-lg overflow-hidden">
                  <thead className={isLight ? 'bg-slate-100 text-slate-600' : 'bg-[#06100D] text-slate-300'}>
                    <tr className="border-b border-slate-200 dark:border-[#1A312A]/80 text-[10px] uppercase">
                      <th className="py-2 px-3">Item / SKU</th>
                      <th className="py-2 px-3 text-center">PO Qty</th>
                      <th className="py-2 px-3 text-center">GR Qty</th>
                      <th className="py-2 px-3 text-center">Billed Qty</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1A312A]/80">
                    {selectedBillForDetail.items.map((it) => (
                      <tr key={it.sku}>
                        <td className="py-2 px-3">
                          <div className="font-semibold">{it.productName}</div>
                          <div className="font-mono text-[10px] text-slate-400">{it.sku}</div>
                        </td>
                        <td className="py-2 px-3 text-center font-mono">{it.poQuantity}</td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-emerald-600">{it.grQuantity}</td>
                        <td className="py-2 px-3 text-center font-mono font-bold">{it.billedQuantity}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatAmount(it.unitCost, selectedBillForDetail.currency)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold">
                          {formatAmount(it.totalCost, selectedBillForDetail.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Totals */}
              <div className="border-t border-slate-200 dark:border-[#1A312A]/80 pt-3 space-y-1.5 text-right font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal:</span>
                  <span>{formatAmount(selectedBillForDetail.subtotal, selectedBillForDetail.currency)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>PPN ({selectedBillForDetail.taxPercent}%):</span>
                  <span>{formatAmount(selectedBillForDetail.taxAmount, selectedBillForDetail.currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-emerald-600 dark:text-emerald-400 pt-1 border-t border-slate-200 dark:border-[#1A312A]/80">
                  <span>Grand Total:</span>
                  <span>{formatAmount(selectedBillForDetail.grandTotal, selectedBillForDetail.currency)}</span>
                </div>
                {selectedBillForDetail.currency !== 'IDR' && (
                  <div className="text-[11px] text-slate-400">
                    Base Conversion (Statutory IDR): {formatIDR(selectedBillForDetail.grandTotalIDR)}
                  </div>
                )}
                <div className="flex justify-between text-slate-400 pt-1">
                  <span>Amount Settled / Paid:</span>
                  <span className="text-emerald-500 font-bold">
                    {formatAmount(selectedBillForDetail.amountPaid, selectedBillForDetail.currency)}
                  </span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Outstanding Balance Due:</span>
                  <span className={selectedBillForDetail.remainingDue > 0 ? 'text-amber-500' : 'text-slate-300'}>
                    {formatAmount(selectedBillForDetail.remainingDue, selectedBillForDetail.currency)}
                  </span>
                </div>
              </div>

              {/* General Ledger Vouchers */}
              {selectedBillForDetail.glEntryIds && selectedBillForDetail.glEntryIds.length > 0 && (
                <div
                  className={`p-3 rounded-lg border font-mono text-[11px] space-y-1 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                  }`}
                >
                  <div className="font-bold text-slate-400 uppercase text-[10px]">General Ledger Audit Links</div>
                  <div className="text-blue-600 dark:text-blue-400">
                    Vouchers: {selectedBillForDetail.glEntryIds?.length ? selectedBillForDetail.glEntryIds.join(', ') : 'N/A'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 8. VOID VENDOR BILL CONFIRMATION MODAL */}
      {billToVoid && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setBillToVoid(null);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
        >
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden my-auto ${
              isLight ? 'bg-white border-gray-200' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}
          >
            <div className={`p-5 border-b flex items-center justify-between ${isLight ? 'border-gray-200 bg-rose-50/60' : 'border-[#1A312A]/80 bg-rose-950/20'}`}>
              <div>
                <h3 className="text-base font-bold flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  <Ban className="w-4 h-4" />
                  Void Vendor Bill &amp; Reverse GL
                </h3>
                <p className={`text-xs ${isLight ? 'text-gray-600' : 'text-slate-400'} mt-0.5 font-mono`}>
                  {billToVoid.id} • {billToVoid.billNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBillToVoid(null)}
                className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-[#132822] text-slate-400'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmVoidBill} className="p-5 space-y-4 text-xs">
              <div className={`p-3 rounded-xl border leading-relaxed ${
                isLight ? 'bg-amber-50/70 border-amber-200 text-amber-900' : 'bg-amber-950/30 border-amber-800/40 text-amber-200'
              }`}>
                Voiding <strong>{billToVoid.billNumber}</strong> ({formatAmount(billToVoid.grandTotal, billToVoid.currency)}) will post immutable reversing counter-entries to the General Ledger and clear pending Accounts Payable (#2010).
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">
                  Void / Cancellation Reason *
                </label>
                <input
                  type="text"
                  required
                  value={voidReasonInput}
                  onChange={(e) => setVoidReasonInput(e.target.value)}
                  className={`w-full p-2 rounded-lg border text-xs focus:ring-1 focus:ring-rose-500 ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setBillToVoid(null)}
                  className={`px-4 py-2 rounded-lg font-medium ${
                    isLight ? 'hover:bg-gray-100 text-gray-700' : 'hover:bg-[#132822] text-slate-300'
                  }`}
                >
                  Keep Active
                </button>
                <button
                  type="submit"
                  disabled={isVoidingBill || !voidReasonInput.trim()}
                  className="px-4 py-2 rounded-lg font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow transition-all disabled:opacity-50"
                >
                  {isVoidingBill ? 'Posting Reversal...' : 'Confirm Void & Reverse'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
