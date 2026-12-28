import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type {
  InventoryBatch,
  FEFOAllocationResult,
  InventoryItem,
  DynamicMarkdownConfig,
  BatchMarkdownCandidate,
  StaffShiftSession,
  StockLedgerEntry,
} from '../../types/index.ts';
import { apiClient, isAbortError } from '../../services/apiClient';
import { canSessionViewValuation, normalizeEnterpriseRole } from '../../utils/rbac';
import { computeUnifiedFefoMetrics } from '../../utils/fefoMetrics';
import { useTranslation } from '../../i18n/I18nContext';
import {
  evaluateBatchMarkdown,
  DEFAULT_MARKDOWN_CONFIG,
} from '../../utils/groceryEngine.ts';
import { usePrint } from '../../context/PrintContext';
import {
  AlertTriangle,
  Clock,
  Sparkles,
  Search,
  RefreshCw,
  Boxes,
  Thermometer,
  ShieldCheck,
  CheckCircle2,
  TrendingDown,
  Layers,
  Tag,
  Zap,
  Printer,
  SlidersHorizontal,
  DollarSign,
  X,
  Check,
  Barcode,
  ShieldAlert,
  BookOpen,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  AlignJustify,
  Rows3,
  MapPin,
  Package,
} from 'lucide-react';
import { BatchRecallTraceModal } from './BatchRecallTraceModal';
import { FefoHeatmapRackVisualizer } from './FefoHeatmapRackVisualizer';
import { FlashSaleClearanceModal } from './FlashSaleClearanceModal';
import { InfoTooltip } from '../InfoTooltip';

interface FefoModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  inventory: InventoryItem[];
  sharedBatches?: InventoryBatch[];
  activeStaffSession?: StaffShiftSession | null;
  onRefreshData?: () => void;
  onShowToast: (title: string, message: string) => void;
}

const PAGE_SIZE = 25;

export const FefoModule: React.FC<FefoModuleProps> = ({
  theme,
  selectedStore,
  inventory,
  sharedBatches,
  activeStaffSession,
  onRefreshData,
  onShowToast,
}) => {
  const { triggerPrint } = usePrint();
  const { language, dict, formatRp, formatNumber } = useTranslation();
  const tf = dict.fefo;
  const ti = dict.inventory;
  const dateLocale = language === 'id' ? 'id-ID' : 'en-US';

  const normalizedRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const isWarehouseRole = normalizedRole === 'warehouse';
  const canViewValuation = !isWarehouseRole && canSessionViewValuation(activeStaffSession);
  const canConfigureMarkdownPolicy =
    !activeStaffSession ||
    ['store_manager', 'coo', 'super_admin'].includes(normalizedRole);

  const [activeTab, setActiveTab] = useState<'batches' | 'markdown_engine' | 'rack_heatmap' | 'stock_ledger'>('batches');

  const [fetchedBatches, setFetchedBatches] = useState<InventoryBatch[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<StockLedgerEntry[]>([]);
  const [ledgerSummary, setLedgerSummary] = useState<{
    sumInBase: number;
    sumOutBase: number;
    endingBalanceBase: number;
    entryCount: number;
  }>({ sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Unified Control Panel Filters & Pagination
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');
  const [page, setPage] = useState<number>(1);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Slide-over Inspector & Simulator Drawer
  const [inspectedBatch, setInspectedBatch] = useState<InventoryBatch | null>(null);
  const [isSimDrawerOpen, setIsSimDrawerOpen] = useState<boolean>(false);

  // FEFO Simulation State
  const [simSku, setSimSku] = useState<string>('SKU-PRD-001');
  const [simQty, setSimQty] = useState<number>(20);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<FEFOAllocationResult | null>(null);

  // Dynamic Markdown Engine State
  const [markdownConfig, setMarkdownConfig] = useState<DynamicMarkdownConfig>(DEFAULT_MARKDOWN_CONFIG);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState<boolean>(false);
  const [appliedMarkdownBatches, setAppliedMarkdownBatches] = useState<Set<string>>(new Set());
  const [isPushingMarkdown, setIsPushingMarkdown] = useState<boolean>(false);
  const [selectedBatchForSticker, setSelectedBatchForSticker] = useState<BatchMarkdownCandidate | null>(null);
  const [recallTargetLot, setRecallTargetLot] = useState<string | null>(null);
  const [flashSaleBatch, setFlashSaleBatch] = useState<InventoryBatch | null>(null);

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
        setInspectedBatch(null);
        setIsSimDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const loadBatches = async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const storeScope = selectedStore === 'CONSOLIDATED' ? 'ALL' : selectedStore;
      const [res, ledgerRes] = await Promise.all([
        apiClient.getInventoryBatches(storeScope, undefined, undefined, signal),
        apiClient.getStockLedger({ storeId: storeScope }).catch(() => ({
          entries: [],
          summary: { sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 },
        })),
      ]);
      if (signal?.aborted || !isMountedRef.current) return;
      setFetchedBatches(res);
      setLedgerEntries(ledgerRes.entries || []);
      setLedgerSummary(
        ledgerRes.summary || { sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 }
      );
      setAppliedMarkdownBatches(
        new Set(res.filter((b) => b.markdownStatus === 'Marked Down').map((b) => b.batchId))
      );
    } catch (e) {
      if (signal?.aborted || isAbortError(e) || !isMountedRef.current) return;
      console.warn('Transient FEFO batches fetch error:', e);
      if (!sharedBatches || sharedBatches.length === 0) {
        onShowToast(dict.common.error, language === 'id' ? 'Gagal memuat data batch FEFO' : 'Failed to retrieve FEFO batch records');
      }
    } finally {
      if (!signal?.aborted && isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadBatches(controller.signal);
    return () => controller.abort();
  }, [selectedStore]);

  useEffect(() => {
    apiClient.getDynamicMarkdownConfig().then(setMarkdownConfig).catch(() => {});
  }, []);

  // Single-source batch dataset shared with ExecutiveStockTicker
  const batches = useMemo(() => {
    if (sharedBatches && sharedBatches.length > 0 && fetchedBatches.length === 0) {
      return sharedBatches;
    }
    return fetchedBatches.length > 0 ? fetchedBatches : sharedBatches || [];
  }, [fetchedBatches, sharedBatches]);

  // Unified Single-Source KPI Aggregation (100% synced with ExecutiveStockTicker — includes Critical + Warning)
  const unifiedMetrics = useMemo(
    () => computeUnifiedFefoMetrics(batches, selectedStore),
    [batches, selectedStore]
  );

  // SKU -> base unit lookup for crisp quantity formatting (e.g., "18 pcs")
  const skuUnitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of inventory) {
      if (item.sku) map.set(item.sku, item.unit || 'pcs');
    }
    return map;
  }, [inventory]);

  const formatZoneLabel = (zone: string) => {
    if (zone === 'cold_chilled') return ti.zoneChilled;
    if (zone === 'freezer') return ti.zoneFreezer;
    return ti.zoneAmbient;
  };

  // Run FEFO Simulation
  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simSku || simQty <= 0) return;
    setIsSimulating(true);
    try {
      const res = await apiClient.allocateFEFO(
        simSku,
        simQty,
        selectedStore === 'CONSOLIDATED' ? 'store-jkt-senopati' : selectedStore
      );
      setSimResult(res.result);
      onShowToast(
        tf.simOpenBtn,
        canViewValuation
          ? `${res.result.allocatedQty} ${dict.common.units} (${res.result.allocations.length} ${dict.common.lots}) · ${formatRp(res.result.totalCogs)}`
          : `${res.result.allocatedQty} ${dict.common.units} (${res.result.allocations.length} ${dict.common.lots})`
      );
      await loadBatches();
      onRefreshData?.();
    } catch (err) {
      onShowToast(dict.common.error, String(err));
    } finally {
      setIsSimulating(false);
    }
  };

  // Filtered batches for table display ONLY (KPI strip stays locked to unifiedMetrics)
  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedMetrics.activeBatches.filter((b) => {
      const matchesStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'critical'
          ? b.daysUntilExpiry <= 2
          : statusFilter === 'near_expiry'
          ? b.daysUntilExpiry > 2 && b.daysUntilExpiry <= 5
          : b.daysUntilExpiry > 5;
      const matchesZone = zoneFilter === 'ALL' ? true : b.storageZone === zoneFilter;
      const matchesSearch =
        !q ||
        b.productName.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        b.lotNumber.toLowerCase().includes(q) ||
        b.batchId.toLowerCase().includes(q) ||
        (b.rackBinCode || '').toLowerCase().includes(q);
      return matchesStatus && matchesZone && matchesSearch;
    });
  }, [unifiedMetrics.activeBatches, statusFilter, zoneFilter, searchQuery]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [statusFilter, zoneFilter, searchQuery, selectedStore]);

  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedBatches = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBatches.slice(start, start + PAGE_SIZE);
  }, [filteredBatches, safePage]);

  // Dynamic Markdown Candidates Evaluation
  const markdownCandidates = useMemo(() => {
    return unifiedMetrics.activeBatches
      .map((b) => evaluateBatchMarkdown(b, markdownConfig))
      .filter(Boolean) as BatchMarkdownCandidate[];
  }, [unifiedMetrics.activeBatches, markdownConfig]);

  const totalSalvageRecovery = useMemo(() => {
    return markdownCandidates.reduce((acc, c) => acc + c.salvageRecoveryIDR, 0);
  }, [markdownCandidates]);

  // Handle Push Markdowns to POS & Online Catalog
  const handleApplyAllMarkdowns = async () => {
    if (markdownCandidates.length === 0) return;
    setIsPushingMarkdown(true);
    try {
      const ids = markdownCandidates.map((c) => c.batchId);
      await apiClient.applyDynamicBatchMarkdowns(ids);
      setAppliedMarkdownBatches(new Set(ids));
      await loadBatches();
      onShowToast(
        tf.tabMarkdown,
        language === 'id'
          ? `${markdownCandidates.length} batch diskon kedaluwarsa diaktifkan ke POS & Etalase.`
          : `Pushed ${markdownCandidates.length} batch clearance discounts to POS and Storefront checkout.`
      );
    } catch (err) {
      onShowToast(dict.common.error, err instanceof Error ? err.message : String(err));
    } finally {
      setIsPushingMarkdown(false);
    }
  };

  const handleApplySingleMarkdown = async (candidate: BatchMarkdownCandidate) => {
    try {
      const res = await apiClient.applyDynamicBatchMarkdowns([candidate.batchId]);
      setAppliedMarkdownBatches((prev) => new Set([...prev, candidate.batchId]));
      await loadBatches();
      onShowToast(
        tf.tabMarkdown,
        res.message || `${candidate.batchId} (${candidate.productName}) -${candidate.discountPercent}%`
      );
    } catch (err) {
      onShowToast(dict.common.error, err instanceof Error ? err.message : String(err));
    }
  };

  const activeFilterCount = (statusFilter !== 'ALL' ? 1 : 0) + (zoneFilter !== 'ALL' ? 1 : 0);
  const cellPadY = density === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-3" data-testid="fefo-module-workspace">
      {/* =====================================================================
          COMPACT 2-STRIP ODOO WORKSPACE HEADER (NO DUPLICATE REFRESH BUTTON)
         ===================================================================== */}
      <div
        className={`rounded-xl border transition-colors ${
          isLight
            ? 'bg-white border-slate-200/90 shadow-2xs'
            : 'bg-[#0B1714] border-[#1A312A]/80'
        }`}
      >
        {/* Strip 1: Underline Tabs + Compact Contextual CTA */}
        <div className="px-3 sm:px-4 pt-2 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-[#1A312A]/80">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('batches')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'batches'
                  ? 'border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Boxes className="w-3.5 h-3.5 shrink-0" />
              <span>{tf.tabBatches}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300">
                {unifiedMetrics.totalActiveBatches}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('stock_ledger')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'stock_ledger'
                  ? 'border-[#0F4C3A] text-[#0F4C3A] dark:border-emerald-400 dark:text-emerald-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{tf.tabLedger}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-[#0F1F1B] text-slate-600 dark:text-slate-300">
                {ledgerSummary.entryCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('markdown_engine')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'markdown_engine'
                  ? 'border-amber-600 text-amber-700 dark:border-amber-400 dark:text-amber-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Tag className="w-3.5 h-3.5 shrink-0" />
              <span>{tf.tabMarkdown}</span>
              {markdownCandidates.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  {markdownCandidates.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rack_heatmap')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'rack_heatmap'
                  ? 'border-[#164E29] text-[#164E29] dark:border-emerald-400 dark:text-emerald-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{tf.tabHeatmap}</span>
            </button>

            <div className="pl-1 pb-1 shrink-0">
              <InfoTooltip text={tf.tooltip} />
            </div>
          </div>

          <div className="flex items-center gap-2 pb-2 shrink-0">
            {activeTab === 'markdown_engine' && !isWarehouseRole && (
              <button
                type="button"
                onClick={handleApplyAllMarkdowns}
                disabled={isPushingMarkdown || markdownCandidates.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{isPushingMarkdown ? dict.common.saving : `${tf.markdownApplyAllBtn} (${markdownCandidates.length})`}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="open-fefo-simulator-btn"
              onClick={() => setIsSimDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                isLight
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-[#0F4C3A]'
                  : 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-800/60 text-emerald-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{tf.simOpenBtn}</span>
            </button>
          </div>
        </div>

        {/* Strip 2: Compact Interactive KPI Strip (Role-Safe 4th Metric) */}
        <div className="px-3 sm:px-4 py-2 grid grid-cols-2 lg:grid-cols-4 gap-2">
          {/* KPI 1: Total Active Batches */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('batches');
              setStatusFilter('ALL');
            }}
            className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
              statusFilter === 'ALL' && activeTab === 'batches'
                ? isLight
                  ? 'bg-emerald-50/70 border-emerald-200 border-l-[#0F4C3A]'
                  : 'bg-emerald-950/30 border-emerald-800/60 border-l-emerald-400'
                : isLight
                ? 'bg-slate-50/60 hover:bg-slate-50 border-slate-200/80 border-l-emerald-600'
                : 'bg-[#0F1F1B]/60 hover:bg-[#0B1714]/70 border-[#1A312A]/80 border-l-emerald-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {tf.kpiActiveBatches}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                {formatNumber(unifiedMetrics.totalActiveBatches)}
              </div>
            </div>
            <Boxes className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-80" />
          </button>

          {/* KPI 2: Critical Batches (<= 2 Days) */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('batches');
              setStatusFilter((prev) => (prev === 'critical' ? 'ALL' : 'critical'));
            }}
            className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
              statusFilter === 'critical' && activeTab === 'batches'
                ? isLight
                  ? 'bg-rose-50 border-rose-300 border-l-rose-600'
                  : 'bg-rose-950/40 border-rose-800 border-l-rose-500'
                : isLight
                ? 'bg-slate-50/60 hover:bg-rose-50/40 border-slate-200/80 border-l-rose-500'
                : 'bg-[#0F1F1B]/60 hover:bg-rose-950/20 border-[#1A312A]/80 border-l-rose-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {tf.kpiCritical}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 leading-tight mt-0.5">
                {formatNumber(unifiedMetrics.criticalCount)}
              </div>
            </div>
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 opacity-85" />
          </button>

          {/* KPI 3: Warning Batches (3-5 Days) */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('batches');
              setStatusFilter((prev) => (prev === 'near_expiry' ? 'ALL' : 'near_expiry'));
            }}
            className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
              statusFilter === 'near_expiry' && activeTab === 'batches'
                ? isLight
                  ? 'bg-amber-50 border-amber-300 border-l-amber-600'
                  : 'bg-amber-950/40 border-amber-800 border-l-amber-500'
                : isLight
                ? 'bg-slate-50/60 hover:bg-amber-50/40 border-slate-200/80 border-l-amber-500'
                : 'bg-[#0F1F1B]/60 hover:bg-amber-950/20 border-[#1A312A]/80 border-l-amber-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {tf.kpiWarning}
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 leading-tight mt-0.5">
                {formatNumber(unifiedMetrics.warningCount)}
              </div>
            </div>
            <Clock className="w-4 h-4 text-amber-500 shrink-0 opacity-85" />
          </button>

          {/* KPI 4: Role-Aware — Financial Shrinkage Risk (Owner/Finance/BM) vs Operational Markdown/Quarantine Count (Warehouse) */}
          {canViewValuation ? (
            <button
              type="button"
              data-testid="fefo-kpi-risk-value"
              onClick={() => setActiveTab('markdown_engine')}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-emerald-50/50 border-slate-200/80 border-l-[#0F4C3A]'
                  : 'bg-[#0F1F1B]/60 hover:bg-emerald-950/20 border-[#1A312A]/80 border-l-emerald-500'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tf.kpiRiskValue}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5 truncate">
                  {formatRp(unifiedMetrics.shrinkageRiskValueIDR)}
                </div>
              </div>
              <TrendingDown className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0 opacity-85" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="fefo-kpi-warehouse-markdown"
              onClick={() => setActiveTab('markdown_engine')}
              className={`text-left px-3 py-2 rounded-lg border border-l-[3px] transition-all cursor-pointer flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-slate-50/60 hover:bg-amber-50/50 border-slate-200/80 border-l-amber-600'
                  : 'bg-[#0F1F1B]/60 hover:bg-amber-950/20 border-[#1A312A]/80 border-l-amber-500'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {tf.kpiWarehouseMarkdownQuarantine}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                  {formatNumber(unifiedMetrics.nearExpiryOrQuarantinedCount)}
                </div>
              </div>
              <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 opacity-85" />
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: ACTIVE BATCH DIRECTORY (ODOO STICKY OMNI-SEARCH + ZERO HORIZONTAL SCROLL)
         ===================================================================== */}
      {activeTab === 'batches' && (
        <div className="space-y-2.5">
          {/* Sticky Unified Control Panel */}
          <div
            className={`sticky top-[54px] z-20 px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
              isLight
                ? 'bg-white/95 border-slate-200/90 backdrop-blur-md shadow-2xs'
                : 'bg-[#0B1714]/95 border-[#1A312A]/80 backdrop-blur-md'
            }`}
          >
            {/* Left: Omni-Search with Inline Removable Chips */}
            <div className="flex items-center gap-1.5 flex-1 min-w-[240px] flex-wrap">
              <div
                className={`flex items-center gap-1.5 flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 focus-within:bg-white focus-within:border-[#0F4C3A]'
                    : 'bg-[#06100D] border-[#1A312A]/80 focus-within:border-emerald-500'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {statusFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F4C3A]/10 text-[#0F4C3A] dark:bg-emerald-500/20 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
                    {statusFilter === 'critical'
                      ? tf.filterCritical
                      : statusFilter === 'near_expiry'
                      ? tf.filterWarning
                      : tf.filterFresh}
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className="hover:text-rose-600 cursor-pointer"
                      aria-label="Clear status filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {zoneFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 text-[11px] font-semibold whitespace-nowrap">
                    {formatZoneLabel(zoneFilter)}
                    <button
                      type="button"
                      onClick={() => setZoneFilter('ALL')}
                      className="hover:text-rose-600 cursor-pointer"
                      aria-label="Clear zone filter"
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
                    if (e.key === 'Enter' && paginatedBatches.length > 0) {
                      e.preventDefault();
                      setInspectedBatch(paginatedBatches[0]);
                    }
                  }}
                  placeholder={tf.searchPlaceholder}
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
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300 hover:bg-[#0B1714]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>{ti.filterDropdownTitle}</span>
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
                      isLight ? 'bg-white border-slate-200' : 'bg-[#0B1714] border-[#1A312A]'
                    }`}
                  >
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {tf.filterStatusLabel}
                      </label>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${
                          isLight
                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                            : 'bg-[#06100D] border-[#1A312A] text-slate-100'
                        }`}
                      >
                        <option value="ALL">{tf.filterAllStatuses}</option>
                        <option value="critical">{tf.filterCritical}</option>
                        <option value="near_expiry">{tf.filterWarning}</option>
                        <option value="fresh">{tf.filterFresh}</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {tf.filterZoneLabel}
                      </label>
                      <select
                        value={zoneFilter}
                        onChange={(e) => setZoneFilter(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${
                          isLight
                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                            : 'bg-[#06100D] border-[#1A312A] text-slate-100'
                        }`}
                      >
                        <option value="ALL">{ti.zoneAll}</option>
                        <option value="ambient">{ti.zoneAmbient}</option>
                        <option value="cold_chilled">{ti.zoneChilled}</option>
                        <option value="freezer">{ti.zoneFreezer}</option>
                      </select>
                    </div>

                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ALL');
                          setZoneFilter('ALL');
                          setIsFilterOpen(false);
                        }}
                        className="w-full py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                      >
                        {tf.resetFilters}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Density Toggle + Pagination */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center rounded-lg border p-0.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDensity('compact')}
                  title={tf.densityCompact}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    density === 'compact'
                      ? 'bg-[#0F4C3A] text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDensity('comfortable')}
                  title={tf.densityComfortable}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    density === 'comfortable'
                      ? 'bg-[#0F4C3A] text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                <span>
                  {filteredBatches.length === 0
                    ? '0'
                    : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredBatches.length)}`}{' '}
                  / {filteredBatches.length}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-[#1A312A] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                  aria-label={ti.prevPageAria}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 rounded-md border border-slate-200 dark:border-[#1A312A] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                  aria-label={ti.nextPageAria}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Zero-Horizontal-Scroll Batch Table */}
          <div
            className={`rounded-xl border overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200/90 shadow-2xs'
                : 'bg-[#0B1714] border-[#1A312A]/80'
            }`}
          >
            <table className="w-full table-fixed text-left text-xs border-collapse" data-testid="fefo-batches-table">
              <thead
                className={`border-b text-[11px] uppercase tracking-wider ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-500'
                    : 'bg-[#06100D] border-[#1A312A]/80 text-slate-400'
                }`}
              >
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-[17%]">{tf.colBatchLot}</th>
                  <th className={`py-2.5 px-3 font-semibold ${canViewValuation ? 'w-[22%]' : 'w-[28%]'}`}>
                    {tf.colProductSku}
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-[12%]">{tf.colZoneBin}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[13%]">{tf.colExpiry}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[12%]">{tf.colRemainingStock}</th>
                  {canViewValuation && (
                    <th className="py-2.5 px-2.5 font-semibold text-right w-[12%]">{tf.colValuation}</th>
                  )}
                  <th className={`py-2.5 px-3 font-semibold text-right ${canViewValuation ? 'w-[12%]' : 'w-[18%]'}`}>
                    {tf.colStatusAction}
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {paginatedBatches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canViewValuation ? 7 : 6}
                      className="py-10 text-center text-slate-500 dark:text-slate-400 font-medium"
                    >
                      {tf.emptyBatches}
                    </td>
                  </tr>
                ) : (
                  paginatedBatches.map((batch) => {
                    const isCritical = batch.daysUntilExpiry <= 2;
                    const isNear = batch.daysUntilExpiry > 2 && batch.daysUntilExpiry <= 5;
                    const pctRemaining = Math.round(
                      (batch.currentStock / Math.max(1, batch.initialQuantity)) * 100
                    );
                    const unitLabel = skuUnitMap.get(batch.sku) || 'pcs';
                    const edgeColor =
                      batch.status === 'recalled' || isCritical
                        ? 'border-l-rose-500'
                        : isNear
                        ? 'border-l-amber-500'
                        : 'border-l-emerald-500';

                    return (
                      <tr
                        key={batch.batchId}
                        onClick={() => setInspectedBatch(batch)}
                        className={`border-l-[3px] ${edgeColor} cursor-pointer transition-colors ${
                          isLight ? 'hover:bg-slate-50/90' : 'hover:bg-[#0B1714]/60'
                        } ${isCritical ? (isLight ? 'bg-rose-50/20' : 'bg-rose-950/10') : ''}`}
                      >
                        {/* Batch & Lot */}
                        <td className={`${cellPadY} px-3 align-middle overflow-hidden`}>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {batch.batchId}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {batch.lotNumber}
                          </div>
                        </td>

                        {/* Product & SKU */}
                        <td className={`${cellPadY} px-3 align-middle overflow-hidden`}>
                          <div
                            className="font-semibold text-slate-900 dark:text-slate-100 truncate"
                            title={batch.productName}
                          >
                            {batch.productName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {batch.sku}
                          </div>
                        </td>

                        {/* Zone & Bin */}
                        <td className={`${cellPadY} px-2.5 align-middle overflow-hidden`}>
                          <span
                            className={`inline-flex items-center gap-1 max-w-full truncate px-2 py-0.5 rounded text-[11px] font-medium ${
                              batch.storageZone === 'cold_chilled'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/25'
                                : batch.storageZone === 'freezer'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/25'
                                : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#06100D] dark:text-slate-300 dark:border-[#1A312A]/80'
                            }`}
                          >
                            <Thermometer className="w-3 h-3 shrink-0" />
                            <span className="truncate">{formatZoneLabel(batch.storageZone)}</span>
                          </span>
                          {batch.rackBinCode && (
                            <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 truncate mt-0.5">
                              {batch.rackBinCode}
                            </div>
                          )}
                        </td>

                        {/* Expiration Date */}
                        <td className={`${cellPadY} px-2.5 align-middle overflow-hidden`}>
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {new Date(batch.expiryDate).toLocaleDateString(dateLocale, {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                          <div
                            className={`text-[11px] font-semibold truncate ${
                              isCritical
                                ? 'text-rose-600 dark:text-rose-400'
                                : isNear
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {batch.daysUntilExpiry <= 0
                              ? tf.expiredToday
                              : `${batch.daysUntilExpiry} ${batch.daysUntilExpiry === 1 ? tf.dayRemainingSingular : tf.daysRemainingSuffix}`}
                          </div>
                        </td>

                        {/* Remaining Stock */}
                        <td className={`${cellPadY} px-2.5 align-middle overflow-hidden`}>
                          <div className="flex items-baseline gap-1 font-mono tabular-nums whitespace-nowrap">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatNumber(batch.currentStock)}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {unitLabel} / {formatNumber(batch.initialQuantity)}
                            </span>
                          </div>
                          <div className="w-full max-w-[92px] bg-slate-200 dark:bg-[#0F1F1B] rounded-full h-1 mt-1 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isCritical ? 'bg-rose-500' : isNear ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, pctRemaining)}%` }}
                            />
                          </div>
                        </td>

                        {/* Batch Valuation (strictly hidden for WAREHOUSE) */}
                        {canViewValuation && (
                          <td className={`${cellPadY} px-2.5 align-middle text-right font-mono tabular-nums overflow-hidden`}>
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {formatRp(batch.currentStock * batch.unitCost)}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              @ {formatRp(batch.unitCost)}
                            </div>
                          </td>
                        )}

                        {/* Status & Quick Actions */}
                        <td
                          className={`${cellPadY} px-3 align-middle text-right`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                                batch.status === 'recalled'
                                  ? 'bg-rose-600 text-white'
                                  : isCritical
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                  : isNear
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                              }`}
                            >
                              {batch.status === 'recalled'
                                ? tf.statusRecalled
                                : isCritical
                                ? tf.statusCritical
                                : isNear
                                ? tf.statusNearExpiry
                                : tf.statusFresh}
                            </span>

                            {/* Markdown Action: STRICTLY ONLY on CRITICAL (<=2d) or WARNING (3-5d) lots — NEVER on SEGAR/FRESH lots */}
                            {batch.currentStock > 0 &&
                              (isCritical || isNear) &&
                              batch.daysUntilExpiry > 0 &&
                              batch.status !== 'recalled' &&
                              batch.status !== 'quarantined' && (
                                isWarehouseRole ? (
                                  batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL' ? (
                                    <span
                                      data-testid={`batch-pending-markdown-${batch.batchId}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/60 whitespace-nowrap"
                                    >
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>{tf.statusPendingMarkdown}</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      data-testid={`batch-request-markdown-${batch.batchId}`}
                                      onClick={() => setFlashSaleBatch(batch)}
                                      title={tf.btnRequestMarkdownTooltip}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-[#0F4C3A]/10 hover:bg-[#0F4C3A] text-[#0F4C3A] hover:text-white border border-[#0F4C3A]/30 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60 dark:hover:bg-emerald-700 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <Tag className="w-3 h-3 shrink-0" />
                                      <span>{tf.btnRequestMarkdown}</span>
                                    </button>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setFlashSaleBatch(batch)}
                                    title={
                                      batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL'
                                        ? tf.markdownReqPendingBanner
                                        : (batch.markdownDiscountPercent || 0) >= 50
                                        ? ti.btnFlashMarkdownActive
                                        : ti.btnFlashMarkdown50
                                    }
                                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                                      (batch.markdownDiscountPercent || 0) >= 50
                                        ? 'bg-emerald-100 text-[#164E29] dark:bg-emerald-950 dark:text-emerald-400'
                                        : batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL'
                                        ? 'bg-amber-600 hover:bg-amber-700 text-white ring-2 ring-amber-300/70'
                                        : 'bg-amber-500 hover:bg-amber-600 text-white'
                                    }`}
                                  >
                                    <Zap className="w-3.5 h-3.5" />
                                    {batch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL' && (
                                      <span className="text-[10px] font-bold whitespace-nowrap">
                                        {language === 'id' ? 'Setujui' : 'Approve'}
                                      </span>
                                    )}
                                  </button>
                                )
                              )}

                            <button
                              type="button"
                              onClick={() => setRecallTargetLot(batch.lotNumber)}
                              title={tf.recallTraceBtn}
                              className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                isLight
                                  ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                  : 'border-rose-800/60 text-rose-400 hover:bg-rose-950/40'
                              }`}
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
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
      )}

      {/* =====================================================================
          VIEW 2: DYNAMIC MARKDOWN & EXPIRY-BASED DISCOUNT ENGINE
         ===================================================================== */}
      {activeTab === 'markdown_engine' && (
        <div className="space-y-3">
          {/* Compact Markdown KPI Row */}
          <div className={`grid grid-cols-2 ${canViewValuation ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-2.5`}>
            <div
              className={`p-3 rounded-xl border flex items-center justify-between ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
              }`}
            >
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tf.markdownKpiEligible}</div>
                <div className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {formatNumber(markdownCandidates.length)}
                </div>
              </div>
              <Tag className="w-4 h-4 text-amber-500" />
            </div>

            <div
              className={`p-3 rounded-xl border flex items-center justify-between ${
                isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
              }`}
            >
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tf.markdownKpiUnits}</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatNumber(markdownCandidates.reduce((s, c) => s + c.currentStock, 0))} {dict.common.units}
                </div>
              </div>
              <Boxes className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
            </div>

            {canViewValuation && (
              <>
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tf.markdownKpiSalvage}</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatRp(totalSalvageRecovery)}
                    </div>
                  </div>
                  <DollarSign className="w-4 h-4 text-emerald-500" />
                </div>

                <div
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tf.markdownKpiMarginFloor}</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                      +{markdownConfig.minGrossMarginFloorPercent}%
                    </div>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-sky-500" />
                </div>
              </>
            )}
          </div>

          {/* Compact Markdown Rule Tiers */}
          <div
            className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-[#1A312A]/80">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {tf.markdownTiersHeading}
                </h3>
              </div>
              {canConfigureMarkdownPolicy && (
                <button
                  type="button"
                  onClick={() => setIsConfigModalOpen(true)}
                  className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      : 'bg-[#06100D] border-[#1A312A]/80 text-slate-200 hover:bg-[#0B1714]/90'
                  }`}
                >
                  {tf.markdownConfigureBtn}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
              {markdownConfig.tiers.map((tier) => (
                <div
                  key={tier.id}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between ${
                    tier.colorCode === 'amber'
                      ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/40 text-amber-900 dark:text-amber-200'
                      : tier.colorCode === 'rose'
                      ? 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/40 text-rose-900 dark:text-rose-200'
                      : 'bg-purple-50/60 dark:bg-purple-950/25 border-purple-200 dark:border-purple-800/40 text-purple-900 dark:text-purple-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{tier.label}</div>
                    <div className="text-[11px] opacity-80">
                      &le; {tier.maxHoursUntilExpiry}h
                    </div>
                  </div>
                  <div className="text-sm font-bold font-mono shrink-0">-{tier.discountPercent}%</div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Markdown Candidates Table */}
          <div
            className={`rounded-xl border overflow-hidden ${
              isLight ? 'bg-white border-slate-200/90' : 'bg-[#0B1714] border-[#1A312A]/80'
            }`}
          >
            <table className="w-full table-fixed text-left text-xs border-collapse">
              <thead
                className={`border-b text-[11px] uppercase tracking-wider ${
                  isLight
                    ? 'bg-slate-50 text-slate-500 border-slate-200'
                    : 'bg-[#06100D] text-slate-400 border-[#1A312A]/80'
                }`}
              >
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-[22%]">{tf.colProductSku}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[14%]">{tf.colBatchLot}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[13%]">{tf.colExpiry}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[14%]">
                    {isWarehouseRole
                      ? (language === 'id' ? 'Usulan Tier' : 'Suggested Tier')
                      : (language === 'id' ? 'Harga Diskon' : 'Markdown Price')}
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-[12%]">{tf.colRemainingStock}</th>
                  <th className="py-2.5 px-2.5 font-semibold w-[13%]">
                    {isWarehouseRole ? (language === 'id' ? 'Status Pengajuan' : 'Request Status') : 'Barcode'}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right w-[12%]">{dict.common.actions}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
                {markdownCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500 mb-1.5 opacity-80" />
                      <div className="font-semibold text-xs">
                        {language === 'id'
                          ? 'Belum ada batch yang memenuhi syarat diskon kedaluwarsa'
                          : 'No batches currently qualify for markdown'}
                      </div>
                    </td>
                  </tr>
                ) : (
                  markdownCandidates.map((candidate) => {
                    const isApplied = appliedMarkdownBatches.has(candidate.batchId);
                    const matchingBatch = unifiedMetrics.activeBatches.find((b) => b.batchId === candidate.batchId);
                    const isPendingReq = matchingBatch?.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL';
                    return (
                      <tr
                        key={candidate.batchId}
                        className={`transition-colors ${
                          isLight ? 'hover:bg-slate-50/90' : 'hover:bg-[#0B1714]/60'
                        }`}
                      >
                        <td className="py-2.5 px-3 overflow-hidden">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {candidate.productName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {candidate.sku}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 overflow-hidden">
                          <div className="font-mono font-bold text-[#0F4C3A] dark:text-emerald-400 truncate">
                            {candidate.batchId}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {candidate.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${
                              candidate.hoursRemaining <= 12
                                ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-300 dark:border-purple-500/25'
                                : candidate.hoursRemaining <= 24
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/25'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {candidate.hoursRemaining <= 0 ? tf.expiredToday : `${candidate.hoursRemaining}h`}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 font-mono tabular-nums overflow-hidden">
                          {isWarehouseRole ? (
                            <span className="inline-flex px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25 text-[11px] font-bold">
                              {language === 'id' ? 'Rekomendasi' : 'Suggested'} -{candidate.discountPercent}%
                            </span>
                          ) : (
                            <>
                              <div className="font-bold text-emerald-600 dark:text-emerald-400 truncate">
                                {formatRp(candidate.markdownPrice)}
                              </div>
                              <div className="flex items-center gap-1 text-[10px]">
                                <span className="line-through text-slate-400 truncate">
                                  {formatRp(candidate.originalPrice)}
                                </span>
                                <span className="px-1 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                                  -{candidate.discountPercent}%
                                </span>
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono tabular-nums">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatNumber(candidate.currentStock)} {dict.common.units}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 overflow-hidden">
                          {isWarehouseRole ? (
                            isPendingReq ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300">
                                <Clock className="w-3 h-3" />
                                {tf.statusPendingMarkdown}
                              </span>
                            ) : isApplied ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                                <Check className="w-3 h-3" />
                                {language === 'id' ? 'Disetujui' : 'Approved'}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {language === 'id' ? 'Siap diajukan' : 'Ready to request'}
                              </span>
                            )
                          ) : (
                            <span className="inline-block max-w-full truncate font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25">
                              {candidate.markdownBarcode}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {isWarehouseRole ? (
                            isPendingReq ? (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                {language === 'id' ? 'Diajukan' : 'Submitted'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!matchingBatch || isApplied}
                                onClick={() => matchingBatch && setFlashSaleBatch(matchingBatch)}
                                title={tf.btnRequestMarkdownTooltip}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white transition-colors cursor-pointer"
                              >
                                <Tag className="w-3 h-3" />
                                <span>{tf.btnRequestMarkdown}</span>
                              </button>
                            )
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedBatchForSticker(candidate)}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                    : 'bg-[#06100D] border-[#1A312A] text-slate-200 hover:bg-[#132822]'
                                }`}
                                title={language === 'id' ? 'Cetak Stiker Diskon' : 'Print Yellow Clearance Sticker'}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApplySingleMarkdown(candidate)}
                                disabled={isApplied}
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isApplied
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-[#0F4C3A] hover:bg-[#0b382b] text-white'
                                }`}
                              >
                                {isApplied ? <Check className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                                <span>{isApplied ? (language === 'id' ? 'Aktif' : 'Active') : 'POS'}</span>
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

      {/* =====================================================================
          VIEW 3: LIVE COLOR-CODED FEFO MATRIX & HEATMAP RACK VISUALIZER
         ===================================================================== */}
      {activeTab === 'rack_heatmap' && (
        <FefoHeatmapRackVisualizer
          theme={theme}
          selectedStore={selectedStore}
          batches={batches}
          inventory={inventory}
          activeStaffSession={activeStaffSession}
          onRefreshData={() => loadBatches()}
          onShowToast={onShowToast}
        />
      )}

      {/* =====================================================================
          VIEW 4: APPEND-ONLY IMMUTABLE STOCK LEDGER (BASE UOM)
         ===================================================================== */}
      {activeTab === 'stock_ledger' && (
        <div
          className={`rounded-xl border overflow-hidden ${
            isLight ? 'bg-white border-slate-200/90 shadow-2xs' : 'bg-[#0B1714] border-[#1A312A]/80'
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-[#1A312A]/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {tf.ledgerTitle}
              </h3>
              <InfoTooltip text={tf.ledgerTooltip} />
            </div>
            <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50">
                IN: +{formatNumber(ledgerSummary.sumInBase)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50">
                OUT: -{formatNumber(ledgerSummary.sumOutBase)}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-[#0F4C3A] text-white font-bold">
                {tf.ledgerFormulaLabel}: {formatNumber(ledgerSummary.endingBalanceBase)}
              </span>
            </div>
          </div>

          <table className="w-full table-fixed text-left text-xs border-collapse">
            <thead
              className={`border-b text-[11px] uppercase tracking-wider ${
                isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="py-2.5 px-3 font-semibold w-[16%]">{tf.colTimestamp}</th>
                <th className="py-2.5 px-2.5 font-semibold w-[15%]">{tf.colMovement}</th>
                <th className="py-2.5 px-2.5 font-semibold w-[28%]">{tf.colSkuBatch}</th>
                <th className="py-2.5 px-2.5 font-semibold text-right w-[13%]">{tf.colDeltaBase}</th>
                <th className="py-2.5 px-2.5 font-semibold w-[15%]">{tf.colReference}</th>
                <th className="py-2.5 px-3 font-semibold w-[13%]">{tf.colOperator}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-[#1A312A]/80'}`}>
              {ledgerEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {tf.ledgerEmpty}
                  </td>
                </tr>
              ) : (
                ledgerEntries.slice(0, 120).map((entry) => {
                  const isOut = entry.quantityBaseDelta < 0;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0B1714]/60">
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {new Date(entry.timestamp).toLocaleString(dateLocale)}
                      </td>
                      <td className="py-2 px-2.5 overflow-hidden">
                        <span
                          className={`inline-flex max-w-full truncate px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                            isOut
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/50'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50'
                          }`}
                        >
                          {entry.movementType}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 overflow-hidden">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {entry.productName}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {entry.sku}
                          {entry.batchId ? ` · ${entry.batchId}` : ''} · {entry.storeId}
                        </div>
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          isOut ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {entry.quantityBaseDelta > 0
                          ? `+${formatNumber(entry.quantityBaseDelta)}`
                          : formatNumber(entry.quantityBaseDelta)}{' '}
                        {entry.baseUom}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {entry.referenceId || '—'}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300 truncate">
                        {entry.actorName}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* =====================================================================
          SLIDE-OVER DRAWER: INTERACTIVE FEFO STOCK ALLOCATION SIMULATOR
         ===================================================================== */}
      {isSimDrawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-[1px]">
            <div className="flex-1" onClick={() => setIsSimDrawerOpen(false)} />
            <div
              data-testid="fefo-simulator-drawer"
              className={`w-full max-w-lg h-full flex flex-col border-l shadow-2xl ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-[#0F4C3A] text-white shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold truncate">{tf.simDrawerTitle}</h3>
                  <InfoTooltip text={tf.simDrawerTooltip} />
                </div>
                <button
                  type="button"
                  onClick={() => setIsSimDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                  aria-label={dict.common.close}
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <form onSubmit={handleRunSimulation} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      {tf.simSelectSku}
                    </label>
                    <select
                      value={simSku}
                      onChange={(e) => setSimSku(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg text-xs border transition-colors ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-[#0F4C3A]'
                          : 'bg-[#06100D] border-[#1A312A] text-slate-100 focus:border-emerald-500'
                      }`}
                    >
                      {inventory.length > 0 ? (
                        Array.from(new Map(inventory.map((i) => [i.sku, i])).values()).map((item) => (
                          <option key={item.sku} value={item.sku}>
                            {item.sku}: {item.productName}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="SKU-PRD-001">SKU-PRD-001: Butterhead Lettuce</option>
                          <option value="SKU-PRD-002">SKU-PRD-002: Vine Sweet Tomatoes</option>
                          <option value="SKU-DAI-001">SKU-DAI-001: Pastured Omega-3 Eggs</option>
                          <option value="SKU-BAK-001">SKU-BAK-001: Artisan Country Sourdough Loaf</option>
                          <option value="SKU-MEA-001">SKU-MEA-001: Grass-Fed Angus Ribeye Steak</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      {tf.simOrderQty}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={150}
                      value={simQty}
                      onChange={(e) => setSimQty(Number(e.target.value))}
                      className={`w-full px-3 py-2 rounded-lg text-xs font-mono border transition-colors ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-[#0F4C3A]'
                          : 'bg-[#06100D] border-[#1A312A] text-slate-100 focus:border-emerald-500'
                      }`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSimulating}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isSimulating ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isSimulating ? tf.simRunningBtn : tf.simRunBtn}</span>
                  </button>
                </form>

                {simResult && (
                  <div
                    className={`p-4 rounded-xl border space-y-3 ${
                      isLight
                        ? 'bg-emerald-50/60 border-emerald-200 text-slate-800'
                        : 'bg-emerald-950/30 border-emerald-800/50 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-emerald-200/60 dark:border-emerald-800/40">
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          {tf.simTraceHeading} ({simResult.productName})
                        </span>
                      </div>
                      {canViewValuation && (
                        <span className="text-xs font-mono">
                          {tf.simTotalCogs}:{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatRp(simResult.totalCogs)}
                          </strong>
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {simResult.allocations.map((trace, idx) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-lg border text-xs ${
                            isLight ? 'bg-white border-emerald-100' : 'bg-[#06100D] border-[#1A312A]'
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold gap-2">
                            <span className="font-mono">
                              {tf.simBatchPrefix} {trace.batchId}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25">
                              {tf.simTakeUnits} {formatNumber(trace.allocatedQty)} {dict.common.units}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 font-mono text-[11px] mt-1">
                            {tf.simLotPrefix}: {trace.lotNumber}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                            {tf.simExpiryPrefix}: {new Date(trace.expiryDate).toLocaleDateString(dateLocale)}
                          </div>
                          {canViewValuation && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-[#1A312A] flex justify-between font-mono text-[11px]">
                              <span>{tf.simSubtotalCost}:</span>
                              <span className="font-bold">{formatRp(trace.subtotalCost)}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-emerald-800 dark:text-emerald-400 italic">
                      {tf.simRuleVerified}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =====================================================================
          SLIDE-OVER INSPECTOR: BATCH DETAIL DRAWER
         ===================================================================== */}
      {inspectedBatch &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex justify-end bg-black/45 backdrop-blur-[1px]">
            <div className="flex-1" onClick={() => setInspectedBatch(null)} />
            <div
              data-testid="fefo-slideover-inspector"
              className={`w-full max-w-md h-full flex flex-col border-l shadow-2xl ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-[#0B1714] border-[#1A312A] text-slate-100'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1A312A] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {tf.inspectorTitle}
                  </div>
                  <h3 className="text-sm font-bold truncate mt-0.5">{inspectedBatch.productName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedBatch(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#132822] cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className={`p-3.5 rounded-xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">{tf.colBatchLot}</span>
                    <span className="font-mono font-bold">{inspectedBatch.batchId}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Lot #</span>
                    <span className="font-mono font-semibold">{inspectedBatch.lotNumber}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">SKU</span>
                    <span className="font-mono">{inspectedBatch.sku}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">{tf.colZoneBin}</span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <MapPin className="w-3 h-3 text-[#0F4C3A] dark:text-emerald-400" />
                      {formatZoneLabel(inspectedBatch.storageZone)}
                      {inspectedBatch.rackBinCode ? ` · ${inspectedBatch.rackBinCode}` : ''}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      {tf.inspectorStockSection}
                    </div>
                    <div className="text-base font-bold font-mono mt-1">
                      {formatNumber(inspectedBatch.currentStock)} / {formatNumber(inspectedBatch.initialQuantity)}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#06100D] border-[#1A312A]'}`}>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {tf.inspectorExpirySection}
                    </div>
                    <div className="text-sm font-bold mt-1">
                      {new Date(inspectedBatch.expiryDate).toLocaleDateString(dateLocale, {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                    <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      {inspectedBatch.daysUntilExpiry <= 0
                        ? tf.expiredToday
                        : `${inspectedBatch.daysUntilExpiry} ${inspectedBatch.daysUntilExpiry === 1 ? tf.dayRemainingSingular : tf.daysRemainingSuffix}`}
                    </div>
                  </div>
                </div>

                {canViewValuation && (
                  <div className={`p-3.5 rounded-xl border space-y-2 ${isLight ? 'bg-emerald-50/40 border-emerald-200' : 'bg-emerald-950/20 border-emerald-800/50'}`}>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C3A] dark:text-emerald-400">
                      {tf.inspectorCostSection}
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-500">{tf.unitCostLabel}</span>
                      <span className="font-semibold">{formatRp(inspectedBatch.unitCost)}</span>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-500">{tf.batchValuationLabel}</span>
                      <span className="font-bold text-[#0F4C3A] dark:text-emerald-300">
                        {formatRp(inspectedBatch.currentStock * inspectedBatch.unitCost)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tf.inspectorActionsSection}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {inspectedBatch.currentStock > 0 &&
                      inspectedBatch.daysUntilExpiry > 0 &&
                      inspectedBatch.daysUntilExpiry <= 5 &&
                      inspectedBatch.status !== 'recalled' &&
                      inspectedBatch.status !== 'quarantined' && (
                        isWarehouseRole ? (
                          inspectedBatch.markdownRequestStatus === 'PENDING_MARKDOWN_APPROVAL' ? (
                            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{tf.statusPendingMarkdown}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setFlashSaleBatch(inspectedBatch);
                                setInspectedBatch(null);
                              }}
                              title={tf.btnRequestMarkdownTooltip}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white cursor-pointer"
                            >
                              <Tag className="w-3.5 h-3.5" />
                              <span>{tf.btnRequestMarkdown}</span>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setFlashSaleBatch(inspectedBatch);
                              setInspectedBatch(null);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>{ti.btnFlashMarkdownShort}</span>
                          </button>
                        )
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setRecallTargetLot(inspectedBatch.lotNumber);
                        setInspectedBatch(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{tf.recallTraceBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: PRINTABLE YELLOW CLEARANCE STICKER */}
      {selectedBatchForSticker &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div
              className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl my-auto transition-all ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-[#1A312A]/80">
                <div className="flex items-center gap-2">
                  <Tag className="w-5 h-5 text-amber-500" />
                  <h3 className="font-bold text-sm">
                    {language === 'id' ? 'Label Diskon Kedaluwarsa (Pratinjau Thermal)' : 'Clearance Markdown Label (Thermal Preview)'}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedBatchForSticker(null)}
                  className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822]/70 cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-yellow-300 text-black border-2 border-dashed border-yellow-500 shadow-md font-sans">
                <div className="flex items-center justify-between border-b border-yellow-500/40 pb-1.5 mb-2">
                  <span className="font-bold text-xs uppercase tracking-wider text-yellow-950">GroceMart Fresh Clearance</span>
                  <span className="text-[10px] font-mono font-bold bg-black text-yellow-300 px-1.5 py-0.2 rounded">REDUCED</span>
                </div>

                <div className="text-base font-extrabold leading-tight mb-1 text-slate-900">
                  {selectedBatchForSticker.productName}
                </div>
                <div className="text-[11px] font-mono text-yellow-900 mb-2">
                  SKU: {selectedBatchForSticker.sku} &bull; Batch: {selectedBatchForSticker.batchId}
                </div>

                <div className="bg-white/90 p-3 rounded-lg flex items-center justify-between mb-3 border border-yellow-400">
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase font-semibold">
                      {language === 'id' ? 'Harga Awal:' : 'Was (Base Price):'}
                    </div>
                    <div className="text-sm font-mono line-through text-zinc-500">
                      {formatRp(selectedBatchForSticker.originalPrice)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-rose-600 uppercase">
                      HEMAT {selectedBatchForSticker.discountPercent}%:
                    </div>
                    <div className="text-xl font-mono font-black text-rose-600">
                      {formatRp(selectedBatchForSticker.markdownPrice)}
                    </div>
                  </div>
                </div>

                <div className="text-center font-mono text-xs bg-yellow-400/80 p-2 rounded border border-yellow-500/50 mb-2">
                  <Barcode className="w-8 h-8 mx-auto text-black mb-1" />
                  <span className="font-bold tracking-widest">{selectedBatchForSticker.markdownBarcode}</span>
                </div>

                <div className="text-[10px] text-center text-yellow-900 font-semibold">
                  {tf.simExpiryPrefix}: {selectedBatchForSticker.hoursRemaining}h
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setSelectedBatchForSticker(null)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                    isLight ? 'bg-white border-gray-200 text-gray-700' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300'
                  }`}
                >
                  {dict.common.close}
                </button>
                <button
                  onClick={() => {
                    const candidate = selectedBatchForSticker;
                    triggerPrint({
                      type: 'clearance_sticker',
                      format: 'label50x30',
                      candidate,
                    });
                    onShowToast(
                      dict.common.print,
                      `Batch #${candidate.batchId}`
                    );
                    setSelectedBatchForSticker(null);
                  }}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {dict.common.print}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: MARKDOWN POLICY TIERS CONFIG */}
      {isConfigModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div
              className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl my-auto transition-all ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-[#1A312A]/80">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-amber-500" />
                  <h3 className="font-bold text-sm">{tf.markdownConfigureBtn}</h3>
                </div>
                <button
                  onClick={() => setIsConfigModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-[#132822]/70 cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold block mb-1">{tf.markdownKpiMarginFloor} (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="25"
                    value={markdownConfig.minGrossMarginFloorPercent}
                    onChange={(e) =>
                      setMarkdownConfig({
                        ...markdownConfig,
                        minGrossMarginFloorPercent: Number(e.target.value) || 0,
                      })
                    }
                    className={`w-full px-3 py-1.5 rounded-xl border font-mono ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-100'
                    }`}
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06100D] border border-slate-200 dark:border-[#1A312A]/80 space-y-2">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {tf.markdownTiersHeading}
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span>Tier 1 (&le; 48h)</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">-25%</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span>Tier 2 (&le; 24h)</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-50%</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span>Tier 3 (&le; 12h)</span>
                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">-70%</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setIsConfigModalOpen(false)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                    isLight ? 'bg-white border-gray-200 text-gray-700' : 'bg-[#06100D] border-[#1A312A]/80 text-slate-300'
                  }`}
                >
                  {dict.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={!canConfigureMarkdownPolicy}
                  onClick={async () => {
                    try {
                      const res = await apiClient.saveDynamicMarkdownConfig(markdownConfig);
                      setMarkdownConfig(res.config);
                      onShowToast(dict.common.saved, res.message || tf.markdownConfigureBtn);
                      setIsConfigModalOpen(false);
                    } catch (err) {
                      onShowToast(dict.common.error, err instanceof Error ? err.message : String(err));
                    }
                  }}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {dict.common.save}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {recallTargetLot !== null && (
        <BatchRecallTraceModal
          isOpen={recallTargetLot !== null}
          onClose={() => setRecallTargetLot(null)}
          theme={theme}
          initialLotNumber={recallTargetLot}
          activeStaffSession={activeStaffSession}
          onShowToast={onShowToast}
          onRecallExecuted={() => loadBatches()}
        />
      )}

      <FlashSaleClearanceModal
        isOpen={Boolean(flashSaleBatch)}
        onClose={() => setFlashSaleBatch(null)}
        theme={theme}
        batch={flashSaleBatch}
        inventory={inventory}
        activeStaffSession={activeStaffSession}
        onCompleted={() => loadBatches()}
        onShowToast={onShowToast}
      />
    </div>
  );
};
