/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import type { CompanyPublicBranding, StaffShiftSession } from '../types/index.ts';
import { apiClient } from '../services/apiClient';
import { useDarkMode } from '../context/DarkModeContext';
import { isSafeLogoUrl } from '../utils/formatters';
import {
  GroceBrandEmblem,
  FluidSilkWavePattern,
  ModularEcosystemPattern,
} from './BrandPatterns';
import {
  ArrowLeft,
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';

interface AdminLoginProps {
  onLoginSuccess: (session: StaffShiftSession, token?: string) => void;
  onReturnToStorefront: () => void;
  onShowToast?: (title: string, message: string) => void;
  enableB2BAndStorefrontPortal?: boolean;
  companyBranding?: CompanyPublicBranding | null;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  onLoginSuccess,
  onReturnToStorefront,
  onShowToast,
  enableB2BAndStorefrontPortal = false,
  companyBranding,
}) => {
  const { theme, toggleDarkMode: toggleTheme } = useDarkMode();
  const isLight = theme === 'light';

  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [isSlowPending, setIsSlowPending] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'auth' | 'server_busy' | null>(null);
  const [governanceBanner, setGovernanceBanner] = useState<string | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState<boolean>(false);

  const safeLogoUrl = isSafeLogoUrl(companyBranding?.logoUrl);
  const activeCompanyName = companyBranding?.companyName?.trim() || 'GroceMart ERP & POS Suite';
  const footerCompanyName = companyBranding?.companyName?.trim() || 'GroceMart ERP';

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [safeLogoUrl]);

  // Silent lightweight pre-warm ping on Login mount so Vercel + Neon wake up while user types credentials
  useEffect(() => {
    apiClient.prewarmBackend();
  }, []);

  // Show a calm cold-start workspace hint when authentication takes longer than 3 seconds
  useEffect(() => {
    if (!isAuthenticating) {
      setIsSlowPending(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSlowPending(true);
    }, 3_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isAuthenticating]);

  useEffect(() => {
    let isMounted = true;
    apiClient
      .getDemoAccounts()
      .then((res: any) => {
        if (!isMounted || !res?.success) return;
        if (res.isOperationalLocked && res.statusMessage) {
          setGovernanceBanner(String(res.statusMessage));
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const handleExecuteLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedIdentifier = identifierInput.trim();
    if (!trimmedIdentifier || !passwordInput) {
      setErrorKind('auth');
      setErrorMessage('Masukkan email atau username beserta password Anda.');
      return;
    }

    setErrorMessage(null);
    setErrorKind(null);
    setIsAuthenticating(true);

    try {
      const payload = {
        identifier: trimmedIdentifier,
        password: passwordInput,
      };

      const res = await apiClient.adminLogin(payload);
      if (res.success && res.session) {
        apiClient.setOperatorContext({ ...res.session, authToken: res.token });
        if (onShowToast) {
          onShowToast(
            'Authentication Successful',
            `Welcome back, ${res.session.userName} (${res.session.divisionLabel || res.session.userRole.replace(/_/g, ' ')})`
          );
        }
        onLoginSuccess(res.session, res.token);
      } else {
        throw new Error(res.message || 'Email/Username atau password salah');
      }
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : undefined;
      const isTransientBusy =
        Boolean(err?.isTimeout) ||
        Boolean(err?.isTransientServerError) ||
        err?.name === 'AbortError' ||
        status === 502 ||
        status === 503 ||
        status === 504;

      if (isTransientBusy) {
        const busyMsg =
          err?.message ||
          'Server sedang menyiapkan koneksi database. Silakan klik Coba Masuk Lagi dalam beberapa detik.';
        setErrorKind('server_busy');
        setErrorMessage(busyMsg);
        if (onShowToast) {
          onShowToast('Koneksi Server Sedang Sibuk', busyMsg);
        }
      } else {
        const msg = err?.message || 'Email/Username atau password salah';
        setErrorKind('auth');
        setErrorMessage(msg);
        if (onShowToast) {
          onShowToast('Access Denied', msg);
        }
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div
      className={`${
        theme === 'dark' ? 'dark' : 'gm-daylight-canvas'
      } gm-login-canvas min-h-screen flex flex-col font-sans selection:bg-[var(--theme-primary)] selection:text-white relative overflow-hidden gm-surface`}
    >
      {/* Theme-Harmonized Ambient Hero Background Motifs (Zero-Layout-Shift Inline SVG) */}
      <FluidSilkWavePattern variant="hero" className="absolute inset-0 z-0" />
      <ModularEcosystemPattern
        variant="corner-cluster"
        withAmberAccent
        className="absolute -bottom-10 -left-10 w-64 sm:w-80 h-64 sm:h-80 z-0"
      />
      <ModularEcosystemPattern
        variant="corner-cluster"
        withAmberAccent
        className="absolute top-14 -right-12 w-56 sm:w-72 h-56 sm:h-72 rotate-180 z-0"
      />

      {/* Minimal Top Bar */}
      <header className="gm-login-topbar relative h-16 border-b backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-4 z-10 gm-chrome-surface">
        {enableB2BAndStorefrontPortal ? (
          <button
            type="button"
            onClick={onReturnToStorefront}
            className="inline-flex items-center gap-2 min-h-[40px] px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-[var(--theme-text-primary)] hover:bg-[var(--theme-accent-soft)] transition-colors cursor-pointer group whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 gm-theme-link group-hover:-translate-x-0.5 transition-transform" />
            <span>Exit to Customer Storefront</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="gm-brand-logo-frame p-0.5 rounded-lg shrink-0 flex items-center justify-center">
              <GroceBrandEmblem size="xs" />
            </div>
            <span className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--theme-text-primary)] whitespace-nowrap truncate">
              {footerCompanyName}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          className="gm-shell-control min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0"
          title={isLight ? 'Switch to Dark Mode' : 'Switch to Clean Light Mode'}
          aria-label="Toggle theme"
        >
          {isLight ? (
            <Moon className="w-4 h-4 text-[var(--theme-text-primary)]" />
          ) : (
            <Sun className="w-4 h-4 text-amber-400" />
          )}
        </button>
      </header>

      {/* Centered Enterprise Sign-In Container */}
      <main className="relative flex-1 min-h-[calc(100vh-64px)] flex flex-col items-center justify-center px-4 sm:px-6 py-8 z-10">
        <div className="w-full max-w-[440px] mx-auto">
          <div className="gm-login-card relative overflow-hidden backdrop-blur-md border rounded-2xl p-6 sm:p-8 gm-surface-card">
            {/* Crisp 3px Theme-Synchronized Top Brand Accent Bar */}
            <div
              aria-hidden="true"
              className="gm-login-accent-bar absolute top-0 inset-x-0 h-[3px]"
            />
            {/* Delicate Geometric Corner Watermark inside Card Header */}
            <ModularEcosystemPattern
              variant="header-watermark"
              className="absolute top-0 right-0 w-44 h-24 z-0"
            />

            {/* Company Identity Header */}
            <div className="relative z-10 flex items-center gap-3.5 pb-6 mb-6 border-b border-[var(--theme-border)]">
              {safeLogoUrl && !logoLoadFailed ? (
                <div className="gm-brand-logo-frame w-11 h-11 rounded-xl p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={safeLogoUrl}
                    alt={activeCompanyName}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadFailed(true)}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="gm-brand-logo-frame p-1 rounded-xl shrink-0 flex items-center justify-center">
                  <GroceBrandEmblem size="md" />
                </div>
              )}

              <div className="min-w-0">
                <h1 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-[var(--theme-text-primary)] truncate">
                  {activeCompanyName}
                </h1>
                <p className="text-[13px] text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                  Masuk ke ruang kerja operasional perusahaan
                </p>
              </div>
            </div>

            {/* Operational Lock Notice */}
            {governanceBanner && (
              <div className="mb-5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 text-[13px] text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{governanceBanner}</span>
              </div>
            )}

            {/* Inline Login Error Alert */}
            {errorMessage && (
              <div
                role="alert"
                className={
                  errorKind === 'server_busy'
                    ? 'mb-5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-[13px] text-amber-900 dark:text-amber-100'
                    : 'mb-5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-[13px] text-rose-800 dark:text-rose-200'
                }
              >
                {errorKind === 'server_busy' ? (
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <span className="font-semibold block">
                    {errorKind === 'server_busy'
                      ? 'Koneksi Server Sedang Sibuk / Cold Start'
                      : 'Autentikasi Ditolak'}
                  </span>
                  <span
                    className={
                      errorKind === 'server_busy'
                        ? 'text-amber-800 dark:text-amber-200 text-[12.5px] leading-snug block mt-0.5'
                        : 'text-rose-700 dark:text-rose-300 text-[12.5px] leading-snug block mt-0.5'
                    }
                  >
                    {errorMessage}
                  </span>
                </div>
              </div>
            )}

            {/* Sign-In Form */}
            <form onSubmit={handleExecuteLogin} className="relative z-10 space-y-4">
              <div>
                <label
                  htmlFor="admin-login-identifier"
                  className="block text-[13px] font-semibold text-[var(--theme-text-primary)] mb-1.5"
                >
                  Email atau Username
                </label>
                <input
                  id="admin-login-identifier"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="Masukkan email atau username..."
                  className="gm-login-input w-full h-11 rounded-lg border px-3.5 text-[14px] placeholder:text-[var(--theme-text-muted)]/75 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-[13px] font-semibold text-[var(--theme-text-primary)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Masukkan password..."
                    className="gm-login-input w-full h-11 rounded-lg border pl-3.5 pr-11 text-[14px] placeholder:text-[var(--theme-text-muted)]/75 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-[var(--theme-text-muted)] hover:text-[var(--theme-text-primary)] transition-colors cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthenticating}
                className="gm-login-submit w-full h-11 mt-5 rounded-lg text-[14px] font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAuthenticating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Memverifikasi Akun...</span>
                  </>
                ) : errorKind === 'server_busy' ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Coba Masuk Lagi</span>
                  </>
                ) : (
                  <span>Masuk ke Sistem</span>
                )}
              </button>

              {isAuthenticating && isSlowPending && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-center text-[12.5px] text-[var(--theme-text-muted)] flex items-center justify-center gap-1.5 pt-1"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  <span>Menyiapkan ruang kerja &amp; koneksi database...</span>
                </p>
              )}
            </form>
          </div>

          <p className="mt-5 text-center text-[12px] text-[var(--theme-text-muted)]">
            © 2026 {footerCompanyName} · Internal Enterprise Access
          </p>
        </div>
      </main>
    </div>
  );
};
