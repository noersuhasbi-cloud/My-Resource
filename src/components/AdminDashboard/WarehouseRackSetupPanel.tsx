import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  Edit3,
  Layers,
  Lock,
  Plus,
  Search,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  InventoryBatch,
  InventoryItem,
  RackHalalZone,
  RackRotationPolicy,
  RemovalStrategyType,
  StaffShiftSession,
  StoreOutletSchedule,
  WarehouseRackConfig,
  WarehouseRackStorageZone,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import {
  canSessionViewValuation,
  getSessionAssignedBranchId,
  isSessionBranchScoped,
  normalizeEnterpriseRole,
} from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';

interface WarehouseRackSetupPanelProps {
  theme: 'light' | 'dark';
  activeStaffSession?: StaffShiftSession | null;
  storeOutlets: StoreOutletSchedule[];
  selectedOutletFilter: string;
  inventory: InventoryItem[];
  batches: InventoryBatch[];
  readOnly?: boolean;
  onRefreshAll: () => Promise<void> | void;
  onShowToast: (title: string, message: string) => void;
}

const STORAGE_ZONES: WarehouseRackStorageZone[] = [
  'Ambient Dry',
  'Chilled Walk-In (2°C–4°C)',
  'Deep Freeze (-20°C)',
  'Quarantine Hold Cage',
];

export const WarehouseRackSetupPanel: React.FC<WarehouseRackSetupPanelProps> = ({
  theme,
  activeStaffSession,
  storeOutlets,
  selectedOutletFilter,
  inventory,
  batches,
  readOnly = false,
  onRefreshAll,
  onShowToast,
}) => {
  const { dict } = useTranslation();
  const inv = dict.inventory;
  const isLight = theme === 'light';
  const canonicalRole = activeStaffSession ? normalizeEnterpriseRole(activeStaffSession.userRole) : 'super_admin';
  const isReadOnly =
    readOnly || (canonicalRole === 'warehouse' && !canSessionViewValuation(activeStaffSession));
  const branchScoped = isSessionBranchScoped(activeStaffSession) || canonicalRole === 'store_manager' || isReadOnly;
  const lockedBranchId = branchScoped
    ? getSessionAssignedBranchId(activeStaffSession) || 'store-jkt-senopati'
    : null;

  const [outletId, setOutletId] = useState<string>(
    lockedBranchId ||
      (selectedOutletFilter && selectedOutletFilter !== 'ALL' && selectedOutletFilter !== 'CONSOLIDATED'
        ? selectedOutletFilter
        : 'store-jkt-senopati')
  );

  useEffect(() => {
    if (lockedBranchId) {
      setOutletId(lockedBranchId);
    } else if (selectedOutletFilter && selectedOutletFilter !== 'ALL' && selectedOutletFilter !== 'CONSOLIDATED') {
      setOutletId(selectedOutletFilter);
    }
  }, [lockedBranchId, selectedOutletFilter]);

  const [racks, setRacks] = useState<WarehouseRackConfig[]>([]);
  const [rackSearch, setRackSearch] = useState<string>('');
  const [inspectedRack, setInspectedRack] = useState<WarehouseRackConfig | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSavingRack, setIsSavingRack] = useState<boolean>(false);
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  // Rack Form State
  const [editingRackId, setEditingRackId] = useState<string | undefined>(undefined);
  const [rackBinCode, setRackBinCode] = useState<string>('');
  const [storageZone, setStorageZone] = useState<WarehouseRackStorageZone>('Chilled Walk-In (2°C–4°C)');
  const [rotationPolicy, setRotationPolicy] = useState<RackRotationPolicy>('STRICT_FEFO');
  const [rackHalalZone, setRackHalalZone] = useState<RackHalalZone>('HALAL_DEDICATED');
  const [maxCapacity, setMaxCapacity] = useState<number>(250);
  const [rackNotes, setRackNotes] = useState<string>('');

  // SKU / Batch Assignment State
  const [assignSku, setAssignSku] = useState<string>(inventory[0]?.sku || 'SKU-PRD-001');
  const [assignBatchId, setAssignBatchId] = useState<string>('');
  const [assignRackCode, setAssignRackCode] = useState<string>('');
  const [assignStrategy, setAssignStrategy] = useState<RemovalStrategyType>('FEFO');

  const loadRacks = async (targetStore: string) => {
    setIsLoading(true);
    try {
      const res = await apiClient.getWarehouseRacks(targetStore);
      const list = res.racks || [];
      setRacks(list);
      if (list.length > 0 && !list.some((r) => r.rackBinCode === assignRackCode)) {
        setAssignRackCode(list[0].rackBinCode);
      }
    } catch (err: any) {
      onShowToast('Rack Load Failed', err?.message || 'Unable to load warehouse racks.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadRacks(outletId);
  }, [outletId]);

  const outletBatches = useMemo(
    () => batches.filter((b) => b.storeId === outletId && b.sku === assignSku),
    [batches, outletId, assignSku]
  );

  const summary = useMemo(() => {
    const totalRacks = racks.length;
    const totalCap = racks.reduce((s, r) => s + (r.maxCapacity || 0), 0);
    const totalOcc = racks.reduce((s, r) => s + (r.currentOccupancy || 0), 0);
    const fefoCount = racks.filter((r) => r.rotationPolicy === 'STRICT_FEFO').length;
    const fifoCount = racks.filter((r) => r.rotationPolicy === 'STRICT_FIFO').length;
    return {
      totalRacks,
      totalCap,
      totalOcc,
      utilPct: totalCap > 0 ? Math.min(100, Math.round((totalOcc / totalCap) * 100)) : 0,
      fefoCount,
      fifoCount,
    };
  }, [racks]);

  const handleSaveRack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackBinCode.trim()) return;
    setIsSavingRack(true);
    try {
      const res = await apiClient.saveWarehouseRack({
        id: editingRackId,
        rackBinCode: rackBinCode.trim().toUpperCase(),
        storeId: outletId,
        storageZone,
        rotationPolicy,
        maxCapacity,
        rackHalalZone,
        notes: rackNotes,
      });
      setRacks(res.racks || []);
      setEditingRackId(undefined);
      setRackBinCode('');
      setRackHalalZone('HALAL_DEDICATED');
      setRackNotes('');
      onShowToast('Rack Configuration Saved', res.message);
      await onRefreshAll();
    } catch (err: any) {
      onShowToast('Rack Save Failed', err?.message || 'Unable to save rack configuration.');
    } finally {
      setIsSavingRack(false);
    }
  };

  const handleAssignSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignSku || !assignRackCode) return;
    setIsAssigning(true);
    try {
      const res = await apiClient.assignSkuBatchToRack({
        storeId: outletId,
        sku: assignSku,
        rackBinCode: assignRackCode,
        rotationStrategy: assignStrategy,
        batchId: assignBatchId || undefined,
      });
      onShowToast('Rack & Rotation Updated', res.message);
      await Promise.all([loadRacks(outletId), onRefreshAll()]);
    } catch (err: any) {
      onShowToast('Assignment Failed', err?.message || 'Unable to assign SKU/batch to rack.');
    } finally {
      setIsAssigning(false);
    }
  };

  const cardClass =
    'bg-white dark:bg-[#0B1714] border border-slate-200 dark:border-[#1A312A]/80 rounded-2xl shadow-xs transition-colors duration-200';
  const subCardClass =
    'bg-slate-50 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 rounded-xl transition-colors duration-200';
  const inputClass =
    'w-full px-3 py-2 rounded-xl border text-xs bg-white dark:bg-[#06100D] border-slate-300 dark:border-[#1A312A]/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#164E29] dark:focus:ring-emerald-400';
  const textTitle = 'text-slate-900 dark:text-slate-100';
  const textMuted = 'text-slate-500 dark:text-slate-400';

  const productNameBySku = useMemo(() => {
    const map: Record<string, string> = {};
    inventory.forEach((it) => {
      map[it.sku] = it.name || it.productName || it.sku;
    });
    return map;
  }, [inventory]);

  const formatHalalLabel = (zone?: RackHalalZone) => {
    if (zone === 'NON_HALAL_SEGREGATED') return inv.rackNonHalalSegregated;
    if (zone === 'HALAL_DEDICATED') return inv.rackHalalDedicated;
    return inv.rackGeneralAmbient;
  };

  const formatRotationLabel = (policy: RackRotationPolicy) =>
    policy === 'STRICT_FEFO' ? inv.rackPolicyFefo : inv.rackPolicyFifo;

  const formatZoneLabel = (zone: WarehouseRackStorageZone | string) => {
    if (zone.includes('Quarantine')) return inv.rackZoneQuarantine;
    if (zone.includes('Freeze')) return inv.rackZoneFreezer;
    if (zone.includes('Chilled')) return inv.rackZoneChilled;
    return inv.rackZoneAmbient;
  };

  const formatHumanRackLabel = (code: string, zone: string) => {
    const parts = code.toUpperCase().split('-');
    const rPart = parts.find((p) => /^R\d+$/i.test(p));
    const bPart = parts.find((p) => /^B\d+$/i.test(p));
    const rackLetter = rPart ? String.fromCharCode(64 + Math.min(26, Math.max(1, Number(rPart.slice(1)) || 1))) : 'A';
    const binNum = bPart ? bPart.slice(1).padStart(2, '0') : '01';
    const prefix = zone.includes('Quarantine')
      ? inv.rackLabelQuarantine
      : zone.includes('Freeze')
      ? inv.rackLabelFreezer
      : zone.includes('Chilled')
      ? inv.rackLabelChilled
      : inv.rackLabelDry;
    return `${prefix} ${rackLetter} • ${inv.rackWordBin} ${binNum}`;
  };

  const filteredRacks = useMemo(() => {
    const q = rackSearch.trim().toLowerCase();
    if (!q) return racks;
    return racks.filter((r) => {
      const human = formatHumanRackLabel(r.rackBinCode, r.storageZone).toLowerCase();
      const zone = formatZoneLabel(r.storageZone).toLowerCase();
      const halal = formatHalalLabel(r.rackHalalZone).toLowerCase();
      const skuText = r.assignedSkus
        .map((s) => `${s} ${productNameBySku[s] || ''}`)
        .join(' ')
        .toLowerCase();
      return (
        r.rackBinCode.toLowerCase().includes(q) ||
        human.includes(q) ||
        zone.includes(q) ||
        halal.includes(q) ||
        skuText.includes(q)
      );
    });
  }, [racks, rackSearch, productNameBySku, inv]);

  const inspectedRackBatches = useMemo(() => {
    if (!inspectedRack) return [];
    return batches.filter(
      (b) =>
        b.storeId === inspectedRack.storeId &&
        (b.rackBinCode === inspectedRack.rackBinCode ||
          (inspectedRack.assignedSkus.includes(b.sku) && !b.rackBinCode)) &&
        b.currentStock > 0
    );
  }, [inspectedRack, batches]);

  return (
    <div className="space-y-3" data-testid="warehouse-rack-setup-panel">
      {/* Compact 1-Row Header, KPI Strip & Omni-Search Bar */}
      <div className={`${cardClass} px-4 py-3 space-y-2.5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <Warehouse className="w-4 h-4 text-[#164E29] dark:text-emerald-400 shrink-0" />
            <h3 className={`text-sm font-bold ${textTitle} whitespace-nowrap`}>{inv.rackPageTitle}</h3>
            {isReadOnly && (
              <span
                data-testid="rack-setup-readonly-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#0F1F1B]/80 dark:text-slate-300 dark:border-[#1A312A]"
              >
                <Lock className="w-3 h-3" />
                {inv.rackReadOnlyBadge}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sleek Inline KPI Chips */}
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums flex-wrap">
              <span className={`${subCardClass} px-2.5 py-1`}>
                <span className={textMuted}>{inv.rackKpiTotalRacks}:</span>{' '}
                <strong className={textTitle}>{summary.totalRacks}</strong>
              </span>
              <span className={`${subCardClass} px-2.5 py-1`}>
                <span className={textMuted}>{inv.rackKpiOccupancy}:</span>{' '}
                <strong className="text-[#0F4C3A] dark:text-emerald-400">
                  {summary.totalOcc.toLocaleString('id-ID')}/{summary.totalCap.toLocaleString('id-ID')} ({summary.utilPct}%)
                </strong>
              </span>
              <span className={`${subCardClass} px-2.5 py-1`}>
                <span className={textMuted}>{inv.rackKpiFefo}:</span>{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">{summary.fefoCount}</strong>
              </span>
              <span className={`${subCardClass} px-2.5 py-1`}>
                <span className={textMuted}>{inv.rackKpiFifo}:</span>{' '}
                <strong className="text-sky-600 dark:text-sky-400">{summary.fifoCount}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1A312A]/80">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="rack-omni-search"
              value={rackSearch}
              onChange={(e) => setRackSearch(e.target.value)}
              placeholder={inv.rackSearchPlaceholder}
              className={`${inputClass} pl-8 py-1.5`}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lockedBranchId ? (
              <span
                data-testid="rack-branch-locked-pill"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>{storeOutlets.find((s) => s.storeId === lockedBranchId)?.storeName || lockedBranchId}</span>
              </span>
            ) : (
              <select
                value={outletId}
                onChange={(e) => setOutletId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold bg-white dark:bg-[#06100D] border-slate-300 dark:border-[#1A312A]/80 text-slate-900 dark:text-slate-100"
              >
                {storeOutlets.map((s) => (
                  <option key={s.storeId} value={s.storeId}>
                    {s.storeName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Configurator Forms for Owner / Branch Manager Only */}
      {!isReadOnly && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleSaveRack} className={`${cardClass} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between">
            <h4 className={`text-xs sm:text-sm font-bold ${textTitle} flex items-center gap-1.5`}>
              <Plus className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
              {editingRackId ? 'Edit Rack / Bin Topology' : 'Create / Update Rack & Bin'}
            </h4>
            {editingRackId && (
              <button
                type="button"
                onClick={() => {
                  setEditingRackId(undefined);
                  setRackBinCode('');
                  setRackNotes('');
                }}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Clear Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Rack / Bin Code</label>
              <input
                type="text"
                required
                value={rackBinCode}
                onChange={(e) => setRackBinCode(e.target.value)}
                placeholder="e.g. SEN-CHL-R01-B02"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Storage Zone</label>
              <select
                value={storageZone}
                onChange={(e) => setStorageZone(e.target.value as WarehouseRackStorageZone)}
                className={inputClass}
              >
                {STORAGE_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Default Rotation Policy</label>
              <select
                value={rotationPolicy}
                onChange={(e) => setRotationPolicy(e.target.value as RackRotationPolicy)}
                className={inputClass}
              >
                <option value="STRICT_FEFO">{inv.rackPolicyFefo}</option>
                <option value="STRICT_FIFO">{inv.rackPolicyFifo}</option>
              </select>
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Max Capacity (Units)</label>
              <input
                type="number"
                min={1}
                required
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(Math.max(1, Number(e.target.value)))}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Halal Segregation Zone (UU JPH)</label>
              <select
                value={rackHalalZone}
                onChange={(e) => setRackHalalZone(e.target.value as RackHalalZone)}
                className={inputClass}
              >
                <option value="HALAL_DEDICATED">{inv.rackHalalDedicated}</option>
                <option value="NON_HALAL_SEGREGATED">{inv.rackNonHalalSegregated}</option>
                <option value="GENERAL_AMBIENT">{inv.rackGeneralAmbient}</option>
              </select>
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Handling / Zone Notes</label>
              <input
                type="text"
                value={rackNotes}
                onChange={(e) => setRackNotes(e.target.value)}
                placeholder="e.g. HACCP cold-chain aisle 2, shelf height 1.8m"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingRack}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#164E29] hover:bg-[#0F4C3A] dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-400 dark:border dark:border-emerald-700/70 text-white transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isSavingRack ? 'Saving...' : editingRackId ? 'Update Rack/Bin' : 'Save Rack/Bin'}
            </button>
          </div>
        </form>

        <form onSubmit={handleAssignSku} className={`${cardClass} p-4 sm:p-5 space-y-3`}>
          <h4 className={`text-xs sm:text-sm font-bold ${textTitle} flex items-center gap-1.5`}>
            <ArrowRightLeft className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
            SKU-to-Rack Assignment &amp; Live FEFO/FIFO Override
          </h4>
          <p className={`text-[11px] ${textMuted}`}>
            Immediately updates lot rack location and POS / B2B deduction order (<code className="font-mono">deductBatchesByStrategy</code>) for this outlet.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Target SKU</label>
              <select
                value={assignSku}
                onChange={(e) => {
                  setAssignSku(e.target.value);
                  setAssignBatchId('');
                }}
                className={inputClass}
              >
                {inventory.map((it) => (
                  <option key={it.sku} value={it.sku}>
                    {it.sku} — {it.name || it.productName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Specific Batch (Optional)</label>
              <select
                value={assignBatchId}
                onChange={(e) => setAssignBatchId(e.target.value)}
                className={inputClass}
              >
                <option value="">All active batches for SKU at outlet</option>
                {outletBatches.map((b) => (
                  <option key={b.batchId} value={b.batchId}>
                    {b.lotNumber} ({b.currentStock} u · Exp {b.expiryDate.split('T')[0]})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>Target Rack / Bin Code</label>
              <select
                value={assignRackCode}
                onChange={(e) => setAssignRackCode(e.target.value)}
                className={`${inputClass} font-mono`}
              >
                {racks.map((r) => (
                  <option key={r.id} value={r.rackBinCode}>
                    {r.rackBinCode} ({formatZoneLabel(r.storageZone)}{r.rackHalalZone ? ` · ${formatHalalLabel(r.rackHalalZone)}` : ''})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>SKU Rotation Strategy</label>
              <div className="grid grid-cols-2 gap-2">
                {(['FEFO', 'FIFO'] as RemovalStrategyType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAssignStrategy(mode)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] cursor-pointer ${
                      assignStrategy === mode
                        ? 'bg-[#164E29] text-white border-[#164E29] dark:bg-emerald-950/80 dark:text-emerald-400 dark:border-emerald-800/50'
                        : 'bg-white dark:bg-[#06100D] border-slate-300 dark:border-[#1A312A]/80 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#0B1714]/90'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isAssigning || racks.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#164E29] hover:bg-[#0F4C3A] dark:bg-emerald-950/80 dark:hover:bg-emerald-900 dark:text-emerald-400 dark:border dark:border-emerald-800/50 text-white transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-3.5 h-3.5" />
              {isAssigning ? 'Assigning...' : 'Assign SKU & Apply Strategy'}
            </button>
          </div>
        </form>
      </div>
      )}

      {/* Rack Directory Table (Clickable Rows -> Right Slide-Over Inspector) */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className={isLight ? 'bg-slate-50 text-slate-600 border-b border-slate-200' : 'bg-[#06100D] text-slate-400 border-b border-[#1A312A]/80'}>
              <tr>
                <th className="py-2.5 px-3 font-semibold">{inv.rackColBinCode}</th>
                <th className="py-2.5 px-3 font-semibold">{inv.rackColZone}</th>
                <th className="py-2.5 px-3 font-semibold">{inv.rackColRotation}</th>
                <th className="py-2.5 px-3 font-semibold">{inv.rackColOccupancy}</th>
                <th className="py-2.5 px-3 font-semibold">{inv.rackColAssignedSkus}</th>
                {!isReadOnly && <th className="py-2.5 px-3 font-semibold text-right">{inv.rackColAction}</th>}
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
              {filteredRacks.map((rack) => {
                const pct =
                  rack.maxCapacity > 0
                    ? Math.min(100, Math.round((rack.currentOccupancy / rack.maxCapacity) * 100))
                    : 0;
                const assignedNames = rack.assignedSkus.map((sku) => productNameBySku[sku] || sku);
                const fullTooltip = rack.assignedSkus
                  .map((sku) => `${sku} — ${productNameBySku[sku] || sku}`)
                  .join('\n');
                const previewNames = assignedNames.slice(0, 2).map((n) => n.split(' ').slice(0, 2).join(' ')).join(', ');
                const extraCount = Math.max(0, assignedNames.length - 2);
                return (
                  <tr
                    key={rack.id}
                    data-testid={`rack-row-${rack.rackBinCode}`}
                    onClick={() => setInspectedRack(rack)}
                    className={`cursor-pointer transition-colors ${
                      isLight ? 'hover:bg-emerald-50/40' : 'hover:bg-[#0B1714]/70'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                        {rack.rackBinCode}
                      </div>
                      <div className={`text-[11px] font-medium ${textMuted}`}>
                        {formatHumanRackLabel(rack.rackBinCode, rack.storageZone)}
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 ${textTitle}`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                            rack.storageZone.includes('Quarantine')
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30'
                              : rack.storageZone.includes('Freeze')
                              ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/30'
                              : rack.storageZone.includes('Chilled')
                              ? 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:border-cyan-500/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30'
                          }`}
                        >
                          {formatZoneLabel(rack.storageZone)}
                        </span>
                        {rack.rackHalalZone && (
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                              rack.rackHalalZone === 'NON_HALAL_SEGREGATED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30'
                                : rack.rackHalalZone === 'HALAL_DEDICATED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#06100D] dark:text-slate-300 dark:border-[#1A312A]/80'
                            }`}
                          >
                            {formatHalalLabel(rack.rackHalalZone)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                          rack.rotationPolicy === 'STRICT_FEFO'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                        }`}
                      >
                        {formatRotationLabel(rack.rotationPolicy)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 min-w-[155px]">
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span className={textTitle}>
                          {rack.currentOccupancy} / {rack.maxCapacity}
                        </span>
                        <span className={pct >= 90 ? 'text-rose-600 font-bold' : textMuted}>{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#06100D] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-[#0F4C3A] dark:bg-emerald-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 text-[11.5px] ${textMuted}`} title={fullTooltip || undefined}>
                      {rack.assignedSkus.length > 0 ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0F1F1B]/80 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {rack.assignedSkus.length} {inv.rackProductsCount}
                          </span>
                          <span className="truncate max-w-[200px] text-slate-600 dark:text-slate-300">
                            {previewNames}
                            {extraCount > 0 ? ` +${extraCount}` : ''}
                          </span>
                        </div>
                      ) : (
                        <span className="italic">{inv.rackEmptyBin}</span>
                      )}
                    </td>
                    {!isReadOnly && (
                      <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRackId(rack.id);
                            setRackBinCode(rack.rackBinCode);
                            setStorageZone(rack.storageZone);
                            setRotationPolicy(rack.rotationPolicy);
                            setRackHalalZone(rack.rackHalalZone || 'HALAL_DEDICATED');
                            setMaxCapacity(rack.maxCapacity);
                            setRackNotes(rack.notes || '');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-[#1A312A]/80 dark:bg-[#06100D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B1714]/90 transition-all cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredRacks.length === 0 && (
                <tr>
                  <td colSpan={isReadOnly ? 5 : 6} className={`py-8 text-center text-xs ${textMuted}`}>
                    {isLoading ? '...' : rackSearch.trim() ? inv.rackNoMatch : inv.rackEmptyBin}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right Slide-Over Rack Inspector Portal */}
      {inspectedRack &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-[1px] flex justify-end"
            onClick={() => setInspectedRack(null)}
          >
            <div
              data-testid="rack-inspector-drawer"
              className="w-full max-w-md h-full bg-white dark:bg-[#0B1714] border-l border-slate-200 dark:border-[#1A312A] shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                    {inv.rackInspectorTitle}
                  </p>
                  <h4 className={`text-base font-bold font-mono mt-0.5 ${textTitle}`}>
                    {inspectedRack.rackBinCode}
                  </h4>
                  <p className={`text-xs ${textMuted}`}>
                    {formatHumanRackLabel(inspectedRack.rackBinCode, inspectedRack.storageZone)} ·{' '}
                    {formatZoneLabel(inspectedRack.storageZone)} · {formatHalalLabel(inspectedRack.rackHalalZone)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedRack(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                  aria-label={inv.rackInspectorClose}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-3 bg-slate-50/70 dark:bg-[#06100D] border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between text-xs">
                <span className={textMuted}>{inv.rackInspectorCapacity}</span>
                <span className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                  {inspectedRack.currentOccupancy} / {inspectedRack.maxCapacity} (
                  {inspectedRack.maxCapacity > 0
                    ? Math.min(100, Math.round((inspectedRack.currentOccupancy / inspectedRack.maxCapacity) * 100))
                    : 0}
                  %)
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
                {inspectedRackBatches.length === 0 ? (
                  <p className={`text-xs text-center py-8 ${textMuted}`}>{inv.rackInspectorEmpty}</p>
                ) : (
                  inspectedRackBatches.map((b) => (
                    <div
                      key={b.batchId}
                      className="rounded-xl border border-slate-200 dark:border-[#1A312A] p-3 bg-white dark:bg-[#06100D] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${textTitle}`}>{b.productName}</div>
                          <div className={`text-[11px] font-mono ${textMuted}`}>{b.sku}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0F4C3A] dark:bg-emerald-950/60 dark:text-emerald-300 font-mono text-xs font-bold whitespace-nowrap">
                          {b.currentStock} {inv.retUnitsWord}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        <span>
                          {inv.rackInspectorLot}: {b.lotNumber}
                        </span>
                        <span>
                          {inv.rackInspectorExpiry}: {b.expiryDate.split('T')[0]}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1A312A] flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectedRack(null)}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer"
                >
                  {inv.rackInspectorClose}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
