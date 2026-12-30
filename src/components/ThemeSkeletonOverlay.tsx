import React from 'react';
import { getErpThemeMeta, useTheme } from '../context/ThemeContext';
import { useDarkMode } from '../context/DarkModeContext';

/**
 * Zero-State-Loss Skeleton Handoff Overlay.
 * Masks the brief CSS variable repaint when switching ERP palettes without
 * unmounting any mounted React tree (preserving POS cart, forms, and open modals).
 */
export const ThemeSkeletonOverlay: React.FC = () => {
  const { isTransitioning, transitionTargetTheme } = useTheme();
  const { theme } = useDarkMode();
  const isDark = theme === 'dark';

  if (!transitionTargetTheme && !isTransitioning) {
    return null;
  }

  const targetMeta = transitionTargetTheme ? getErpThemeMeta(transitionTargetTheme) : null;
  const sidebarBg = targetMeta?.swatches.sidebar ?? 'var(--theme-sidebar-bg)';
  const surfaceBg = isDark ? '#06100D' : (targetMeta?.swatches.surface ?? 'var(--theme-surface)');
  const cardBg = isDark ? '#0B1714' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.08)' : (targetMeta?.swatches.border ?? 'var(--theme-border)');
  const accentCol = targetMeta?.swatches.primary ?? 'var(--theme-primary)';
  const isLightSidebar = Boolean(targetMeta?.isLightSidebar);

  return (
    <div
      data-theme-skeleton-overlay="true"
      aria-hidden="true"
      className={`fixed inset-0 z-[120] pointer-events-none select-none print:hidden gm-no-print-theme-ui transition-opacity duration-150 ease-out flex ${
        isTransitioning ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ backgroundColor: surfaceBg }}
    >
      {/* Left Sidebar Skeleton Column (Desktop) */}
      <div
        className="hidden lg:flex flex-col w-[264px] shrink-0 h-full border-r p-3.5 gap-3"
        style={{
          backgroundColor: sidebarBg,
          borderColor: isLightSidebar ? borderCol : 'rgba(255,255,255,0.1)',
        }}
      >
        <div className="flex items-center gap-2.5 h-[42px]">
          <div
            className="w-8 h-8 rounded-lg gm-theme-skeleton-shimmer"
            style={{ backgroundColor: accentCol }}
          />
          <div className="flex-1 space-y-1.5">
            <div
              className="h-3 w-28 rounded gm-theme-skeleton-shimmer"
              style={{ backgroundColor: isLightSidebar ? '#CBD5E1' : 'rgba(255,255,255,0.22)' }}
            />
            <div
              className="h-2 w-20 rounded gm-theme-skeleton-shimmer"
              style={{ backgroundColor: isLightSidebar ? '#E2E8F0' : 'rgba(255,255,255,0.12)' }}
            />
          </div>
        </div>

        <div
          className="h-8 rounded-lg gm-theme-skeleton-shimmer"
          style={{ backgroundColor: isLightSidebar ? '#F1F5F9' : 'rgba(255,255,255,0.08)' }}
        />

        <div className="space-y-2 mt-1">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-8 rounded-lg gm-theme-skeleton-shimmer"
              style={{
                backgroundColor:
                  idx === 0
                    ? accentCol
                    : isLightSidebar
                      ? '#E2E8F0'
                      : 'rgba(255,255,255,0.09)',
                opacity: idx === 0 ? 0.85 : 0.65,
              }}
            />
          ))}
        </div>
      </div>

      {/* Main Content Workspace Skeleton */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* 50px Top Utility Header Skeleton */}
        <div
          className="h-[50px] shrink-0 border-b px-4 flex items-center justify-between gap-3"
          style={{ backgroundColor: cardBg, borderColor: borderCol }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="h-4 w-36 rounded gm-theme-skeleton-shimmer"
              style={{ backgroundColor: borderCol }}
            />
            <div
              className="hidden sm:block h-6 w-28 rounded-lg gm-theme-skeleton-shimmer"
              style={{ backgroundColor: borderCol }}
            />
          </div>
          <div className="flex items-center gap-2">
            <div
              className="h-7 w-24 rounded-lg gm-theme-skeleton-shimmer"
              style={{ backgroundColor: accentCol, opacity: 0.35 }}
            />
            <div
              className="h-7 w-7 rounded-lg gm-theme-skeleton-shimmer"
              style={{ backgroundColor: borderCol }}
            />
            <div
              className="h-7 w-7 rounded-lg gm-theme-skeleton-shimmer"
              style={{ backgroundColor: borderCol }}
            />
          </div>
        </div>

        {/* Workspace Canvas Skeleton */}
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[0, 1, 2, 3].map((cardIdx) => (
              <div
                key={cardIdx}
                className="h-24 rounded-xl border p-3.5 flex flex-col justify-between"
                style={{ backgroundColor: cardBg, borderColor: borderCol }}
              >
                <div
                  className="h-2.5 w-24 rounded gm-theme-skeleton-shimmer"
                  style={{ backgroundColor: borderCol }}
                />
                <div
                  className="h-6 w-32 rounded gm-theme-skeleton-shimmer"
                  style={{ backgroundColor: cardIdx === 0 ? accentCol : borderCol, opacity: cardIdx === 0 ? 0.45 : 0.85 }}
                />
              </div>
            ))}
          </div>

          <div
            className="flex-1 min-h-[280px] rounded-xl border p-4 space-y-3"
            style={{ backgroundColor: cardBg, borderColor: borderCol }}
          >
            <div className="flex items-center justify-between">
              <div
                className="h-4 w-44 rounded gm-theme-skeleton-shimmer"
                style={{ backgroundColor: borderCol }}
              />
              <div
                className="h-7 w-28 rounded-lg gm-theme-skeleton-shimmer"
                style={{ backgroundColor: accentCol, opacity: 0.4 }}
              />
            </div>
            {[0, 1, 2, 3, 4].map((rowIdx) => (
              <div
                key={rowIdx}
                className="h-10 rounded-lg gm-theme-skeleton-shimmer"
                style={{ backgroundColor: borderCol, opacity: 0.55 - rowIdx * 0.06 }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
