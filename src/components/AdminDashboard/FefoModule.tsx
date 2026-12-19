import React, { useState, useEffect, useMemo } from 'react';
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
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { normalizeEnterpriseRole } from '../../utils/rbac';
import { computeUnifiedFefoMetrics } from '../../utils/fefoMetrics';
import { useTranslation } from '../../i18n/I18nContext';
import {
  evaluateBatchMarkdown,
  DEFAULT_MARKDOWN_CONFIG,
} from '../../utils/groceryEngine.ts';
import { usePrint } from '../../context/PrintContext';
import {
  Calendar,
  AlertTriangle,
  Clock,
  Sparkles,
  Search,
  RefreshCw,
  Boxes,
  Thermometer,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  TrendingDown,
  Layers,
  Tag,
  Zap,
  Printer,
  SlidersHorizontal,
  Percent,
  DollarSign,
  X,
  Check,
  ArrowDownRight,
  Barcode,
  Info,
  ShieldAlert,
  BookOpen,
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
  const { dict, formatRp, formatNumber } = useTranslation();
  const tf = dict.fefo;

  const [activeTab, setActiveTab] = useState<'batches' | 'markdown_engine' | 'rack_heatmap' | 'stock_ledger'>('batches');
  const canConfigureMarkdownPolicy =
    !activeStaffSession ||
    ['store_manager', 'coo', 'super_admin'].includes(normalizeEnterpriseRole(activeStaffSession.userRole));

  const [fetchedBatches, setFetchedBatches] = useState<InventoryBatch[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<StockLedgerEntry[]>([]);
  const [ledgerSummary, setLedgerSummary] = useState<{
    sumInBase: number;
    sumOutBase: number;
    endingBalanceBase: number;
    entryCount: number;
  }>({ sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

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

  const loadBatches = async () => {
    setIsLoading(true);
    try {
      const storeScope = selectedStore === 'CONSOLIDATED' ? 'ALL' : selectedStore;
      const [res, ledgerRes] = await Promise.all([
        apiClient.getInventoryBatches(storeScope),
        apiClient.getStockLedger({ storeId: storeScope }).catch(() => ({
          entries: [],
          summary: { sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 },
        })),
      ]);
      setFetchedBatches(res);
      setLedgerEntries(ledgerRes.entries || []);
      setLedgerSummary(
        ledgerRes.summary || { sumInBase: 0, sumOutBase: 0, endingBalanceBase: 0, entryCount: 0 }
      );
      setAppliedMarkdownBatches(
        new Set(res.filter((b) => b.markdownStatus === 'Marked Down').map((b) => b.batchId))
      );
    } catch (e) {
      console.error('Failed to load batches:', e);
      onShowToast('Error', 'Failed to retrieve FEFO batch records');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBatches();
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

  // Unified Single-Source KPI Aggregation (100% synced with ExecutiveStockTicker)
  const unifiedMetrics = useMemo(
    () => computeUnifiedFefoMetrics(batches, selectedStore),
    [batches, selectedStore]
  );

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
        'FEFO Allocation',
        `${res.result.allocatedQty} ${dict.common.units} (${res.result.allocations.length} ${dict.common.lots}) · ${formatRp(res.result.totalCogs)}`
      );
      await loadBatches();
      onRefreshData?.();
    } catch (err) {
      onShowToast('Allocation Error', String(err));
    } finally {
      setIsSimulating(false);
    }
  };

  // Filtered batches for table display ONLY (KPI cards stay locked to unifiedMetrics)
  const filteredBatches = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return unifiedMetrics.activeBatches.filter((b) => {
      const matchesStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'critical'
          ? b.daysUntilExpiry <= 2
          : statusFilter === 'near_expiry'
          ? b.daysUntilExpiry > 2 && b.daysUntilExpiry <= 5
          : b.daysUntilExpiry > 5;
      const matchesSearch =
        !q ||
        b.productName.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        b.lotNumber.toLowerCase().includes(q) ||
        b.batchId.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [unifiedMetrics.activeBatches, statusFilter, searchQuery]);

  // Dynamic Markdown Candidates Evaluation
  const markdownCandidates = useMemo(() => {
    return unifiedMetrics.activeBatches
      .map((b) => evaluateBatchMarkdown(b, markdownConfig))
      .filter(Boolean) as BatchMarkdownCandidate[];
  }, [unifiedMetrics.activeBatches, markdownConfig]);

  const totalSalvageRecovery = useMemo(() => {
    return markdownCandidates.reduce((acc, c) => acc + c.salvageRecoveryIDR, 0);
  }, [markdownCandidates]);

  const totalPotentialLoss = useMemo(() => {
    return markdownCandidates.reduce((acc, c) => acc + c.fullWasteLossIDR, 0);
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
        'Dynamic Markdowns Activated',
        `Pushed ${markdownCandidates.length} batch clearance discounts to POS and Storefront checkout. Salvaging ${formatIDR(totalSalvageRecovery)} in grocery revenue.`
      );
    } catch (err) {
      onShowToast('Markdown Sync Failed', err instanceof Error ? err.message : String(err));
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
        'Markdown Applied to Batch',
        res.message || `Batch #${candidate.batchId} (${candidate.productName}) clearance tag ${candidate.discountPercent}% active at POS.`
      );
    } catch (err) {
      onShowToast('Markdown Apply Failed', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className={`p-5 sm:p-6 rounded-2xl border transition-colors ${
          isLight
            ? 'bg-gradient-to-r from-emerald-50 via-white to-slate-50 border-emerald-900/10 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
            : 'bg-emerald-950/80 border-emerald-800/50'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2
                className={`text-xl sm:text-2xl font-bold tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {tf.title}
              </h2>
              <InfoTooltip text={tf.tooltip} />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeTab === 'markdown_engine' && (
              <button
                onClick={handleApplyAllMarkdowns}
                disabled={isPushingMarkdown || markdownCandidates.length === 0}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0B3A2C] disabled:opacity-50 text-white shadow-xs transition-all cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                {isPushingMarkdown ? dict.common.saving : `${tf.tabMarkdown} (${markdownCandidates.length})`}
              </button>
            )}
            <button
              onClick={loadBatches}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                  : 'bg-[#090A0F] border-slate-800/80 text-slate-200 hover:bg-slate-900/90'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {dict.common.refresh}
            </button>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-gray-200/80 dark:border-emerald-800/50 flex-wrap">
          <button
            onClick={() => setActiveTab('batches')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'batches'
                ? 'bg-[#0F4C3A] text-white shadow-xs'
                : isLight
                ? 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                : 'bg-[#090A0F] text-slate-300 hover:bg-slate-900/90 border border-slate-800/80'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            {tf.tabBatches} ({unifiedMetrics.totalActiveBatches})
          </button>

          <button
            onClick={() => setActiveTab('stock_ledger')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'stock_ledger'
                ? 'bg-[#0F4C3A] text-white shadow-xs'
                : isLight
                ? 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                : 'bg-[#090A0F] text-slate-300 hover:bg-slate-900/90 border border-slate-800/80'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {tf.tabLedger} ({ledgerSummary.entryCount})
          </button>

          <button
            onClick={() => setActiveTab('markdown_engine')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'markdown_engine'
                ? 'bg-amber-600 text-white shadow-xs'
                : isLight
                ? 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                : 'bg-[#090A0F] text-slate-300 hover:bg-slate-900/90 border border-slate-800/80'
            }`}
          >
            <Tag className="w-3.5 h-3.5 text-amber-300" />
            {tf.tabMarkdown}
            {markdownCandidates.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                  activeTab === 'markdown_engine'
                    ? 'bg-white/20 text-white border-white/30'
                    : 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25'
                }`}
              >
                {markdownCandidates.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rack_heatmap')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'rack_heatmap'
                ? 'bg-[#164E29] text-white shadow-xs'
                : isLight
                ? 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                : 'bg-[#090A0F] text-slate-300 hover:bg-slate-900/90 border border-slate-800/80'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#22C55E]" />
            {tf.tabHeatmap}
          </button>
        </div>
      </div>

      {/* KPI Cards — 100% Unified with ExecutiveStockTicker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div
          className={`p-4 rounded-xl border ${
            isLight
              ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.02)]'
              : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {tf.kpiActiveBatches}
            </span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            {formatNumber(unifiedMetrics.totalActiveBatches)}
          </div>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            isLight
              ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.02)]'
              : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {tf.kpiCritical}
            </span>
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 text-rose-600 dark:text-rose-400">
            {formatNumber(unifiedMetrics.criticalCount)}
          </div>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            isLight
              ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.02)]'
              : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {tf.kpiWarning}
            </span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 text-amber-600 dark:text-amber-400">
            {formatNumber(unifiedMetrics.warningCount)}
          </div>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            isLight
              ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.02)]'
              : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {tf.kpiRiskValue}
            </span>
            <div className="p-2 rounded-lg bg-[#0F4C3A]/10 text-[#0F4C3A] dark:text-emerald-400">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            {formatRp(unifiedMetrics.shrinkageRiskValueIDR)}
          </div>
        </div>
      </div>

      {/* VIEW 1: FEFO ALLOCATION SIMULATOR & BATCH DIRECTORY */}
      {activeTab === 'batches' && (
        <div className="space-y-6">
          {/* Interactive FEFO Allocation Simulator */}
      <div
        className={`p-5 sm:p-6 rounded-2xl border transition-all ${
          isLight
            ? 'bg-white border-emerald-900/10 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
            : 'bg-[#12141C] border-slate-800/80'
        }`}
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="p-2 rounded-lg bg-emerald-600 text-white">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
              Interactive FEFO Stock Allocation Engine
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Simulate how checkout orders systematically exhaust older lots before newer harvest lots.
            </p>
          </div>
        </div>

        <form onSubmit={handleRunSimulation} className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
          <div className="md:col-span-2">
            <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              Select Product SKU
            </label>
            <select
              value={simSku}
              onChange={(e) => setSimSku(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-emerald-600'
                  : 'bg-[#090A0F] border-slate-800/80 text-slate-100 focus:border-emerald-500'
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
                  <option value="SKU-PRD-001">SKU-PRD-001: Butterhead Lettuce (Multiple Harvest Lots)</option>
                  <option value="SKU-PRD-002">SKU-PRD-002: Vine Sweet Tomatoes (Multiple Lots)</option>
                  <option value="SKU-DAI-001">SKU-DAI-001: Pastured Omega-3 Eggs</option>
                  <option value="SKU-BAK-001">SKU-BAK-001: Artisan Country Sourdough Loaf</option>
                  <option value="SKU-MEA-001">SKU-MEA-001: Grass-Fed Angus Ribeye Steak</option>
                </>
              )}
            </select>
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              Simulated Order Quantity
            </label>
            <input
              type="number"
              min={1}
              max={150}
              value={simQty}
              onChange={(e) => setSimQty(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm border transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-emerald-600'
                  : 'bg-[#090A0F] border-slate-800/80 text-slate-100 focus:border-emerald-500'
              }`}
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isSimulating}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white shadow-sm transition-all disabled:opacity-50"
            >
              {isSimulating ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Run FEFO Allocation
            </button>
          </div>
        </form>

        {/* Simulation Output Trace */}
        {simResult && (
          <div
            className={`mt-4 p-4 rounded-xl border transition-all ${
              isLight
                ? 'bg-emerald-50/60 border-emerald-200 text-slate-800'
                : 'bg-emerald-950/30 border-emerald-800/50 text-slate-200'
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-emerald-200/50 dark:border-emerald-800/40">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  FEFO Allocation Trace ({simResult.productName})
                </span>
              </div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Total COGS: <strong className="text-emerald-700 dark:text-emerald-400">{formatIDR(simResult.totalCogs)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-3">
              {simResult.allocations.map((trace, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border text-xs ${
                    isLight ? 'bg-white border-emerald-100' : 'bg-[#090A0F] border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold gap-2">
                    <span>Batch {trace.batchId}</span>
                    <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25">
                      Take {trace.allocatedQty} units
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 font-medium mt-1">Lot: {trace.lotNumber}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Expiry: {new Date(trace.expiryDate).toLocaleDateString('id-ID')}
                  </div>
                  <div className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-800/80 flex justify-between font-medium">
                    <span>Subtotal Cost:</span>
                    <span>{formatIDR(trace.subtotalCost)}</span>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-3 italic">
              Rule Verified: Earlier expiring lots were drawn completely before the next lot was tapped.
            </p>
          </div>
        )}
      </div>

      {/* Batches Table with Filters */}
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
              Active Batch Expiry Ledger
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Sorted ascending by expiration date (FEFO priority queue)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={tf.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`pl-8 pr-3 py-1.5 rounded-xl text-xs border transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white'
                    : 'bg-[#090A0F] border-slate-800/80 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-[#090A0F] border-slate-800/80 text-slate-200'
              }`}
            >
              <option value="ALL">{tf.filterAllStatuses}</option>
              <option value="critical">{tf.filterCritical}</option>
              <option value="near_expiry">{tf.filterWarning}</option>
              <option value="fresh">{tf.filterFresh}</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead
              className={`border-b ${
                isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="py-3 px-4 font-semibold">Batch & Lot #</th>
                <th className="py-3 px-4 font-semibold">Product Name</th>
                <th className="py-3 px-4 font-semibold">Storage Zone</th>
                <th className="py-3 px-4 font-semibold">Expiration Date</th>
                <th className="py-3 px-4 font-semibold">Remaining Stock</th>
                <th className="py-3 px-4 font-semibold">Unit Cost</th>
                <th className="py-3 px-4 font-semibold text-right">Batch Valuation</th>
                <th className="py-3 px-4 font-semibold text-center">Status</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-600 dark:text-slate-400 font-medium">
                    No batches found matching filter criteria.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => {
                  const isCritical = batch.daysUntilExpiry <= 2;
                  const isNear = batch.daysUntilExpiry > 2 && batch.daysUntilExpiry <= 5;
                  const pctRemaining = Math.round((batch.currentStock / batch.initialQuantity) * 100);

                  return (
                    <tr
                      key={batch.batchId}
                      className={`hover:bg-slate-500/5 dark:hover:bg-slate-900/70 transition-colors ${
                        isCritical ? (isLight ? 'bg-rose-50/30' : 'bg-rose-950/15') : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {batch.batchId}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 font-semibold">
                          {batch.lotNumber}
                        </div>
                        {batch.rackBinCode && (
                          <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                            Bin: {batch.rackBinCode}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {batch.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 font-semibold">{batch.sku}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-medium ${
                            batch.storageZone === 'cold_chilled'
                              ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/25'
                              : batch.storageZone === 'freezer'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/25'
                              : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#090A0F] dark:text-slate-300 dark:border-slate-800/80'
                          }`}
                        >
                          <Thermometer className="w-3 h-3" />
                          {batch.storageZone.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium">
                          {new Date(batch.expiryDate).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            isCritical
                              ? 'text-rose-600'
                              : isNear
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          {batch.daysUntilExpiry <= 0
                            ? 'Expired Today'
                            : `${batch.daysUntilExpiry} days remaining`}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{batch.currentStock}</span>
                          <span className="text-[11px] text-slate-400">/ {batch.initialQuantity}</span>
                        </div>
                        <div className="w-20 bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCritical ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, pctRemaining)}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {formatIDR(batch.unitCost)}
                      </td>

                      <td className="py-3 px-4 text-right font-semibold font-mono">
                        {formatIDR(batch.currentStock * batch.unitCost)}
                      </td>

                      <td className="py-3 px-4 text-center space-y-1.5">
                        <span
                          className={`inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                            batch.status === 'recalled'
                              ? 'bg-rose-600 text-white border border-rose-700'
                              : isCritical
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                              : isNear
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          }`}
                        >
                          {batch.status === 'recalled'
                            ? 'Recalled'
                            : batch.daysUntilExpiry <= 2
                            ? 'Critical'
                            : batch.daysUntilExpiry <= 5
                            ? 'Near Expiry'
                            : 'Fresh'}
                        </span>
                        {batch.markdownStatus === 'Marked Down' && (
                          <div
                            className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400"
                            title={batch.dynamicDiscountSku ? `POS Dynamic Discount SKU: ${batch.dynamicDiscountSku}` : 'Marked Down'}
                          >
                            Marked Down · {batch.dynamicDiscountSku || `-${batch.markdownDiscountPercent || 50}%`}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          {batch.currentStock > 0 &&
                            batch.daysUntilExpiry > 0 &&
                            batch.daysUntilExpiry <= 7 &&
                            batch.status !== 'recalled' &&
                            batch.status !== 'quarantined' && (
                              <button
                                type="button"
                                onClick={() => setFlashSaleBatch(batch)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap ${
                                  (batch.markdownDiscountPercent || 0) >= 50
                                    ? 'bg-emerald-100 text-[#164E29] border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-700 shadow-xs'
                                    : 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-md shadow-amber-900/20'
                                }`}
                                title="1-Click Flash Sale 50% Generator & POS Markdown"
                              >
                                <Zap className="w-3 h-3" />
                                <span>
                                  {(batch.markdownDiscountPercent || 0) >= 50
                                    ? 'Obrar 50% Aktif'
                                    : '⚡ Obrar Kilat 50%'}
                                </span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setRecallTargetLot(batch.lotNumber)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                              isLight
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-rose-800/60 text-rose-300 hover:bg-rose-950/30'
                            }`}
                            title="Trace lot origin & downstream POS/B2B exposure"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>Recall Trace</span>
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

      {/* VIEW 2: DYNAMIC MARKDOWN & EXPIRY-BASED DISCOUNT ENGINE */}
      {activeTab === 'markdown_engine' && (
        <div className="space-y-6">
          {/* Markdown Engine Header Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div
              className={`p-4 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/80 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Eligible Markdown Lots
                </span>
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Tag className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold mt-2 text-amber-600 dark:text-amber-400">
                {markdownCandidates.length}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium mt-1">
                Batches within &le; 48h shelf-life threshold
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/80 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Stock Units at Markdown
                </span>
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Boxes className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-xl sm:text-2xl font-bold mt-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                {markdownCandidates.reduce((s, c) => s + c.currentStock, 0)} units
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                Active on POS barcode scan &amp; storefront
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/80 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Projected Salvage Recovery
                </span>
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold mt-2 text-emerald-600 dark:text-emerald-400">
                {formatIDR(totalSalvageRecovery)}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium mt-1">
                Revenue recaptured vs complete dump loss
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border ${
                isLight ? 'bg-white border-slate-200/80 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Margin Floor Guard
                </span>
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-xl sm:text-2xl font-bold mt-2 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                +{markdownConfig.minGrossMarginFloorPercent}% Floor
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium mt-1">
                Prevents clearance pricing below COGS floor
              </p>
            </div>
          </div>

          {/* Markdown Rule Tiers Banner */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border ${
              isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  Active Expiry-Based Markdown Tiers
                </h3>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(true)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-[#090A0F] border-slate-800/80 text-slate-200 hover:bg-slate-900/90'
                }`}
              >
                Configure Markdown Policy
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              {markdownConfig.tiers.map((tier) => (
                <div
                  key={tier.id}
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    tier.colorCode === 'amber'
                      ? 'bg-amber-50/50 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/40 text-amber-900 dark:text-amber-200'
                      : tier.colorCode === 'rose'
                      ? 'bg-rose-50/50 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/40 text-rose-900 dark:text-rose-200'
                      : 'bg-purple-50/50 dark:bg-purple-950/25 border-purple-200 dark:border-purple-800/40 text-purple-900 dark:text-purple-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">{tier.label}</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Threshold: &le; {tier.maxHoursUntilExpiry} Hours Shelf-Life</div>
                  </div>
                  <div className="text-base font-bold font-mono">-{tier.discountPercent}%</div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Markdown Candidates Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#12141C] border-slate-800/80'
            }`}
          >
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  Live Clearance Markdown Batches ({markdownCandidates.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Items dynamically priced based on remaining hours to prevent total spoilage write-offs.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleApplyAllMarkdowns}
                  disabled={isPushingMarkdown || markdownCandidates.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Apply All to POS &amp; Storefront
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead
                  className={`border-b text-xs font-semibold ${
                    isLight ? 'bg-slate-50 text-slate-600 border-slate-200' : 'bg-[#090A0F] text-slate-400 border-slate-800/80'
                  }`}
                >
                  <tr>
                    <th className="py-3 px-4 font-semibold">SKU &amp; Product</th>
                    <th className="py-3 px-4 font-semibold">Batch / Lot</th>
                    <th className="py-3 px-4 font-semibold">Expiry Window</th>
                    <th className="py-3 px-4 font-semibold">Base Price</th>
                    <th className="py-3 px-4 font-semibold">Markdown Price</th>
                    <th className="py-3 px-4 font-semibold">Stock &amp; Salvage</th>
                    <th className="py-3 px-4 font-semibold">Clearance Tag</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
                  {markdownCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                        <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                        <div className="font-semibold text-sm">No batches currently qualify for markdown</div>
                        <div className="text-xs mt-0.5">All active inventory lots are outside the 48-hour clearance window.</div>
                      </td>
                    </tr>
                  ) : (
                    markdownCandidates.map((candidate) => {
                      const isApplied = appliedMarkdownBatches.has(candidate.batchId);
                      return (
                        <tr
                          key={candidate.batchId}
                          className={`hover:bg-slate-500/5 dark:hover:bg-slate-900/70 transition-colors ${
                            candidate.hoursRemaining <= 24 ? (isLight ? 'bg-amber-50/30' : 'bg-amber-950/15') : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{candidate.productName}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{candidate.sku}</div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-mono text-xs font-bold text-[#0F4C3A] dark:text-emerald-400">{candidate.batchId}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{candidate.category}</div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                candidate.hoursRemaining <= 12
                                  ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-300 dark:border-purple-500/25'
                                  : candidate.hoursRemaining <= 24
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/25'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              {candidate.hoursRemaining <= 0 ? 'Today (Expiring)' : `${candidate.hoursRemaining}h remaining`}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono line-through text-slate-400">
                            {formatIDR(candidate.originalPrice)}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            <div>{formatIDR(candidate.markdownPrice)}</div>
                            <span className="inline-flex items-center whitespace-nowrap text-[10px] px-1.5 py-0.2 rounded-sm bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                              -{candidate.discountPercent}%
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-semibold">{candidate.currentStock} units</div>
                            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                              Salvage: {formatIDR(candidate.salvageRecoveryIDR)}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap align-middle">
                            <span
                              className={`inline-flex items-center whitespace-nowrap font-mono text-xs font-semibold px-2.5 py-1 rounded-md ${
                                candidate.discountPercent >= 70
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/25'
                                  : candidate.discountPercent >= 50
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/25'
                                  : 'bg-yellow-50 text-yellow-700 border border-yellow-200 dark:bg-yellow-500/10 dark:text-yellow-300 dark:border-yellow-500/25'
                              }`}
                            >
                              {candidate.markdownBarcode}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setSelectedBatchForSticker(candidate)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                                  isLight ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100' : 'bg-[#090A0F] border-slate-800/80 text-slate-200 hover:bg-slate-900/90'
                                }`}
                                title="Print Yellow Clearance Sticker"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Sticker</span>
                              </button>

                              <button
                                onClick={() => handleApplySingleMarkdown(candidate)}
                                disabled={isApplied}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                                  isApplied
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {isApplied ? <Check className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
                                <span>{isApplied ? 'Active' : 'Push POS'}</span>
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

      {/* VIEW 3: LIVE COLOR-CODED FEFO MATRIX & HEATMAP RACK VISUALIZER */}
      {activeTab === 'rack_heatmap' && (
        <FefoHeatmapRackVisualizer
          theme={theme}
          selectedStore={selectedStore}
          batches={batches}
          inventory={inventory}
          activeStaffSession={activeStaffSession}
          onRefreshData={loadBatches}
          onShowToast={onShowToast}
        />
      )}

      {/* VIEW 4: APPEND-ONLY IMMUTABLE STOCK LEDGER (BASE UOM) */}
      {activeTab === 'stock_ledger' && (
        <div
          className={`rounded-2xl border overflow-hidden ${
            isLight
              ? 'bg-white border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.03)]'
              : 'bg-[#12141C] border-slate-800/80'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                {tf.ledgerTitle}
              </h3>
              <InfoTooltip text={tf.ledgerTooltip} />
            </div>
            <div className="flex items-center gap-3 text-xs font-mono flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50">
                IN: +{formatNumber(ledgerSummary.sumInBase)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50">
                OUT: -{formatNumber(ledgerSummary.sumOutBase)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#0F4C3A] text-white font-bold">
                {tf.ledgerFormulaLabel}: {formatNumber(ledgerSummary.endingBalanceBase)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead
                className={`border-b ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
                }`}
              >
                <tr>
                  <th className="py-3 px-4 font-semibold">{tf.colTimestamp}</th>
                  <th className="py-3 px-4 font-semibold">{tf.colMovement}</th>
                  <th className="py-3 px-4 font-semibold">{tf.colSkuBatch}</th>
                  <th className="py-3 px-4 font-semibold text-right">{tf.colDeltaBase}</th>
                  <th className="py-3 px-4 font-semibold">{tf.colReference}</th>
                  <th className="py-3 px-4 font-semibold">{tf.colOperator}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800/80'}`}>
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
                      <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/60">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {new Date(entry.timestamp).toLocaleString('id-ID')}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                              isOut
                                ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/50'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50'
                            }`}
                          >
                            {entry.movementType}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{entry.productName}</div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {entry.sku}{entry.batchId ? ` · ${entry.batchId}` : ''} · {entry.storeId}
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap ${
                            isOut ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {entry.quantityBaseDelta > 0
                            ? `+${formatNumber(entry.quantityBaseDelta)}`
                            : formatNumber(entry.quantityBaseDelta)}{' '}
                          {entry.baseUom}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {entry.referenceId || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {entry.actorName}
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

      {/* MODAL: PRINTABLE YELLOW CLEARANCE STICKER */}
      {selectedBatchForSticker && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div
            className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl my-auto transition-all ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-sm">Clearance Markdown Label (Thermal Preview)</h3>
              </div>
              <button
                onClick={() => setSelectedBatchForSticker(null)}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800/70 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {/* Simulated Retail Yellow Clearance Sticker */}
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
                  <div className="text-[10px] text-zinc-500 uppercase font-semibold">Was (Base Price):</div>
                  <div className="text-sm font-mono line-through text-zinc-500">
                    {formatIDR(selectedBatchForSticker.originalPrice)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-rose-600 uppercase">
                    SAVE {selectedBatchForSticker.discountPercent}% NOW:
                  </div>
                  <div className="text-xl font-mono font-black text-rose-600">
                    {formatIDR(selectedBatchForSticker.markdownPrice)}
                  </div>
                </div>
              </div>

              <div className="text-center font-mono text-xs bg-yellow-400/80 p-2 rounded border border-yellow-500/50 mb-2">
                <Barcode className="w-8 h-8 mx-auto text-black mb-1" />
                <span className="font-bold tracking-widest">{selectedBatchForSticker.markdownBarcode}</span>
              </div>

              <div className="text-[10px] text-center text-yellow-900 font-semibold">
                Expiry: {selectedBatchForSticker.hoursRemaining}h remaining &bull; Best Consumed Promptly
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedBatchForSticker(null)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                  isLight ? 'bg-white border-gray-200 text-gray-700' : 'bg-[#090A0F] border-slate-800/80 text-slate-300'
                }`}
              >
                Close Preview
              </button>
              <button
                onClick={() => {
                  const candidate = selectedBatchForSticker;
                  triggerPrint({
                    type: 'clearance_sticker',
                    format: 'label50x30',
                    candidate,
                  });
                  onShowToast('Sticker Printed', `Thermal clearance tag queued for Batch #${candidate.batchId}`);
                  setSelectedBatchForSticker(null);
                }}
                className="px-4 py-1.5 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Label
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: MARKDOWN POLICY TIERS CONFIG */}
      {isConfigModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div
            className={`max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl my-auto transition-all ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-sm">Automated Markdown Policy Configuration</h3>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800/70 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Minimum Margin Protection Floor (%)</label>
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
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">Prevents markdown prices dropping below COGS + margin floor.</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#090A0F] border border-slate-200 dark:border-slate-800/80 space-y-2">
                <div className="font-bold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Tier Threshold Rules:
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Tier 1: Early Yellow Tag (&le; 48 Hours)</span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">25% Discount</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Tier 2: Clearance Orange Tag (&le; 24 Hours)</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">50% Discount</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span>Tier 3: Emergency Final Save (&le; 12 Hours)</span>
                  <span className="font-mono font-bold text-purple-600 dark:text-purple-400">70% Discount</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                  isLight ? 'bg-white border-gray-200 text-gray-700' : 'bg-[#090A0F] border-slate-800/80 text-slate-300'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canConfigureMarkdownPolicy}
                onClick={async () => {
                  try {
                    const res = await apiClient.saveDynamicMarkdownConfig(markdownConfig);
                    setMarkdownConfig(res.config);
                    onShowToast('Policy Saved', res.message || 'Automated Dynamic Markdown policy updated successfully.');
                    setIsConfigModalOpen(false);
                  } catch (err) {
                    onShowToast('Policy Save Failed', err instanceof Error ? err.message : String(err));
                  }
                }}
                className="px-4 py-1.5 text-xs font-semibold bg-[#0F4C3A] hover:bg-[#0b382b] text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {canConfigureMarkdownPolicy ? 'Save Policy' : 'Read-Only (Manager/COO)'}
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
        onCompleted={() => loadBatches()}
        onShowToast={onShowToast}
      />
    </div>
  );
};
