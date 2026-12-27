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
  Eye,
  EyeOff,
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [governanceBanner, setGovernanceBanner] = useState<string | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState<boolean>(false);

  const safeLogoUrl = isSafeLogoUrl(companyBranding?.logoUrl);
  const activeCompanyName = companyBranding?.companyName?.trim() || 'GroceMart ERP & POS Suite';
  const footerCompanyName = companyBranding?.companyName?.trim() || 'GroceMart ERP';

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [safeLogoUrl]);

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
      setErrorMessage('Masukkan email atau username beserta password Anda.');
      return;
    }

    setErrorMessage(null);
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
      const msg = err?.message || 'Email/Username atau password salah';
      setErrorMessage(msg);
      if (onShowToast) {
        onShowToast('Access Denied', msg);
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div
      className={`${
        theme === 'dark' ? 'dark bg-[#060D0B] text-emerald-50' : 'bg-[#F4F8F6] text-[#0F241D] gm-daylight-canvas'
      } min-h-screen flex flex-col font-sans selection:bg-[#0A4D3C] selection:text-white relative overflow-hidden gm-surface`}
    >
      {/* Botanical Precision Hero Showcase Background Motifs (Zero-Layout-Shift Inline SVG) */}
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
      <header className="relative h-16 border-b border-[#DCEBE3] dark:border-emerald-400/15 bg-white/90 dark:bg-[#0C1714]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-4 z-10 gm-chrome-surface">
        {enableB2BAndStorefrontPortal ? (
          <button
            type="button"
            onClick={onReturnToStorefront}
            className="inline-flex items-center gap-2 min-h-[40px] px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-[#0F241D] dark:text-emerald-100/85 hover:text-[#0A4D3C] dark:hover:text-emerald-200 hover:bg-[#E6F4EE]/80 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer group whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#0A4D3C] dark:text-emerald-400 group-hover:-translate-x-0.5 transition-transform" />
            <span>Exit to Customer Storefront</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <GroceBrandEmblem size="xs" />
            <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#0F241D] dark:text-emerald-50 whitespace-nowrap truncate">
              {footerCompanyName}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#060D0B] text-[#0F241D] dark:text-amber-400 hover:bg-[#E6F4EE] dark:hover:bg-emerald-950/70 transition-colors cursor-pointer shrink-0"
          title={isLight ? 'Switch to Dark Mode' : 'Switch to Clean Light Mode'}
          aria-label="Toggle theme"
        >
          {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </header>

      {/* Centered Enterprise Sign-In Container */}
      <main className="relative flex-1 min-h-[calc(100vh-64px)] flex flex-col items-center justify-center px-4 sm:px-6 py-8 z-10">
        <div className="w-full max-w-[440px] mx-auto">
          <div className="relative overflow-hidden bg-white/95 dark:bg-[#0C1714]/95 backdrop-blur-md border border-[#D8E8E0] dark:border-emerald-400/15 rounded-2xl shadow-[0_12px_36px_-8px_rgba(10,77,60,0.12)] dark:shadow-[0_18px_48px_-8px_rgba(0,0,0,0.65)] p-6 sm:p-8 gm-surface-card">
            {/* Crisp 3px Emerald-to-Teal Top Brand Accent Bar */}
            <div
              aria-hidden="true"
              className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-[#0A4D3C] via-[#10B981] to-[#0D9488]"
            />
            {/* Delicate Geometric Corner Watermark inside Card Header */}
            <ModularEcosystemPattern
              variant="header-watermark"
              className="absolute top-0 right-0 w-44 h-24 z-0"
            />

            {/* Company Identity Header */}
            <div className="relative z-10 flex items-center gap-3.5 pb-6 mb-6 border-b border-[#DCEBE3] dark:border-emerald-400/15">
              {safeLogoUrl && !logoLoadFailed ? (
                <div className="w-11 h-11 rounded-xl border border-[#D8E8E0] dark:border-emerald-400/20 bg-white dark:bg-[#060D0B] p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                  <img
                    src={safeLogoUrl}
                    alt={activeCompanyName}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadFailed(true)}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <GroceBrandEmblem size="lg" />
              )}

              <div className="min-w-0">
                <h1 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-[#0F241D] dark:text-emerald-50 truncate">
                  {activeCompanyName}
                </h1>
                <p className="text-[13px] text-[#4B635B] dark:text-emerald-100/65 mt-0.5 leading-snug">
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
                className="mb-5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-[13px] text-rose-800 dark:text-rose-200"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <span className="font-semibold block">Autentikasi Ditolak</span>
                  <span className="text-rose-700 dark:text-rose-300 text-[12.5px] leading-snug block mt-0.5">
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
                  className="block text-[13px] font-semibold text-[#0F241D] dark:text-emerald-100 mb-1.5"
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
                  className="w-full h-11 rounded-lg bg-white dark:bg-[#060D0B] border border-[#C9DDD3] dark:border-emerald-400/20 px-3.5 text-[14px] text-[#0F241D] dark:text-emerald-50 placeholder-[#5F776F] dark:placeholder-emerald-200/40 focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/25 dark:focus:ring-emerald-400/30 focus:border-[#0A4D3C] dark:focus:border-emerald-400 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-[13px] font-semibold text-[#0F241D] dark:text-emerald-100 mb-1.5"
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
                    className="w-full h-11 rounded-lg bg-white dark:bg-[#060D0B] border border-[#C9DDD3] dark:border-emerald-400/20 pl-3.5 pr-11 text-[14px] text-[#0F241D] dark:text-emerald-50 placeholder-[#5F776F] dark:placeholder-emerald-200/40 focus:outline-none focus:ring-2 focus:ring-[#0A4D3C]/25 dark:focus:ring-emerald-400/30 focus:border-[#0A4D3C] dark:focus:border-emerald-400 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-[#5F776F] hover:text-[#0F241D] dark:text-emerald-200/60 dark:hover:text-emerald-100 transition-colors cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthenticating}
                className="w-full h-11 mt-5 rounded-lg bg-gradient-to-r from-[#0A4D3C] to-[#117A5E] hover:from-[#0D624C] hover:to-[#10B981] dark:from-[#0E7A5C] dark:to-[#10B981] dark:hover:from-[#108F6B] dark:hover:to-[#34D399] text-white text-[14px] font-semibold shadow-[0_6px_18px_-4px_rgba(10,77,60,0.4)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAuthenticating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Memverifikasi Akun...</span>
                  </>
                ) : (
                  <span>Masuk ke Sistem</span>
                )}
              </button>
            </form>
          </div>

          <p className="mt-5 text-center text-[12px] text-gray-500 dark:text-slate-500">
            © 2026 {footerCompanyName} · Internal Enterprise Access
          </p>
        </div>
      </main>
    </div>
  );
};
