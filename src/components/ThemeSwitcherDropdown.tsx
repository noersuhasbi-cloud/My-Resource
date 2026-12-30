import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { useTheme, type ErpThemeMeta } from '../context/ThemeContext';
import { useDarkMode } from '../context/DarkModeContext';
import type { ErpThemeId } from '../types/index.ts';

interface ThemeSwatchProps {
  theme: ErpThemeMeta;
  isDark?: boolean;
  size?: 'sm' | 'md';
}

const getThemeGradientCss = (theme: ErpThemeMeta, isDark: boolean): string => {
  const sidebarColor = isDark && theme.id === 'glacier-mint' ? '#07222F' : theme.swatches.sidebar;
  return `linear-gradient(135deg, ${sidebarColor} 0%, ${theme.swatches.primary} 54%, ${theme.swatches.accent} 100%)`;
};

const ThemeGradientOrb: React.FC<{ theme: ErpThemeMeta; isDark?: boolean }> = ({
  theme,
  isDark = false,
}) => (
  <span
    aria-hidden="true"
    className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15 dark:border-white/25 shadow-xs"
    style={{ background: getThemeGradientCss(theme, isDark) }}
  />
);

const ThemeGradientStrip: React.FC<ThemeSwatchProps> = ({ theme, isDark = false }) => {
  const sidebarColor = isDark && theme.id === 'glacier-mint' ? '#07222F' : theme.swatches.sidebar;
  return (
    <span
      aria-hidden="true"
      className="w-10 h-6 rounded-md inline-flex flex-col overflow-hidden border border-black/15 dark:border-white/20 shrink-0 shadow-xs"
    >
      <span
        className="w-full h-[68%]"
        style={{ background: getThemeGradientCss(theme, isDark) }}
      />
      <span className="w-full h-[32%] flex">
        <span className="w-1/3 h-full" style={{ backgroundColor: sidebarColor }} />
        <span className="w-1/3 h-full" style={{ backgroundColor: theme.swatches.primary }} />
        <span className="w-1/3 h-full" style={{ backgroundColor: theme.swatches.accent }} />
      </span>
    </span>
  );
};

export const ThemeSwitcherDropdown: React.FC = () => {
  const { themeId, activeThemeMeta, themes, setTheme, isSaving } = useTheme();
  const { theme } = useDarkMode();
  const isLight = theme === 'light';

  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 276;
    const viewportPadding = 12;
    const desiredLeft = rect.right - menuWidth;
    const clampedLeft = Math.max(
      viewportPadding,
      Math.min(desiredLeft, window.innerWidth - menuWidth - viewportPadding)
    );
    const desiredTop = rect.bottom + 6;
    setMenuPosition({ top: desiredTop, left: clampedLeft });
  }, []);

  const openMenu = useCallback(() => {
    updateMenuPosition();
    const activeIdx = themes.findIndex((t) => t.id === themeId);
    setFocusedIndex(activeIdx >= 0 ? activeIdx : 0);
    setIsOpen(true);
  }, [themeId, themes, updateMenuPosition]);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setFocusedIndex(-1);
  }, []);

  const handleSelectTheme = useCallback(
    (nextId: ErpThemeId) => {
      setTheme(nextId, { persist: true });
      closeMenu();
      triggerRef.current?.focus();
    },
    [setTheme, closeMenu]
  );

  // Close on outside click, Escape key, or viewport scroll/resize recalculation
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev < 0 ? 0 : (prev + 1) % themes.length;
          optionRefs.current[next]?.focus();
          return next;
        });
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev <= 0 ? themes.length - 1 : prev - 1;
          optionRefs.current[next]?.focus();
          return next;
        });
      }
    };

    const handleReposition = () => updateMenuPosition();

    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, closeMenu, themes.length, updateMenuPosition]);

  // Focus active item when menu opens
  useEffect(() => {
    if (isOpen && focusedIndex >= 0) {
      const raf = window.requestAnimationFrame(() => {
        optionRefs.current[focusedIndex]?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isOpen, focusedIndex]);

  return (
    <div data-theme-switcher="true" className="relative shrink-0 print:hidden gm-no-print-theme-ui">
      <button
        ref={triggerRef}
        type="button"
        data-testid="header-theme-switcher"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Workspace theme: ${activeThemeMeta.name}`}
        title={`Theme: ${activeThemeMeta.name} — ${activeThemeMeta.tagline}`}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        className="gm-theme-switcher-pill h-8 px-2.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <ThemeGradientOrb theme={activeThemeMeta} isDark={!isLight} />
        <span className="hidden xl:inline text-[11px] font-semibold tracking-tight max-w-[78px] 2xl:max-w-[96px] truncate">
          {activeThemeMeta.name}
        </span>
        <ChevronDown
          className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPosition &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Select ERP Workspace Theme"
            data-theme-switcher="true"
            data-testid="header-theme-menu"
            style={{ top: menuPosition.top, left: menuPosition.left }}
            className={`gm-theme-dropdown-enter fixed z-[90] w-[276px] rounded-xl border border-[var(--theme-border)] bg-[var(--theme-card-bg)] text-[var(--theme-text-primary)] p-1.5 print:hidden gm-no-print-theme-ui ${
              isLight ? 'shadow-xl shadow-slate-900/12' : 'shadow-2xl shadow-black/60'
            }`}
          >
            <div className="px-2.5 pt-1.5 pb-2 mb-1 border-b border-[var(--theme-border)] flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-tight">
                <Palette className="w-3.5 h-3.5 gm-shell-accent-text" />
                Workspace Theme
              </span>
              {isSaving ? (
                <span className="text-[10px] opacity-65">Saving...</span>
              ) : (
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--theme-text-muted)]">
                  {isLight ? 'Light' : 'Dark'}
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              {themes.map((item, idx) => {
                const isSelected = item.id === themeId;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-testid={`theme-option-${item.id}`}
                    onClick={() => handleSelectTheme(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors duration-150 cursor-pointer outline-none ${
                      isSelected
                        ? 'bg-[var(--theme-accent-soft)] text-[var(--theme-text-primary)] ring-1 ring-[var(--theme-border)]'
                        : 'hover:bg-[var(--theme-card-elevated)] focus:bg-[var(--theme-card-elevated)] text-[var(--theme-text-primary)]'
                    }`}
                  >
                    <ThemeGradientStrip theme={item} isDark={!isLight} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold leading-tight truncate">
                        {item.name}
                      </span>
                      <span className="block text-[10.5px] leading-tight mt-0.5 truncate text-[var(--theme-text-muted)]">
                        {item.tagline}
                      </span>
                    </span>
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: isLight ? item.swatches.primary : item.swatches.accent }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
