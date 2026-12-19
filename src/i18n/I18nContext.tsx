import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { idDictionary } from './id';
import { enDictionary } from './en';
import type {
  AppLanguage,
  CanonicalRbacRoleCode,
  StandardWasteReasonCode,
  TranslationDictionary,
  WasteApprovalStatusCode,
} from './types';

const STORAGE_KEY = 'grocemart_erp_language';

interface I18nContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  dict: TranslationDictionary;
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
  if (upper === 'OWNER_SUPER_ADMIN' || upper === 'SUPER_ADMIN' || upper === 'CLIENT_OWNER' || upper === 'PLATFORM_OWNER') {
    return 'SUPER_ADMIN';
  }
  if (upper === 'FINANCE' || upper === 'FINANCE_MANAGER' || upper === 'HEAD_ACCOUNTING' || upper === 'ACCOUNTING_TAX' || upper === 'AR_STAFF' || upper === 'AP_STAFF') {
    return 'FINANCE';
  }
  if (upper === 'KEPALA_CABANG' || upper === 'BRANCH_MANAGER' || upper === 'STORE_MANAGER') {
    return 'BRANCH_MANAGER';
  }
  if (upper === 'PURCHASING' || upper === 'PURCHASING_HEAD' || upper === 'PURCHASING_STAFF') {
    return 'PURCHASING';
  }
  if (upper === 'GUDANG' || upper === 'WAREHOUSE' || upper === 'WAREHOUSE_HEAD' || upper === 'WAREHOUSE_ADMIN' || upper === 'WAREHOUSE_STAFF' || upper === 'QC_INSPECTOR') {
    return 'WAREHOUSE';
  }
  return 'CASHIER';
}

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'id';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage errors
  }
  return 'id';
}

export const I18nProvider: React.FC<{
  initialLanguage?: AppLanguage;
  children: React.ReactNode;
}> = ({ initialLanguage, children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => initialLanguage || readInitialLanguage());

  useEffect(() => {
    if (initialLanguage && (initialLanguage === 'id' || initialLanguage === 'en')) {
      setLanguageState(initialLanguage);
    }
  }, [initialLanguage]);

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, lang);
      }
    } catch {
      // ignore storage errors
    }
  };

  const value = useMemo<I18nContextValue>(() => {
    const dict = language === 'en' ? enDictionary : idDictionary;
    return {
      language,
      setLanguage,
      dict,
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
  }, [language]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    language: 'id',
    setLanguage: () => {},
    dict: idDictionary,
    formatRp: formatRpConsistent,
    formatNumberDot: formatNumberDotConsistent,
    formatNumber: formatNumberDotConsistent,
    getWasteReasonLabel: (code) => idDictionary.waste.reasons[normalizeStandardWasteReason(code)],
    getWasteStatusLabel: (code) => idDictionary.waste.statuses[normalizeWasteApprovalStatus(code)],
    getRoleLabel: (roleKey) => idDictionary.roles[mapRbacSixKeyToCanonical(roleKey)],
  };
}
