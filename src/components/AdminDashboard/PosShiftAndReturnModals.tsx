import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Printer,
  RotateCcw,
  ShieldCheck,
  X,
  Lock,
} from 'lucide-react';
import type {
  POSTransactionReceipt,
  PosRegisterShiftSession,
  PosShiftDenominationCount,
  RmaDisposition,
  RmaRefundMethod,
  SafeDropRecord,
  StaffShiftSession,
} from '../../types/index.ts';
import { apiClient } from '../../services/apiClient';
import { formatIDR } from '../../utils/formatters';
import { usePrint } from '../../context/PrintContext';
import { useTranslation } from '../../i18n/I18nContext';
import { InfoTooltip } from '../InfoTooltip';
import { normalizeEnterpriseRole, isOwnerRoleCode } from '../../utils/rbac';

const IDR_DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 100];
const DEFAULT_MAX_OPENING_FLOAT_IDR = 10000000;

function formatDotDigits(val: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(val) ? val : 0));
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseFormattedIdrInput(raw: string): { valid: boolean; numeric: number } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, numeric: NaN };
  if (/^-/.test(trimmed)) return { valid: false, numeric: -1 };
  const stripped = trimmed.replace(/^rp\.?\s*/i, '').replace(/\./g, '').replace(/,/g, '').trim();
  if (!/^\d+$/.test(stripped)) return { valid: false, numeric: NaN };
  const num = Number(stripped);
  return { valid: Number.isFinite(num) && num >= 0, numeric: num };
}

interface PosShiftModalProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  cashierName: string;
  activeShift: PosRegisterShiftSession | null;
  shiftHistory?: PosRegisterShiftSession[];
  activeStaffSession?: StaffShiftSession | null;
  posBlindClose?: boolean;
  onShiftUpdated: (shift?: PosRegisterShiftSession | null) => void;
  onShowToast: (title: string, message: string) => void;
}

const POS_SHIFT_OPTIONS = [
  'Morning Shift (06:00 - 14:00)',
  'Afternoon Shift (14:00 - 22:00)',
  'Night Shift (22:00 - 06:00)',
] as const;

function getDefaultPosShiftForWib(now: Date = new Date()): (typeof POS_SHIFT_OPTIONS)[number] {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const wibHour = Number(hourStr) % 24;
  if (wibHour >= 6 && wibHour < 14) return 'Morning Shift (06:00 - 14:00)';
  if (wibHour >= 14 && wibHour < 22) return 'Afternoon Shift (14:00 - 22:00)';
  return 'Night Shift (22:00 - 06:00)';
}

export const PosShiftModal: React.FC<PosShiftModalProps> = ({
  theme,
  isOpen,
  onClose,
  storeId,
  storeName,
  cashierName,
  activeShift,
  activeStaffSession,
  posBlindClose = true,
  onShiftUpdated,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { triggerPrint } = usePrint();
  const { dict, formatRp } = useTranslation();
  const t = dict.posShift;

  const normalizedRole = normalizeEnterpriseRole(activeStaffSession?.userRole);
  const isCashierRole =
    activeStaffSession?.roleCode === 'POS_CASHIER' || normalizedRole === 'cashier';
  const canEditDevice =
    !isCashierRole &&
    (isOwnerRoleCode(activeStaffSession?.roleCode) ||
      normalizedRole === 'super_admin' ||
      normalizedRole === 'store_manager' ||
      activeStaffSession?.roleCode === 'STORE_MANAGER');

  const [openingFloatIDR, setOpeningFloatIDR] = useState<number>(500000);
  const [openingFloatDisplay, setOpeningFloatDisplay] = useState<string>('Rp 500.000');
  const [openingFloatError, setOpeningFloatError] = useState<string>('');
  const [maxOpeningFloatIDR, setMaxOpeningFloatIDR] = useState<number>(DEFAULT_MAX_OPENING_FLOAT_IDR);
  const [shiftName, setShiftName] = useState<string>(() => getDefaultPosShiftForWib());
  const [registerId, setRegisterId] = useState<string>('REG-01');
  const [liveWibNow, setLiveWibNow] = useState<Date>(() => new Date());
  const [denomCounts, setDenomCounts] = useState<Record<number, number>>({
    100000: 5,
    50000: 0,
    20000: 0,
    10000: 0,
    5000: 0,
    2000: 0,
    1000: 0,
    500: 0,
    100: 0,
  });
  const [countedQrisBatchIDR, setCountedQrisBatchIDR] = useState<number>(0);
  const [countedEdcBatchIDR, setCountedEdcBatchIDR] = useState<number>(0);
  const [useDirectCashInput, setUseDirectCashInput] = useState<boolean>(false);
  const [directClosingCashIDR, setDirectClosingCashIDR] = useState<number>(0);
  const [closingNotes, setClosingNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [finalizedZReport, setFinalizedZReport] = useState<PosRegisterShiftSession | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    apiClient
      .getPosRegisterDevices(storeId)
      .then((res) => {
        if (!active) return;
        const dev = res.currentDevice || res.activeDevice || res.devices?.[0];
        const regCode = dev?.registerId || dev?.terminalId;
        if (regCode) {
          setRegisterId(regCode);
        }
        if (typeof dev?.maxOpeningFloatIDR === 'number' && dev.maxOpeningFloatIDR > 0) {
          setMaxOpeningFloatIDR(dev.maxOpeningFloatIDR);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, storeId]);

  useEffect(() => {
    if (!isOpen || activeShift) return;
    setLiveWibNow(new Date());
    setShiftName(getDefaultPosShiftForWib(new Date()));
    setOpeningFloatError('');
    const timer = window.setInterval(() => {
      setLiveWibNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, activeShift]);

  const countedCashTotal = useMemo(() => {
    if (useDirectCashInput) {
      return Math.max(0, Math.round(Number(directClosingCashIDR) || 0));
    }
    return IDR_DENOMINATIONS.reduce(
      (sum, denom) => sum + denom * (Math.max(0, denomCounts[denom] || 0)),
      0
    );
  }, [denomCounts, useDirectCashInput, directClosingCashIDR]);

  if (!isOpen) return null;

  const liveWibDateStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(liveWibNow);

  const liveWibTimeStr =
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .format(liveWibNow)
      .replace(/\./g, ':') + ' WIB';

  const handleFloatInputChange = (rawVal: string) => {
    if (!rawVal.trim()) {
      setOpeningFloatDisplay('');
      setOpeningFloatIDR(0);
      setOpeningFloatError(t.openingFloatErrorInvalid);
      return;
    }
    const parsed = parseFormattedIdrInput(rawVal);
    if (!parsed.valid) {
      setOpeningFloatDisplay(rawVal);
      setOpeningFloatError(t.openingFloatErrorInvalid);
      return;
    }
    setOpeningFloatIDR(parsed.numeric);
    setOpeningFloatDisplay(`Rp ${formatDotDigits(parsed.numeric)}`);
    if (parsed.numeric > maxOpeningFloatIDR) {
      setOpeningFloatError(t.openingFloatErrorMax);
    } else {
      setOpeningFloatError('');
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFormattedIdrInput(openingFloatDisplay);
    if (!parsed.valid) {
      setOpeningFloatError(t.openingFloatErrorInvalid);
      return;
    }
    if (parsed.numeric > maxOpeningFloatIDR) {
      setOpeningFloatError(t.openingFloatErrorMax);
      return;
    }
    setOpeningFloatError('');
    setIsSubmitting(true);
    try {
      const cleanFloat = Math.max(0, Math.round(parsed.numeric));
      const res = await apiClient.openPosShift({
        storeId,
        branchId: storeId,
        storeName,
        registerId,
        shiftName,
        openingPettyCashIDR: cleanFloat,
        openingFloatIDR: cleanFloat,
        cashierName,
        clientTimestampIso: new Date().toISOString(),
      });
      onShowToast(t.openTitle, res.message);
      setFinalizedZReport(null);
      onShiftUpdated(res.shift);
      onClose();
    } catch (err: any) {
      const msg = err?.message || t.openingFloatErrorInvalid;
      setOpeningFloatError(msg);
      onShowToast(t.openTitle, msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseShiftBlind = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    setIsSubmitting(true);
    try {
      const denominations: PosShiftDenominationCount[] = useDirectCashInput
        ? []
        : IDR_DENOMINATIONS.map((denom) => {
            const count = Math.max(0, denomCounts[denom] || 0);
            return {
              denomination: denom,
              count,
              subtotalIDR: denom * count,
            };
          });
      const res = await apiClient.closePosShift({
        shiftId: activeShift.id,
        storeId,
        denominations,
        ...(useDirectCashInput ? { actualClosingCashIDR: countedCashTotal } : {}),
        countedQrisBatchIDR,
        countedEdcBatchIDR,
        notes: closingNotes,
      });
      setFinalizedZReport(res.shift);
      onShowToast(t.finalizedTitle, res.message);
      onShiftUpdated(null);
    } catch (err: any) {
      onShowToast(t.closeTitle, err?.message || 'Failed to close shift');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBlindCashierFinalized =
    Boolean(finalizedZReport) &&
    ((posBlindClose && isCashierRole) ||
      typeof finalizedZReport?.expectedTotalCashInDrawerIDR !== 'number');

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-3xl rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-5 my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto gm-modal-pop ${
          isLight
            ? 'bg-white border-gray-200 text-slate-900'
            : 'bg-[#12141C] border-slate-800/80 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-gray-200 dark:border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-[#0F4C3A] dark:text-emerald-400">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {t.badge}
              </span>
              <div className="flex items-center gap-1.5">
                <h3 className="text-base sm:text-lg font-bold">
                  {finalizedZReport
                    ? `${t.finalizedTitle} · ${finalizedZReport.zReportNumber}`
                    : activeShift
                    ? `${t.closeTitle} (${activeShift.id})`
                    : t.openTitle}
                </h3>
                {activeShift && <InfoTooltip text={t.blindCloseTooltip} />}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-900/90 text-gray-500 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STATE 1: FINALIZED Z-REPORT (BLIND FOR CASHIER, FULL VARIANCE FOR MANAGER/FINANCE) */}
        {finalizedZReport && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{finalizedZReport.zReportNumber} · {t.finalizedTitle}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {finalizedZReport.cashierName} · {finalizedZReport.registerId} ·{' '}
                  {finalizedZReport.transactionCount} {t.transactionsCount}
                </p>
              </div>
              {!isBlindCashierFinalized && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      type: 'pos_zreport',
                      format: 'thermal80',
                      shift: finalizedZReport,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-white font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {t.printZReportBtn}
                </button>
              )}
            </div>

            {isBlindCashierFinalized ? (
              <div className="space-y-3">
                <div className={`p-4 rounded-xl border font-mono tabular-nums ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'}`}>
                  <span className="text-[10px] font-sans font-semibold text-gray-500 dark:text-slate-400 block">
                    {t.blindCountedCard}
                  </span>
                  <span className="text-lg font-bold text-[#0F4C3A] dark:text-emerald-400 block mt-1">
                    {formatRp(finalizedZReport.countedCashIDR || 0)}
                  </span>
                  <span className="text-[10px] text-gray-500 dark:text-slate-400">
                    QRIS: {formatRp(finalizedZReport.countedQrisBatchIDR || 0)} · EDC: {formatRp(finalizedZReport.countedEdcBatchIDR || 0)}
                  </span>
                </div>
                <div className={`p-3 rounded-xl border text-xs ${isLight ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-emerald-950/30 border-emerald-800/50 text-emerald-200'}`}>
                  {t.cashierClosedBlindNotice}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
                <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'}`}>
                  <span className="text-[10px] font-sans font-semibold text-gray-500 dark:text-slate-400 block">
                    {t.expectedDrawerCard}
                  </span>
                  <span className="text-base font-bold block mt-1">
                    {formatRp(finalizedZReport.expectedTotalCashInDrawerIDR || 0)}
                  </span>
                </div>

                <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'}`}>
                  <span className="text-[10px] font-sans font-semibold text-gray-500 dark:text-slate-400 block">
                    {t.blindCountedCard}
                  </span>
                  <span className="text-base font-bold text-blue-600 dark:text-blue-400 block mt-1">
                    {formatRp(finalizedZReport.countedCashIDR || 0)}
                  </span>
                  <span className="text-[10px] text-gray-500 dark:text-slate-400">
                    QRIS: {formatRp(finalizedZReport.countedQrisBatchIDR || 0)} · EDC: {formatRp(finalizedZReport.countedEdcBatchIDR || 0)}
                  </span>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    (finalizedZReport.cashVarianceIDR || 0) === 0
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-rose-500/10 border-rose-500/30'
                  }`}
                >
                  <span className="text-[10px] font-sans font-semibold text-gray-500 dark:text-slate-300 block">
                    {t.varianceCard}
                  </span>
                  <span
                    className={`text-base font-extrabold block mt-1 ${
                      (finalizedZReport.cashVarianceIDR || 0) === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {(finalizedZReport.cashVarianceIDR || 0) > 0 ? '+' : ''}
                    {formatRp(finalizedZReport.cashVarianceIDR || 0)}
                  </span>
                  <span className="text-[10px] text-gray-600 dark:text-slate-300">
                    {(finalizedZReport.cashVarianceIDR || 0) !== 0
                      ? (finalizedZReport.cashVarianceIDR || 0) < 0
                        ? t.varianceShort
                        : t.varianceOver
                      : t.varianceZero}
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setFinalizedZReport(null);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-[#0F4C3A] text-white font-bold cursor-pointer"
              >
                {t.doneBtn}
              </button>
            </div>
          </div>
        )}

        {/* STATE 2: OPEN NEW SHIFT (ANTI-FRAUD DEVICE LOCK, RUPIAH FORMAT, NO Z-REPORT ARCHIVE) */}
        {!finalizedZReport && !activeShift && (
          <form onSubmit={handleOpenShift} className="space-y-4 text-xs">
            <div
              className={`p-3.5 rounded-xl border ${
                isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/30 border-amber-800/50 text-amber-200'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{t.openAlertInstruction}</span>
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                isLight ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                <span className="font-semibold">{liveWibDateStr}</span>
              </div>
              <div className="flex items-center gap-1.5 font-mono font-bold text-[#0F4C3A] dark:text-emerald-400">
                <Clock className="w-3.5 h-3.5" />
                <span>{liveWibTimeStr}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{t.storeHubLabel}</label>
                <input
                  type="text"
                  readOnly
                  value={storeName}
                  className={`w-full px-3 py-2 rounded-xl border cursor-not-allowed ${
                    isLight ? 'bg-gray-100 border-gray-200 text-slate-600' : 'bg-[#090A0F] border-slate-800/80 text-slate-400'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{t.workstationShiftLabel}</label>
                <select
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border cursor-pointer ${
                    isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                >
                  <option value={POS_SHIFT_OPTIONS[0]}>{t.shiftMorning}</option>
                  <option value={POS_SHIFT_OPTIONS[1]}>{t.shiftAfternoon}</option>
                  <option value={POS_SHIFT_OPTIONS[2]}>{t.shiftNight}</option>
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 font-semibold mb-1">
                  <span>{t.terminalIdLabel}</span>
                  {!canEditDevice && <Lock className="w-3 h-3 text-slate-400" />}
                </label>
                <input
                  type="text"
                  readOnly={!canEditDevice}
                  value={registerId}
                  onChange={(e) => {
                    if (canEditDevice) setRegisterId(e.target.value.toUpperCase());
                  }}
                  className={`w-full px-3 py-2 rounded-xl border font-mono font-semibold ${
                    !canEditDevice
                      ? isLight
                        ? 'bg-gray-100 border-gray-200 text-slate-600 cursor-not-allowed'
                        : 'bg-[#090A0F] border-slate-800/80 text-slate-400 cursor-not-allowed'
                      : isLight
                      ? 'bg-white border-gray-300'
                      : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">
                  {canEditDevice ? t.terminalAdminEditableHint : t.terminalLockedHint}
                </span>
              </div>
              <div>
                <label className="block font-semibold mb-1">{t.openingFloatLabel}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={openingFloatDisplay}
                  onChange={(e) => handleFloatInputChange(e.target.value)}
                  placeholder="Rp 500.000"
                  className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                    openingFloatError
                      ? 'border-rose-500 focus:ring-rose-500 bg-rose-50/40 dark:bg-rose-950/20'
                      : isLight
                      ? 'bg-white border-gray-300'
                      : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
                {openingFloatError ? (
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold block mt-1">
                    {openingFloatError}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">
                    {t.openingFloatLimitHint}
                  </span>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] font-semibold cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting || Boolean(openingFloatError) || !openingFloatDisplay.trim()}
                className="px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {isSubmitting ? t.openingBtn : t.openSubmitBtn}
              </button>
            </div>
          </form>
        )}

        {/* STATE 3: CLOSE ACTIVE SHIFT WITH BLIND DENOMINATION COUNT */}
        {!finalizedZReport && activeShift && (
          <form onSubmit={handleCloseShiftBlind} className="space-y-4 text-xs">
            <div
              className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                isLight ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-blue-950/30 border-blue-800/50 text-blue-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                {posBlindClose || typeof activeShift.expectedTotalCashInDrawerIDR !== 'number' ? (
                  <span>
                    <strong>{t.blindCloseActiveTitle}</strong> {t.blindCloseActiveDesc}
                  </span>
                ) : (
                  <span>
                    <strong>{t.expectedSystemCash}:</strong> {formatRp(activeShift.expectedTotalCashInDrawerIDR || 0)}
                  </span>
                )}
              </div>
              <span className="font-mono font-bold">
                {t.transactionsCount}: {activeShift.transactionCount}
                {(activeShift.safeDropsTotalIDR || 0) > 0
                  ? ` · ${t.safeDropsLabel}: ${formatRp(activeShift.safeDropsTotalIDR || 0)}`
                  : ''}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-gray-600 dark:text-slate-300">
                {t.countMethodLabel}
              </span>
              <div className={`inline-flex rounded-lg border p-0.5 ${isLight ? 'bg-gray-100 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'}`}>
                <button
                  type="button"
                  onClick={() => setUseDirectCashInput(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    !useDirectCashInput
                      ? 'bg-[#0F4C3A] text-white'
                      : 'text-gray-600 dark:text-slate-400'
                  }`}
                >
                  {t.denomMatrixTab}
                </button>
                <button
                  type="button"
                  onClick={() => setUseDirectCashInput(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    useDirectCashInput
                      ? 'bg-[#0F4C3A] text-white'
                      : 'text-gray-600 dark:text-slate-400'
                  }`}
                >
                  {t.directCashTab}
                </button>
              </div>
            </div>

            {useDirectCashInput ? (
              <div>
                <label className="block font-semibold mb-1">{t.actualClosingCashLabel}</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  required
                  value={directClosingCashIDR}
                  onChange={(e) => setDirectClosingCashIDR(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="Rp 500.000"
                  className={`w-full px-3 py-2.5 rounded-xl border font-mono text-sm font-bold ${
                    isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {IDR_DENOMINATIONS.map((denom) => {
                  const count = denomCounts[denom] || 0;
                  return (
                    <div
                      key={denom}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'
                      }`}
                    >
                      <div>
                        <span className="font-mono font-bold block">
                          {formatRp(denom)}
                        </span>
                        <span className="text-[10px] font-mono text-gray-500 dark:text-slate-400">
                          {formatRp(denom * count)}
                        </span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={count}
                        onChange={(e) =>
                          setDenomCounts((prev) => ({
                            ...prev,
                            [denom]: Math.max(0, parseInt(e.target.value, 10) || 0),
                          }))
                        }
                        className={`w-16 px-2 py-1 text-center font-mono font-bold rounded-lg border ${
                          isLight ? 'bg-white border-gray-300' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* EDC & QRIS Batch Totals + Counted Cash Sum */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className={`p-3 rounded-xl border ${isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-950/25 border-emerald-800/50'}`}>
                <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">
                  {t.physicalCashCounted}
                </span>
                <span className="text-lg font-black font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                  {formatRp(countedCashTotal)}
                </span>
              </div>

              <div>
                <label className="block font-semibold mb-1">{t.qrisBatchLabel}</label>
                <input
                  type="number"
                  min={0}
                  value={countedQrisBatchIDR}
                  onChange={(e) => setCountedQrisBatchIDR(Math.max(0, Number(e.target.value) || 0))}
                  className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                    isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{t.edcBatchLabel}</label>
                <input
                  type="number"
                  min={0}
                  value={countedEdcBatchIDR}
                  onChange={(e) => setCountedEdcBatchIDR(Math.max(0, Number(e.target.value) || 0))}
                  className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                    isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">{t.handoverNotesLabel}</label>
              <input
                type="text"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder={t.handoverNotesPlaceholder}
                className={`w-full px-3 py-2 rounded-xl border ${
                  isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                }`}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] font-semibold cursor-pointer"
              >
                {t.keepShiftOpenBtn}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{isSubmitting ? t.closingBtn : t.closeSubmitBtn}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};

// ============================================================================
// POS QUICK CUSTOMER RMA / NOTA RETUR MODAL
// ============================================================================
interface PosRmaQuickModalProps {
  theme: 'light' | 'dark';
  receipt: POSTransactionReceipt | null;
  onClose: () => void;
  onCompleted: () => void;
  onShowToast: (title: string, message: string) => void;
}

export const PosRmaQuickModal: React.FC<PosRmaQuickModalProps> = ({
  theme,
  receipt,
  onClose,
  onCompleted,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const [selectedSkus, setSelectedSkus] = useState<Record<string, boolean>>({});
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [dispositions, setDispositions] = useState<Record<string, RmaDisposition>>({});
  const [refundMethod, setRefundMethod] = useState<RmaRefundMethod>('CASH');
  const [customerNpwpOrNik, setCustomerNpwpOrNik] = useState<string>('');
  const [supervisorPin, setSupervisorPin] = useState<string>('');
  const [reason, setReason] = useState<string>('Damaged / Customer Return at Register');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (receipt) {
      const nextSelected: Record<string, boolean> = {};
      const nextQty: Record<string, number> = {};
      receipt.items.forEach((it) => {
        const already = Number(receipt.returnedBySku?.[it.sku] || 0);
        const remaining = Math.max(0, Number((it.quantity - already).toFixed(2)));
        nextSelected[it.sku] = remaining > 0;
        nextQty[it.sku] = remaining;
      });
      setSelectedSkus(nextSelected);
      setReturnQuantities(nextQty);
      setDispositions({});
      setCustomerNpwpOrNik('');
      setSupervisorPin('');
      setReason('Damaged / Customer Return at Register');
    }
  }, [receipt?.receiptNumber]);

  if (!receipt) return null;

  const getRemainingQty = (sku: string, purchasedQty: number) => {
    const already = Number(receipt.returnedBySku?.[sku] || 0);
    return Math.max(0, Number((purchasedQty - already).toFixed(2)));
  };

  const hasAnyReturnable = receipt.items.some((it) => getRemainingQty(it.sku, it.quantity) > 0);

  const toggleSku = (sku: string, remaining: number) => {
    if (remaining <= 0) return;
    setSelectedSkus((prev) => ({ ...prev, [sku]: !(prev[sku] ?? true) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenItems = receipt.items.filter((it) => {
      const rem = getRemainingQty(it.sku, it.quantity);
      return rem > 0 && (selectedSkus[it.sku] ?? true);
    });
    if (chosenItems.length === 0) {
      onShowToast('Select Items', 'Choose at least one item with remaining returnable quantity.');
      return;
    }
    for (const it of chosenItems) {
      const rem = getRemainingQty(it.sku, it.quantity);
      const q = Number(returnQuantities[it.sku] ?? rem);
      if (!Number.isFinite(q) || q <= 0 || q > rem + 1e-6) {
        onShowToast(
          'Invalid Return Quantity',
          `Return quantity for ${it.name} must be between 0.01 and ${rem}.`
        );
        return;
      }
    }
    if (!supervisorPin.trim()) {
      onShowToast('Supervisor PIN Required', 'Enter a Store Manager or Owner Supervisor PIN to authorize refund.');
      return;
    }

    setIsSubmitting(true);
    try {
      const receiptSubtotal = Number(receipt.subtotal || 0);
      const receiptDiscount = Number(receipt.discount || 0);
      const netDiscountRatio =
        receiptSubtotal > 0 && receiptDiscount > 0
          ? Math.max(0, (receiptSubtotal - Math.min(receiptSubtotal, receiptDiscount)) / receiptSubtotal)
          : 1;
      const res = await apiClient.submitPosReturn({
        receiptNumber: receipt.receiptNumber,
        supervisorPin: supervisorPin.trim(),
        refundMethod,
        customerNpwpOrNik: customerNpwpOrNik.trim() || undefined,
        reason,
        notes: `POS Receipt Return (${receipt.receiptNumber})`,
        items: chosenItems.map((it) => {
          const rem = getRemainingQty(it.sku, it.quantity);
          const qty = Number(returnQuantities[it.sku] ?? rem);
          const disp = dispositions[it.sku] || 'RESTOCK_ATP';
          return {
            sku: it.sku,
            productName: it.name,
            category: it.category,
            quantity: qty,
            unitPriceIDR: Math.round(it.unitPrice * netDiscountRatio),
            unitCostIDR: it.unitCost,
            disposition: disp === 'SCRAP_QUARANTINE' ? 'DAMAGED_WASTE' : 'RESTOCK',
            lotNumber: it.lotNumber,
            reason,
          };
        }),
      });
      onShowToast('Nota Retur Issued', res.message);
      onCompleted();
      onClose();
    } catch (err: any) {
      onShowToast('POS Return Error', err.message || 'Failed to issue Nota Retur');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto gm-modal-pop ${
          isLight
            ? 'bg-white border-gray-200 text-slate-900'
            : 'bg-[#12141C] border-slate-800/80 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h3 className="text-base font-bold">Controlled POS Return / RMA &amp; Nota Retur</h3>
              <p className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
                Receipt #{receipt.receiptNumber} · Supervisor PIN Gated · DJP PPN Keluaran Reversal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-900/90 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {!hasAnyReturnable && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 font-semibold">
              All line items on receipt #{receipt.receiptNumber} have already been fully returned.
            </div>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {receipt.items.map((item) => {
              const alreadyReturned = Number(receipt.returnedBySku?.[item.sku] || 0);
              const remaining = getRemainingQty(item.sku, item.quantity);
              const checked = remaining > 0 && (selectedSkus[item.sku] ?? true);
              const disp = dispositions[item.sku] || 'RESTOCK_ATP';
              const qtyVal = returnQuantities[item.sku] ?? remaining;
              return (
                <div
                  key={item.sku}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    remaining <= 0
                      ? isLight
                        ? 'bg-gray-100/80 border-gray-200 opacity-65'
                        : 'bg-[#090A0F]/60 border-slate-800/60 opacity-65'
                      : isLight
                      ? 'bg-gray-50 border-gray-200'
                      : 'bg-[#090A0F] border-slate-800/80'
                  }`}
                >
                  <label className={`flex items-center gap-2.5 ${remaining > 0 ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                    <input
                      type="checkbox"
                      disabled={remaining <= 0}
                      checked={checked}
                      onChange={() => toggleSku(item.sku, remaining)}
                      className="w-4 h-4 rounded accent-[#0F4C3A]"
                    />
                    <div>
                      <span className="font-bold block">{item.name}</span>
                      <span className="font-mono text-[10px] text-gray-500 dark:text-slate-400">
                        Bought: {item.quantity} {item.unit} · {formatIDR(item.lineTotal)}
                        {alreadyReturned > 0 ? ` · Returned: ${alreadyReturned}` : ''} · Rem: {remaining}
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400">Qty:</span>
                      <input
                        type="number"
                        min={remaining > 0 ? 0.01 : 0}
                        max={remaining}
                        step="any"
                        disabled={!checked || remaining <= 0}
                        value={qtyVal}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({
                            ...prev,
                            [item.sku]: Math.min(remaining, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className={`w-16 px-2 py-1 rounded-lg border font-mono text-center font-bold ${
                          isLight ? 'bg-white border-gray-300' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                        }`}
                      />
                    </div>
                    <select
                      disabled={!checked || remaining <= 0}
                      value={disp}
                      onChange={(e) =>
                        setDispositions((prev) => ({
                          ...prev,
                          [item.sku]: e.target.value as RmaDisposition,
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                        isLight ? 'bg-white border-gray-300' : 'bg-[#12141C] border-slate-800/80 text-slate-100'
                      }`}
                    >
                      <option value="RESTOCK_ATP">Kondisi Baik (Kembalikan ke Stok)</option>
                      <option value="SCRAP_QUARANTINE">Rusak / Basi (Catat Susut/Waste)</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Metode Pengembalian Dana</label>
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as RmaRefundMethod)}
                className={`w-full px-3 py-2 rounded-xl border font-semibold ${
                  isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                }`}
              >
                <option value="CASH">Tunai dari Laci Kasir</option>
                <option value="STORE_CREDIT">Voucher Saldo Toko</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Buyer NIK / NPWP (Optional)</label>
              <input
                type="text"
                value={customerNpwpOrNik}
                onChange={(e) => setCustomerNpwpOrNik(e.target.value)}
                placeholder="16-digit NIK/NPWP"
                className={`w-full px-3 py-2 rounded-xl border font-mono ${
                  isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-rose-700 dark:text-rose-400">
                Supervisor PIN (Manager / Owner)
              </label>
              <input
                type="password"
                required
                value={supervisorPin}
                onChange={(e) => setSupervisorPin(e.target.value)}
                placeholder="Manager PIN (e.g. 1234)"
                className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                  isLight ? 'bg-white border-rose-300' : 'bg-[#090A0F] border-rose-800/70 text-slate-100'
                }`}
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Return Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border ${
                isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
              }`}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !hasAnyReturnable}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer"
            >
              {isSubmitting ? 'Authorizing & Issuing Nota Retur...' : 'Authorize & Issue Nota Retur'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

// ============================================================================
// POS CASHIER SAFE DROP (SETOR BRANKAS) MODAL
// ============================================================================
interface PosSafeDropModalProps {
  theme: 'light' | 'dark';
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  activeShift: PosRegisterShiftSession | null;
  safeDropThresholdIDR?: number;
  onSafeDropCompleted: (updatedShift: PosRegisterShiftSession, safeDrop: SafeDropRecord) => void;
  onShowToast: (title: string, message: string) => void;
}

export const PosSafeDropModal: React.FC<PosSafeDropModalProps> = ({
  theme,
  isOpen,
  onClose,
  storeId,
  storeName,
  activeShift,
  safeDropThresholdIDR = 5000000,
  onSafeDropCompleted,
  onShowToast,
}) => {
  const isLight = theme === 'light';
  const { triggerPrint } = usePrint();
  const [amountIDR, setAmountIDR] = useState<number>(1000000);
  const [supervisorName, setSupervisorName] = useState<string>('Store Manager / Head Cashier');
  const [sealBagNumber, setSealBagNumber] = useState<string>(`BAG-${Date.now().toString().slice(-5)}`);
  const [notes, setNotes] = useState<string>('Mid-shift drawer cash skim to back-office vault');
  const [recentDrops, setRecentDrops] = useState<SafeDropRecord[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const drawerBalance = activeShift?.expectedTotalCashInDrawerIDR ?? 0;

  useEffect(() => {
    if (!isOpen) return;
    setSealBagNumber(`BAG-${Date.now().toString().slice(-5)}`);
    if (drawerBalance > 0 && amountIDR > drawerBalance) {
      setAmountIDR(Math.max(100000, Math.floor(drawerBalance / 100000) * 100000));
    }
    apiClient
      .getPosSafeDrops(storeId, activeShift?.id)
      .then(setRecentDrops)
      .catch(() => {});
  }, [isOpen, storeId, activeShift?.id]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) {
      onShowToast('No Active Shift', 'Please open a POS Register Shift before executing a Safe Drop.');
      return;
    }
    if (amountIDR <= 0 || amountIDR > drawerBalance) {
      onShowToast(
        'Invalid Safe Drop Amount',
        `Safe drop amount (${formatIDR(amountIDR)}) must be > 0 and <= current drawer balance (${formatIDR(drawerBalance)}).`
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiClient.createPosSafeDrop({
        storeId,
        shiftId: activeShift.id,
        amountIDR,
        supervisorName,
        sealBagNumber,
        notes,
      });
      onShowToast('Safe Drop Recorded', res.message);
      onSafeDropCompleted(res.shift, res.safeDrop);
      onClose();
      triggerPrint({
        type: 'pos_safe_drop',
        format: 'thermal80',
        safeDrop: res.safeDrop,
      });
    } catch (err: any) {
      onShowToast('Safe Drop Failed', err?.message || 'Unable to execute safe drop');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto gm-backdrop-fade"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 my-auto relative max-h-[calc(100vh-2rem)] overflow-y-auto gm-modal-pop ${
          isLight
            ? 'bg-white border-gray-200 text-slate-900'
            : 'bg-[#12141C] border-slate-800/80 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Kas Kasir · Setor ke Brankas
              </span>
              <h3 className="text-base font-bold">Setor Brankas Kasir (Safe Drop)</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-900/90 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`p-3.5 rounded-xl border grid grid-cols-2 gap-3 text-xs font-mono ${
            drawerBalance >= safeDropThresholdIDR
              ? 'bg-amber-500/10 border-amber-500/30'
              : isLight
              ? 'bg-gray-50 border-gray-200'
              : 'bg-[#090A0F] border-slate-800/80'
          }`}
        >
          <div>
            <span className="text-[10px] font-sans opacity-75 block">Saldo Tunai Laci Saat Ini</span>
            <span className="text-sm font-bold text-[#0F4C3A] dark:text-emerald-400">
              {formatIDR(drawerBalance)}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-sans opacity-75 block">Shift Safe Drops So Far</span>
            <span className="text-sm font-bold">
              {formatIDR(activeShift?.safeDropsTotalIDR || 0)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold mb-1">Safe Drop Amount (IDR)</label>
            <input
              type="number"
              min={10000}
              max={Math.max(10000, drawerBalance)}
              step={50000}
              value={amountIDR}
              onChange={(e) => setAmountIDR(Math.max(0, Number(e.target.value) || 0))}
              className={`w-full px-3 py-2 rounded-xl border font-mono text-sm font-bold ${
                isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
              }`}
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[500000, 1000000, 2000000, 5000000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={preset > drawerBalance}
                  onClick={() => setAmountIDR(preset)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer disabled:opacity-40 ${
                    isLight ? 'bg-gray-50 border-gray-200 hover:bg-gray-100' : 'bg-[#090A0F] border-slate-800/80 hover:bg-slate-900/90'
                  }`}
                >
                  {formatIDR(preset)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Receiving Supervisor / Witness</label>
              <input
                type="text"
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border ${
                  isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tamper-Evident Seal Bag #</label>
              <input
                type="text"
                value={sealBagNumber}
                onChange={(e) => setSealBagNumber(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border font-mono ${
                  isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
                }`}
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border ${
                isLight ? 'bg-white border-gray-300' : 'bg-[#090A0F] border-slate-800/80 text-slate-100'
              }`}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-800/80 bg-white dark:bg-[#090A0F] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !activeShift || amountIDR <= 0 || amountIDR > drawerBalance}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0b382b] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording Drop...' : 'Confirm Safe Drop & Print Slip'}</span>
            </button>
          </div>
        </form>

        {recentDrops.length > 0 && (
          <div className="pt-3 border-t border-gray-200 dark:border-slate-800/80 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
              Shift Safe Drop Audit History ({storeName})
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {recentDrops.slice(0, 4).map((sd) => (
                <div
                  key={sd.id}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-[11px] font-mono ${
                    isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#090A0F] border-slate-800/80'
                  }`}
                >
                  <span>
                    {sd.slipNumber} · {sd.sealBagNumber || 'Vault'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatIDR(sd.amountIDR)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        triggerPrint({
                          type: 'pos_safe_drop',
                          format: 'thermal80',
                          safeDrop: sd,
                        })
                      }
                      className="text-[10px] underline cursor-pointer"
                    >
                      Reprint
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
