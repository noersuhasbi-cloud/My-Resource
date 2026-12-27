import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import type {
  QCInspectionRecord,
  QCDisposition,
  QCDispositionAction,
  InventoryItem,
  InventoryBatch,
  PutawaySuggestionResponse,
  StaffShiftSession,
} from '../../types/index.ts';
import { apiClient, isAbortError } from '../../services/apiClient';
import { normalizeEnterpriseRole } from '../../utils/rbac';
import { getBpjphExpiryInfo } from '../../utils/indonesianCompliance';
import { useTranslation } from '../../i18n/I18nContext';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Search,
  Filter,
  Thermometer,
  Sparkles,
  RefreshCw,
  FileText,
  BadgeAlert,
  ArrowRight,
  Package,
  Layers,
  Mail,
  MessageCircle,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { DocumentDispatchModal } from './DocumentDispatchModal';
import { BatchRecallTraceModal } from './BatchRecallTraceModal';

interface InventoryQCModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  inventory: InventoryItem[];
  batches?: InventoryBatch[];
  halalWarningDays?: number;
  qcRecords?: QCInspectionRecord[];
  activeStaffSession?: StaffShiftSession | null;
  onRefreshData: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const InventoryQCModule: React.FC<InventoryQCModuleProps> = ({
  theme,
  selectedStore,
  inventory,
  batches = [],
  halalWarningDays = 30,
  qcRecords,
  activeStaffSession,
  onRefreshData,
  onShowToast,
}) => {
  const { language } = useTranslation();
  const isId = language === 'id';
  const [showHalalAlertPanel, setShowHalalAlertPanel] = useState(false);
  const isLight = theme === 'light';
  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canCreateInspection =
    !activeStaffSession ||
    ['warehouse', 'purchasing', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);
  const canIssueRtv =
    !activeStaffSession ||
    ['purchasing', 'store_manager', 'coo', 'super_admin'].includes(canonicalRole);

  // Internal QC records if not provided by parent
  const [internalQcRecords, setInternalQcRecords] = useState<QCInspectionRecord[]>(qcRecords || []);

  const isMountedRef = useRef<boolean>(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadQcData = async (signal?: AbortSignal) => {
    try {
      if (!qcRecords) {
        const records = await apiClient.getQCInspections(selectedStore, undefined, signal);
        if (signal?.aborted || !isMountedRef.current) return;
        setInternalQcRecords(records);
      }
    } catch (err) {
      if (signal?.aborted || isAbortError(err) || !isMountedRef.current) return;
      console.warn('Transient QC inspections fetch error:', err);
    }
  };

  React.useEffect(() => {
    const controller = new AbortController();
    loadQcData(controller.signal);
    return () => controller.abort();
  }, [selectedStore]);

  React.useEffect(() => {
    if (qcRecords) {
      setInternalQcRecords(qcRecords);
    }
  }, [qcRecords]);

  const activeQcRecords = qcRecords || internalQcRecords;

  // Filters
  const [filterDisposition, setFilterDisposition] = useState<'ALL' | QCDisposition>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [dispatchQc, setDispatchQc] = useState<{
    record: QCInspectionRecord;
    channel: 'email' | 'whatsapp';
  } | null>(null);
  const [recallLotModal, setRecallLotModal] = useState<string | null>(null);

  // Directed Putaway Suggestion State
  const [putawaySuggestion, setPutawaySuggestion] = useState<PutawaySuggestionResponse | null>(null);
  const [putawayLoading, setPutawayLoading] = useState<boolean>(false);
  const [selectedPutawayRack, setSelectedPutawayRack] = useState<string>('');

  // New Inspection Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Form State
  const [selectedSku, setSelectedSku] = useState<string>(inventory[0]?.sku || 'SKU-PRD-001');
  React.useEffect(() => {
    if (inventory.length > 0 && !inventory.some((i) => i.sku === selectedSku)) {
      setSelectedSku(inventory[0].sku);
    }
  }, [inventory, selectedSku]);
  const [refType, setRefType] = useState<'INCOMING_PO' | 'INTER_WAREHOUSE_TRANSFER' | 'PERIODIC_SPOILAGE_CHECK'>('INCOMING_PO');
  const [refId, setRefId] = useState<string>('PO-2026-001');
  const [batchNumber, setBatchNumber] = useState<string>(`BAT-${Date.now().toString().slice(-6)}`);
  const [sampleQty, setSampleQty] = useState<number>(5);
  const [totalBatchQty, setTotalBatchQty] = useState<number>(50);
  const [visualFreshness, setVisualFreshness] = useState<'Grade A (Pristine)' | 'Grade B (Acceptable)' | 'Defective (Browning/Bruised)'>('Grade A (Pristine)');
  const [temperatureCelsius, setTemperatureCelsius] = useState<number>(3.5);
  const [packagingIntegrity, setPackagingIntegrity] = useState<'Sealed & Intact' | 'Minor Scuff' | 'Damaged/Leaking'>('Sealed & Intact');
  const [sensoryOdorCheck, setSensoryOdorCheck] = useState<'Normal & Fresh' | 'Off-Odor / Souring'>('Normal & Fresh');
  const [brixSugar, setBrixSugar] = useState<number>(5.2);
  const [disposition, setDisposition] = useState<QCDisposition>('PASSED');
  const [actionTaken, setActionTaken] = useState<QCDispositionAction>('RELEASE_TO_SHELF');
  const [notes, setNotes] = useState<string>('Standard quality inspection passed. Zero signs of bruising or pest activity.');

  React.useEffect(() => {
    if (!isModalOpen || disposition !== 'PASSED' || !selectedSku) {
      setPutawaySuggestion(null);
      return;
    }
    let cancelled = false;
    const fetchSuggestion = async () => {
      setPutawayLoading(true);
      try {
        const selectedItem = inventory.find((i) => i.sku === selectedSku);
        const targetStore = selectedStore === 'CONSOLIDATED' ? 'store-jkt-senopati' : selectedStore;
        const res = await apiClient.getQcPutawaySuggestion({
          sku: selectedSku,
          storeId: targetStore,
          qty: totalBatchQty,
          lotNumber: batchNumber,
          category: selectedItem?.category,
        });
        if (!cancelled) {
          setPutawaySuggestion(res);
          setSelectedPutawayRack(res.recommendedRack?.rackBinCode || '');
        }
      } catch {
        if (!cancelled) {
          setPutawaySuggestion(null);
        }
      } finally {
        if (!cancelled) setPutawayLoading(false);
      }
    };
    fetchSuggestion();
    return () => {
      cancelled = true;
    };
  }, [isModalOpen, disposition, selectedSku, selectedStore, totalBatchQty, batchNumber, inventory]);

  // Auto-adjust disposition based on defect parameters
  const handleTempChange = (temp: number) => {
    setTemperatureCelsius(temp);
    if (temp > 6.0) {
      setDisposition('REJECTED');
      setActionTaken('RETURN_TO_VENDOR');
      setNotes('Cold-chain temperature excursion detected during receiving.');
    }
  };

  const handleVisualChange = (val: 'Grade A (Pristine)' | 'Grade B (Acceptable)' | 'Defective (Browning/Bruised)') => {
    setVisualFreshness(val);
    if (val === 'Defective (Browning/Bruised)') {
      setDisposition('REJECTED');
      setActionTaken('SCRAP_WASTE');
    } else if (val === 'Grade B (Acceptable)') {
      setDisposition('QUARANTINED');
      setActionTaken('QUARANTINE_HOLD');
    } else {
      setDisposition('PASSED');
      setActionTaken('RELEASE_TO_SHELF');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const selectedItem = inventory.find((i) => i.sku === selectedSku);
      const targetStore = selectedStore === 'CONSOLIDATED' ? 'store-jkt-senopati' : selectedStore;
      const res = await apiClient.submitQCInspection({
        storeId: targetStore,
        referenceType: refType,
        referenceId: refId,
        sku: selectedSku,
        productName: selectedItem?.productName || 'Produce',
        category: selectedItem?.category || 'produce',
        batchNumber,
        sampleQuantity: sampleQty,
        totalBatchQuantity: totalBatchQty,
        parameters: {
          visualFreshness,
          temperatureCelsius,
          coldChainCompliant: temperatureCelsius <= 4.5,
          packagingIntegrity,
          sensoryOdorCheck,
          brixSugarContent: brixSugar,
          weightToleranceCompliant: true,
        },
        disposition,
        actionTaken,
        putawayRackBinCode: disposition === 'PASSED' && selectedPutawayRack ? selectedPutawayRack : undefined,
        notes,
      });

      onShowToast(
        'QC Inspection Logged',
        `Batch ${batchNumber} dispositioned as ${disposition} (${actionTaken.replace(/_/g, ' ')})${
          res?.record?.putawayRackBinCode ? ` · Putaway: ${res.record.putawayRackBinCode}` : ''
        }.`
      );
      setIsModalOpen(false);
      if (onRefreshData) onRefreshData();
      loadQcData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast('QC Submission Failed', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered records
  const filteredRecords = activeQcRecords.filter((rec) => {
    if (filterDisposition !== 'ALL' && rec.disposition !== filterDisposition) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        rec.id.toLowerCase().includes(q) ||
        rec.productName.toLowerCase().includes(q) ||
        rec.sku.toLowerCase().includes(q) ||
        rec.batchNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const passedCount = activeQcRecords.filter((r) => r.disposition === 'PASSED').length;
  const quarantinedCount = activeQcRecords.filter((r) => r.disposition === 'QUARANTINED').length;
  const rejectedCount = activeQcRecords.filter((r) => r.disposition === 'REJECTED').length;
  const passRate = activeQcRecords.length > 0 ? Math.round((passedCount / activeQcRecords.length) * 100) : 100;

  const effectiveWarningDays = Math.max(1, Math.round(Number(halalWarningDays) || 30));

  const bpjphExpiringAlerts = React.useMemo(() => {
    const nowMs = Date.now();
    return inventory
      .map((item) => {
        const certExpiry = item.bpjphExpiryDate || (item as any).halalCertExpiry;
        if (item.halalStatus !== 'HALAL_CERTIFIED' || !certExpiry) return null;
        const info = getBpjphExpiryInfo(certExpiry, nowMs, effectiveWarningDays);
        if (!info.isExpiringSoon && !info.isExpired) return null;
        return {
          sku: item.sku,
          name: item.productName || item.name || item.sku,
          certNumber: item.bpjphCertNumber || '-',
          expiryDate: certExpiry,
          daysUntilExpiry: info.daysUntilExpiry,
          isExpired: info.isExpired,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [inventory, effectiveWarningDays]);

  const bpomBatchExpiringAlerts = React.useMemo(() => {
    const nowMs = Date.now();
    const seenSkus = new Set<string>();
    const list: Array<{ sku: string; name: string; batchNumber: string; expiryDate: string; daysUntilExpiry: number | null }> = [];
    batches.forEach((b) => {
      if ((Number(b.currentStock) || 0) <= 0 || !b.expiryDate) return;
      if (selectedStore !== 'CONSOLIDATED' && selectedStore !== 'ALL' && b.storeId !== selectedStore) return;
      const info = getBpjphExpiryInfo(b.expiryDate, nowMs, effectiveWarningDays);
      if (!info.isExpiringSoon && !info.isExpired) return;
      if (seenSkus.has(b.sku)) return;
      seenSkus.add(b.sku);
      list.push({
        sku: b.sku,
        name: b.productName || b.sku,
        batchNumber: b.lotNumber,
        expiryDate: b.expiryDate,
        daysUntilExpiry: info.daysUntilExpiry,
      });
    });
    return list;
  }, [batches, selectedStore, effectiveWarningDays]);

  const complianceExpirySummary = React.useMemo(() => {
    const skuMap = new Map<string, string>();
    bpjphExpiringAlerts.forEach((a) => skuMap.set(a.sku, `${a.sku} (BPJPH ${a.expiryDate})`));
    bpomBatchExpiringAlerts.forEach((b) => {
      const prev = skuMap.get(b.sku);
      skuMap.set(b.sku, prev ? `${prev} + Batch ${b.batchNumber}` : `${b.sku} (Batch ${b.batchNumber} exp ${b.expiryDate})`);
    });
    return {
      totalSkus: skuMap.size,
      halalCount: bpjphExpiringAlerts.length,
      batchCount: bpomBatchExpiringAlerts.length,
      tooltip: Array.from(skuMap.values()).join(' • '),
    };
  }, [bpjphExpiringAlerts, bpomBatchExpiringAlerts]);

  // Card classes
  const cardClass = `rounded-2xl border transition-all ${
    isLight
      ? 'bg-white border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.03)]'
      : 'bg-[#12141C] border-slate-800/80 shadow-[0_4px_16px_rgba(0,0,0,0.2)]'
  }`;

  const lotLabel = (count: number) =>
    isId ? `${count} Lot` : `${count} ${count === 1 ? 'Lot' : 'Lots'}`;

  return (
    <>
      <div className="space-y-3.5 animate-fadeIn" data-testid="qc-halal-module">
      {/* Strip 1: Compact Odoo QC & Halal Header Bar */}
      <div
        className={`px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
          isLight
            ? 'bg-white border-[#D8E8E0] text-[#0F241D] shadow-xs'
            : 'bg-[#0C1714] border-emerald-400/15 text-emerald-50'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-[#0A4D3C]/10 dark:bg-emerald-500/15 text-[#0A4D3C] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[15px] font-bold tracking-tight text-[#0F241D] dark:text-emerald-50 whitespace-nowrap">
                {isId ? 'Inspeksi QC & Halal (HACCP / BPOM)' : 'QC & Halal Inspection (HACCP / BPOM)'}
              </h1>
              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-500/10 text-teal-800 dark:text-teal-300 border border-teal-500/20">
                Gate 1 QC
              </span>
              {(bpjphExpiringAlerts.length > 0 || bpomBatchExpiringAlerts.length > 0) && (
                <button
                  type="button"
                  data-testid="qc-halal-expiry-pill"
                  onClick={() => setShowHalalAlertPanel((prev) => !prev)}
                  title={complianceExpirySummary.tooltip}
                  className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                >
                  <ShieldAlert className="w-3 h-3 shrink-0" />
                  <span>
                    {isId
                      ? `Halal BPJPH ≤${effectiveWarningDays}h: ${bpjphExpiringAlerts.length} SKU`
                      : `BPJPH Halal ≤${effectiveWarningDays}d: ${bpjphExpiringAlerts.length} SKU`}
                    {bpomBatchExpiringAlerts.length > 0
                      ? ` · ${bpomBatchExpiringAlerts.length} ${isId ? 'Batch' : bpomBatchExpiringAlerts.length === 1 ? 'Batch' : 'Batches'}`
                      : ''}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {canCreateInspection && (
          <button
            type="button"
            data-testid="qc-new-inspection-btn"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0A4D3C] hover:bg-[#083B2E] text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{isId ? 'Inspeksi Kualitas Baru' : 'New Quality Inspection'}</span>
          </button>
        )}
      </div>

      {/* Strip 2: Compact Single-Row Horizontal KPI Bar (<=54px) */}
      <div
        data-testid="qc-compact-kpi-bar"
        className={`rounded-xl border grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x ${
          isLight
            ? 'bg-white border-[#D8E8E0] divide-[#EAF2EE] shadow-xs'
            : 'bg-[#0C1714] border-emerald-400/15 divide-emerald-400/10'
        }`}
      >
        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-[#4B635B] dark:text-emerald-100/60 truncate">
              {isId ? 'Tingkat Lolos QC' : 'Pass Rate'}
            </div>
            <div className="text-[10px] text-[#4B635B] dark:text-emerald-100/50 truncate">
              {passedCount}/{activeQcRecords.length} Grade A/B
            </div>
          </div>
          <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
            {passRate}%
          </span>
        </div>

        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-[#4B635B] dark:text-emerald-100/60 truncate">
              {isId ? 'Karantina (Hold)' : 'Quarantine Hold'}
            </div>
            <div className="text-[10px] text-amber-700/80 dark:text-amber-300/70 truncate">
              {isId ? 'Menunggu uji ulang 24j' : '24h secondary re-test'}
            </div>
          </div>
          <span className="text-sm font-bold font-mono text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
            {lotLabel(quarantinedCount)}
          </span>
        </div>

        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-[#4B635B] dark:text-emerald-100/60 truncate">
              {isId ? 'Ditolak / Retur (RTV)' : 'Rejected / RTV'}
            </div>
            <div className="text-[10px] text-rose-700/80 dark:text-rose-300/70 truncate">
              {isId ? 'Klaim & nota debit' : 'Debit notes & claims'}
            </div>
          </div>
          <span className="text-sm font-bold font-mono text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0">
            {lotLabel(rejectedCount)}
          </span>
        </div>

        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-[#4B635B] dark:text-emerald-100/60 truncate">
              {isId ? 'Spesifikasi Rantai Dingin' : 'Cold-Chain Spec'}
            </div>
            <div className="text-[11px] font-bold font-mono text-teal-700 dark:text-teal-300 whitespace-nowrap truncate flex items-center gap-1">
              <Thermometer className="w-3 h-3 shrink-0" />
              <span>Chilled 2–4°C • Frozen -18°C</span>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Bilingual BPJPH Halal Expiry Strip (Click Header Pill to Expand) */}
      {showHalalAlertPanel && bpjphExpiringAlerts.length > 0 && (
        <div
          data-testid="qc-halal-expiry-panel"
          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-950/30 border-amber-800/60 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="font-bold">
              {isId
                ? `Peringatan Sertifikat Halal BPJPH (Masa Berlaku ≤ ${effectiveWarningDays} Hari): ${bpjphExpiringAlerts.length} SKU`
                : `BPJPH Halal Certificate Expiry Warning (≤ ${effectiveWarningDays} Days Remaining): ${bpjphExpiringAlerts.length} SKU`}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {bpjphExpiringAlerts.map((al) => (
                <button
                  key={al.sku}
                  type="button"
                  onClick={() => setSearchTerm(al.sku)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-white/90 dark:bg-[#060D0B] border border-amber-300/70 dark:border-amber-700/60 hover:border-amber-500 cursor-pointer"
                >
                  {al.sku} ({al.name}) · {al.certNumber} ·{' '}
                  {al.isExpired ? (isId ? 'KEDALUWARSA' : 'EXPIRED') : `${al.daysUntilExpiry}d ${isId ? 'tersisa' : 'left'}`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* QC Logs Table — Immediately Visible Above The Fold */}
      <div className={cardClass}>
        <div className={`px-4 py-2.5 border-b ${isLight ? 'border-[#DCEBE3] bg-[#F7FAF8]' : 'border-emerald-400/15 bg-[#060D0B]'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#0A4D3C] dark:text-emerald-400 shrink-0" />
              <h3 className={`text-sm font-bold truncate ${isLight ? 'text-[#0F241D]' : 'text-emerald-50'}`}>
                {isId ? 'Log Inspeksi Kualitas & Disposisi' : 'Quality Inspection Log & Disposition Records'}
              </h3>
              <span className="text-[10.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-[#0A4D3C] dark:text-emerald-300 shrink-0">
                {filteredRecords.length}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={isId ? 'Cari SKU atau batch...' : 'Search SKU or batch...'}
                  className={`pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none focus:border-[#0A4D3C] ${
                    isLight ? 'bg-white border-[#D8E8E0] text-[#0F241D]' : 'bg-[#0C1714] border-emerald-400/20 text-emerald-50 placeholder:text-emerald-100/40'
                  }`}
                />
              </div>

              <div className="flex items-center gap-1">
                {(['ALL', 'PASSED', 'QUARANTINED', 'REJECTED'] as const).map((disp) => (
                  <button
                    key={disp}
                    type="button"
                    onClick={() => setFilterDisposition(disp)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all capitalize cursor-pointer ${
                      filterDisposition === disp
                        ? 'bg-[#0A4D3C] text-white shadow-2xs'
                        : isLight
                        ? 'text-slate-600 hover:bg-slate-100'
                        : 'text-emerald-100/60 hover:bg-emerald-950/60'
                    }`}
                  >
                    {disp}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-sans">
            <thead className={`border-b text-[10px] uppercase font-bold tracking-wider ${
              isLight ? 'border-gray-200 bg-gray-50/70 text-gray-500' : 'border-slate-800/80 bg-[#090A0F] text-slate-400'
            }`}>
              <tr>
                <th className="py-3 px-4">QC Report ID</th>
                <th className="py-3 px-4">Product / SKU</th>
                <th className="py-3 px-4">Batch / Exp</th>
                <th className="py-3 px-4 text-center">Sample / Total</th>
                <th className="py-3 px-4">Physical Test Parameters</th>
                <th className="py-3 px-4 text-center">Disposition</th>
                <th className="py-3 px-4">Action Executed</th>
                <th className="py-3 px-4">Inspector / Notes</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-slate-800/80'}`}>
              {filteredRecords.map((rec) => (
                <tr
                  key={rec.id}
                  className={`transition-colors ${
                    isLight ? 'hover:bg-gray-50/80' : 'hover:bg-slate-900/70'
                  }`}
                >
                  <td className="py-3.5 px-4 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                    <div>{rec.id}</div>
                    <span className="text-[10px] text-gray-400 font-sans block">{rec.referenceType}</span>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="font-bold">{rec.productName}</div>
                    <span className="font-mono text-[11px] text-gray-500">{rec.sku}</span>
                  </td>

                  <td className="py-3.5 px-4 font-mono text-[11px]">
                    <div>{rec.batchNumber}</div>
                    <span className="text-[10px] text-gray-400">Exp: {rec.expiryDate}</span>
                  </td>

                  <td className="py-3.5 px-4 text-center font-mono">
                    <span className="font-bold">{rec.sampleQuantity}</span> / {rec.totalBatchQuantity}
                  </td>

                  <td className="py-3.5 px-4 space-y-0.5 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold">{rec.parameters.visualFreshness}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-mono">
                      <Thermometer className="w-3 h-3" />
                      <span>{rec.parameters.temperatureCelsius}°C</span>
                      <span className="text-[10px] opacity-75">
                        ({rec.parameters.coldChainCompliant ? 'Compliant' : 'Breach'})
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        rec.disposition === 'PASSED'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : rec.disposition === 'QUARANTINED'
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {rec.disposition === 'PASSED' && <CheckCircle2 className="w-3 h-3" />}
                      {rec.disposition === 'QUARANTINED' && <AlertTriangle className="w-3 h-3" />}
                      {rec.disposition === 'REJECTED' && <XCircle className="w-3 h-3" />}
                      <span>{rec.disposition}</span>
                    </span>
                  </td>

                  <td className="py-3.5 px-4 space-y-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-gray-100 dark:bg-[#090A0F] text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-800/80 inline-block">
                      {rec.actionTaken.replace(/_/g, ' ')}
                    </span>
                    {rec.putawayRackBinCode && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                        <MapPin className="w-2.5 h-2.5" />
                        <span>Rack: {rec.putawayRackBinCode}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-[11px] max-w-xs space-y-1.5">
                    <div className="font-semibold">{rec.inspectorName}</div>
                    <p className="text-gray-500 dark:text-slate-400 text-[10px] truncate">{rec.notes}</p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setDispatchQc({ record: rec, channel: 'email' })}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          isLight
                            ? 'border-gray-200 text-indigo-700 hover:bg-indigo-50'
                            : 'border-slate-800/80 text-indigo-300 hover:bg-slate-900/90'
                        }`}
                        title="Email HACCP QC & RTV Report"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDispatchQc({ record: rec, channel: 'whatsapp' })}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          isLight
                            ? 'border-gray-200 text-emerald-700 hover:bg-emerald-50'
                            : 'border-slate-800/80 text-emerald-400 hover:bg-slate-900/90'
                        }`}
                        title="Send HACCP QC & RTV Report via WhatsApp"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecallLotModal(rec.batchNumber)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          isLight
                            ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'border-rose-800/60 text-rose-300 hover:bg-rose-950/30'
                        }`}
                        title="1-Click BPOM/HACCP Batch Recall Traceability"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>Recall Trace</span>
                      </button>
                      {canIssueRtv && (rec.disposition === 'REJECTED' || rec.disposition === 'QUARANTINED') && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiClient.createComplianceRtv({
                                qcInspectionId: rec.id,
                                storeId: rec.storeId,
                                storeName: rec.storeName,
                                sku: rec.sku,
                                productName: rec.productName,
                                lotNumber: rec.batchNumber,
                                quantityReturned: Math.max(1, rec.sampleQuantity || 1),
                                reason: `QC ${rec.disposition}: ${rec.notes || rec.actionTaken}`,
                              });
                              onShowToast('RTV Debit Note Issued', res.message);
                              if (onRefreshData) onRefreshData();
                            } catch (err: any) {
                              onShowToast('RTV Error', err.message || 'Failed to generate RTV Debit Note');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <ArrowRight className="w-3 h-3" />
                          <span>Issue RTV Debit Note</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    {/* New Quality Inspection Modal - Portaled to document.body to break out of all container/transform/overflow clipping */}
    {isModalOpen &&
      createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className={`w-full max-w-xl p-5 sm:p-6 rounded-2xl border shadow-2xl space-y-4 my-auto relative ${
              isLight ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3 border-gray-100 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                <div>
                  <h3 className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-slate-100'}`}>
                    New Perishables Quality Inspection
                  </h3>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Record physical inspection, cold-chain temperature &amp; disposition actions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-gray-600 dark:hover:text-slate-200 p-1 rounded-lg transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Select Item SKU
                  </label>
                  <select
                    value={selectedSku}
                    onChange={(e) => setSelectedSku(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    {inventory.map((i, idx) => (
                      <option key={`${i.sku}-${idx}`} value={i.sku} className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">
                        {i.sku} - {i.productName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Batch / Lot Number
                  </label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Audit Source
                  </label>
                  <select
                    value={refType}
                    onChange={(e) => setRefType(e.target.value as any)}
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    <option value="INCOMING_PO" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Incoming PO Delivery</option>
                    <option value="INTER_WAREHOUSE_TRANSFER" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Warehouse Transfer</option>
                    <option value="PERIODIC_SPOILAGE_CHECK" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Periodic Shelf Spoilage</option>
                  </select>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Sample Qty
                  </label>
                  <input
                    type="number"
                    value={sampleQty}
                    onChange={(e) => setSampleQty(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Total Batch Qty
                  </label>
                  <input
                    type="number"
                    value={totalBatchQty}
                    onChange={(e) => setTotalBatchQty(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              {/* Physical Parameters Card */}
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800/80 space-y-3 bg-gray-50/50 dark:bg-[#090A0F]">
                <span className={`font-bold text-xs flex items-center gap-1.5 ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                  <Sparkles className="w-3.5 h-3.5" />
                  Sensory &amp; Cold-Chain Physical Evaluation
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Visual Freshness Grade
                    </label>
                    <select
                      value={visualFreshness}
                      onChange={(e) => handleVisualChange(e.target.value as any)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                        isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                      }`}
                    >
                      <option value="Grade A (Pristine)" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Grade A (Pristine)</option>
                      <option value="Grade B (Acceptable)" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Grade B (Acceptable)</option>
                      <option value="Defective (Browning/Bruised)" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Defective (Browning/Bruised)</option>
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Cold-Chain Temp (°C)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={temperatureCelsius}
                      onChange={(e) => handleTempChange(Number(e.target.value))}
                      className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs ${
                        temperatureCelsius > 4.5
                          ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold'
                          : isLight
                          ? 'bg-white border-gray-300 text-gray-900'
                          : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Packaging Integrity
                    </label>
                    <select
                      value={packagingIntegrity}
                      onChange={(e) => setPackagingIntegrity(e.target.value as any)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                        isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                      }`}
                    >
                      <option value="Sealed & Intact" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Sealed &amp; Intact</option>
                      <option value="Minor Scuff" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Minor Scuff</option>
                      <option value="Damaged/Leaking" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Damaged / Leaking</option>
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Sensory Odor Check
                    </label>
                    <select
                      value={sensoryOdorCheck}
                      onChange={(e) => setSensoryOdorCheck(e.target.value as any)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                        isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                      }`}
                    >
                      <option value="Normal & Fresh" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Normal &amp; Fresh</option>
                      <option value="Off-Odor / Souring" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Off-Odor / Souring</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Disposition & Action */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Inspection Disposition
                  </label>
                  <select
                    value={disposition}
                    onChange={(e) => setDisposition(e.target.value as QCDisposition)}
                    className={`w-full px-3 py-2 rounded-xl border font-bold ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    <option value="PASSED" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">PASSED (Food Grade OK)</option>
                    <option value="QUARANTINED" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">QUARANTINED (Hold for 24h)</option>
                    <option value="REJECTED" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">REJECTED (Non-Compliant)</option>
                  </select>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Operational Action
                  </label>
                  <select
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value as QCDispositionAction)}
                    className={`w-full px-3 py-2 rounded-xl border font-bold ${
                      isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                    }`}
                  >
                    <option value="RELEASE_TO_SHELF" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Release to Shelf Inventory</option>
                    <option value="QUARANTINE_HOLD" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Quarantine Cold Cell</option>
                    <option value="RETURN_TO_VENDOR" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Return to Vendor (Debit Note)</option>
                    <option value="SCRAP_WASTE" className="bg-white dark:bg-[#090A0F] text-gray-900 dark:text-slate-200">Scrap to Waste Expense</option>
                  </select>
                </div>
              </div>

              {/* Directed Putaway Slotting Recommendation (for PASSED lots) */}
              {disposition === 'PASSED' && (
                <div
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    isLight
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-emerald-950/25 border-emerald-800/50 text-emerald-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      <MapPin className="w-3.5 h-3.5" />
                      Directed Putaway &amp; Zone-Aware Rack Slotting
                    </span>
                    {putawaySuggestion?.requiredStorageZone && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                        {putawaySuggestion.requiredStorageZone}
                      </span>
                    )}
                  </div>
                  {putawaySuggestion && (putawaySuggestion.skuHalalStatus || putawaySuggestion.bpomRegNumber || putawaySuggestion.bpjphCertNumber) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      {putawaySuggestion.skuHalalStatus && (
                        <span
                          className={`px-2 py-0.5 rounded font-bold border ${
                            putawaySuggestion.skuHalalStatus === 'NON_HALAL'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                              : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {putawaySuggestion.skuHalalStatus}
                        </span>
                      )}
                      {putawaySuggestion.bpomRegNumber && (
                        <span className="px-2 py-0.5 rounded bg-white/70 dark:bg-[#090A0F] border border-slate-300/60 dark:border-slate-800/80">
                          {putawaySuggestion.bpomRegNumber}
                        </span>
                      )}
                      {putawaySuggestion.bpjphCertNumber && (
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            putawaySuggestion.bpjphExpiringSoon
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40 font-bold'
                              : 'bg-white/70 dark:bg-[#090A0F] border-slate-300/60 dark:border-slate-800/80'
                          }`}
                        >
                          BPJPH: {putawaySuggestion.bpjphCertNumber}
                          {putawaySuggestion.bpjphExpiringSoon && putawaySuggestion.bpjphDaysUntilExpiry !== undefined
                            ? ` (Exp ${putawaySuggestion.bpjphDaysUntilExpiry}d!)`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}
                  {putawaySuggestion?.segregationAlert && (
                    <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      {putawaySuggestion.segregationAlert}
                    </div>
                  )}
                  {putawayLoading ? (
                    <div className="text-[11px] opacity-75">Computing optimal cold-chain / lot-segregated rack...</div>
                  ) : putawaySuggestion?.recommendedRack ? (
                    <div className="space-y-2">
                      <div className="text-[11px] leading-snug">
                        <strong>Recommended Bin:</strong>{' '}
                        <span className="font-mono font-bold">{putawaySuggestion.recommendedRack.rackBinCode}</span> —{' '}
                        {putawaySuggestion.reason}
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold mb-1 opacity-80">
                          Assign Putaway Rack Bin (Auto-Selected or Override)
                        </label>
                        <select
                          value={selectedPutawayRack}
                          onChange={(e) => setSelectedPutawayRack(e.target.value)}
                          className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs font-bold ${
                            isLight ? 'bg-white border-emerald-300 text-gray-900' : 'bg-[#090A0F] border-emerald-700 text-slate-100'
                          }`}
                        >
                          {[putawaySuggestion.recommendedRack, ...putawaySuggestion.alternatives].map((cand, idx) => (
                            <option key={cand.rackBinCode} value={cand.rackBinCode}>
                              {idx === 0 ? '★ ' : ''}
                              {cand.rackBinCode} · {cand.storageZone} · Free {cand.remainingCapacity}/{cand.maxCapacity} (
                              {cand.rotationPolicy})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] opacity-80">
                      No matching zone rack configured yet — batch will release to general zone stock.
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                  Inspector Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record sensory evaluation details, quarantine reasoning, or vendor credit references..."
                  className={`w-full px-3 py-2 rounded-xl border ${
                    isLight ? 'bg-white border-gray-300 text-gray-900' : 'bg-[#090A0F] border-slate-800/80 text-slate-100 placeholder:text-slate-500'
                  }`}
                />
                <p className={`text-[10px] mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Provide audit reasoning for quarantine or vendor debit note
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-800/80 text-xs font-semibold text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-900/90 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {isSubmitting ? 'Recording...' : 'Submit QC Record'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      {dispatchQc && (() => {
        const rec = dispatchQc.record;
        const total = Math.max(0, Number(rec.totalBatchQuantity) || 0);
        const passed = rec.disposition === 'PASSED' ? total : 0;
        const quarantine = rec.disposition === 'QUARANTINED' ? total : 0;
        const rejectedRtv = rec.disposition === 'REJECTED' ? total : 0;
        const passRate = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;
        return (
          <DocumentDispatchModal
            isOpen={Boolean(dispatchQc)}
            onClose={() => setDispatchQc(null)}
            theme={theme}
            initialChannel={dispatchQc.channel}
            docType="QC_REPORT"
            docId={rec.id}
            docNumber={rec.id}
            docSummary={`Product: ${rec.sku} — ${rec.productName} (Batch ${rec.batchNumber})\nCold-Chain Temp: ${rec.parameters.temperatureCelsius}°C (${rec.parameters.coldChainCompliant ? 'Compliant' : 'BREACH'})\nPassed: ${passed} | Quarantine Hold: ${quarantine} | Rejected RTV: ${rejectedRtv} | Pass Rate: ${passRate}%`}
            defaultRecipientName={`QA / Supplier Liaison (${rec.storeName})`}
            defaultRecipientEmail="qa-vendor-compliance@grocemart.co.id"
            defaultRecipientPhone="081288001122"
            onShowToast={onShowToast}
          />
        );
      })()}
      {recallLotModal !== null && (
        <BatchRecallTraceModal
          isOpen={recallLotModal !== null}
          onClose={() => setRecallLotModal(null)}
          theme={theme}
          initialLotNumber={recallLotModal}
          activeStaffSession={activeStaffSession}
          onShowToast={onShowToast}
          onRecallExecuted={() => {
            if (onRefreshData) onRefreshData();
            loadQcData();
          }}
        />
      )}
  </>
);
};
