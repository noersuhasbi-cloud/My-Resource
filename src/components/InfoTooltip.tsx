import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  label?: string;
  align?: 'left' | 'right';
}

/**
 * Compact operational info icon (?) that reveals a concise 1-sentence
 * explanation on hover, focus, or click without cluttering page headers.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  text,
  label = 'Informasi fitur',
  align = 'left',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-[#0F4C3A] dark:text-slate-400 dark:hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A] transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {isOpen && (
        <span
          role="tooltip"
          className={`absolute z-50 top-full mt-2 w-64 sm:w-72 p-2.5 rounded-xl border text-[11px] leading-relaxed font-normal shadow-lg pointer-events-none bg-white border-slate-200 text-slate-700 dark:bg-[#12141C] dark:border-slate-700 dark:text-slate-200 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
};
