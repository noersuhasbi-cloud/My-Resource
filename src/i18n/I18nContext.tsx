import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { idDictionary } from './id';
import { enDictionary } from './en';
import type {
  AppLanguage,
  CanonicalRbacRoleCode,
  StandardWasteReasonCode,
  TranslationDictionary,
  WasteApprovalStatusCode,
} from './types';

const SYSTEM_DEFAULT_STORAGE_KEY = 'grocemart_system_default_lang';
const LEGACY_STORAGE_KEY = 'grocemart_erp_language';
const USER_LANG_KEY_PREFIX = 'grocemart_user_lang_';
const LEGACY_USER_LANG_KEY_PREFIX = 'grocemart_lang_';

interface I18nContextValue {
  language: AppLanguage;
  systemDefaultLanguage: AppLanguage;
  activeUserId: string | null;
  setLanguage: (lang: AppLanguage) => void;
  setSystemDefaultLanguage: (lang: AppLanguage) => void;
  syncSystemDefaultLanguage: (lang: AppLanguage) => void;
  setActiveUserId: (userId: string | null | undefined) => void;
  dict: TranslationDictionary;
  t: (key: string, fallback?: string) => string;
  formatRp: (amount: number) => string;
  formatNumberDot: (value: number) => string;
  formatNumber: (value: number) => string;
  getWasteReasonLabel: (code: string | undefined) => string;
  getWasteStatusLabel: (code: string | undefined) => string;
  getRoleLabel: (roleKey: string | undefined) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function formatRpConsistent(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatNumberDotConsistent(value: number): string {
  const num = Number(value) || 0;
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const [intPart, decPart] = abs.toString().split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const joined = decPart ? `${formattedInt},${decPart}` : formattedInt;
  return isNeg ? `-${joined}` : joined;
}

export function normalizeStandardWasteReason(raw: string | undefined): StandardWasteReasonCode {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'EXPIRED' || upper === 'KEDALUWARSA') return 'EXPIRED';
  if (
    upper === 'DAMAGED' ||
    upper === 'RUSAK_FISIK' ||
    upper === 'DAMAGED_IN_TRANSIT' ||
    upper === 'CHILLER_TEMP_BREACH' ||
    upper === 'PEST_SPOILAGE' ||
    upper === 'SUPPLIER_DEFECT' ||
    upper === 'CUSTOMER_RETURN_OPENED'
  ) {
    return 'DAMAGED';
  }
  if (
    upper === 'MOISTURE_LOSS' ||
    upper === 'SUSUT_KADAR_AIR' ||
    upper === 'NATURAL_MOISTURE_SHRINKAGE' ||
    upper === 'TRIMMING_LOSS'
  ) {
    return 'MOISTURE_LOSS';
  }
  return 'MISSING_DISCREPANCY';
}

export function normalizeWasteApprovalStatus(raw: string | undefined): WasteApprovalStatusCode {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'PENDING_APPROVAL' || upper === 'MENUNGGU_PERSETUJUAN') return 'PENDING_APPROVAL';
  if (upper === 'REJECTED' || upper === 'DITOLAK') return 'REJECTED';
  if (upper === 'AUTO_APPROVED') return 'AUTO_APPROVED';
  return 'APPROVED';
}

export function mapRbacSixKeyToCanonical(roleKey: string | undefined): CanonicalRbacRoleCode {
  const upper = String(roleKey || '').trim().toUpperCase();
  if (
    upper === 'OWNER_SUPER_ADMIN' ||
    upper === 'SUPER_ADMIN' ||
    upper === 'CLIENT_OWNER' ||
    upper === 'PLATFORM_OWNER'
  ) {
    return 'SUPER_ADMIN';
  }
  if (
    upper === 'FINANCE' ||
    upper === 'FINANCE_MANAGER' ||
    upper === 'HEAD_ACCOUNTING' ||
    upper === 'ACCOUNTING_TAX' ||
    upper === 'AR_STAFF' ||
    upper === 'AP_STAFF'
  ) {
    return 'FINANCE';
  }
  if (upper === 'KEPALA_CABANG' || upper === 'BRANCH_MANAGER' || upper === 'STORE_MANAGER') {
    return 'BRANCH_MANAGER';
  }
  if (upper === 'PURCHASING' || upper === 'PURCHASING_HEAD' || upper === 'PURCHASING_STAFF') {
    return 'PURCHASING';
  }
  if (
    upper === 'GUDANG' ||
    upper === 'WAREHOUSE' ||
    upper === 'WAREHOUSE_HEAD' ||
    upper === 'WAREHOUSE_ADMIN' ||
    upper === 'WAREHOUSE_STAFF' ||
    upper === 'QC_INSPECTOR'
  ) {
    return 'WAREHOUSE';
  }
  return 'CASHIER';
}

function normalizeLang(raw: unknown): AppLanguage | null {
  return raw === 'en' || raw === 'id' ? raw : null;
}

function getUserLangStorageKey(userId: string): string {
  return `${USER_LANG_KEY_PREFIX}${userId.trim()}`;
}

function getLegacyUserLangStorageKey(userId: string): string {
  return `${LEGACY_USER_LANG_KEY_PREFIX}${userId.trim()}`;
}

function readStoredSystemDefaultLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'id';
  try {
    const sysDefault = normalizeLang(window.localStorage.getItem(SYSTEM_DEFAULT_STORAGE_KEY));
    if (sysDefault) return sysDefault;
    const legacy = normalizeLang(window.localStorage.getItem(LEGACY_STORAGE_KEY));
    if (legacy) return legacy;
  } catch {
    // ignore storage errors
  }
  return 'id';
}

export function readStoredUserLanguage(userId: string | null | undefined): AppLanguage | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const current = normalizeLang(window.localStorage.getItem(getUserLangStorageKey(userId)));
    if (current) return current;
    return normalizeLang(window.localStorage.getItem(getLegacyUserLangStorageKey(userId)));
  } catch {
    return null;
  }
}

function writeStoredUserLanguage(userId: string | null | undefined, lang: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.setItem(getUserLangStorageKey(userId), lang);
    } else {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, lang);
    }
  } catch {
    // ignore storage errors
  }
}

function writeStoredSystemDefaultLanguage(lang: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYSTEM_DEFAULT_STORAGE_KEY, lang);
    window.localStorage.setItem(LEGACY_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

function lookupDotPath(dict: TranslationDictionary, key: string): string | null {
  if (!key || typeof key !== 'string') return null;
  const segments = key.split('.');
  let current: unknown = dict;
  for (const segment of segments) {
    if (current && typeof current === 'object' && segment in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return null;
    }
  }
  return typeof current === 'string' && current.length > 0 ? current : null;
}

function humanizeFallbackKey(key: string): string {
  const leaf = String(key || '').split('.').pop() || '';
  if (!leaf) return '';
  return leaf
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

/**
 * Defensive translation lookup:
 * 1. Active locale dictionary
 * 2. Alternate locale dictionary (never crashes or returns undefined)
 * 3. Explicit readable fallback or humanized leaf label (never exposes raw dot keys)
 */
export function resolveTranslationKey(
  language: AppLanguage,
  key: string,
  fallback?: string
): string {
  const primary = language === 'en' ? enDictionary : idDictionary;
  const alternate = language === 'en' ? idDictionary : enDictionary;
  return (
    lookupDotPath(primary, key) ??
    lookupDotPath(alternate, key) ??
    (fallback && fallback.trim().length > 0 ? fallback : humanizeFallbackKey(key))
  );
}

export const I18nProvider: React.FC<{
  initialLanguage?: AppLanguage;
  children: React.ReactNode;
}> = ({ initialLanguage, children }) => {
  const [systemDefaultLanguage, setSystemDefaultLanguageState] = useState<AppLanguage>(
    () => initialLanguage || readStoredSystemDefaultLanguage()
  );
  const [activeUserId, setActiveUserIdState] = useState<string | null>(null);
  const [language, setLanguageState] = useState<AppLanguage>(
    () => initialLanguage || readStoredSystemDefaultLanguage()
  );

  const activeUserIdRef = useRef<string | null>(activeUserId);
  const systemDefaultRef = useRef<AppLanguage>(systemDefaultLanguage);

  useEffect(() => {
    activeUserIdRef.current = activeUserId;
  }, [activeUserId]);

  useEffect(() => {
    systemDefaultRef.current = systemDefaultLanguage;
  }, [systemDefaultLanguage]);

  useEffect(() => {
    if (initialLanguage && (initialLanguage === 'id' || initialLanguage === 'en')) {
      setSystemDefaultLanguageState(initialLanguage);
      setLanguageState(initialLanguage);
    }
  }, [initialLanguage]);

  /**
   * Switch active user session context cleanly on login/logout.
   * Priority 1: Per-user preference `grocemart_user_lang_${user.id}` (with legacy `grocemart_lang_` fallback).
   * Priority 2: Tenant System Default (inherited WITHOUT pinning a personal key so unset users keep following tenant defaults).
   * Priority 3: Safe hard fallback `'id'`.
   */
  const setActiveUserId = useCallback((rawUserId: string | null | undefined) => {
    const normalizedId = rawUserId && rawUserId.trim().length > 0 ? rawUserId.trim() : null;
    if (activeUserIdRef.current === normalizedId) return;

    activeUserIdRef.current = normalizedId;
    setActiveUserIdState(normalizedId);

    if (!normalizedId) {
      // Clean logout: reset UI smoothly to tenant system default with zero previous-user bleed
      setLanguageState(systemDefaultRef.current || 'id');
      return;
    }

    const userPref = readStoredUserLanguage(normalizedId);
    setLanguageState(userPref || systemDefaultRef.current || 'id');
  }, []);

  /**
   * Immediately switch active user's personal display language in memory (<16ms) and persist per user_id.
   */
  const setLanguage = useCallback((lang: AppLanguage) => {
    if (lang !== 'id' && lang !== 'en') return;
    setLanguageState(lang);
    writeStoredUserLanguage(activeUserIdRef.current, lang);
  }, []);

  /**
   * Super Admin action in System Settings:
   * Updates Tenant Default Language for new/unset user profiles WITHOUT overriding ANY user's saved personal preference.
   * If the active Super Admin has not chosen a personal preference, their view updates immediately too.
   */
  const setSystemDefaultLanguage = useCallback((lang: AppLanguage) => {
    if (lang !== 'id' && lang !== 'en') return;
    systemDefaultRef.current = lang;
    setSystemDefaultLanguageState(lang);
    writeStoredSystemDefaultLanguage(lang);

    const currentUser = activeUserIdRef.current;
    if (!currentUser || !readStoredUserLanguage(currentUser)) {
      setLanguageState(lang);
    }
  }, []);

  /**
   * Passive background sync from server `systemSettings.language`:
   * Updates `systemDefaultLanguage` without overriding an active user's saved personal preference.
   */
  const syncSystemDefaultLanguage = useCallback((lang: AppLanguage) => {
    if (lang !== 'id' && lang !== 'en') return;
    systemDefaultRef.current = lang;
    setSystemDefaultLanguageState((prev) => (prev === lang ? prev : lang));
    writeStoredSystemDefaultLanguage(lang);

    const currentUser = activeUserIdRef.current;
    if (!currentUser) {
      setLanguageState((prev) => (prev === lang ? prev : lang));
      return;
    }
    const existingUserPref = readStoredUserLanguage(currentUser);
    if (!existingUserPref) {
      setLanguageState((prev) => (prev === lang ? prev : lang));
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => resolveTranslationKey(language, key, fallback),
    [language]
  );

  const value = useMemo<I18nContextValue>(() => {
    const dict = language === 'en' ? enDictionary : idDictionary;
    return {
      language,
      systemDefaultLanguage,
      activeUserId,
      setLanguage,
      setSystemDefaultLanguage,
      syncSystemDefaultLanguage,
      setActiveUserId,
      dict,
      t,
      formatRp: formatRpConsistent,
      formatNumberDot: formatNumberDotConsistent,
      formatNumber: formatNumberDotConsistent,
      getWasteReasonLabel: (code) => {
        const canonical = normalizeStandardWasteReason(code);
        return dict.waste.reasons[canonical];
      },
      getWasteStatusLabel: (code) => {
        const canonical = normalizeWasteApprovalStatus(code);
        return dict.waste.statuses[canonical];
      },
      getRoleLabel: (roleKey) => {
        const canonical = mapRbacSixKeyToCanonical(roleKey);
        return dict.roles[canonical];
      },
    };
  }, [
    language,
    systemDefaultLanguage,
    activeUserId,
    setLanguage,
    setSystemDefaultLanguage,
    syncSystemDefaultLanguage,
    setActiveUserId,
    t,
  ]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    language: 'id',
    systemDefaultLanguage: 'id',
    activeUserId: null,
    setLanguage: () => {},
    setSystemDefaultLanguage: () => {},
    syncSystemDefaultLanguage: () => {},
    setActiveUserId: () => {},
    dict: idDictionary,
    t: (key, fallback) => resolveTranslationKey('id', key, fallback),
    formatRp: formatRpConsistent,
    formatNumberDot: formatNumberDotConsistent,
    formatNumber: formatNumberDotConsistent,
    getWasteReasonLabel: (code) => idDictionary.waste.reasons[normalizeStandardWasteReason(code)],
    getWasteStatusLabel: (code) => idDictionary.waste.statuses[normalizeWasteApprovalStatus(code)],
    getRoleLabel: (roleKey) => idDictionary.roles[mapRbacSixKeyToCanonical(roleKey)],
  };
}

export const useI18n = useTranslation;

