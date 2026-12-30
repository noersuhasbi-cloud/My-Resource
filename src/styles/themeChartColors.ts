import { useMemo } from 'react';
import type { ErpThemeId } from '../types/index.ts';
import { DEFAULT_ERP_THEME, useTheme } from '../context/ThemeContext';

export interface ThemeChartPalette {
  /** Primary bar / series / active focus fill */
  primary: string;
  /** Secondary deeper shade for gradients, headings, or dual-series comparisons */
  secondary: string;
  /** Bright highlight accent for dark surfaces, secondary series, or SVG strokes */
  accent: string;
  /** Soft tinted fill for chart bands, progress tracks, and light highlight containers */
  softFill: string;
  /** Progress bar track background in light mode */
  trackBg: string;
  /** Progress bar track background in dark mode */
  trackBgDark: string;
  /** Subtle chart gridline color in light mode */
  gridLine: string;
  /** Subtle chart gridline color in dark mode */
  gridLineDark: string;
  /** Tooltip background surface */
  tooltipBg: string;
  /** Tooltip foreground text */
  tooltipText: string;
  /** 5-stop categorical series palette (never conflicts with semantic red/amber/green alerts) */
  series: readonly [string, string, string, string, string];
}

export const THEME_CHART_COLORS: Record<ErpThemeId, ThemeChartPalette> = {
  'emerald-night': {
    primary: '#0F7D55',
    secondary: '#0B4534',
    accent: '#5ED6A0',
    softFill: '#DCFBE9',
    trackBg: '#E2F3EC',
    trackBgDark: 'rgba(15, 125, 85, 0.24)',
    gridLine: '#D5EAE1',
    gridLineDark: 'rgba(94, 214, 160, 0.16)',
    tooltipBg: '#0B4534',
    tooltipText: '#ECFDF5',
    series: ['#0F7D55', '#10B981', '#0B4534', '#5ED6A0', '#0D9488'],
  },
  'ocean-holst': {
    primary: '#0F5E83',
    secondary: '#0A3C55',
    accent: '#4FB3DA',
    softFill: '#E1F2FA',
    trackBg: '#DFEEF7',
    trackBgDark: 'rgba(15, 94, 131, 0.28)',
    gridLine: '#CFE5F3',
    gridLineDark: 'rgba(79, 179, 218, 0.18)',
    tooltipBg: '#0A3C55',
    tooltipText: '#F0F9FF',
    series: ['#0F5E83', '#1786B4', '#0A3C55', '#4FB3DA', '#0284C7'],
  },
  'glacier-mint': {
    primary: '#1A8C9C',
    secondary: '#0B3A52',
    accent: '#4CCFC0',
    softFill: '#DCF7EE',
    trackBg: '#D8F3EC',
    trackBgDark: 'rgba(26, 140, 156, 0.28)',
    gridLine: '#C8ECE2',
    gridLineDark: 'rgba(76, 207, 192, 0.18)',
    tooltipBg: '#0B3A52',
    tooltipText: '#EEFFF9',
    series: ['#1A8C9C', '#4CCFC0', '#0B3A52', '#2DD4BF', '#0E7490'],
  },
  'persimmon-teal': {
    primary: '#117C82',
    secondary: '#063B44',
    accent: '#FFC58F',
    softFill: '#E6F5F1',
    trackBg: '#DFEEEB',
    trackBgDark: 'rgba(17, 124, 130, 0.28)',
    gridLine: '#D3E6E3',
    gridLineDark: 'rgba(124, 196, 176, 0.18)',
    tooltipBg: '#063B44',
    tooltipText: '#F0FDFA',
    series: ['#117C82', '#7CC4B0', '#063B44', '#E89552', '#0F766E'],
  },
  'alpine-dusk': {
    primary: '#35427F',
    secondary: '#101B3A',
    accent: '#7D5BA8',
    softFill: '#EDE9F8',
    trackBg: '#E6E3F2',
    trackBgDark: 'rgba(53, 66, 127, 0.30)',
    gridLine: '#DFDCEB',
    gridLineDark: 'rgba(125, 91, 168, 0.22)',
    tooltipBg: '#101B3A',
    tooltipText: '#F1F5F9',
    series: ['#35427F', '#7D5BA8', '#101B3A', '#B87BA8', '#4F46E5'],
  },
};

export function getThemeChartColors(themeId: ErpThemeId): ThemeChartPalette {
  return THEME_CHART_COLORS[themeId] ?? THEME_CHART_COLORS[DEFAULT_ERP_THEME];
}

/**
 * Reactive hook for JS/SVG charts, progress bars, and data visualizations.
 * Subscribes purely to ThemeContext (zero API requests, zero component state reset).
 */
export function useThemeChartColors(): ThemeChartPalette {
  const { themeId } = useTheme();
  return useMemo(() => getThemeChartColors(themeId), [themeId]);
}
