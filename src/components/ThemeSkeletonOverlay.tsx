import React from 'react';
import { getErpThemeMeta, useTheme } from '../context/ThemeContext';
import { useDarkMode } from '../context/DarkModeContext';

/**
 * Zero-State-Loss 240ms GPU Diagonal Skeleton Handoff Sheen Overlay.
 * Fires on BOTH palette switches and Light/Dark toggles using strictly
 * composited properties (`transform: translate3d()` + `opacity`) so mounted
 * POS carts, form inputs, and modals keep 100% of their live state with zero jank.
 */
export const ThemeSkeletonOverlay: React.FC = () => {
  const { isTransitioning, transitionTargetTheme, sheenKey, activeThemeMeta } = useTheme();
  const { isDarkMode } = useDarkMode();

  if (!transitionTargetTheme && !isTransitioning) {
    return null;
  }

  const targetMeta = transitionTargetTheme
    ? getErpThemeMeta(transitionTargetTheme)
    : activeThemeMeta;

  const accentColor = targetMeta.swatches.accent;
  const primaryColor = targetMeta.swatches.primary;

  return (
    <div
      data-theme-skeleton-overlay="true"
      aria-hidden="true"
      className={`fixed inset-0 z-[120] pointer-events-none select-none overflow-hidden print:hidden gm-no-print-theme-ui transition-opacity duration-200 ease-out ${
        isTransitioning ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Subtle full-viewport atmospheric wash tuned to target theme accent */}
      <div
        className="absolute inset-0"
        style={{
          background: isDarkMode
            ? `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${primaryColor} 18%, transparent) 0%, transparent 72%)`
            : `radial-gradient(circle at 50% 42%, var(--theme-accent-soft, color-mix(in srgb, ${accentColor} 16%, transparent)) 0%, transparent 72%)`,
          opacity: isDarkMode ? 0.5 : 0.42,
        }}
      />

      {/* Silky 240ms GPU-composited diagonal sheen ribbon (translate3d + opacity only) */}
      <div
        key={sheenKey}
        className="gm-theme-sheen-beam absolute -top-[20vh] left-0 w-[56vw] min-w-[340px] h-[140vh]"
        style={{
          background: isDarkMode
            ? `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${accentColor} 18%, transparent) 38%, color-mix(in srgb, ${primaryColor} 28%, transparent) 52%, color-mix(in srgb, ${accentColor} 14%, transparent) 66%, transparent 100%)`
            : `linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--theme-accent-soft, ${accentColor}) 44%, transparent) 34%, color-mix(in srgb, ${accentColor} 32%, rgba(255,255,255,0.68)) 50%, color-mix(in srgb, ${primaryColor} 16%, transparent) 66%, transparent 100%)`,
        }}
      />
    </div>
  );
};
