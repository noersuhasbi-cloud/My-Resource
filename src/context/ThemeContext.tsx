import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ErpThemeId } from '../types/index.ts';
import { apiClient, getApiOperatorContext } from '../services/apiClient';
import { useDarkMode } from './DarkModeContext';

export const ERP_THEME_STORAGE_KEY = 'grocemart_theme_preference';
export const DEFAULT_ERP_THEME: ErpThemeId = 'emerald-night';

export interface ErpThemeMeta {
  id: ErpThemeId;
  name: string;
  tagline: string;
  isLightSidebar?: boolean;
  swatches: {
    sidebar: string;
    primary: string;
    accent: string;
    surface: string;
    border: string;
  };
}

export const ERP_THEMES: readonly ErpThemeMeta[] = [
  {
    id: 'emerald-night',
    name: 'Emerald Night',
    tagline: 'Fresh & Store Ops',
    swatches: {
      sidebar: '#0B4534',
      primary: '#0F7D55',
      accent: '#5ED6A0',
      surface: '#F3FAF7',
      border: '#D5EAE1',
    },
  },
  {
    id: 'ocean-holst',
    name: 'Ocean Holst',
    tagline: 'Finance & Cold-Chain',
    swatches: {
      sidebar: '#0A3C55',
      primary: '#0F5E83',
      accent: '#4FB3DA',
      surface: '#EEF6FC',
      border: '#CFE5F3',
    },
  },
  {
    id: 'glacier-mint',
    name: 'Glacier Mint',
    tagline: 'Bright Daylight POS',
    isLightSidebar: true,
    swatches: {
      sidebar: '#FFFFFF',
      primary: '#1A8C9C',
      accent: '#4CCFC0',
      surface: '#EEFFF9',
      border: '#C8ECE2',
    },
  },
  {
    id: 'persimmon-teal',
    name: 'Persimmon Teal',
    tagline: 'Purchasing & Retail Ops',
    swatches: {
      sidebar: '#063B44',
      primary: '#117C82',
      accent: '#FFC58F',
      surface: '#F4F9F8',
      border: '#D3E6E3',
    },
  },
  {
    id: 'alpine-dusk',
    name: 'Alpine Dusk',
    tagline: 'Executive Evening Focus',
    swatches: {
      sidebar: '#101B3A',
      primary: '#35427F',
      accent: '#7D5BA8',
      surface: '#F6F5FA',
      border: '#DFDCEB',
    },
  },
] as const;

const VALID_THEME_SET = new Set<string>(ERP_THEMES.map((t) => t.id));

export function isValidErpThemeId(value: unknown): value is ErpThemeId {
  return typeof value === 'string' && VALID_THEME_SET.has(value);
}

export function getErpThemeMeta(id: ErpThemeId): ErpThemeMeta {
  return ERP_THEMES.find((t) => t.id === id) || ERP_THEMES[0];
}

function readInitialTheme(): ErpThemeId {
  if (typeof window === 'undefined') return DEFAULT_ERP_THEME;
  try {
    const domAttr = document.documentElement.getAttribute('data-theme');
    if (isValidErpThemeId(domAttr)) return domAttr;
    const stored = window.localStorage.getItem(ERP_THEME_STORAGE_KEY);
    if (isValidErpThemeId(stored)) return stored;
  } catch {
    // Ignore storage restriction errors (e.g., private browsing iframes)
  }
  return DEFAULT_ERP_THEME;
}

function applyThemeToDom(themeId: ErpThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', themeId);
}

function writeThemeToStorage(themeId: ErpThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ERP_THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage quota/security errors
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface SetThemeOptions {
  persist?: boolean;
  skipTransition?: boolean;
}

interface ThemeContextValue {
  themeId: ErpThemeId;
  activeThemeMeta: ErpThemeMeta;
  themes: readonly ErpThemeMeta[];
  isTransitioning: boolean;
  transitionTargetTheme: ErpThemeId | null;
  sheenKey: number;
  isSaving: boolean;
  setTheme: (nextTheme: ErpThemeId, options?: SetThemeOptions) => void;
  hydrateUserTheme: (serverTheme?: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme: colorMode } = useDarkMode();
  const [themeId, setThemeId] = useState<ErpThemeId>(readInitialTheme);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [transitionTargetTheme, setTransitionTargetTheme] = useState<ErpThemeId | null>(null);
  const [sheenKey, setSheenKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const themeIdRef = useRef<ErpThemeId>(themeId);
  themeIdRef.current = themeId;
  const prevColorModeRef = useRef(colorMode);

  const swapTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);

  const clearTransitionTimers = useCallback(() => {
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
  }, []);

  const triggerThemeHandoff = useCallback(
    (targetTheme: ErpThemeId, onApply?: () => void) => {
      clearTransitionTimers();

      if (prefersReducedMotion()) {
        onApply?.();
        setIsTransitioning(false);
        setTransitionTargetTheme(null);
        return;
      }

      if (typeof document !== 'undefined') {
        document.documentElement.classList.add('theme-transitioning');
      }

      setTransitionTargetTheme(targetTheme);
      setSheenKey((prev) => prev + 1);
      setIsTransitioning(true);

      if (onApply) {
        swapTimerRef.current = window.setTimeout(() => {
          onApply();
          swapTimerRef.current = null;
        }, 24);
      }

      fadeTimerRef.current = window.setTimeout(() => {
        setIsTransitioning(false);
        fadeTimerRef.current = null;
      }, 220);

      cleanupTimerRef.current = window.setTimeout(() => {
        setTransitionTargetTheme(null);
        if (typeof document !== 'undefined') {
          document.documentElement.classList.remove('theme-transitioning');
        }
        cleanupTimerRef.current = null;
      }, 250);
    },
    [clearTransitionTimers]
  );

  // Ensure initial data-theme attribute is always synchronized on mount
  useEffect(() => {
    applyThemeToDom(themeId);
  }, [themeId]);

  // Trigger smooth 240ms diagonal sheen on Light <-> Dark toggles too (Zero React unmount)
  useEffect(() => {
    if (prevColorModeRef.current === colorMode) return;
    prevColorModeRef.current = colorMode;
    triggerThemeHandoff(themeIdRef.current);
  }, [colorMode, triggerThemeHandoff]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTransitionTimers();
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('theme-transitioning');
      }
    };
  }, [clearTransitionTimers]);

  // Cross-tab localStorage sync
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ERP_THEME_STORAGE_KEY) return;
      if (isValidErpThemeId(event.newValue) && event.newValue !== themeIdRef.current) {
        applyThemeToDom(event.newValue);
        setThemeId(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const persistThemePreference = useCallback((nextTheme: ErpThemeId) => {
    const opCtx = getApiOperatorContext();
    if (!opCtx?.userId) return;
    setIsSaving(true);
    void apiClient
      .updateUserThemePreference(nextTheme)
      .catch(() => {
        // Non-blocking: localStorage preference remains active if offline
      })
      .finally(() => {
        setIsSaving(false);
      });
  }, []);

  const setTheme = useCallback(
    (nextTheme: ErpThemeId, options?: SetThemeOptions) => {
      if (!isValidErpThemeId(nextTheme)) return;

      const shouldPersist = options?.persist !== false;
      const skipTransition = Boolean(options?.skipTransition) || prefersReducedMotion();

      if (nextTheme === themeIdRef.current) {
        writeThemeToStorage(nextTheme);
        if (shouldPersist) persistThemePreference(nextTheme);
        return;
      }

      writeThemeToStorage(nextTheme);

      if (skipTransition) {
        clearTransitionTimers();
        applyThemeToDom(nextTheme);
        setThemeId(nextTheme);
        setIsTransitioning(false);
        setTransitionTargetTheme(null);
      } else {
        // Zero-State-Loss 240ms GPU Diagonal Sheen + 220ms paint-safe token glide
        triggerThemeHandoff(nextTheme, () => {
          applyThemeToDom(nextTheme);
          setThemeId(nextTheme);
        });
      }

      if (shouldPersist) {
        persistThemePreference(nextTheme);
      }
    },
    [clearTransitionTimers, persistThemePreference, triggerThemeHandoff]
  );

  const hydrateUserTheme = useCallback(
    (serverTheme?: string | null) => {
      if (!isValidErpThemeId(serverTheme)) return;
      writeThemeToStorage(serverTheme);
      if (serverTheme !== themeIdRef.current) {
        clearTransitionTimers();
        applyThemeToDom(serverTheme);
        setThemeId(serverTheme);
        setIsTransitioning(false);
        setTransitionTargetTheme(null);
      }
    },
    [clearTransitionTimers]
  );

  const activeThemeMeta = useMemo(() => getErpThemeMeta(themeId), [themeId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      activeThemeMeta,
      themes: ERP_THEMES,
      isTransitioning,
      transitionTargetTheme,
      sheenKey,
      isSaving,
      setTheme,
      hydrateUserTheme,
    }),
    [
      themeId,
      activeThemeMeta,
      isTransitioning,
      transitionTargetTheme,
      sheenKey,
      isSaving,
      setTheme,
      hydrateUserTheme,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
