import { useMemo } from 'react';
import type { ErpThemeId } from '../types/index.ts';
import { DEFAULT_ERP_THEME, useTheme } from '../context/ThemeContext';
import { useDarkMode, type ThemeMode } from '../context/DarkModeContext';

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
  /** Axis tick / label text in light mode */
  axisLabel: string;
  /** Axis tick / label text in dark mode */
  axisLabelDark: string;
  /** Tooltip background surface in light mode */
  tooltipBg: string;
  /** Tooltip background surface in dark mode */
  tooltipBgDark: string;
  /** Tooltip border color in light mode */
  tooltipBorder: string;
  /** Tooltip border color in dark mode */
  tooltipBorderDark: string;
  /** Tooltip foreground text */
  tooltipText: string;
  /** Resolved active-mode gridline color (auto-switches on Light <-> Dark) */
  activeGridLine: string;
  /** Resolved active-mode track background (auto-switches on Light <-> Dark) */
  activeTrackBg: string;
  /** Resolved active-mode axis label color (auto-switches on Light <-> Dark) */
  activeAxisLabel: string;
  /** Resolved active-mode tooltip background (auto-switches on Light <-> Dark) */
  activeTooltipBg: string;
  /** Resolved active-mode tooltip border (auto-switches on Light <-> Dark) */
  activeTooltipBorder: string;
  /** 5-stop categorical series palette (never conflicts with semantic red/amber/green alerts) */
  series: readonly [string, string, string, string, string];
}

type ThemeChartBasePalette = Omit<
  ThemeChartPalette,
  'activeGridLine' | 'activeTrackBg' | 'activeAxisLabel' | 'activeTooltipBg' | 'activeTooltipBorder'
>;

const BASE_THEME_CHART_COLORS: Record<ErpThemeId, ThemeChartBasePalette> = {
  'emerald-night': {
    primary: '#0F7D55',
    secondary: '#0B4534',
    accent: '#5ED6A0',
    softFill: '#DCFBE9',
    trackBg: '#E2F3EC',
    trackBgDark: 'rgba(15, 125, 85, 0.24)',
    gridLine: '#D5EAE1',
    gridLineDark: 'rgba(94, 214, 160, 0.16)',
    axisLabel: '#475569',
    axisLabelDark: '#94A3B8',
    tooltipBg: '#0B4534',
    tooltipBgDark: '#0C241C',
    tooltipBorder: '#16654B',
    tooltipBorderDark: '#1C4435',
    tooltipText: '#F1F5F9',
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
    axisLabel: '#475569',
    axisLabelDark: '#94A3B8',
    tooltipBg: '#0A3C55',
    tooltipBgDark: '#0B2435',
    tooltipBorder: '#165273',
    tooltipBorderDark: '#193C54',
    tooltipText: '#F1F5F9',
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
    axisLabel: '#475569',
    axisLabelDark: '#94A3B8',
    tooltipBg: '#0B3A52',
    tooltipBgDark: '#0C2633',
    tooltipBorder: '#165A6E',
    tooltipBorderDark: '#194554',
    tooltipText: '#F1F5F9',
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
    axisLabel: '#475569',
    axisLabelDark: '#94A3B8',
    tooltipBg: '#063B44',
    tooltipBgDark: '#0C282E',
    tooltipBorder: '#115863',
    tooltipBorderDark: '#1B464F',
    tooltipText: '#F1F5F9',
    series: ['#117C82', '#7CC4B0', '#063B44', '#E89552', '#0F766E'],
  },
  'alpine-dusk': {
    primary: '#35427F',
    secondary: '#101B3A',
    accent: '#A78BFA',
    softFill: '#EDE9F8',
    trackBg: '#E6E3F2',
    trackBgDark: 'rgba(91, 107, 192, 0.30)',
    gridLine: '#DFDCEB',
    gridLineDark: 'rgba(167, 139, 250, 0.22)',
    axisLabel: '#475569',
    axisLabelDark: '#94A3B8',
    tooltipBg: '#101B3A',
    tooltipBgDark: '#131B38',
    tooltipBorder: '#283561',
    tooltipBorderDark: '#283561',
    tooltipText: '#F1F5F9',
    series: ['#35427F', '#7D5BA8', '#5B6BC0', '#B87BA8', '#4F46E5'],
  },
};

const DARK_MODE_PRIMARY_MAP: Record<ErpThemeId, string> = {
  'emerald-night': '#149A6A',
  'ocean-holst': '#1D8EC2',
  'glacier-mint': '#22A6B3',
  'persimmon-teal': '#189AA1',
  'alpine-dusk': '#5B6BC0',
};

function resolvePalette(
  themeId: ErpThemeId,
  base: ThemeChartBasePalette,
  mode: ThemeMode
): ThemeChartPalette {
  const isDark = mode === 'dark';
  const resolvedPrimary = isDark ? DARK_MODE_PRIMARY_MAP[themeId] : base.primary;
  return {
    ...base,
    primary: resolvedPrimary,
    series: isDark
      ? ([resolvedPrimary, base.series[1], base.accent, base.series[3], base.series[4]] as const)
      : base.series,
    activeGridLine: isDark ? base.gridLineDark : base.gridLine,
    activeTrackBg: isDark ? base.trackBgDark : base.trackBg,
    activeAxisLabel: isDark ? base.axisLabelDark : base.axisLabel,
    activeTooltipBg: isDark ? base.tooltipBgDark : base.tooltipBg,
    activeTooltipBorder: isDark ? base.tooltipBorderDark : base.tooltipBorder,
  };
}

export const THEME_CHART_COLORS: Record<ErpThemeId, ThemeChartPalette> = {
  'emerald-night': resolvePalette('emerald-night', BASE_THEME_CHART_COLORS['emerald-night'], 'light'),
  'ocean-holst': resolvePalette('ocean-holst', BASE_THEME_CHART_COLORS['ocean-holst'], 'light'),
  'glacier-mint': resolvePalette('glacier-mint', BASE_THEME_CHART_COLORS['glacier-mint'], 'light'),
  'persimmon-teal': resolvePalette('persimmon-teal', BASE_THEME_CHART_COLORS['persimmon-teal'], 'light'),
  'alpine-dusk': resolvePalette('alpine-dusk', BASE_THEME_CHART_COLORS['alpine-dusk'], 'light'),
};

export function getThemeChartColors(
  themeId: ErpThemeId,
  mode: ThemeMode = 'light'
): ThemeChartPalette {
  const resolvedId = themeId in BASE_THEME_CHART_COLORS ? themeId : DEFAULT_ERP_THEME;
  const base = BASE_THEME_CHART_COLORS[resolvedId];
  return resolvePalette(resolvedId, base, mode);
}

/**
 * Reactive hook for JS/SVG charts, progress bars, and data visualizations.
 * Subscribes purely to ThemeContext + DarkModeContext (zero API requests, zero component state reset).
 */
export function useThemeChartColors(): ThemeChartPalette {
  const { themeId } = useTheme();
  const { theme: colorMode } = useDarkMode();
  return useMemo(() => getThemeChartColors(themeId, colorMode), [themeId, colorMode]);
}
