import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RotateCcw,
  Database,
} from 'lucide-react';
import { useSyncStatus, type SyncEntityType } from '../../lib/syncManager';
import { useTranslation } from '../../i18n/I18nContext';

interface SyncStatusIndicatorProps {
  theme: 'light' | 'dark';
}

const ENTITY_LABELS_EN: Record<SyncEntityType, string> = {
  POS_SALE: 'POS Sale',
  GOODS_RECEIPT: 'Goods Receipt',
  WASTE_LOG: 'Waste Log',
  STOCK_OPNAME: 'Stock Opname',
  STOCK_TRANSFER: 'Stock Transfer',
  MARKDOWN_REQUEST: 'Markdown Request',
  SETTINGS_UPDATE: 'Settings Update',
};

const ENTITY_LABELS_ID: Record<SyncEntityType, string> = {
  POS_SALE: 'Penjualan POS',
  GOODS_RECEIPT: 'Penerimaan Barang',
  WASTE_LOG: 'Laporan Susut/Waste',
  STOCK_OPNAME: 'Stok Opname',
  STOCK_TRANSFER: 'Transfer Stok',
  MARKDOWN_REQUEST: 'Pengajuan Diskon',
  SETTINGS_UPDATE: 'Pembaruan Pengaturan',
};

export const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({ theme }) => {
  const { dict, language } = useTranslation();
  const s = dict.syncStatus;
  const isLight = theme === 'light';

  const {
    isOnline,
    isSyncing,
    dbMode,
    pendingCount,
    conflictCount,
    failedCount,
    items,
    lastSyncedAt,
    flushOutbox,
    retryOutboxItem,
    discardOutboxItem,
  } = useSyncStatus();

  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({ top: 56, right: 16 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const issueCount = conflictCount + failedCount;
  const totalQueued = pendingCount + issueCount;

  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (!isOpen && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    setIsOpen((prev) => !prev);
  };

  const tooltipText = !isOnline
    ? totalQueued > 0
      ? `${s.offlineLabel} • ${totalQueued}`
      : s.offlineTooltip
    : isSyncing
    ? `${s.syncingLabel} ${pendingCount}...`
    : issueCount > 0
    ? `${s.attentionTooltip} (${issueCount})`
    : pendingCount > 0
    ? `${s.pendingTooltip} (${pendingCount})`
    : s.onlineSyncedTooltip;

  const pillTone = !isOnline
    ? isLight
      ? 'bg-amber-50 hover:bg-amber-100/80 border-amber-300 text-amber-800'
      : 'bg-amber-950/60 hover:bg-amber-950/90 border-amber-700/60 text-amber-300'
    : issueCount > 0
    ? isLight
      ? 'bg-rose-50 hover:bg-rose-100/80 border-rose-300 text-rose-800'
      : 'bg-rose-950/60 hover:bg-rose-950/90 border-rose-700/60 text-rose-300'
    : isSyncing || pendingCount > 0
    ? isLight
      ? 'bg-amber-50 hover:bg-amber-100/80 border-amber-300 text-amber-800'
      : 'bg-amber-950/60 hover:bg-amber-950/90 border-amber-700/60 text-amber-300'
    : isLight
    ? 'bg-[#F8FAF9] hover:bg-[#EBF4EF] border-[#CFDAD4] text-[#1A2822]'
    : 'bg-[#0B1714] hover:bg-[#132822]/80 border-[#1A312A]/80 text-emerald-300';

  const entityLabels = language === 'id' ? ENTITY_LABELS_ID : ENTITY_LABELS_EN;
  const showCompactCounter = !isOnline || totalQueued > 0 || isSyncing;

  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        data-testid="header-sync-status-btn"
        onClick={handleToggle}
        title={tooltipText}
        aria-label={tooltipText}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`inline-flex items-center justify-center gap-1.5 h-[34px] ${
          showCompactCounter ? 'px-2.5' : 'w-[34px]'
        } rounded-lg border text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${pillTone}`}
      >
        {!isOnline ? (
          <>
            <CloudOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              {s.offlineLabel}
              {totalQueued > 0 ? ` • ${totalQueued}` : ''}
            </span>
          </>
        ) : isSyncing ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>
              {s.syncingLabel} {pendingCount}...
            </span>
          </>
        ) : issueCount > 0 ? (
          <>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{issueCount}</span>
          </>
        ) : pendingCount > 0 ? (
          <>
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span>
              {s.queuedLabel} • {pendingCount}
            </span>
          </>
        ) : (
          <span className="relative flex items-center justify-center">
            <Cloud className="w-4 h-4 text-[#0B5642] dark:text-emerald-400" />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[#F8FAF9] dark:ring-[#12141C]"
            />
          </span>
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            data-testid="header-sync-status-popover"
            style={{
              top: `${coords.top}px`,
              right: `${coords.right}px`,
            }}
            className={`fixed z-[85] w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border shadow-xl overflow-hidden ${
              isLight
                ? 'bg-[#F8FAF9] border-[#D1DCD6] text-[#1A2822]'
                : 'dark bg-[#0B1714] border-emerald-400/20 text-emerald-50'
            }`}
          >
            {/* Header */}
            <div
              className={`px-3.5 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'bg-[#ECF1EE] border-[#D1DCD6]' : 'bg-[#06100D]/80 border-emerald-400/15'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Database className="w-3.5 h-3.5 text-[#0B5642] dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{s.popoverTitle}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#4F635B] dark:text-emerald-100/65">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      !isOnline ? 'bg-amber-500' : issueCount > 0 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span>
                    {!isOnline
                      ? s.offlineTooltip
                      : dbMode === 'cloud_sql'
                      ? s.onlineCloudSqlLabel
                      : s.onlineSyncedTooltip}
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="sync-now-btn"
                disabled={!isOnline || isSyncing || pendingCount === 0}
                onClick={() => void flushOutbox()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0B5642] hover:bg-[#0F6D54] disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{s.syncNowBtn}</span>
              </button>
            </div>

            {/* Body: Queue Items or Clean Synced State */}
            <div className="max-h-72 overflow-y-auto p-3 space-y-2">
              {items.length === 0 ? (
                <div className="py-5 px-2 text-center space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <div className="text-xs font-semibold">{s.allSyncedTitle}</div>
                  <div className="text-[11px] text-[#4F635B] dark:text-emerald-100/60">
                    {lastSyncedAt
                      ? `${s.lastSyncPrefix} ${new Date(lastSyncedAt).toLocaleTimeString(
                          language === 'id' ? 'id-ID' : 'en-GB',
                          { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                        )}`
                      : s.allSyncedDesc}
                  </div>
                </div>
              ) : (
                items.map((item) => {
                  const isError = item.status === 'CONFLICT' || item.status === 'FAILED';
                  return (
                    <div
                      key={item.client_mutation_id}
                      data-testid={`sync-queue-item-${item.client_mutation_id}`}
                      className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                        isError
                          ? isLight
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-rose-950/35 border-rose-800/50'
                          : isLight
                          ? 'bg-[#ECF1EE]/70 border-[#D1DCD6]'
                          : 'bg-[#132822] border-emerald-400/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">
                          {item.summary || entityLabels[item.entity_type] || item.entity_type}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                            item.status === 'CONFLICT' || item.status === 'FAILED'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#4F635B] dark:text-emerald-100/60 tabular-nums">
                        <span>{item.branch_id}</span>
                        <span>
                          {new Date(item.created_at).toLocaleTimeString(language === 'id' ? 'id-ID' : 'en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>

                      {item.last_error && (
                        <div className="text-[10px] text-rose-700 dark:text-rose-300 break-words">
                          {item.last_error}
                        </div>
                      )}

                      {isError && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => void retryOutboxItem(item.client_mutation_id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-[#0B5642] text-white hover:bg-[#0F6D54] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{s.retryBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void discardOutboxItem(item.client_mutation_id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/60 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{s.discardBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
