import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Info,
  CheckCheck,
  Trash2,
  ChevronRight,
  Thermometer,
  Boxes,
  FileCheck2,
  Landmark,
  ShoppingBasket,
  Truck,
  Calculator,
  CalendarClock,
} from 'lucide-react';
import type {
  EnterpriseNotification,
  EnterpriseNotificationCategory,
  EnterpriseNotificationSeverity,
} from '../../types/index.ts';
import { useTranslation } from '../../i18n/I18nContext';

interface NotificationCenterPopoverProps {
  theme: 'light' | 'dark';
  notifications: EnterpriseNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onClearRead: () => Promise<void> | void;
  onNavigate: (targetTab: string, targetSubTab?: string) => void;
}

type NotificationFilter = 'ALL' | 'UNREAD' | 'CRITICAL';

function formatRelativeTime(isoDate: string, justNowLabel: string, locale: 'id' | 'en'): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return justNowLabel;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return justNowLabel;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return locale === 'id' ? `${diffMin}m lalu` : `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return locale === 'id' ? `${diffHours}j lalu` : `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return locale === 'id' ? `${diffDays}h lalu` : `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-GB', { day: '2-digit', month: 'short' });
}

function getCategoryMeta(category: EnterpriseNotificationCategory): {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'PERISHABLES':
      return { label: 'PERISHABLES', Icon: CalendarClock };
    case 'INVENTORY':
      return { label: 'INVENTORY', Icon: Boxes };
    case 'QUALITY_CONTROL':
      return { label: 'QUALITY CONTROL', Icon: Thermometer };
    case 'PROCUREMENT_FINANCE':
      return { label: 'PROCUREMENT / FINANCE', Icon: FileCheck2 };
    case 'B2B_FINANCE':
      return { label: 'B2B FINANCE', Icon: Landmark };
    case 'FULFILLMENT':
      return { label: 'FULFILLMENT', Icon: ShoppingBasket };
    case 'LOGISTICS':
      return { label: 'LOGISTICS', Icon: Truck };
    case 'POS_OPERATIONS':
      return { label: 'POS OPERATIONS', Icon: Calculator };
    default:
      return { label: 'SYSTEM', Icon: Info };
  }
}

function getSeverityStyle(severity: EnterpriseNotificationSeverity) {
  switch (severity) {
    case 'CRITICAL':
      return {
        label: 'CRITICAL',
        badge: 'bg-rose-500/15 text-rose-700 border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/25',
        iconBox: 'bg-rose-500/15 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
        SeverityIcon: ShieldAlert,
      };
    case 'WARNING':
      return {
        label: 'WARNING',
        badge: 'bg-amber-500/15 text-amber-800 border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/25',
        iconBox: 'bg-amber-500/15 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
        SeverityIcon: AlertTriangle,
      };
    case 'ACTION_REQUIRED':
      return {
        label: 'ACTION REQUIRED',
        badge: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/25',
        iconBox: 'bg-indigo-500/15 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
        SeverityIcon: Clock,
      };
    case 'INFO':
    default:
      return {
        label: 'INFO',
        badge: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/25',
        iconBox: 'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
        SeverityIcon: Info,
      };
  }
}

export const NotificationCenterPopover: React.FC<NotificationCenterPopoverProps> = ({
  theme,
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onClearRead,
  onNavigate,
}) => {
  const { dict, language } = useTranslation();
  const nt = dict.notifications;
  const isLight = theme === 'light';
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('ALL');
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({ top: 56, left: 16, maxHeight: 480 });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    if (!buttonRef.current || typeof window === 'undefined') return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 16;
    const panelWidth = Math.min(384, viewportW - margin * 2);

    // Anchor to bell's left edge so the popover opens rightwards into the workspace;
    // clamp within viewport bounds if near the right edge.
    let left = rect.left;
    if (left + panelWidth > viewportW - margin) {
      left = Math.max(margin, Math.min(rect.right - panelWidth, viewportW - panelWidth - margin));
    }
    if (left < margin) {
      left = margin;
    }

    const top = Math.min(rect.bottom + 8, Math.max(margin, viewportH - 160));
    const maxHeight = Math.min(480, Math.max(220, viewportH - top - margin));

    setPopoverCoords({ top, left, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [isOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const criticalCount = notifications.filter((n) => n.severity === 'CRITICAL' && !n.isRead).length;
  const readCount = notifications.filter((n) => n.isRead).length;

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'UNREAD') return !n.isRead;
    if (filter === 'CRITICAL') return n.severity === 'CRITICAL';
    return true;
  });

  const handleNotificationClick = async (n: EnterpriseNotification) => {
    if (!n.isRead) {
      try {
        await onMarkRead(n.id);
      } catch {
        // Proceed with navigation even if mark-read request fails
      }
    }
    setIsOpen(false);
    onNavigate(n.targetTab, n.targetSubTab);
  };

  return (
    <div ref={containerRef} className="relative overflow-visible">
      {/* Header Notification Bell Button (34x34px inside 54px header => generous top clearance, 0 clipping) */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!isOpen) updatePopoverPosition();
          setIsOpen((prev) => !prev);
        }}
        className={`relative overflow-visible w-[34px] h-[34px] rounded-lg border text-xs font-medium transition-all flex items-center justify-center cursor-pointer ${
          isLight
            ? 'bg-[#F8FAF9] hover:bg-[#EBF4EF] border-[#CFDAD4] text-[#1A2822]'
            : 'bg-[#0B1714] hover:bg-[#132822]/80 border-[#1A312A]/80 text-slate-200'
        } ${isOpen ? (isLight ? 'ring-2 ring-[#0D624C]/30 border-[#0D624C]' : 'ring-2 ring-emerald-500/40 border-emerald-500') : ''}`}
        title={nt.title}
        aria-label={nt.openAria}
        aria-expanded={isOpen}
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? (isLight ? 'text-[#0B5642]' : 'text-emerald-400') : ''}`} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 z-10 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none flex items-center justify-center shadow-sm ring-2 ring-[#EEF3F0] dark:ring-[#0C1714] pointer-events-none tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Interactive Alert Center Dropdown Popover (Portaled & Viewport-Clamped) */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          style={{
            top: `${popoverCoords.top}px`,
            left: `${popoverCoords.left}px`,
            maxHeight: `${popoverCoords.maxHeight}px`,
          }}
          className={`fixed z-[60] w-96 max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl border shadow-2xl overflow-hidden transition-colors ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'dark bg-[#0B1714] border-[#1A312A]/80 text-slate-100'
          }`}
        >
          {/* Popover Header */}
          <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-[#1A312A]/80 bg-[#0F1F1B]/80'}`}>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold tracking-tight">
                  {nt.title}
                </h3>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
                    {unreadCount} {nt.newBadge}
                  </span>
                )}
              </div>
              <p className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {nt.subtitle}
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkAllRead()}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  isLight
                    ? 'text-[#0F4C3A] hover:bg-emerald-500/10'
                    : 'text-emerald-400 hover:bg-emerald-500/10'
                }`}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{nt.markAllRead}</span>
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className={`px-4 py-2 border-b flex items-center justify-between gap-2 ${isLight ? 'border-slate-100 bg-white' : 'border-[#1A312A]/80 bg-[#0B1714]'}`}>
            <div className="flex items-center gap-1.5">
              {([
                { id: 'ALL', label: `${nt.filterAll} (${notifications.length})` },
                { id: 'UNREAD', label: `${nt.filterUnread} (${unreadCount})` },
                { id: 'CRITICAL', label: `${nt.filterCritical} (${criticalCount})` },
              ] as { id: NotificationFilter; label: string }[]).map((pill) => {
                const active = filter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? isLight
                          ? 'bg-[#0F4C3A] text-white'
                          : 'bg-emerald-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        : 'bg-[#06100D] text-slate-300 hover:bg-[#132822]/80 border border-[#1A312A]/80'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {readCount > 0 && (
              <button
                type="button"
                onClick={() => onClearRead()}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                  isLight ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800' : 'text-slate-400 hover:bg-[#132822]/80 hover:text-slate-200'
                }`}
                title={nt.clearReadTitle}
              >
                <Trash2 className="w-3 h-3" />
                <span>{nt.clearRead}</span>
              </button>
            )}
          </div>

          {/* Notification Feed List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1A312A]/80">
            {filteredNotifications.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <div className={`w-10 h-10 mx-auto mb-2.5 rounded-xl flex items-center justify-center ${isLight ? 'bg-slate-100 text-slate-400' : 'bg-[#06100D] text-slate-500'}`}>
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold">
                  {filter === 'UNREAD'
                    ? nt.emptyUnread
                    : filter === 'CRITICAL'
                    ? nt.emptyCritical
                    : nt.emptyAll}
                </p>
                <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {nt.emptyHint}
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const cat = getCategoryMeta(item.category);
                const sev = getSeverityStyle(item.severity);
                const CatIcon = cat.Icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer group ${
                      !item.isRead
                        ? isLight
                          ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                          : 'bg-emerald-950/30 hover:bg-[#0B1714]/90'
                        : isLight
                        ? 'bg-white hover:bg-slate-50'
                        : 'bg-[#0B1714] hover:bg-[#0B1714]/80'
                    }`}
                  >
                    {/* Category / Severity Icon */}
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${sev.iconBox}`}>
                      <CatIcon className="w-4 h-4" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide border ${sev.badge}`}>
                            {sev.label}
                          </span>
                          <span className={`text-[10px] font-semibold truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {cat.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[10px] tabular-nums ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                            {formatRelativeTime(item.updatedAt || item.createdAt, nt.justNow, language)}
                          </span>
                          {!item.isRead && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                          )}
                        </div>
                      </div>

                      <p className={`text-xs font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                        {item.title}
                      </p>
                      <p className={`text-[11px] mt-0.5 leading-relaxed line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {item.message}
                      </p>

                      {item.metadataLabel && (
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-medium truncate max-w-[235px] ${
                            isLight ? 'bg-slate-100 text-slate-700' : 'bg-[#06100D] text-slate-300 border border-[#1A312A]/80'
                          }`}>
                            {item.metadataLabel}
                          </span>
                          <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity ${
                            isLight ? 'text-[#0F4C3A]' : 'text-emerald-400'
                          }`}>
                            <span>{nt.openAction}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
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
