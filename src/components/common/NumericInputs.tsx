import React, { useEffect, useRef, useState } from 'react';

/**
 * Pure helper: strip non-digits and leading zeros, then format integer string
 * with Indonesian dot thousand separators (e.g. "01250000" -> "1.250.000").
 * Returns "" for empty input so users can freely clear the field while typing.
 */
export function formatIdrDigits(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = typeof raw === 'number' ? (Number.isFinite(raw) ? String(Math.round(raw)) : '') : String(raw);
  const digitsOnly = str.replace(/\D+/g, '');
  if (!digitsOnly) return '';
  const stripped = digitsOnly.replace(/^0+(?=\d)/, '');
  if (stripped === '0') return '0';
  return stripped.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Pure helper: parse Indonesian-formatted digit string to a pure non-negative integer number.
 */
export function parseIdrDigits(raw: string): number {
  const digitsOnly = String(raw || '').replace(/\D+/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

/**
 * Pure helper: sanitize a raw quantity draft while typing.
 * - Eliminates stuck leading zeros ("020" -> "20") while preserving "0.5" / "0.75" / "0.".
 * - Allows empty string "" while focused so users can clear "0" or "1" cleanly.
 */
export function sanitizeQuantityDraft(
  raw: string,
  allowDecimal: boolean = false,
  allowNegative: boolean = false
): string {
  let s = String(raw ?? '');
  if (!s) return '';

  const isNeg = allowNegative && s.trimStart().startsWith('-');
  // Strip whitespace & normalize comma decimal separator when allowDecimal is enabled
  s = s.replace(/\s+/g, '');
  if (allowDecimal) {
    s = s.replace(/,/g, '.');
    s = s.replace(/[^0-9.]/g, '');
    // Keep only the first decimal point
    const firstDot = s.indexOf('.');
    if (firstDot !== -1) {
      s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
    }
    if (s === '.') {
      return isNeg ? '-0.' : '0.';
    }
    if (s.includes('.')) {
      const [intPart, decPart] = s.split('.');
      const cleanInt = intPart.replace(/^0+(?=\d)/, '') || '0';
      return `${isNeg ? '-' : ''}${cleanInt}.${decPart}`;
    }
    const cleanInt = s.replace(/^0+(?=\d)/, '');
    return cleanInt ? `${isNeg ? '-' : ''}${cleanInt}` : isNeg ? '-' : '';
  }

  const digits = s.replace(/\D+/g, '');
  if (!digits) return isNeg ? '-' : '';
  const cleanInt = digits.replace(/^0+(?=\d)/, '');
  return `${isNeg ? '-' : ''}${cleanInt}`;
}

/**
 * Pure helper: parse sanitized quantity draft string into a pure JS number.
 */
export function parseQuantityDraft(raw: string, allowDecimal: boolean = false): number {
  const s = String(raw ?? '').trim().replace(/,/g, '.');
  if (!s || s === '-' || s === '.' || s === '-.') return 0;
  const parsed = allowDecimal ? Number(s) : parseInt(s, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampNumber(n: number, min?: number, max?: number): number {
  let out = n;
  if (typeof min === 'number' && Number.isFinite(min) && out < min) out = min;
  if (typeof max === 'number' && Number.isFinite(max) && out > max) out = max;
  return out;
}

export interface CurrencyIdrInputProps {
  value: number;
  onChange: (numValue: number) => void;
  min?: number;
  max?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  name?: string;
  required?: boolean;
  title?: string;
  tabIndex?: number;
  autoFocus?: boolean;
  'aria-label'?: string;
  'data-testid'?: string;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

/**
 * Reusable Indonesian Rupiah Currency Input.
 * - Uses type="text" inputMode="numeric" with dot thousand separators (1.250.000).
 * - Internal string draft while focused allows Backspace to "" without forcing "0".
 * - Preserves cursor position when thousand-separator dots shift.
 * - Always emits a pure integer JS number to parent onChange.
 */
export const CurrencyIdrInput = React.forwardRef<HTMLInputElement, CurrencyIdrInputProps>(
  (
    {
      value,
      onChange,
      min = 0,
      max,
      allowEmpty = false,
      placeholder,
      disabled,
      className,
      style,
      id,
      name,
      required,
      title,
      tabIndex,
      autoFocus,
      'aria-label': ariaLabel,
      'data-testid': dataTestId,
      onBlur,
      onFocus,
      onKeyDown,
    },
    forwardedRef
  ) => {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const isFocusedRef = useRef<boolean>(false);

    const setRef = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    const formatFromProp = (num: number): string => {
      if (!Number.isFinite(num)) return allowEmpty ? '' : formatIdrDigits(min);
      if (num === 0 && allowEmpty) return '';
      return formatIdrDigits(num);
    };

    const [draft, setDraft] = useState<string>(() => formatFromProp(value));

    useEffect(() => {
      if (!isFocusedRef.current) {
        setDraft(formatFromProp(value));
      }
    }, [value, allowEmpty, min]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const el = e.target;
      const rawVal = el.value;
      const cursorPos = el.selectionStart ?? rawVal.length;
      const digitsBeforeCursor = rawVal.slice(0, cursorPos).replace(/\D+/g, '').length;

      const rawDigits = rawVal.replace(/\D+/g, '');
      if (!rawDigits) {
        setDraft('');
        onChange(0);
        return;
      }

      const strippedDigits = rawDigits.replace(/^0+(?=\d)/, '');
      const formatted = formatIdrDigits(strippedDigits);
      setDraft(formatted);

      const numeric = parseIdrDigits(strippedDigits);
      onChange(numeric);

      // Restore cursor right after the same count of digits
      const zeroDiff = Math.max(0, rawDigits.length - strippedDigits.length);
      const targetDigits = Math.max(0, digitsBeforeCursor - zeroDiff);
      requestAnimationFrame(() => {
        const input = innerRef.current;
        if (!input || document.activeElement !== input) return;
        let seenDigits = 0;
        let nextCursor = formatted.length;
        if (targetDigits === 0) {
          nextCursor = 0;
        } else {
          for (let i = 0; i < formatted.length; i++) {
            if (/\d/.test(formatted[i])) {
              seenDigits++;
              if (seenDigits === targetDigits) {
                nextCursor = i + 1;
                break;
              }
            }
          }
        }
        try {
          input.setSelectionRange(nextCursor, nextCursor);
        } catch {
          // ignore selection errors
        }
      });
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true;
      const inputEl = e.currentTarget;
      requestAnimationFrame(() => {
        if (document.activeElement === inputEl) {
          try {
            inputEl.select();
          } catch {
            // ignore
          }
        }
      });
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false;
      const rawDigits = draft.replace(/\D+/g, '');
      if (!rawDigits) {
        if (allowEmpty) {
          setDraft('');
          onChange(0);
        } else {
          const fallback = clampNumber(min ?? 0, min, max);
          setDraft(formatIdrDigits(fallback));
          onChange(Math.round(fallback));
        }
      } else {
        const clamped = Math.round(clampNumber(parseIdrDigits(rawDigits), min, max));
        setDraft(clamped === 0 && allowEmpty ? '' : formatIdrDigits(clamped));
        onChange(clamped);
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={setRef}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        title={title}
        tabIndex={tabIndex}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        className={className}
        style={style}
      />
    );
  }
);
CurrencyIdrInput.displayName = 'CurrencyIdrInput';

export interface QuantityInputProps {
  value: number;
  onChange: (numValue: number) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  name?: string;
  required?: boolean;
  title?: string;
  tabIndex?: number;
  autoFocus?: boolean;
  'aria-label'?: string;
  'data-testid'?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

/**
 * Reusable Quantity / Count / Percentage / Decimal Input.
 * - Eliminates stuck leading zero ("020") and stuck-1 ("120") bugs.
 * - Uses internal string draft while focused so clearing to "" works seamlessly.
 * - Supports decimal mode for weighted SKUs (kg/gram), percentages, and temperatures.
 * - Always emits a pure JS number to parent onChange.
 */
export const QuantityInput = React.forwardRef<HTMLInputElement, QuantityInputProps>(
  (
    {
      value,
      onChange,
      allowDecimal = false,
      allowNegative = false,
      allowEmpty = false,
      min,
      max,
      placeholder,
      disabled,
      className,
      style,
      id,
      name,
      required,
      title,
      tabIndex,
      autoFocus,
      'aria-label': ariaLabel,
      'data-testid': dataTestId,
      onKeyDown,
      onFocus,
      onBlur,
    },
    forwardedRef
  ) => {
    const isFocusedRef = useRef<boolean>(false);
    const effectiveMin = min !== undefined ? min : allowNegative ? undefined : 0;

    const formatFromProp = (num: number): string => {
      if (!Number.isFinite(num)) return allowEmpty ? '' : String(effectiveMin ?? 0);
      if (num === 0 && allowEmpty) return '';
      return Object.is(num, -0) ? '0' : String(num);
    };

    const [draft, setDraft] = useState<string>(() => formatFromProp(value));

    useEffect(() => {
      if (!isFocusedRef.current) {
        setDraft(formatFromProp(value));
      }
    }, [value, allowEmpty, effectiveMin]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const sanitized = sanitizeQuantityDraft(e.target.value, allowDecimal, allowNegative);
      setDraft(sanitized);

      if (sanitized === '' || sanitized === '-') {
        onChange(0);
        return;
      }
      const parsed = parseQuantityDraft(sanitized, allowDecimal);
      onChange(parsed);
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true;
      const inputEl = e.currentTarget;
      requestAnimationFrame(() => {
        if (document.activeElement === inputEl) {
          try {
            inputEl.select();
          } catch {
            // ignore
          }
        }
      });
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false;
      if (draft === '' || draft === '-' || draft === '.' || draft === '-.') {
        if (allowEmpty) {
          setDraft('');
          onChange(0);
        } else {
          const fallback = clampNumber(effectiveMin ?? 0, effectiveMin, max);
          const cleanFallback = Object.is(fallback, -0) ? 0 : fallback;
          setDraft(String(cleanFallback));
          onChange(cleanFallback);
        }
      } else {
        const rawNum = parseQuantityDraft(draft, allowDecimal);
        const clamped = clampNumber(rawNum, effectiveMin, max);
        const cleanVal = Object.is(clamped, -0) ? 0 : clamped;
        setDraft(cleanVal === 0 && allowEmpty ? '' : String(cleanVal));
        onChange(cleanVal);
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={forwardedRef}
        id={id}
        name={name}
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={draft}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        title={title}
        tabIndex={tabIndex}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        className={className}
        style={style}
      />
    );
  }
);
QuantityInput.displayName = 'QuantityInput';
