import React, { useState, useEffect } from 'react';
import type { SecurityAuditTrailRecord } from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { useI18n } from '../../i18n/I18nContext';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';

interface SecurityAuditModuleProps {
  theme: 'light' | 'dark';
  selectedStore: string;
  onShowToast: (title: string, message: string) => void;
}

export const SecurityAuditModule: React.FC<SecurityAuditModuleProps> = ({
  theme,
  selectedStore,
  onShowToast,
}) => {
  const [auditLogs, setAuditLogs] = useState<SecurityAuditTrailRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const isLight = theme === 'light';
  const { t } = useI18n();

  const loadAuditLogs = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.getSecurityAuditTrail(
        selectedStore === 'CONSOLIDATED' ? undefined : selectedStore,
        actionFilter === 'ALL' ? undefined : actionFilter
      );
      setAuditLogs(res);
    } catch (e) {
      console.error('Failed to load security audit trail:', e);
      onShowToast('Error', 'Failed to retrieve digital audit logs');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAuditLogs();
  }, [selectedStore, actionFilter]);

  const filteredLogs = auditLogs.filter((log) => {
    const matchesStatus = statusFilter === 'ALL' || log.status === statusFilter;
    const matchesSearch =
      log.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.actionType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.resourceId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.metadata && JSON.stringify(log.metadata).toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'GOODS_RECEIPT_APPROVAL':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
      case 'PURCHASE_ORDER_APPROVAL':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'PRICE_OVERRIDE':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      case 'SHRINKAGE_WRITE_OFF':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      case 'SUBSTITUTION_DISPATCH':
        return 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30';
      case 'STORE_EMERGENCY_OVERRIDE':
        return 'bg-rose-600/20 text-rose-800 dark:text-rose-200 border-rose-600/40';
      case 'ZONE_CONFIG_UPDATE':
        return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30';
      default:
        return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Compact 1-Row 4-Column KPI Strip (~58px) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.auditLog.secKpiTotalEvents')}
          </span>
          <div className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
            {auditLogs.length}
          </div>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 truncate">
            <CheckCircle2 className="w-3 h-3 shrink-0" /> WORM Append-Only
          </span>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.auditLog.secKpiAuthorized')}
          </span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400">
            {auditLogs.filter((l) => l.status === 'AUTHORIZED_EXECUTED').length}
          </div>
          <span className={`text-[11px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            RBAC validated
          </span>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            {t('compactModules.auditLog.secKpiDenied')}
          </span>
          <div className="text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 text-rose-600 dark:text-rose-400">
            {auditLogs.filter((l) => l.status === 'PERMISSION_DENIED').length}
          </div>
          <span className={`text-[11px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            Intercepted attempts
          </span>
        </div>

        <div
          className={`py-2.5 px-3.5 rounded-xl border ${
            isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
          }`}
        >
          <span className={`text-[11px] font-medium block truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-400'}`}>
            Active Scope
          </span>
          <div className="text-base sm:text-lg font-bold font-mono mt-0.5 text-indigo-700 dark:text-indigo-400 truncate">
            {selectedStore === 'CONSOLIDATED' ? 'All Outlets' : selectedStore}
          </div>
          <span className={`text-[11px] block truncate ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
            Multi-Warehouse ERP
          </span>
        </div>
      </div>

      {/* Audit Log Table Card with Slim Integrated Header & Filter Bar */}
      <div
        className={`rounded-xl border overflow-visible ${
          isLight ? 'bg-[#F8FAF9] border-[#CFDAD4]' : 'bg-[#0C1714] border-emerald-950/90'
        }`}
      >
        {/* Slim Header + Filters (~42px) */}
        <div
          className={`px-3.5 py-2 border-b rounded-t-xl flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'border-[#D1DCD6] bg-[#EFF4F1]' : 'border-emerald-950/80 bg-[#091210]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400 shrink-0" />
            <h3 className={`text-sm font-bold truncate ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
              {t('compactModules.auditLog.securityTitle')}
            </h3>
            <span
              className={`hidden md:inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${
                isLight
                  ? 'bg-[#F8FAF9] border-[#C4D2CB] text-[#0F4C3A]'
                  : 'bg-emerald-950/80 border-emerald-800/50 text-emerald-300'
              }`}
            >
              {t('compactModules.auditLog.securityBadge')}
            </span>
            <div className="relative group shrink-0">
              <button
                type="button"
                aria-label={t('compactModules.auditLog.securityInfoAria')}
                title={t('compactModules.auditLog.securityInfoTooltip')}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-help ${
                  isLight ? 'text-[#5C7269] hover:bg-[#E6ECE9] hover:text-[#1A2822]' : 'text-slate-400 hover:bg-[#10211C] hover:text-slate-200'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
              <div
                role="tooltip"
                className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-lg border text-[11px] leading-relaxed shadow-lg ${
                  isLight
                    ? 'bg-[#F8FAF9] border-[#C4D2CB] text-[#1A2822]'
                    : 'bg-[#091210] border-emerald-900/80 text-slate-200'
                }`}
              >
                {t('compactModules.auditLog.securityInfoTooltip')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`} />
              <input
                type="text"
                placeholder={t('compactModules.auditLog.searchSecurityPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`h-8 w-44 sm:w-52 pl-8 pr-2.5 rounded-lg text-xs border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                  isLight
                    ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822] placeholder:text-[#5C7269]'
                    : 'bg-[#0C1714] border-emerald-950/90 text-slate-100 placeholder:text-slate-500'
                }`}
              />
            </div>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className={`h-8 px-2.5 rounded-lg text-xs border cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                isLight ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822]' : 'bg-[#0C1714] border-emerald-950/90 text-slate-100'
              }`}
            >
              <option value="ALL">{t('compactModules.auditLog.allActions')}</option>
              <option value="GOODS_RECEIPT_APPROVAL">Goods Receipt Approval</option>
              <option value="PURCHASE_ORDER_APPROVAL">Purchase Order Approval</option>
              <option value="PRICE_OVERRIDE">Price Override</option>
              <option value="SHRINKAGE_WRITE_OFF">Shrinkage Write-Off</option>
              <option value="SUBSTITUTION_DISPATCH">Substitution Dispatch</option>
              <option value="STORE_EMERGENCY_OVERRIDE">Store Emergency Override</option>
              <option value="ZONE_CONFIG_UPDATE">Zone Config Update</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`h-8 px-2.5 rounded-lg text-xs border cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                isLight ? 'bg-[#F2F6F4] border-[#C4D2CB] text-[#1A2822]' : 'bg-[#0C1714] border-emerald-950/90 text-slate-100'
              }`}
            >
              <option value="ALL">{t('compactModules.auditLog.allOutcomes')}</option>
              <option value="AUTHORIZED_EXECUTED">{t('compactModules.auditLog.outcomeAuthorized')}</option>
              <option value="PERMISSION_DENIED">{t('compactModules.auditLog.outcomeDenied')}</option>
            </select>

            <button
              type="button"
              onClick={loadAuditLogs}
              disabled={isLoading}
              title={t('compactModules.auditLog.refreshTooltip')}
              aria-label={t('compactModules.auditLog.refreshTooltip')}
              className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-[#F8FAF9] border-[#CFDAD4] text-[#2F443C] hover:bg-[#E6ECE9]'
                  : 'bg-[#0C1714] border-emerald-950/90 text-slate-200 hover:bg-[#10211C]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Compact Responsive Table */}
        <div className="w-full overflow-x-auto rounded-b-xl">
          <table className="gm-compact-table w-full text-left text-xs min-w-[780px]">
            <thead
              className={`border-b text-[10.5px] uppercase font-semibold tracking-wider ${
                isLight ? 'bg-[#EFF4F1] border-[#D1DCD6] text-[#4F635B]' : 'bg-[#091210] border-emerald-950/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="py-2 px-3 whitespace-nowrap">Audit ID</th>
                <th className="py-2 px-3 whitespace-nowrap">Timestamp &amp; Shift</th>
                <th className="py-2 px-3 whitespace-nowrap">Operator / Role</th>
                <th className="py-2 px-3 whitespace-nowrap">Action</th>
                <th className="py-2 px-3 whitespace-nowrap">Resource ID</th>
                <th className="py-2 px-3 whitespace-nowrap">Outcome</th>
                <th className="py-2 px-3">Context</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#D4DFD9]' : 'divide-emerald-950/70'}`}>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-8 text-center ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                    No security audit logs match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className={`transition-colors ${
                      isLight ? 'hover:bg-[#EFF4F1]/80' : 'hover:bg-[#10211C]/70'
                    }`}
                  >
                    <td className={`py-2 px-3 font-mono font-bold whitespace-nowrap ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                      {log.id}
                    </td>

                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className={`font-medium font-mono tabular-nums leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-200'}`}>
                        {new Date(log.timestamp).toLocaleDateString('id-ID')}
                      </div>
                      <div className={`text-[10px] font-mono tabular-nums flex items-center gap-1 ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(log.timestamp).toLocaleTimeString('id-ID')} · {log.shiftId}
                      </div>
                    </td>

                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className={`font-semibold leading-tight ${isLight ? 'text-[#1A2822]' : 'text-slate-100'}`}>
                        {log.userName}
                      </div>
                      <div className={`text-[10px] font-mono ${isLight ? 'text-[#5C7269]' : 'text-slate-400'}`}>
                        {log.userRole.replace(/_/g, ' ')} ({log.userId})
                      </div>
                    </td>

                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getActionBadge(log.actionType)}`}>
                        {log.actionType.replace(/_/g, ' ')}
                      </span>
                    </td>

                    <td className={`py-2 px-3 font-mono whitespace-nowrap ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                      {log.resourceId}
                    </td>

                    <td className="py-2 px-3 whitespace-nowrap">
                      {log.status === 'AUTHORIZED_EXECUTED' ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" /> {t('compactModules.auditLog.outcomeAuthorized')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                          <AlertTriangle className="w-3 h-3" /> {t('compactModules.auditLog.outcomeDenied')}
                        </span>
                      )}
                    </td>

                    <td className={`py-2 px-3 text-[11px] max-w-xs truncate ${isLight ? 'text-[#4F635B]' : 'text-slate-300'}`}>
                      {log.metadata ? (
                        <span title={JSON.stringify(log.metadata, null, 2)}>
                          {Object.entries(log.metadata)
                            .map(([k, v]) => `${k}: ${v}`)
                            .slice(0, 2)
                            .join(' | ')}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
