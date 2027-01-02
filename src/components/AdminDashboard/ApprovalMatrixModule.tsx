import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  ApprovalTierRule,
  ApprovalRequest,
  ApprovalModuleType,
  DivisionRoleCode,
  StaffShiftSession,
} from '../../types/index.ts';
import { formatIDR } from '../../utils/formatters';
import { apiClient } from '../../services/apiClient';
import {
  DIVISION_ROLE_PRESETS,
  RBAC_DEPARTMENT_GROUPS,
  hasModuleAccess,
  normalizeApprovalRoleCode,
  normalizeEnterpriseRole,
} from '../../utils/rbac';
import { useTranslation } from '../../i18n/I18nContext';
import {
  FileCheck2,
  CheckCircle2,
  XCircle,
  Clock,
  Sliders,
  Save,
  RefreshCw,
  Check,
  ArrowRight,
  Lock,
} from 'lucide-react';

interface ApprovalMatrixModuleProps {
  theme: 'light' | 'dark';
  selectedStore?: string;
  approvalRules?: ApprovalTierRule[];
  approvalQueue?: ApprovalRequest[];
  activeStaffSession?: StaffShiftSession | null;
  onRefreshData?: () => void;
  onShowToast: (title: string, message: string) => void;
}

const MODULE_LABELS: Record<string, { en: string; id: string }> = {
  procurement_pr: { en: 'Procurement PR', id: 'Permintaan Beli (PR)' },
  procurement_po: { en: 'Procurement PO', id: 'Pesanan Pembelian (PO)' },
  waste_write_off: { en: 'Waste Write-Off', id: 'Penghapusan Waste' },
  stock_adjustment: { en: 'Stock Adjustment', id: 'Penyesuaian Stok' },
  rack_stocktake: { en: 'Rack Stocktake', id: 'Opname Rak' },
  blind_stock_opname: { en: 'Blind Stock Opname', id: 'Blind Stock Opname' },
  b2b_credit_term: { en: 'B2B Credit Term', id: 'Kredit B2B' },
  b2b_transfer_verification: { en: 'B2B Transfer Verification', id: 'Verifikasi Transfer B2B' },
};

function formatNumberDots(val: number): string {
  const safe = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseNumberDots(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeRulesList(rules: ApprovalTierRule[]): ApprovalTierRule[] {
  return rules.map((r) => {
    let nextRole = normalizeApprovalRoleCode(r.requiredRole);
    if (r.id === 'RULE-PO-02' && String(r.requiredRole).toLowerCase() === 'store_manager') {
      nextRole = 'FINANCE_MANAGER';
    }
    return {
      ...r,
      requiredRole: nextRole as any,
    };
  });
}

export const ApprovalMatrixModule: React.FC<ApprovalMatrixModuleProps> = ({
  theme,
  selectedStore = 'CONSOLIDATED',
  approvalRules,
  approvalQueue,
  activeStaffSession,
  onRefreshData,
  onShowToast,
}) => {
  const { language, dict } = useTranslation();
  const isId = language === 'id';
  const isLight = theme === 'light';
  const canonicalRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const canDecideAndEditRules =
    hasModuleAccess(activeStaffSession, 'approvalMatrix', 'approve') ||
    ['store_manager', 'coo', 'super_admin'].includes(canonicalRole);

  const humanizeModule = (mod: string): string => {
    const entry = MODULE_LABELS[mod];
    if (entry) return isId ? entry.id : entry.en;
    return mod
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  // Default strictly to 'queue' (Pending Queue) for instant actionability
  const [subTab, setSubTab] = useState<'queue' | 'rules'>('queue');
  const [selectedModule, setSelectedModule] = useState<'ALL' | ApprovalModuleType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');

  // Internal data loading if not supplied by parent
  const [internalRules, setInternalRules] = useState<ApprovalTierRule[]>(
    approvalRules ? normalizeRulesList(approvalRules) : []
  );
  const [internalQueue, setInternalQueue] = useState<ApprovalRequest[]>(approvalQueue || []);
  const [rulesState, setRulesState] = useState<ApprovalTierRule[]>(
    approvalRules ? normalizeRulesList(approvalRules) : []
  );
  const [isSavingRules, setIsSavingRules] = useState<boolean>(false);

  const loadApprovalData = async (forceFetch = false) => {
    try {
      if (forceFetch || !approvalRules) {
        const rules = normalizeRulesList(await apiClient.getApprovalRules());
        setInternalRules(rules);
        setRulesState(rules);
      }
      if (forceFetch || !approvalQueue) {
        const queue = await apiClient.getApprovalQueue(selectedStore);
        setInternalQueue(queue);
      }
    } catch (err) {
      console.error('Failed to load approval data:', err);
    }
  };

  useEffect(() => {
    loadApprovalData();
  }, [selectedStore]);

  useEffect(() => {
    if (approvalRules) {
      const normalized = normalizeRulesList(approvalRules);
      setInternalRules(normalized);
      setRulesState(normalized);
    }
  }, [approvalRules]);

  useEffect(() => {
    if (approvalQueue) {
      setInternalQueue(approvalQueue);
    }
  }, [approvalQueue]);

  const activeQueue = internalQueue;

  // Action Modal State
  const [activeActionRequest, setActiveActionRequest] = useState<ApprovalRequest | null>(null);
  const [actionType, setActionType] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [actionComment, setActionComment] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isSubmittingId, setIsSubmittingId] = useState<string | null>(null);

  const handleOpenAction = (req: ApprovalRequest, type: 'APPROVED' | 'REJECTED') => {
    setActiveActionRequest(req);
    setActionType(type);
    setActionComment(
      type === 'APPROVED'
        ? isId
          ? 'Disetujui berdasarkan tinjauan operasional dan ketersediaan anggaran.'
          : 'Approved based on operational review and budget availability.'
        : isId
          ? 'Ditolak karena batasan anggaran atau stok berlebih.'
          : 'Rejected due to budget constraints or excess stock.'
    );
  };

  const handleExecuteAction = async () => {
    if (!activeActionRequest || isProcessing) return;
    const targetRequest = activeActionRequest;
    setIsProcessing(true);
    setIsSubmittingId(targetRequest.id);
    try {
      const res = await apiClient.decideApprovalRequest(targetRequest.id, {
        decision: actionType,
        tier: targetRequest.currentTierLevel,
        operatorName: activeStaffSession?.userName,
        operatorRole: activeStaffSession?.userRole,
        reason: actionComment,
      });
      if (res.request) {
        setInternalQueue((prev) => {
          const exists = prev.some((item) => item.id === res.request.id);
          return exists
            ? prev.map((item) => (item.id === res.request.id ? res.request : item))
            : [res.request, ...prev];
        });
      }
      onShowToast(isId ? 'Keputusan Persetujuan Diproses' : 'Approval Action Executed', res.message);
      setActiveActionRequest(null);
      await loadApprovalData(true);
      if (onRefreshData) {
        await Promise.resolve(onRefreshData());
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(isId ? 'Gagal Memproses' : 'Action Failed', msg);
    } finally {
      setIsProcessing(false);
      setIsSubmittingId(null);
    }
  };

  const handleSaveRules = async () => {
    setIsSavingRules(true);
    try {
      const normalizedPayload = normalizeRulesList(rulesState);
      const res = await apiClient.updateApprovalRules(normalizedPayload);
      if (Array.isArray(res.rules)) {
        const synced = normalizeRulesList(res.rules);
        setInternalRules(synced);
        setRulesState(synced);
      }
      onShowToast(
        isId ? 'Aturan Matriks Disimpan' : 'Approval Rules Saved',
        res.message
      );
      if (onRefreshData) onRefreshData();
      else loadApprovalData(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onShowToast(isId ? 'Gagal Menyimpan' : 'Save Failed', msg);
    } finally {
      setIsSavingRules(false);
    }
  };

  // Filtered queue
  const filteredQueue = activeQueue.filter((req) => {
    if (statusFilter !== 'ALL' && req.status !== statusFilter) return false;
    if (selectedModule !== 'ALL' && req.module !== selectedModule) return false;
    if (selectedStore !== 'ALL' && selectedStore !== 'CONSOLIDATED' && req.storeId !== selectedStore) return false;
    return true;
  });

  const pendingCount = activeQueue.filter(
    (r) => r.status === 'PENDING' && (selectedStore === 'ALL' || selectedStore === 'CONSOLIDATED' || r.storeId === selectedStore)
  ).length;

  const cardClass = `rounded-2xl border transition-all ${
    isLight
      ? 'bg-white border-[#D8E8E0] shadow-xs'
      : 'bg-[#0B1714] border-emerald-400/15 shadow-xs'
  }`;

  return (
    <div className="space-y-4 animate-fadeIn" data-testid="approval-matrix-module">
      {/* Compact 1-Row Odoo Sub-Navigation Header (Zero Giant Hero Bloat) */}
      <div className={`${cardClass} px-4 py-3 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0A4D3C]/10 dark:bg-emerald-500/15 text-[#0A4D3C] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-[#0F241D] dark:text-emerald-50 truncate">
              {isId ? 'Alur Persetujuan & Matriks Otorisasi' : 'Approval Workflow & Authorization Matrix'}
            </h1>
            <p className="text-[11px] text-[#4B635B] dark:text-emerald-100/60 truncate">
              {isId
                ? 'Tinjau antrean dokumen tertunda dan atur batas nilai persetujuan sesuai 15 peran staf ERP.'
                : 'Review pending operational approvals and configure multi-tier thresholds bound to the 15 real ERP staff roles.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-[#F2F7F5] dark:bg-[#06100D] p-1 rounded-xl border border-[#DCEBE3] dark:border-emerald-400/15 shrink-0">
          <button
            type="button"
            data-testid="approvals-tab-queue"
            onClick={() => setSubTab('queue')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'queue'
                ? 'bg-[#0A4D3C] text-white shadow-2xs'
                : 'text-[#4B635B] dark:text-emerald-100/70 hover:text-[#0A4D3C] dark:hover:text-emerald-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{isId ? `Antrean Tertunda (${pendingCount})` : `Pending Queue (${pendingCount})`}</span>
          </button>

          <button
            type="button"
            data-testid="approvals-tab-rules"
            onClick={() => setSubTab('rules')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'rules'
                ? 'bg-[#0A4D3C] text-white shadow-2xs'
                : 'text-[#4B635B] dark:text-emerald-100/70 hover:text-[#0A4D3C] dark:hover:text-emerald-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>{isId ? 'Aturan Matriks Otorisasi' : 'Authorization Matrix Rules'}</span>
          </button>
        </div>
      </div>

      {!canDecideAndEditRules && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            <strong>{isId ? 'Mode Baca Saja:' : 'Read-Only Governance Mode:'}</strong>{' '}
            {isId
              ? 'Eksekusi persetujuan dan perubahan batas matriks memerlukan otorisasi Store Manager, Finance Manager, atau Owner.'
              : 'Approval execution and threshold rule edits require Store Manager, Finance Manager, or Owner clearance.'}
          </span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. APPROVAL QUEUE TAB (DEFAULT ACTIVE VIEW) */}
      {/* ========================================================================= */}
      {subTab === 'queue' && (
        <div className={cardClass} data-testid="approvals-queue-panel">
          <div className={`px-4 py-3 border-b ${isLight ? 'border-[#DCEBE3] bg-[#F7FAF8]' : 'border-emerald-400/15 bg-[#06100D]'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 gm-icon-accent shrink-0" />
                <h3 className="text-sm font-bold text-[#0F241D] dark:text-slate-100">
                  {isId ? 'Antrean Persetujuan Dokumen' : 'Pending Document Approvals'}
                </h3>
                <span className="gm-theme-pill text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border">
                  {filteredQueue.length}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={selectedModule}
                  onChange={(e) => setSelectedModule(e.target.value as any)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border font-semibold ${
                    isLight ? 'bg-white border-[#D8E8E0] text-[#0F241D]' : 'bg-[#0B1714] border-emerald-400/20 text-emerald-50'
                  }`}
                >
                  <option value="ALL">{isId ? 'Semua Modul' : 'All Modules'}</option>
                  <option value="procurement_pr">{humanizeModule('procurement_pr')}</option>
                  <option value="procurement_po">{humanizeModule('procurement_po')}</option>
                  <option value="stock_adjustment">{humanizeModule('stock_adjustment')}</option>
                  <option value="rack_stocktake">{humanizeModule('rack_stocktake')}</option>
                  <option value="blind_stock_opname">{humanizeModule('blind_stock_opname')}</option>
                  <option value="waste_write_off">{humanizeModule('waste_write_off')}</option>
                  <option value="b2b_credit_term">{humanizeModule('b2b_credit_term')}</option>
                  <option value="b2b_transfer_verification">{humanizeModule('b2b_transfer_verification')}</option>
                </select>

                <div className="flex items-center gap-1">
                  {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                        statusFilter === st
                          ? 'bg-[#0A4D3C] text-white shadow-2xs'
                          : isLight
                          ? 'text-slate-600 hover:bg-slate-100'
                          : 'text-emerald-100/60 hover:text-emerald-100 hover:bg-emerald-950/60'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#EAF2EE] dark:divide-emerald-400/10">
            {filteredQueue.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#4B635B] dark:text-emerald-100/60">
                {isId ? 'Tidak ada permintaan persetujuan pada filter saat ini.' : 'No approval requests matching current criteria.'}
              </div>
            ) : (
              filteredQueue.map((req) => (
                <div
                  key={req.id}
                  className={`px-4 py-3.5 transition-colors ${
                    isLight ? 'hover:bg-[#F7FAF8]' : 'hover:bg-emerald-950/25'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold gm-theme-link">
                          {req.documentId}
                        </span>
                        <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                          {humanizeModule(req.module)}
                        </span>
                        <span
                          data-status-badge="true"
                          className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            req.status === 'APPROVED'
                              ? 'bg-[#16A34A]/15 text-[#16A34A] dark:text-emerald-300 border-[#16A34A]/30'
                              : req.status === 'REJECTED'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-[#0F241D] dark:text-slate-100">{req.documentTitle}</h4>
                      <p className="text-xs text-[#4B635B] dark:text-slate-400">
                        {isId ? 'Diajukan oleh' : 'Requested by'}{' '}
                        <strong className="text-[#0F241D] dark:text-slate-200">{req.requestedBy}</strong> · {req.storeName} ({new Date(req.requestedAt).toLocaleDateString()})
                      </p>

                      {/* Tier Step Progress Indicator */}
                      <div className="flex items-center gap-1.5 pt-1 text-[11px] flex-wrap">
                        <span className="font-semibold text-[#4B635B] dark:text-slate-400">
                          {isId ? 'Tahap Otorisasi:' : 'Authorization Step:'}
                        </span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                              req.currentTierLevel >= 1
                                ? 'bg-[var(--theme-primary)] text-[var(--theme-primary-contrast)]'
                                : 'bg-slate-200 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            Tier 1 (Store Manager)
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                              req.currentTierLevel >= 2
                                ? 'bg-[var(--theme-primary)] text-[var(--theme-primary-contrast)]'
                                : req.requiredTierLevel >= 2
                                ? 'bg-amber-500 text-slate-950 font-black'
                                : 'bg-slate-200 dark:bg-[#0F1F1B] text-slate-500 opacity-60'
                            }`}
                          >
                            Tier 2 (Finance / Head Purchasing)
                          </span>
                          {req.requiredTierLevel >= 3 && (
                            <>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                              <span
                                className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                                  req.currentTierLevel >= 3
                                    ? 'bg-[var(--theme-primary)] text-[var(--theme-primary-contrast)]'
                                    : 'bg-slate-200 dark:bg-[#0F1F1B] text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                Tier 3 (Client Owner)
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {req.history.length > 0 && (
                        <div className="pt-1.5 pl-2.5 border-l-2 border-[var(--theme-primary)] dark:border-[var(--theme-accent)] text-[11px] space-y-0.5">
                          {req.history.map((h, idx) => (
                            <div key={idx} className="text-[#4B635B] dark:text-slate-300">
                              <strong className="gm-theme-link">{h.action}</strong> by {h.approverName} ({h.approverRole}): &quot;{h.comments}&quot;
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Amount & Actions */}
                    <div className="flex flex-col lg:items-end justify-between gap-2.5 shrink-0">
                      <div className="text-left lg:text-right">
                        <span className="text-[10.5px] text-[#4B635B] dark:text-slate-400 block">
                          {isId ? 'Nilai Otorisasi:' : 'Authorization Amount:'}
                        </span>
                        <span className="font-mono tabular-nums text-base font-bold gm-numeric-value whitespace-nowrap">
                          {formatIDR(req.amountIDR)}
                        </span>
                      </div>

                      {req.status === 'PENDING' && canDecideAndEditRules && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isProcessing || isSubmittingId === req.id}
                            onClick={() => handleOpenAction(req, 'REJECTED')}
                            className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all disabled:opacity-50 cursor-pointer"
                          >
                            {isId ? 'Tolak' : 'Reject'}
                          </button>
                          <button
                            type="button"
                            disabled={isProcessing || isSubmittingId === req.id}
                            onClick={() => handleOpenAction(req, 'APPROVED')}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0A4D3C] hover:bg-[#083B2E] text-white text-xs font-bold shadow-2xs transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isId ? `Setujui Tier ${req.currentTierLevel}` : `Approve Tier ${req.currentTierLevel}`}</span>
                          </button>
                        </div>
                      )}
                      {req.status === 'PENDING' && !canDecideAndEditRules && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-[#0B1714] text-slate-500">
                          <Lock className="w-3 h-3" /> {isId ? 'Hanya Baca' : 'Read-Only Queue'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. AUTHORIZATION MATRIX RULES TAB (COMPACT HORIZONTAL TABLE, 15 REAL ROLES) */}
      {/* ========================================================================= */}
      {subTab === 'rules' && (
        <div className={`${cardClass} overflow-hidden`} data-testid="approvals-rules-panel">
          <div className={`px-4 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isLight ? 'border-[#DCEBE3] bg-[#F7FAF8]' : 'border-emerald-400/15 bg-[#06100D]'}`}>
            <div>
              <h3 className="text-sm font-bold text-[#0F241D] dark:text-emerald-50">
                {isId ? 'Matriks Batas Otorisasi (15 Peran Staf Aktif)' : 'Authorization Threshold Matrix (15 Active Staff Roles)'}
              </h3>
              <p className="text-[11px] text-[#4B635B] dark:text-emerald-100/60 mt-0.5">
                {isId
                  ? 'Semua peran penyetuju terhubung langsung ke 15 peran staf ERP tanpa peran fiktif.'
                  : 'All required approver dropdowns are bound strictly to the 15 active ERP staff roles.'}
              </p>
            </div>

            <button
              type="button"
              data-testid="save-approval-rules-btn"
              onClick={handleSaveRules}
              disabled={isSavingRules || !canDecideAndEditRules}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0A4D3C] hover:bg-[#083B2E] text-white text-xs font-bold rounded-lg shadow-2xs transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isSavingRules ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {canDecideAndEditRules
                  ? isId ? 'Simpan Matriks Persetujuan' : 'Save Approval Matrix'
                  : isId ? 'Aturan Baca Saja' : 'Rules Read-Only'}
              </span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F2F7F5] dark:bg-[#06100D] border-b border-[#DCEBE3] dark:border-emerald-400/15 text-[10.5px] font-bold uppercase tracking-wider text-[#4B635B] dark:text-emerald-100/65">
                  <th className="py-2.5 pl-4 pr-3 whitespace-nowrap">{isId ? 'Tingkat & Domain' : 'Tier & Domain'}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{isId ? 'Rentang Nilai (IDR)' : 'Threshold Range (IDR)'}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{isId ? 'Peran Penyetuju Wajib' : 'Required Approver Role'}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{isId ? 'Batas Minimum (Rp)' : 'Min Threshold (IDR)'}</th>
                  <th className="py-2.5 pl-3 pr-4 text-center whitespace-nowrap">{isId ? 'PIN Manajer' : 'Manager PIN'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAF2EE] dark:divide-emerald-400/10">
                {rulesState.map((rule, idx) => {
                  const normalizedRole = normalizeApprovalRoleCode(rule.requiredRole);
                  return (
                    <tr
                      key={rule.id}
                      data-testid={`approval-rule-row-${rule.id}`}
                      className="hover:bg-[#F7FAF8]/90 dark:hover:bg-emerald-950/25 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#0A4D3C] text-white shrink-0">
                            Tier {rule.tierLevel}
                          </span>
                          <span className="font-bold text-[#0F241D] dark:text-emerald-50">
                            {rule.tierName}
                          </span>
                        </div>
                        <div className="mt-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-[#0A4D3C] dark:text-emerald-300 border border-emerald-500/20">
                            {humanizeModule(rule.module)}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap font-mono font-semibold text-[#0A4D3C] dark:text-emerald-400">
                        {formatIDR(rule.minThresholdIDR)}{' '}
                        {rule.maxThresholdIDR ? `– ${formatIDR(rule.maxThresholdIDR)}` : isId ? 'ke atas' : '& above'}
                      </td>

                      <td className="py-2.5 px-3 min-w-[210px]">
                        <select
                          data-testid={`approval-role-select-${rule.id}`}
                          value={normalizedRole}
                          disabled={!canDecideAndEditRules}
                          onChange={(e) => {
                            const nextRole = e.target.value as DivisionRoleCode;
                            setRulesState((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, requiredRole: nextRole as any } : item))
                            );
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/30 ${
                            isLight
                              ? 'bg-white border-[#D8E8E0] text-[#0F241D]'
                              : 'bg-[#06100D] border-emerald-400/20 text-emerald-50'
                          }`}
                        >
                          {RBAC_DEPARTMENT_GROUPS.map((grp) => (
                            <optgroup key={grp.id} label={isId ? grp.labelId : grp.labelEn}>
                              {grp.roles.map((rc) => (
                                <option key={rc} value={rc}>
                                  {dict.rbacMeta.presets[rc]?.divisionLabel || DIVISION_ROLE_PRESETS[rc].divisionLabel}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </td>

                      <td className="py-2.5 px-3 min-w-[155px]">
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            data-testid={`approval-min-input-${rule.id}`}
                            disabled={!canDecideAndEditRules}
                            value={formatNumberDots(rule.minThresholdIDR)}
                            onChange={(e) => {
                              const parsed = parseNumberDots(e.target.value);
                              setRulesState((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, minThresholdIDR: parsed } : item))
                              );
                            }}
                            className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border font-mono text-xs font-semibold disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/30 ${
                              isLight
                                ? 'bg-white border-[#D8E8E0] text-[#0F241D]'
                                : 'bg-[#06100D] border-emerald-400/20 text-emerald-50'
                            }`}
                          />
                        </div>
                      </td>

                      <td className="py-2.5 pl-3 pr-4 text-center whitespace-nowrap">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canDecideAndEditRules}
                            checked={rule.requiresPin}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setRulesState((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, requiresPin: checked } : item))
                              );
                            }}
                            className="h-4 w-4 rounded border-[#C6DCD1] text-[#0A4D3C] focus:ring-[#0A4D3C] disabled:opacity-60 cursor-pointer"
                          />
                          <span className="text-[11px] font-medium text-[#4B635B] dark:text-emerald-100/70">
                            {rule.requiresPin ? (isId ? 'Wajib PIN' : 'PIN Req.') : (isId ? 'Standar' : 'Standard')}
                          </span>
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Action Confirmation Modal */}
      {activeActionRequest &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setActiveActionRequest(null)}
          >
            <div
              className={`w-full max-w-md p-5 sm:p-6 rounded-2xl border shadow-2xl space-y-4 my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto ${
                isLight ? 'bg-white border-[#D8E8E0] text-[#0F241D]' : 'dark bg-[#0B1714] border-emerald-400/20 text-emerald-50'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 border-b pb-3 border-[#DCEBE3] dark:border-emerald-400/15">
                {actionType === 'APPROVED' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <h3 className="font-bold text-base">
                  {isId
                    ? `Konfirmasi ${actionType === 'APPROVED' ? 'Persetujuan' : 'Penolakan'}`
                    : `Confirm ${actionType === 'APPROVED' ? 'Approval' : 'Rejection'}`}
                </h3>
              </div>

              <p className="text-xs text-[#4B635B] dark:text-emerald-100/70">
                {isId ? 'Anda akan mengeksekusi' : 'You are about to execute'} <strong>{actionType}</strong>{' '}
                {isId ? 'pada' : 'on'}{' '}
                <strong className="font-mono text-[#0A4D3C] dark:text-emerald-400">
                  {activeActionRequest.documentId}
                </strong>{' '}
                ({formatIDR(activeActionRequest.amountIDR)}).
              </p>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {isId ? 'Catatan Tinjauan Persetujuan' : 'Approval Review Commentary'}
                </label>
                <textarea
                  rows={3}
                  value={actionComment}
                  onChange={(e) => setActionComment(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-xl border ${
                    isLight
                      ? 'bg-white border-[#D8E8E0] text-[#0F241D]'
                      : 'bg-[#06100D] border-emerald-400/20 text-emerald-50 placeholder:text-emerald-100/40'
                  }`}
                  placeholder={isId ? 'Masukkan catatan persetujuan...' : 'Enter approval review commentary or rationale...'}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#DCEBE3] dark:border-emerald-400/15">
                <button
                  type="button"
                  onClick={() => setActiveActionRequest(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1A312A] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#132822] transition-colors cursor-pointer"
                >
                  {isId ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleExecuteAction}
                  disabled={isProcessing}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all disabled:opacity-50 cursor-pointer shadow-sm ${
                    actionType === 'APPROVED' ? 'bg-[#0A4D3C] hover:bg-[#083B2E]' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {isProcessing
                    ? isId ? 'Memproses...' : 'Processing...'
                    : isId ? `Konfirmasi ${actionType}` : `Confirm ${actionType}`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
