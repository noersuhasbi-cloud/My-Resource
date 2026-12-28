import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  SuratJalanDocument,
  DeliveryOrderDocument,
  ShipmentQuotaTracking,
  StaffShiftSession,
} from '../../types/index.ts';
import { formatIDR } from '../../utils/formatters';
import { apiClient } from '../../services/apiClient';
import { usePrint } from '../../context/PrintContext';
import { canSessionViewValuation, normalizeEnterpriseRole } from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';
import { InfoTooltip } from '../InfoTooltip';
import {
  Truck,
  FileText,
  Printer,
  X,
  CheckCircle2,
  Clock,
  Thermometer,
  ShieldCheck,
  Search,
  Plus,
  ArrowRight,
  PackageCheck,
  QrCode,
  MapPin,
  Calendar,
  Phone,
  User,
  Mail,
  MessageCircle,
  ClipboardCheck,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import { DocumentDispatchModal } from './DocumentDispatchModal';

interface LogisticsDocsModalProps {
  theme: 'light' | 'dark';
  isOpen?: boolean;
  isStandalonePage?: boolean;
  onClose?: () => void;
  suratJalanList?: SuratJalanDocument[];
  deliveryOrders?: DeliveryOrderDocument[];
  shipments?: ShipmentQuotaTracking[];
  onIssueSuratJalan?: (doc: Partial<SuratJalanDocument>) => Promise<void>;
  activeStaffSession?: StaffShiftSession | null;
  onShowToast: (title: string, message: string) => void;
}

export const LogisticsDocsModal: React.FC<LogisticsDocsModalProps> = ({
  theme,
  isOpen = true,
  isStandalonePage = false,
  onClose,
  suratJalanList: propSjList,
  deliveryOrders: propDoList,
  shipments: propShipments,
  onIssueSuratJalan,
  activeStaffSession,
  onShowToast,
}) => {
  const { dict } = useTranslation();
  const tl = dict.logistics;
  const isLight = theme === 'light';
  const canonicalRole = activeStaffSession
    ? normalizeEnterpriseRole(activeStaffSession.userRole)
    : 'super_admin';
  const canViewValuation = canSessionViewValuation(activeStaffSession);
  const isWarehouseStaff = canonicalRole === 'warehouse' && !canViewValuation;
  const canIssueSuratJalan =
    !activeStaffSession ||
    ['warehouse', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canManageLogistics = !isWarehouseStaff && canIssueSuratJalan;
  const { triggerPrint, invoiceTracking } = usePrint();
  const showLots = invoiceTracking?.displayLotsOnInvoices ?? true;
  const showDeliveryExpiry = invoiceTracking?.displaySerialExpiryOnDeliveryDocs ?? true;

  // State for documents if not passed as props
  const [internalSjList, setInternalSjList] = useState<SuratJalanDocument[]>(propSjList || []);
  const [internalDoList, setInternalDoList] = useState<DeliveryOrderDocument[]>(propDoList || []);
  const [internalShipments, setInternalShipments] = useState<ShipmentQuotaTracking[]>(propShipments || []);
  const [isConfirmingHandover, setIsConfirmingHandover] = useState<boolean>(false);

  const suratJalanList = propSjList || internalSjList;
  const deliveryOrders = propDoList || internalDoList;
  const shipments = propShipments || internalShipments;

  const fetchDocs = async () => {
    try {
      const [sjRes, doRes, quotaRes] = await Promise.all([
        apiClient.getSuratJalanList().catch(() => []),
        apiClient.getDeliveryOrders().catch(() => []),
        isWarehouseStaff ? Promise.resolve([]) : apiClient.getShipmentQuotaTracking().catch(() => []),
      ]);
      setInternalSjList(sjRes);
      setInternalDoList(doRes);
      setInternalShipments(quotaRes);
      setSelectedSj((prev) =>
        prev ? sjRes.find((s) => s.id === prev.id) || sjRes[0] || null : sjRes[0] || null
      );
      setSelectedDo((prev) =>
        prev ? doRes.find((d) => d.id === prev.id) || doRes[0] || null : doRes[0] || null
      );
    } catch (err: unknown) {
      console.error('Failed to fetch logistics documents:', err);
    }
  };

  useEffect(() => {
    if (!propSjList || propSjList.length === 0) {
      fetchDocs();
    }
  }, [propSjList, isWarehouseStaff]);

  // Active sub-tab
  const [activeTab, setActiveTab] = useState<'surat_jalan' | 'delivery_orders' | 'shipment_quota'>('surat_jalan');

  // Lock warehouse staff away from Fleet Quota Tracking
  useEffect(() => {
    if (isWarehouseStaff && activeTab === 'shipment_quota') {
      setActiveTab('surat_jalan');
    }
  }, [isWarehouseStaff, activeTab]);

  // Selected document for detailed printable view
  const [selectedSj, setSelectedSj] = useState<SuratJalanDocument | null>(suratJalanList[0] || null);
  const [selectedDo, setSelectedDo] = useState<DeliveryOrderDocument | null>(deliveryOrders[0] || null);

  useEffect(() => {
    if (!selectedSj && suratJalanList.length > 0) setSelectedSj(suratJalanList[0]);
    if (!selectedDo && deliveryOrders.length > 0) setSelectedDo(deliveryOrders[0]);
  }, [suratJalanList, deliveryOrders]);

  // Search & filter
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [dispatchSj, setDispatchSj] = useState<{
    sj: SuratJalanDocument;
    channel: 'email' | 'whatsapp';
  } | null>(null);

  // New Surat Jalan Form State
  const [isCreatingSj, setIsCreatingSj] = useState<boolean>(false);
  const [newSjRecipient, setNewSjRecipient] = useState<string>('GroceMart PIK 2 Hub');
  const [newSjAddress, setNewSjAddress] = useState<string>('The Avenue Blok A1 No. 8, Pantai Indah Kapuk 2');
  const [newSjDriver, setNewSjDriver] = useState<string>('Bambang Sudirgo');
  const [newSjVehiclePlate, setNewSjVehiclePlate] = useState<string>('B 9482 SXZ');
  const [newSjTemp, setNewSjTemp] = useState<number>(3.5);
  const [newSjNotes, setNewSjNotes] = useState<string>('Continuous cold-chain 2-4°C required');

  // Consolidated Route Trip Builder State
  const FLEET_PRESETS = [
    {
      id: 'chiller_van',
      label: 'Chiller Van B-9102-GMR (2°C–4°C • Max 1,200 kg)',
      vehicleType: 'Chiller Van (2°C–4°C)',
      vehiclePlate: 'B-9102-GMR',
      driverName: 'Bambang Supriyanto',
      driverContact: '+62 812 8899 7711',
      maxPayloadKg: 1200,
      targetTempCelsius: 3.0,
      isAmbient: false,
    },
    {
      id: 'reefer_truck',
      label: 'Reefer Truck B-9220-GMR (2°C–4°C • Max 2,500 kg)',
      vehicleType: 'Reefer Truck (2°C–4°C)',
      vehiclePlate: 'B-9220-GMR',
      driverName: 'Hendra Gunawan',
      driverContact: '+62 813 7788 1122',
      maxPayloadKg: 2500,
      targetTempCelsius: 2.5,
      isAmbient: false,
    },
    {
      id: 'ambient_truck',
      label: 'Ambient Box Truck B-9440-GMR (Dry Cargo • Max 2,500 kg)',
      vehicleType: 'Ambient Box Truck',
      vehiclePlate: 'B-9440-GMR',
      driverName: 'Slamet Riyadi',
      driverContact: '+62 815 9922 3344',
      maxPayloadKg: 2500,
      targetTempCelsius: 24.0,
      isAmbient: true,
    },
  ];

  const [isTripBuilderOpen, setIsTripBuilderOpen] = useState<boolean>(false);
  const [tripSelectedSjIds, setTripSelectedSjIds] = useState<string[]>([]);
  const [tripRouteZone, setTripRouteZone] = useState<string>('South Jakarta / SCBD-Senopati');
  const [tripFleetPresetId, setTripFleetPresetId] = useState<string>('chiller_van');
  const [tripNotifyCustomers, setTripNotifyCustomers] = useState<boolean>(true);
  const [tripDriverAllowanceIDR, setTripDriverAllowanceIDR] = useState<number>(150000);
  const [tripAllowancePayerCoa, setTripAllowancePayerCoa] = useState<'1011' | '1010'>('1011');
  const [isSubmittingTrip, setIsSubmittingTrip] = useState<boolean>(false);

  // e-POD Modal State
  const [epodTargetSj, setEpodTargetSj] = useState<SuratJalanDocument | null>(null);
  const [epodReceiverName, setEpodReceiverName] = useState<string>('');
  const [epodDeliveredAt, setEpodDeliveredAt] = useState<string>('');
  const [epodArrivalTemp, setEpodArrivalTemp] = useState<number>(3.4);
  const [epodOutcome, setEpodOutcome] = useState<'DELIVERED_FULL' | 'PARTIAL_RETURN'>('DELIVERED_FULL');
  const [epodNotes, setEpodNotes] = useState<string>('');
  const [epodReturnMap, setEpodReturnMap] = useState<
    Record<string, { returnedQty: number; condition: 'GOOD_RESTOCK' | 'DAMAGED_QUARANTINE'; reason: string }>
  >({});
  const [isSubmittingEpod, setIsSubmittingEpod] = useState<boolean>(false);

  if (!isOpen && !isStandalonePage) return null;

  const handlePrint = () => {
    triggerPrint({
      type: 'logistics_doc',
      format: 'a4',
      activeTab,
      selectedSj,
      deliveryOrders,
      shipments,
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Partial<SuratJalanDocument> = {
        recipientName: newSjRecipient,
        recipientAddress: newSjAddress,
        driverName: newSjDriver,
        vehiclePlateNumber: newSjVehiclePlate,
        coldChainTempCelsius: newSjTemp,
        specialHandlingInstructions: newSjNotes,
        items: [
          {
            sku: 'SKU-PRD-001',
            productName: 'Organic Hydroponic Butterhead Lettuce',
            batchNumber: `BAT-${Date.now().toString().slice(-6)}`,
            quantity: 20,
            unit: 'head (250g)',
            packagingType: 'Plastic Crate',
            condition: 'Cold-Chilled OK',
            notes: 'Farm pre-cooled produce',
          },
        ],
      };

      if (onIssueSuratJalan) {
        await onIssueSuratJalan(payload);
      } else {
        const res = await apiClient.createSuratJalan(payload);
        if (res.success) {
          setInternalSjList((prev) => [res.document, ...prev]);
          setSelectedSj(res.document);
        }
      }
      setIsCreatingSj(false);
      onShowToast('Surat Jalan Issued', 'Official shipping waybill generated and ready for print sign-off.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Error', msg);
    }
  };

  const readyToDispatchSjList = suratJalanList.filter(
    (sj) => sj.status === 'READY_FOR_DISPATCH' || sj.status === 'draft'
  );
  const activeFleetPreset =
    FLEET_PRESETS.find((f) => f.id === tripFleetPresetId) || FLEET_PRESETS[0];
  const selectedTripSjs = suratJalanList.filter((sj) => tripSelectedSjIds.includes(sj.id));
  const selectedTripWeightKg = Number(
    selectedTripSjs.reduce((sum, sj) => sum + (Number(sj.totalWeightKg) || 0), 0).toFixed(2)
  );
  const selectedTripUtilPct = Math.round(
    (selectedTripWeightKg / activeFleetPreset.maxPayloadKg) * 100
  );
  const tripColdChainConflict =
    activeFleetPreset.isAmbient &&
    selectedTripSjs.some((sj) => (sj.coldChainTempCelsius ?? 4) <= 8);

  const openTripBuilder = () => {
    setTripSelectedSjIds(readyToDispatchSjList.map((sj) => sj.id));
    setIsTripBuilderOpen(true);
  };

  const handleConsolidateTripSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tripSelectedSjIds.length === 0 || isSubmittingTrip) return;
    setIsSubmittingTrip(true);
    try {
      const res = await apiClient.createLogisticsTrip({
        suratJalanIds: tripSelectedSjIds,
        routeZone: tripRouteZone,
        vehicleType: activeFleetPreset.vehicleType,
        vehiclePlate: activeFleetPreset.vehiclePlate,
        maxPayloadKg: activeFleetPreset.maxPayloadKg,
        targetTempCelsius: activeFleetPreset.targetTempCelsius,
        currentTempCelsius: activeFleetPreset.isAmbient ? 23.5 : activeFleetPreset.targetTempCelsius,
        driverName: activeFleetPreset.driverName,
        driverContact: activeFleetPreset.driverContact,
        notifyCustomers: tripNotifyCustomers,
        driverTripAllowanceIDR: Math.max(0, Number(tripDriverAllowanceIDR) || 0),
        allowancePayerCoa: tripAllowancePayerCoa,
      });
      await fetchDocs();
      setIsTripBuilderOpen(false);
      onShowToast('Consolidated Trip Dispatched', res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('Trip Consolidation Blocked', msg);
    } finally {
      setIsSubmittingTrip(false);
    }
  };

  const openEpodModal = (sj: SuratJalanDocument) => {
    setEpodTargetSj(sj);
    setEpodReceiverName(sj.recipientName || '');
    setEpodDeliveredAt(new Date().toISOString().slice(0, 16));
    setEpodArrivalTemp(sj.coldChainTempCelsius ?? 3.5);
    setEpodOutcome('DELIVERED_FULL');
    setEpodNotes('');
    const initMap: Record<
      string,
      { returnedQty: number; condition: 'GOOD_RESTOCK' | 'DAMAGED_QUARANTINE'; reason: string }
    > = {};
    sj.items.forEach((it) => {
      initMap[it.sku] = {
        returnedQty: 0,
        condition: 'GOOD_RESTOCK',
        reason: '',
      };
    });
    setEpodReturnMap(initMap);
  };

  const handleSubmitEpod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epodTargetSj || isSubmittingEpod) return;

    const returnedItems =
      epodOutcome === 'PARTIAL_RETURN'
        ? Object.entries(epodReturnMap)
            .filter(([, cfg]) => Number(cfg.returnedQty) > 0)
            .map(([sku, cfg]) => ({
              sku,
              returnedQty: Number(cfg.returnedQty),
              condition: cfg.condition,
              reason: cfg.reason || undefined,
            }))
        : [];

    if (epodOutcome === 'PARTIAL_RETURN' && returnedItems.length === 0) {
      onShowToast(
        'Partial Return Quantities Needed',
        'Enter at least one returned SKU quantity (> 0) or select Full Delivery.'
      );
      return;
    }

    setIsSubmittingEpod(true);
    try {
      const res = await apiClient.submitSuratJalanEpod(epodTargetSj.id, {
        receiverName: epodReceiverName,
        deliveredAt: epodDeliveredAt ? new Date(epodDeliveredAt).toISOString() : undefined,
        arrivalTempCelsius: Number(epodArrivalTemp),
        outcome: epodOutcome,
        returnedItems,
        notes: epodNotes || undefined,
      });
      await fetchDocs();
      setEpodTargetSj(null);
      onShowToast('e-POD Recorded & Synced', res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('e-POD Submission Failed', msg);
    } finally {
      setIsSubmittingEpod(false);
    }
  };

  const handleConfirmHandover = async (sj: SuratJalanDocument) => {
    if (isConfirmingHandover) return;
    setIsConfirmingHandover(true);
    try {
      const res = await apiClient.confirmSuratJalanHandover(sj.id);
      if (res.success) {
        onShowToast(tl.handoverSuccessTitle, res.message);
        await fetchDocs();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(tl.handoverErrorTitle, msg);
    } finally {
      setIsConfirmingHandover(false);
    }
  };

  const getLocalizedSjStatus = (status: string): string => {
    const normalized = String(status || '').toUpperCase();
    if (normalized === 'READY_FOR_DISPATCH') return tl.statusReadyDispatch;
    if (normalized === 'IN_TRANSIT') return tl.statusInTransit;
    if (normalized === 'DELIVERED' || normalized === 'SIGNED') return tl.statusDelivered;
    if (normalized === 'PARTIAL_RETURN') return tl.statusPartialReturn;
    if (normalized === 'DRAFT') return tl.statusDraft;
    return tl.statusPending;
  };

  const filteredSjList = suratJalanList.filter((sj) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      sj.documentNumber.toLowerCase().includes(q) ||
      sj.recipientName.toLowerCase().includes(q) ||
      sj.driverName.toLowerCase().includes(q)
    );
  });

  const canWarehouseConfirmHandover =
    Boolean(selectedSj) &&
    ['READY_FOR_DISPATCH', 'draft'].includes(selectedSj?.status || '');

  const content = (
    <div
      data-testid="logistics-workspace"
      className={`w-full flex flex-col rounded-xl border transition-all overflow-hidden ${
        isStandalonePage ? 'shadow-xs min-h-[700px]' : 'max-w-6xl max-h-[94vh] shadow-2xl gm-modal-pop'
      } ${
        isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-slate-900' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
      }`}
    >
      {/* Compact Odoo Single-Row Header + Action Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b flex-shrink-0 ${
          isLight ? 'bg-[#F0F5F2] border-[#CFDAD4]' : 'bg-[#0F1F1B] border-[#1A312A]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
            <Truck className="w-3.5 h-3.5" />
          </div>
          <h2 className="text-sm font-bold truncate">
            {isWarehouseStaff ? tl.warehouseTitle : tl.managerTitle}
          </h2>
          <InfoTooltip text={tl.tooltip} />
        </div>

        {/* Single-Row Horizontal Actions — ZERO vertical stacking */}
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto max-w-full">
          {activeTab === 'surat_jalan' && selectedSj && isWarehouseStaff && canWarehouseConfirmHandover && (
            <button
              type="button"
              data-testid="sj-confirm-handover-btn"
              disabled={isConfirmingHandover}
              onClick={() => handleConfirmHandover(selectedSj)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold bg-[#164E29] hover:bg-[#0F4C3A] text-white shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{tl.btnConfirmHandover}</span>
            </button>
          )}

          {activeTab === 'surat_jalan' && selectedSj && canManageLogistics && (
            <>
              {!['delivered', 'partial_return', 'signed'].includes(selectedSj.status) && (
                <button
                  type="button"
                  data-testid="sj-complete-epod-btn"
                  onClick={() => openEpodModal(selectedSj)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{tl.btnCompleteEpod}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="sj-email-btn"
                onClick={() => setDispatchSj({ sj: selectedSj, channel: 'email' })}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isLight
                    ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
                    : 'bg-[#0B1714] hover:bg-[#132822] border-[#1A312A] text-sky-300'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>{tl.btnEmail}</span>
              </button>
              <button
                type="button"
                data-testid="sj-whatsapp-btn"
                onClick={() => setDispatchSj({ sj: selectedSj, channel: 'whatsapp' })}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isLight
                    ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                    : 'bg-[#0B1714] hover:bg-[#132822] border-[#1A312A] text-emerald-400'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{tl.btnWhatsapp}</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-testid="sj-print-btn"
            onClick={handlePrint}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLight
                ? 'bg-[#F8FAF9] hover:bg-slate-100 border-[#CFDAD4] text-slate-700'
                : 'bg-[#0B1714] hover:bg-[#132822] border-[#1A312A] text-slate-200'
            }`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>{tl.btnPrintSj}</span>
          </button>

          {!isStandalonePage && (
            <button
              type="button"
              onClick={onClose}
              className={`p-1 rounded-lg transition-colors shrink-0 cursor-pointer ${
                isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-[#132822] text-slate-400'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Single-Row Sub-Navigation Tabs + Manager Dispatch Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b flex-shrink-0 ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A]'
        }`}
      >
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            data-testid="logistics-tab-sj"
            onClick={() => setActiveTab('surat_jalan')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'surat_jalan'
                ? 'bg-[#0F4C3A] text-white shadow-2xs'
                : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:bg-[#132822]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{tl.tabSuratJalan}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/10 font-mono">
              {suratJalanList.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="logistics-tab-do"
            onClick={() => setActiveTab('delivery_orders')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'delivery_orders'
                ? 'bg-[#0F4C3A] text-white shadow-2xs'
                : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:bg-[#132822]'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{tl.tabDeliveryOrders}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/10 font-mono">
              {deliveryOrders.length}
            </span>
          </button>

          {!isWarehouseStaff && (
            <button
              type="button"
              data-testid="logistics-tab-fleet"
              onClick={() => setActiveTab('shipment_quota')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'shipment_quota'
                  ? 'bg-[#0F4C3A] text-white shadow-2xs'
                  : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-[#132822]'
              }`}
            >
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{tl.tabFleetQuota}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/10 font-mono">
                {shipments.length}
              </span>
            </button>
          )}
        </div>

        {activeTab === 'surat_jalan' && canManageLogistics && (
          <div className="flex items-center gap-1.5 flex-nowrap">
            <button
              type="button"
              data-testid="sj-consolidate-trip-btn"
              onClick={openTripBuilder}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{tl.btnConsolidateTrip} ({readyToDispatchSjList.length})</span>
            </button>
            <button
              type="button"
              data-testid="sj-issue-new-btn"
              onClick={() => setIsCreatingSj(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-lg shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{tl.btnIssueSj}</span>
            </button>
          </div>
        )}
      </div>

      {/* Modal Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-3.5 space-y-3">
        {/* ========================================================================= */}
        {/* TAB 1: SURAT JALAN (OFFICIAL WAYBILL / DELIVERY NOTE) */}
        {/* ========================================================================= */}
        {activeTab === 'surat_jalan' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Document List Sidebar */}
            <div className="lg:col-span-4 space-y-2 min-w-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={tl.searchPlaceholder}
                  className={`w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:border-[#0F4C3A] ${
                    isLight ? 'bg-[#F8FAF9] border-[#CFDAD4] text-slate-900' : 'bg-[#0F1F1B] border-[#1A312A] text-slate-100 placeholder:text-slate-500'
                  }`}
                />
              </div>

              <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
                {filteredSjList.map((sj) => {
                  const isSelected = selectedSj?.id === sj.id;
                  return (
                    <div
                      key={sj.id}
                      onClick={() => setSelectedSj(sj)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/10 dark:bg-[#132822] border-emerald-500 text-[#0F4C3A] dark:text-emerald-300 shadow-2xs'
                          : isLight
                          ? 'bg-[#F8FAF9] border-[#CFDAD4] hover:bg-slate-50'
                          : 'bg-[#0F1F1B] border-[#1A312A] hover:bg-[#132822]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-mono text-xs font-bold truncate">{sj.documentNumber}</span>
                        <span
                          className={`inline-flex items-center whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold ${
                            sj.status === 'delivered' || sj.status === 'signed'
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                              : sj.status === 'in_transit'
                              ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                              : sj.status === 'partial_return'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {getLocalizedSjStatus(sj.status)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold truncate">{sj.recipientName}</p>
                      <div className="flex items-center justify-between text-[10.5px] opacity-75 mt-1 font-mono">
                        <span>{sj.issueDate}</span>
                        <span>{sj.vehiclePlateNumber}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

              {/* Document Printable View */}
              <div className="lg:col-span-8 min-w-0">
                {selectedSj ? (
                  <div
                    id="printable-surat-jalan"
                    className={`p-4 sm:p-5 rounded-xl border shadow-sm print:border-none print:shadow-none print:p-0 ${
                      isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
                    }`}
                  >
                    {/* Official Company Header */}
                    <div className="border-b border-slate-900/20 dark:border-[#1A312A] pb-2.5 mb-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#0F4C3A] text-white font-mono font-black text-[11px] tracking-wider">
                              GROCEMART
                            </span>
                            <span className="text-xs sm:text-sm font-black tracking-wider uppercase">
                              PT GROCEMART RETAIL INDONESIA
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-slate-300 mt-1">
                            HQ: Jl. Senopati No. 42, Kebayoran Baru, Jakarta Selatan 12190
                          </p>
                          <p className="text-[10px] text-gray-400 dark:text-slate-400 font-mono">
                            NPWP: 01.345.678.9-012.000 | NIB: 9120003482114 | Izin Edar: KEMENKES-RI
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <h3 className="text-base font-black tracking-wider uppercase text-emerald-800 dark:text-emerald-400">
                            {tl.docTitleSuratJalan}
                          </h3>
                          <p className="text-xs font-mono font-bold">{selectedSj.documentNumber}</p>
                          <p className="text-[11px] text-gray-500 dark:text-slate-300">
                            {tl.dateLabel}: <strong className="font-mono">{selectedSj.issueDate}</strong>
                          </p>
                        </div>
                      </div>
                    </div>

                    {selectedSj.warehouseHandoverConfirmedAt && (
                      <div
                        data-testid="sj-handover-confirmed-banner"
                        className="mb-3 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 flex-wrap"
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          {tl.handoverConfirmedBanner}
                        </span>
                        <span className="font-mono text-[11px] opacity-85">
                          {selectedSj.warehouseHandoverConfirmedBy || 'Warehouse'} · {new Date(selectedSj.warehouseHandoverConfirmedAt).toLocaleString()}
                        </span>
                      </div>
                    )}

                    {/* Dual Info Block (Sender vs Recipient) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-3 p-2.5 rounded-xl bg-slate-50/80 dark:bg-[#0F1F1B] border border-[#CFDAD4] dark:border-[#1A312A]">
                      <div>
                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                          {tl.senderLabel}:
                        </div>
                        <div className="font-bold">{selectedSj.senderStoreName}</div>
                        <div className="text-[11px] text-gray-600 dark:text-slate-300 mt-0.5">
                          {selectedSj.senderAddress}
                        </div>
                        <div className="text-[11px] font-mono mt-0.5 text-gray-500">Telp: {selectedSj.senderPhone}</div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">
                          {tl.recipientLabel}:
                        </div>
                        <div className="font-bold text-[#0F4C3A] dark:text-emerald-400">{selectedSj.recipientName}</div>
                        <div className="text-[11px] text-gray-600 dark:text-slate-300 mt-0.5">
                          {selectedSj.recipientAddress}
                        </div>
                        <div className="text-[11px] font-mono mt-0.5 text-gray-500">Telp: {selectedSj.recipientPhone}</div>
                      </div>
                    </div>

                    {/* Transport & Carrier Info */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs mb-3 py-1.5 px-2.5 rounded-lg bg-slate-50/50 dark:bg-[#0F1F1B]/80 border border-[#CFDAD4] dark:border-[#1A312A] font-mono">
                      <div>
                        <span className="text-[10px] text-gray-400 font-sans block">{tl.carrierLabel}:</span>
                        <span className="font-semibold">{selectedSj.carrierName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 font-sans block">{tl.plateLabel}:</span>
                        <span className="font-bold text-[#0F4C3A] dark:text-emerald-400">{selectedSj.vehiclePlateNumber}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 font-sans block">{tl.driverLabel}:</span>
                        <span className="font-semibold">{selectedSj.driverName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 font-sans block">{tl.coldChainTempLabel}:</span>
                        <span className="font-bold text-sky-600 dark:text-sky-400">{selectedSj.coldChainTempCelsius}°C</span>
                      </div>
                    </div>

                    {/* Item Table */}
                    <div className="overflow-x-auto mb-4">
                      <table className="w-full text-left text-xs border border-[#CFDAD4] dark:border-[#1A312A]">
                        <thead className="bg-slate-100/80 dark:bg-[#0F1F1B] border-b border-[#CFDAD4] dark:border-[#1A312A] font-bold uppercase text-[10px]">
                          <tr>
                            <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A] text-center w-8">{tl.colNo}</th>
                            <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A]">{tl.colSku}</th>
                            <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A]">{tl.colProductSpec}</th>
                            {showLots && (
                              <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A]">{tl.colBatchLot}</th>
                            )}
                            <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A] text-center">{tl.colQty}</th>
                            <th className="py-1.5 px-2.5 border-r border-[#CFDAD4] dark:border-[#1A312A]">{tl.colPackaging}</th>
                            <th className="py-1.5 px-2.5">{tl.colConditionNotes}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#CFDAD4]/70 dark:divide-[#1A312A]">
                          {selectedSj.items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80 text-center font-mono">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                                {item.sku}
                              </td>
                              <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80 font-semibold">
                                {item.productName}
                              </td>
                              {showLots && (
                                <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80 font-mono text-[11px]">
                                  {item.batchNumber}
                                </td>
                              )}
                              <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80 text-center font-bold">
                                {item.quantity} {item.unit}
                              </td>
                              <td className="py-2 px-3 border-r border-gray-200 dark:border-[#1A312A]/80">
                                {item.packagingType}
                              </td>
                              <td className="py-2 px-3 text-[11px] text-gray-600 dark:text-slate-300">
                                <div>{item.condition} - {item.notes || 'Normal'}</div>
                                {showDeliveryExpiry && (
                                  <div className="font-mono text-[10px] text-[#0F4C3A] dark:text-emerald-400 font-semibold mt-0.5">
                                    FEFO Expiry &amp; Cold-Chain Verified ({selectedSj.coldChainTempCelsius}°C)
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Handling instructions & seal */}
                    <div className="mb-6 p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 text-xs">
                      <span className="font-bold text-amber-900 dark:text-amber-300">{tl.handlingNotesLabel}:</span>
                      <p className="text-[11px] text-amber-800 dark:text-amber-200 mt-0.5">
                        {selectedSj.specialHandlingInstructions}
                      </p>
                    </div>

                    {/* 3-Column Formal Sign-off Block */}
                    <div className="grid grid-cols-3 gap-4 text-center text-xs pt-4 border-t border-gray-300 dark:border-[#1A312A]/80">
                      <div className="space-y-12">
                        <span className="font-semibold text-gray-500">{tl.signSender}</span>
                        <div className="border-b border-gray-400 mx-4 pb-1 font-bold">
                          {selectedSj.senderSignatureName}
                        </div>
                      </div>

                      <div className="space-y-12">
                        <span className="font-semibold text-gray-500">{tl.signDriver}</span>
                        <div className="border-b border-gray-400 mx-4 pb-1 font-bold">
                          {selectedSj.driverSignatureName || '( ................................... )'}
                        </div>
                      </div>

                      <div className="space-y-12">
                        <span className="font-semibold text-gray-500">{tl.signRecipient}</span>
                        <div className="border-b border-gray-400 mx-4 pb-1 font-bold">
                          {selectedSj.recipientSignatureName || '( ................................... )'}
                        </div>
                      </div>
                    </div>

                    {selectedSj.epod && (
                      <div className="mt-5 p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/20 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider text-[11px]">
                            e-POD Verified — {selectedSj.epod.outcome.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-400">
                            {selectedSj.epod.arrivalTempCelsius}°C · {new Date(selectedSj.epod.deliveredAt).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-300">
                          {tl.recipientLabel}: <strong>{selectedSj.epod.receiverName}</strong>
                          {selectedSj.tripId && <span> · Trip: <strong className="font-mono">{selectedSj.tripId}</strong></span>}
                          {!isWarehouseStaff && selectedSj.epod.creditMemoNumber && (
                            <span> · Credit Memo: <strong className="font-mono text-amber-700 dark:text-amber-300">{selectedSj.epod.creditMemoNumber}</strong> ({formatIDR(selectedSj.epod.creditAmountIDR || 0)})</span>
                          )}
                        </div>
                        {selectedSj.epod.returnedItems && selectedSj.epod.returnedItems.length > 0 && (
                          <div className="text-[11px] text-amber-800 dark:text-amber-300 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
                            {selectedSj.epod.returnedItems
                              .map((r) => `${r.sku} x${r.returnedQty} (${r.condition.replace(/_/g, ' ')})`)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-20 text-center text-xs opacity-50">{tl.selectSjEmpty}</div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: DELIVERY ORDERS (DO) */}
          {/* ========================================================================= */}
          {activeTab === 'delivery_orders' && (
            <div className="space-y-4">
              {deliveryOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">{tl.emptyDoList}</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {deliveryOrders.map((doDoc) => (
                    <div
                      key={doDoc.id}
                      data-testid="delivery-order-card"
                      className={`p-4 rounded-xl border space-y-2.5 ${
                        isLight ? 'bg-white border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b pb-2.5 border-slate-100 dark:border-[#1A312A]/80">
                        <div>
                          <span className="font-mono text-xs font-bold text-[#0F4C3A] dark:text-emerald-400">
                            {doDoc.doNumber}
                          </span>
                          <h4 className="text-sm font-bold mt-0.5">{doDoc.customerOrStoreName}</h4>
                        </div>
                        <span className="inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-800 dark:text-blue-300 border border-blue-500/25">
                          {getLocalizedSjStatus(doDoc.status)}
                        </span>
                      </div>

                      <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                        <div>{tl.doAddressLabel}: <strong>{doDoc.deliveryAddress}</strong></div>
                        <div>{tl.doWindowLabel}: <strong>{doDoc.deliveryWindow}</strong></div>
                        <div>{tl.doAuthorizedLabel}: <strong>{doDoc.authorizedOfficer}</strong></div>
                      </div>

                      <div className="border-t pt-2 border-slate-100 dark:border-[#1A312A]/80 flex justify-between items-center text-xs">
                        {isWarehouseStaff ? (
                          <>
                            <span className="text-slate-500 dark:text-slate-400">{tl.doItemsCountLabel}:</span>
                            <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                              {doDoc.items?.length || 0} SKU
                            </span>
                          </>
                        ) : (
                          <>
                            <span>{tl.doTotalValueLabel}:</span>
                            <span className="font-mono font-bold text-sm text-[#0F4C3A] dark:text-emerald-400">
                              {formatIDR(doDoc.totalAmountIDR)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: FLEET SHIPMENT & QUOTA TRACKING (MANAGER / OWNER ONLY) */}
          {/* ========================================================================= */}
          {activeTab === 'shipment_quota' && !isWarehouseStaff && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shipments.map((shp) => (
                  <div
                    key={shp.id}
                    className={`p-5 rounded-2xl border space-y-4 ${
                      isLight ? 'bg-white border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Truck className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
                        <div>
                          <span className="font-mono text-xs font-bold">{shp.tripId}</span>
                          <h4 className="text-sm font-bold">{shp.vehicleType} ({shp.vehiclePlate})</h4>
                        </div>
                      </div>
                      <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/25">
                        {shp.status.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </div>

                    {/* Quota Utilization Bar */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span>Payload Capacity Quota:</span>
                        <strong className="font-mono">
                          {shp.currentPayloadKg} / {shp.maxPayloadKg} kg ({shp.quotaUtilizationPercent}%)
                        </strong>
                      </div>
                      <div className="w-full bg-gray-200 dark:bg-[#0F1F1B] h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            shp.quotaUtilizationPercent > 90
                              ? 'bg-rose-500'
                              : shp.quotaUtilizationPercent > 70
                              ? 'bg-emerald-600'
                              : 'bg-blue-600'
                          }`}
                          style={{ width: `${Math.min(100, shp.quotaUtilizationPercent)}%` }}
                        />
                      </div>
                    </div>

                    {/* Route & Temp */}
                    <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-gray-50 dark:bg-[#0B1714] border border-transparent dark:border-[#1A312A]/80 text-xs">
                      <div>
                        <span className="text-[10px] text-gray-400 block">Route:</span>
                        <span className="font-semibold">{shp.departureHub} → {shp.destinationHub}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Active Temperature:</span>
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {shp.currentTempCelsius}°C (Target: {shp.targetTempCelsius}°C)
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-between text-xs text-gray-500 dark:text-slate-400">
                      <span>Driver: {shp.driverName} ({shp.driverContact})</span>
                      <span>{shp.assignedOrdersCount} Orders Loaded</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Create Surat Jalan Drawer */}
        {!isWarehouseStaff && isCreatingSj && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto gm-backdrop-fade">
            <div className={`w-full max-w-lg p-6 rounded-2xl border shadow-xl space-y-4 my-auto gm-modal-pop ${
              isLight ? 'bg-white border-gray-300' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
            }`}>
              <div className="flex justify-between items-center border-b border-gray-200 dark:border-[#1A312A]/80 pb-3">
                <h3 className="font-bold text-base">Issue Formal Surat Jalan</h3>
                <button onClick={() => setIsCreatingSj(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Recipient Hub / Customer Name</label>
                  <input
                    type="text"
                    value={newSjRecipient}
                    onChange={(e) => setNewSjRecipient(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Delivery Destination Address</label>
                  <input
                    type="text"
                    value={newSjAddress}
                    onChange={(e) => setNewSjAddress(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Driver Name</label>
                    <input
                      type="text"
                      value={newSjDriver}
                      onChange={(e) => setNewSjDriver(e.target.value)}
                      required
                      className={`w-full px-3 py-2 rounded-xl border text-xs ${isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Vehicle License Plate</label>
                    <input
                      type="text"
                      value={newSjVehiclePlate}
                      onChange={(e) => setNewSjVehiclePlate(e.target.value)}
                      required
                      className={`w-full px-3 py-2 rounded-xl border text-xs ${isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"}`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Cold-Chain Temp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={newSjTemp}
                      onChange={(e) => setNewSjTemp(Number(e.target.value))}
                      className={`w-full px-3 py-2 rounded-xl border font-mono ${isLight ? 'bg-white border-gray-300' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Handling Notes</label>
                    <input
                      type="text"
                      value={newSjNotes}
                      onChange={(e) => setNewSjNotes(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs ${isLight ? "bg-white border-slate-300 text-slate-900" : "bg-[#06100D] border-[#1A312A]/80 text-slate-100"}`}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-200 dark:border-[#1A312A]/80">
                  <button
                    type="button"
                    onClick={() => setIsCreatingSj(false)}
                    className="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0F4C3A] text-white text-xs font-bold hover:bg-[#0b382b]"
                  >
                    Generate &amp; Print Ready
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
      {!isWarehouseStaff && dispatchSj && (
        <DocumentDispatchModal
          isOpen={Boolean(dispatchSj)}
          onClose={() => setDispatchSj(null)}
          theme={theme}
          initialChannel={dispatchSj.channel}
          docType="SURAT_JALAN"
          docId={dispatchSj.sj.id}
          docNumber={dispatchSj.sj.documentNumber}
          docSummary={`Recipient: ${dispatchSj.sj.recipientName}\nFleet: ${dispatchSj.sj.vehicleType} (${dispatchSj.sj.vehiclePlateNumber}) | Driver: ${dispatchSj.sj.driverName}\nPayload: ${dispatchSj.sj.totalPackages} Koli / ${dispatchSj.sj.totalWeightKg} Kg`}
          defaultRecipientName={dispatchSj.sj.recipientName}
          defaultRecipientEmail={dispatchSj.sj.recipientEmail || 'warehouse-receiving@grocemart.co.id'}
          defaultRecipientPhone={dispatchSj.sj.recipientPhone}
          onShowToast={onShowToast}
        />
      )}

      {/* Route Trip Consolidation Builder Modal */}
      {!isWarehouseStaff && isTripBuilderOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade">
          <div className={`w-full max-w-2xl p-5 sm:p-6 rounded-2xl border shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto gm-modal-pop ${
            isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
          }`}>
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#1A312A]/80 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#0F4C3A] text-white">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Consolidate Delivery Route Trip</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Group multiple ready Surat Jalan waybills onto one cold-chain fleet trip
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTripBuilderOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConsolidateTripSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Route Delivery Zone</label>
                  <select
                    value={tripRouteZone}
                    onChange={(e) => setTripRouteZone(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="South Jakarta / SCBD-Senopati">South Jakarta / SCBD-Senopati</option>
                    <option value="Central & West Jakarta">Central & West Jakarta</option>
                    <option value="PIK 2 / North Jakarta">PIK 2 / North Jakarta</option>
                    <option value="Bintaro / BSD City">Bintaro / BSD City</option>
                    <option value="Bekasi / East Industrial">Bekasi / East Industrial</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Fleet Vehicle & Driver Assignment</label>
                  <select
                    value={tripFleetPresetId}
                    onChange={(e) => setTripFleetPresetId(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    {FLEET_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Payload Quota & Cold-Chain Validation Bar */}
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50 dark:bg-[#06100D] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Driver: {activeFleetPreset.driverName} ({activeFleetPreset.vehiclePlate})
                  </span>
                  <span className={`font-mono font-bold ${
                    selectedTripUtilPct > 100
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[#0F4C3A] dark:text-emerald-400'
                  }`}>
                    {selectedTripWeightKg} / {activeFleetPreset.maxPayloadKg} kg ({selectedTripUtilPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-[#0F1F1B] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      selectedTripUtilPct > 100
                        ? 'bg-rose-600'
                        : selectedTripUtilPct > 80
                        ? 'bg-amber-500'
                        : 'bg-[#0F4C3A]'
                    }`}
                    style={{ width: `${Math.min(100, selectedTripUtilPct)}%` }}
                  />
                </div>
                {tripColdChainConflict && (
                  <div className="flex items-start gap-2 text-rose-700 dark:text-rose-300 pt-1">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Cold-Chain Conflict: Selected Surat Jalan contains chilled/frozen goods. Switch to a Chiller Van or Reefer Truck.
                    </span>
                  </div>
                )}
              </div>

              {/* Ready Surat Jalan Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Select Surat Jalan Dispatches ({tripSelectedSjIds.length} selected)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTripSelectedSjIds(
                        tripSelectedSjIds.length === readyToDispatchSjList.length
                          ? []
                          : readyToDispatchSjList.map((s) => s.id)
                      )
                    }
                    className="text-[11px] font-semibold text-[#0F4C3A] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {tripSelectedSjIds.length === readyToDispatchSjList.length ? 'Clear All' : 'Select All Ready'}
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {readyToDispatchSjList.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-gray-300 dark:border-[#1A312A]/80 text-gray-500 dark:text-slate-400">
                      No READY_FOR_DISPATCH Surat Jalan documents pending consolidation. Complete a fulfillment order or issue a new Surat Jalan first.
                    </div>
                  ) : (
                    readyToDispatchSjList.map((sj) => {
                      const checked = tripSelectedSjIds.includes(sj.id);
                      return (
                        <label
                          key={sj.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            checked
                              ? 'border-[#0F4C3A] bg-emerald-500/5'
                              : isLight
                              ? 'border-gray-200 hover:bg-gray-50'
                              : 'border-[#1A312A]/80 bg-[#06100D] hover:bg-[#0B1714]/90'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setTripSelectedSjIds((prev) =>
                                  e.target.checked
                                    ? [...prev, sj.id]
                                    : prev.filter((id) => id !== sj.id)
                                );
                              }}
                              className="rounded text-[#0F4C3A]"
                            />
                            <div className="min-w-0">
                              <div className="font-mono font-bold truncate">{sj.documentNumber} — {sj.recipientName}</div>
                              <div className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                                {sj.routeZone || sj.recipientAddress} · {sj.items.length} SKU(s) · Target {sj.coldChainTempCelsius}°C
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-bold shrink-0">{sj.totalWeightKg} kg</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 bg-gray-50/70 dark:bg-[#06100D]">
                <div>
                  <label className="block font-semibold mb-1">
                    Uang Jalan, BBM &amp; Tol Sopir (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={tripDriverAllowanceIDR || ''}
                    placeholder="0"
                    onChange={(e) => setTripDriverAllowanceIDR(Math.max(0, Number(e.target.value) || 0))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                  <span className="text-[10px] text-gray-500 dark:text-slate-400">
                    Auto-posts DR #5030 Biaya Bongkar Muat &amp; Distribusi
                  </span>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sumber Kas Uang Jalan</label>
                  <select
                    value={tripAllowancePayerCoa}
                    onChange={(e) => setTripAllowancePayerCoa(e.target.value as '1011' | '1010')}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                    }`}
                  >
                    <option value="1011">1011 · POS Cash Drawer / Petty Cash</option>
                    <option value="1010">1010 · Main Bank / Kas Besar</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-[#1A312A]/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tripNotifyCustomers}
                  onChange={(e) => setTripNotifyCustomers(e.target.checked)}
                  className="rounded text-[#0F4C3A]"
                />
                <span>Notify customers via WhatsApp &amp; Email Dispatch Gateway upon departure</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setIsTripBuilderOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmittingTrip ||
                    tripSelectedSjIds.length === 0 ||
                    selectedTripUtilPct > 100 ||
                    tripColdChainConflict
                  }
                  className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingTrip ? 'Dispatching Trip...' : `Dispatch Consolidated Trip (${tripSelectedSjIds.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Electronic Proof of Delivery (e-POD) Modal */}
      {!isWarehouseStaff && epodTargetSj && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade">
          <div className={`w-full max-w-2xl p-5 sm:p-6 rounded-2xl border shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto gm-modal-pop ${
            isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
          }`}>
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#1A312A]/80 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500 text-white">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Electronic Proof of Delivery (e-POD)</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400 font-mono">
                    {epodTargetSj.documentNumber} · {epodTargetSj.recipientName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEpodTargetSj(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEpod} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Receiver Name</label>
                  <input
                    type="text"
                    required
                    value={epodReceiverName}
                    onChange={(e) => setEpodReceiverName(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Delivery Timestamp</label>
                  <input
                    type="datetime-local"
                    required
                    value={epodDeliveredAt}
                    onChange={(e) => setEpodDeliveredAt(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Arrival Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={epodArrivalTemp}
                    onChange={(e) => setEpodArrivalTemp(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Delivery Outcome</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEpodOutcome('DELIVERED_FULL')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      epodOutcome === 'DELIVERED_FULL'
                        ? 'border-emerald-600 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                        : 'border-gray-200 dark:border-[#1A312A]/80 dark:bg-[#06100D]'
                    }`}
                  >
                    <div className="font-bold">Full Delivery Signed</div>
                    <div className="text-[11px] opacity-80">100% items accepted in good condition</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpodOutcome('PARTIAL_RETURN')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      epodOutcome === 'PARTIAL_RETURN'
                        ? 'border-amber-600 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        : 'border-gray-200 dark:border-[#1A312A]/80 dark:bg-[#06100D]'
                    }`}
                  >
                    <div className="font-bold">Partial Return / On-Site Rejection</div>
                    <div className="text-[11px] opacity-80">Restock good items or quarantine damaged lines</div>
                  </button>
                </div>
              </div>

              {epodOutcome === 'PARTIAL_RETURN' && (
                <div className="space-y-2.5 p-3.5 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/20">
                  <div className="font-bold text-amber-900 dark:text-amber-300">
                    Returned Line Disposition (Auto-updates Inventory &amp; Credit Memo GL)
                  </div>
                  <div className="space-y-2">
                    {epodTargetSj.items.map((item) => {
                      const rowState = epodReturnMap[item.sku] || {
                        returnedQty: 0,
                        condition: 'GOOD_RESTOCK' as const,
                        reason: '',
                      };
                      return (
                        <div
                          key={item.sku}
                          className={`p-2.5 rounded-xl border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                            isLight ? 'bg-white border-gray-200' : 'bg-[#06100D] border-[#1A312A]/80'
                          }`}
                        >
                          <div className="sm:col-span-4">
                            <div className="font-bold truncate">{item.productName}</div>
                            <div className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
                              {item.sku} · Sent: {item.quantity} {item.unit}
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-gray-400 block">Return Qty</label>
                            <input
                              type="number"
                              min={0}
                              max={item.quantity}
                              value={rowState.returnedQty}
                              onChange={(e) => {
                                const val = Math.min(item.quantity, Math.max(0, Number(e.target.value) || 0));
                                setEpodReturnMap((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...rowState, returnedQty: val },
                                }));
                              }}
                              className={`w-full px-2 py-1.5 rounded-lg border font-mono ${
                                isLight ? 'bg-white border-gray-300' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="text-[10px] text-gray-400 block">Condition</label>
                            <select
                              value={rowState.condition}
                              onChange={(e) =>
                                setEpodReturnMap((prev) => ({
                                  ...prev,
                                  [item.sku]: {
                                    ...rowState,
                                    condition: e.target.value as 'GOOD_RESTOCK' | 'DAMAGED_QUARANTINE',
                                  },
                                }))
                              }
                              className={`w-full px-2 py-1.5 rounded-lg border ${
                                isLight ? 'bg-white border-gray-300' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            >
                              <option value="GOOD_RESTOCK">Good (Restock Sellable)</option>
                              <option value="DAMAGED_QUARANTINE">Damaged (Quarantine + Waste)</option>
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="text-[10px] text-gray-400 block">Reason</label>
                            <input
                              type="text"
                              placeholder="Optional note"
                              value={rowState.reason}
                              onChange={(e) =>
                                setEpodReturnMap((prev) => ({
                                  ...prev,
                                  [item.sku]: { ...rowState, reason: e.target.value },
                                }))
                              }
                              className={`w-full px-2 py-1.5 rounded-lg border ${
                                isLight ? 'bg-white border-gray-300' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Handover Notes (Optional)</label>
                <input
                  type="text"
                  value={epodNotes}
                  onChange={(e) => setEpodNotes(e.target.value)}
                  placeholder="e.g. Received at loading dock #2, seal intact"
                  className={`w-full px-3 py-2 rounded-xl border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200 dark:border-[#1A312A]/80">
                <button
                  type="button"
                  onClick={() => setEpodTargetSj(null)}
                  className="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#1A312A]/80 bg-white dark:bg-[#06100D] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEpod}
                  className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingEpod ? 'Submitting e-POD...' : 'Confirm & Seal e-POD'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      </div>
    );

  return isStandalonePage ? (
    <div className="space-y-6">{content}</div>
  ) : (
    typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:hidden gm-backdrop-fade">
            {content}
          </div>,
          document.body
        )
      : (
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:hidden gm-backdrop-fade">
            {content}
          </div>
        )
  );
};
