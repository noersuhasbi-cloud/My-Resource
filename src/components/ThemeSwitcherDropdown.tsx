import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { useTheme, type ErpThemeMeta } from '../context/ThemeContext';
import { useDarkMode } from '../context/DarkModeContext';
import type { ErpThemeId } from '../types/index.ts';

interface ThemeSwatchProps {
  theme: ErpThemeMeta;
  size?: 'sm' | 'md';
}

const ThemeSwatchPreview: React.FC<ThemeSwatchProps> = ({ theme, size = 'md' }) => {
  const dims = size === 'sm' ? 'w-4 h-4 rounded-md' : 'w-8 h-6 rounded-md';
  return (
    <span
      aria-hidden="true"
      className={`${dims} inline-flex overflow-hidden border border-black/15 dark:border-white/20 shrink-0 shadow-xs`}
    >
      <span className="w-[40%] h-full" style={{ backgroundColor: theme.swatches.sidebar }} />
      <span className="w-[35%] h-full" style={{ backgroundColor: theme.swatches.primary }} />
      <span className="w-[25%] h-full" style={{ backgroundColor: theme.swatches.accent }} />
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
    const menuWidth = 264;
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
        className={`gm-shell-control h-8 px-2 rounded-lg border text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
          isOpen ? 'ring-2 ring-[var(--theme-primary)]/30 border-[var(--theme-primary)]!' : ''
        }`}
      >
        <ThemeSwatchPreview theme={activeThemeMeta} size="sm" />
        <span className="hidden 2xl:inline text-[11px] font-semibold tracking-tight max-w-[104px] truncate">
          {activeThemeMeta.name}
        </span>
        <ChevronDown
          className={`w-3 h-3 opacity-70 transition-transform duration-150 ${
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
            className={`fixed z-[90] w-[264px] rounded-xl border shadow-xl p-1.5 print:hidden gm-no-print-theme-ui transition-colors ${
              isLight
                ? 'bg-[var(--theme-card-bg)] border-[var(--theme-border)] text-[var(--theme-text-primary)] shadow-slate-900/10'
                : 'bg-[#0B1714] border-white/15 text-slate-100 shadow-black/50'
            }`}
          >
            <div
              className={`px-2.5 pt-1.5 pb-2 mb-1 border-b flex items-center justify-between ${
                isLight ? 'border-[var(--theme-border)]' : 'border-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-tight">
                <Palette className="w-3.5 h-3.5 gm-shell-accent-text" />
                Workspace Theme
              </span>
              {isSaving && (
                <span className="text-[10px] opacity-65">Saving...</span>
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
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer outline-none ${
                      isSelected
                        ? isLight
                          ? 'bg-[var(--theme-accent-soft)] text-[var(--theme-text-primary)]'
                          : 'bg-white/10 text-white'
                        : isLight
                          ? 'hover:bg-[var(--theme-surface)] focus:bg-[var(--theme-surface)] text-[var(--theme-text-primary)]'
                          : 'hover:bg-white/5 focus:bg-white/5 text-slate-200'
                    }`}
                  >
                    <ThemeSwatchPreview theme={item} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold leading-tight truncate">
                        {item.name}
                      </span>
                      <span
                        className={`block text-[10.5px] leading-tight mt-0.5 truncate ${
                          isLight ? 'text-[var(--theme-text-muted)]' : 'text-slate-400'
                        }`}
                      >
                        {item.tagline}
                      </span>
                    </span>
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: item.swatches.primary }}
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
