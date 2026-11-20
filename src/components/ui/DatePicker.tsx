/**
 * DatePicker: the one date field of the app (date of birth, policy dates, joining date, follow-up
 * date, report filters). Same file in the Super Admin app.
 *
 *   <DatePicker label="Date of birth" value={dob} onChange={setDob} max={todayISO()} />
 *
 * - The value is a calendar day "YYYY-MM-DD" (or '' when empty), never a Date: no timezone shift
 *   can change the day the person picked (lib/dates.ts).
 * - Type the date (20/11/2026, 20-11-26, 20 Nov 2026) or pick it from the calendar.
 * - Calendar: month and year menus (the app's own dropdown; type a year to find it), previous / next month, Today,
 *   Clear; days outside min / max are disabled. Opens in a portal, so dialogs never clip it, and
 *   above the field when there is no room below.
 * - Keyboard: Alt+Down or Enter opens; arrows move by day / week, PageUp / PageDown by month
 *   (Shift: by year), Home / End to the week's start / end, Enter picks, Escape closes.
 * - Same label, required star, error and helper text as Input.
 */
'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { addDays, addMonths, formatISODate, parseISODate, parseTypedDate, toISODate, todayISO } from '../../lib/dates';
import { RequiredMark, validityMessage } from './FieldLabel';
import { SearchSelect } from './SearchSelect';

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  id?: string;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  placeholder?: string;
  /** Show the clear (x) button when a date is set. Default: true unless required. */
  clearable?: boolean;
  /** Accessible name when there is no visible label. */
  'aria-label'?: string;
  /** Extra classes for the field box (e.g. a page's own control style). */
  className?: string;
  /** Classes for the wrapper (e.g. width). */
  wrapperClassName?: string;
  onBlur?: () => void;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const display = (v: string) => formatISODate(v, '');

export const DatePicker: React.FC<DatePickerProps> = ({ value, onChange, label, id, min, max, required, disabled, error, helperText, placeholder = 'DD/MM/YYYY', clearable, 'aria-label': ariaLabel, className, wrapperClassName, onBlur }) => {
  const autoId = useId();
  const inputId = id ?? `date-${autoId}`;
  const popupId = `${inputId}-calendar`;
  const fieldRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(display(value));
  const [typedError, setTypedError] = useState<string | null>(null);
  const [focusDay, setFocusDay] = useState(value || todayISO());
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);

  // Show the formatted value whenever it changes from outside (or after picking).
  useEffect(() => {
    setText(display(value));
    setTypedError(null);
  }, [value]);

  const allowed = useCallback((day: string) => (!min || day >= min) && (!max || day <= max), [min, max]);
  const showClear = (clearable ?? !required) && !!value && !disabled;

  const commit = (day: string) => {
    setTypedError(null);
    onChange(day);
  };

  /** Applies what was typed: a valid date inside min / max, or empty. */
  const applyTyped = () => {
    const t = text.trim();
    if (!t) {
      if (value) commit('');
      return;
    }
    if (t === display(value)) return;
    const parsed = parseTypedDate(t);
    if (!parsed) return setTypedError('Enter the date as DD/MM/YYYY.');
    if (!allowed(parsed)) return setTypedError(min && parsed < min ? `Choose ${display(min)} or later.` : `Choose ${display(max!)} or earlier.`);
    commit(parsed);
  };

  const openCalendar = () => {
    if (disabled) return;
    const start = value || (max && todayISO() > max ? max : min && todayISO() < min ? min : todayISO());
    setFocusDay(start);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) fieldRef.current?.querySelector('input')?.focus();
  };

  // Position the popover under (or above) the field; follow scrolling and resizing.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = fieldRef.current?.getBoundingClientRect();
      if (!r) return;
      const height = popRef.current?.offsetHeight ?? 360;
      const width = popRef.current?.offsetWidth ?? 296;
      const up = r.bottom + height + 8 > window.innerHeight && r.top - height - 8 > 0;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      setPos({ top: up ? r.top - height - 6 : r.bottom + 6, left, up });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // Close on a click outside the field and the calendar.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      // The month / year lists open in their own layer: clicks there belong to the calendar.
      const inList = t instanceof Element && !!t.closest('[data-floating-panel]');
      if (!fieldRef.current?.contains(t) && !popRef.current?.contains(t) && !inList) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep keyboard focus on the highlighted day while the calendar is open.
  useEffect(() => {
    if (open) popRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus({ preventScroll: true });
  }, [open, focusDay, pos]);

  const view = parseISODate(focusDay) ?? new Date();
  const year = view.getFullYear();
  const month = view.getMonth();

  const days = useMemo(() => {
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const start = new Date(year, month, 1 - offset, 12);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { iso: toISODate(d), day: d.getDate(), inMonth: d.getMonth() === month };
    });
  }, [year, month]);

  const minYear = min ? Number(min.slice(0, 4)) : new Date().getFullYear() - 110;
  const maxYear = max ? Number(max.slice(0, 4)) : new Date().getFullYear() + 30;
  const years = useMemo(() => Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, i) => maxYear - i), [minYear, maxYear]);

  const move = (to: string) => setFocusDay(to);
  /** Jump to another month or year, keeping the day (or the month's last day). */
  const jump = (y: number, m: number) => move(toISODate(new Date(y, m, Math.min(view.getDate(), new Date(y, m + 1, 0).getDate()), 12)));
  const setMonth = (m: number) => jump(year, m);
  const setYear = (y: number) => jump(y, month);
  const onGridKey = (e: React.KeyboardEvent) => {
    const map: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusDay, -1),
      ArrowRight: () => addDays(focusDay, 1),
      ArrowUp: () => addDays(focusDay, -7),
      ArrowDown: () => addDays(focusDay, 7),
      PageUp: () => addMonths(focusDay, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focusDay, e.shiftKey ? 12 : 1),
      Home: () => addDays(focusDay, -((((parseISODate(focusDay)?.getDay() ?? 1) + 6) % 7))),
      End: () => addDays(focusDay, 6 - (((parseISODate(focusDay)?.getDay() ?? 1) + 6) % 7)),
    };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]());
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // don't close a surrounding dialog
      close();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };
  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    commit(iso);
    close();
  };

  const shownError = error ?? typedError ?? undefined;
  const describedBy = [shownError?.trim() ? `${inputId}-error` : '', helperText && !shownError ? `${inputId}-help` : ''].filter(Boolean).join(' ') || undefined;
  const today = todayISO();

  return (
    <div className={cn('w-full space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-600">
          {label}
          {required && <RequiredMark />}
        </label>
      )}
      <div ref={fieldRef} className="relative">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label ? undefined : ariaLabel}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={describedBy}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popupId : undefined}
          required={required}
          aria-required={required || undefined}
          onInvalid={(e) => {
            e.preventDefault(); // inline message instead of the browser's bubble
            setTypedError(validityMessage(e.currentTarget, label ?? ariaLabel, 'date'));
          }}
          disabled={disabled}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setTypedError(null);
          }}
          onBlur={() => {
            if (!open) applyTyped();
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'ArrowDown' && e.altKey) || (e.key === 'ArrowDown' && !text)) {
              e.preventDefault();
              openCalendar();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              applyTyped();
            } else if (e.key === 'Escape' && open) {
              e.stopPropagation();
              close();
            }
          }}
          className={cn(
            'w-full h-10 rounded-xl border border-slate-900/[0.12] bg-white pl-3.5 pr-16 text-[13.5px] text-slate-900 tabular-nums placeholder:text-slate-400 transition-colors hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
            shownError && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20',
            className
          )}
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
          {showClear && (
            <button type="button" onClick={() => commit('')} aria-label="Clear date" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => (open ? close() : openCalendar())}
            aria-label={open ? 'Close calendar' : 'Open calendar'}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-primary-700 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30"
          >
            <CalendarDays className="h-4 w-4" />
          </button>
        </div>
      </div>
      {shownError?.trim() && <p id={`${inputId}-error`} className="text-xs text-rose-600 font-medium" role="alert">{shownError}</p>}
      {helperText && !shownError && <p id={`${inputId}-help`} className="text-xs text-slate-500">{helperText}</p>}

      {open && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            id={popupId}
            role="dialog"
            aria-modal="false"
            aria-label={`Choose ${label?.toLowerCase() ?? ariaLabel?.toLowerCase() ?? 'a date'}`}
            style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            className="z-[62] w-[296px] rounded-2xl bg-white p-3 shadow-lift ins-fade-in"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close();
              }
            }}
          >
            <div className="flex items-center gap-1 mb-2">
              <button type="button" onClick={() => move(addMonths(focusDay, -1))} aria-label="Previous month" className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <SearchSelect
                aria-label="Month"
                size="sm"
                searchable={false}
                className="flex-1 min-w-0"
                value={String(month)}
                onChange={(v) => setMonth(Number(v))}
                options={MONTHS.map((m, i) => ({ value: String(i), label: m }))}
              />
              <SearchSelect
                aria-label="Year"
                size="sm"
                className="w-[84px] shrink-0"
                value={String(year)}
                onChange={(v) => setYear(Number(v))}
                options={(years.includes(year) ? years : [year, ...years]).map((y) => ({ value: String(y), label: String(y) }))}
              />
              <button type="button" onClick={() => move(addMonths(focusDay, 1))} aria-label="Next month" className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div role="grid" aria-label={`${MONTHS[month]} ${year}`} onKeyDown={onGridKey}>
              <div role="row" className="grid grid-cols-7 mb-1">
                {WEEKDAYS.map((w) => <span key={w} role="columnheader" className="text-center text-[11px] font-semibold text-slate-400 py-1">{w}</span>)}
              </div>
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <div role="row" key={row} className="grid grid-cols-7">
                  {days.slice(row * 7, row * 7 + 7).map((d) => {
                    const selected = d.iso === value;
                    const ok = allowed(d.iso);
                    return (
                      <span role="gridcell" key={d.iso} aria-selected={selected}>
                        <button
                          type="button"
                          data-day={d.iso}
                          tabIndex={d.iso === focusDay ? 0 : -1}
                          disabled={!ok}
                          aria-label={formatISODate(d.iso)}
                          aria-current={d.iso === today ? 'date' : undefined}
                          onClick={() => pick(d.iso)}
                          className={cn(
                            'mx-auto grid h-9 w-9 place-items-center rounded-lg text-[13px] tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40',
                            !d.inMonth && 'text-slate-400',
                            d.inMonth && !selected && 'text-slate-800',
                            ok && !selected && 'hover:bg-slate-100',
                            d.iso === today && !selected && 'font-bold text-primary-700 ring-1 ring-inset ring-primary-300',
                            selected && 'bg-primary-600 font-semibold text-white hover:bg-primary-700',
                            !ok && 'cursor-not-allowed text-slate-300 line-through decoration-slate-300'
                          )}
                        >
                          {d.day}
                        </button>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-slate-900/[0.06] pt-2">
              <button type="button" disabled={!allowed(today)} onClick={() => pick(today)} className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-primary-700 hover:bg-primary-50 disabled:text-slate-300 disabled:hover:bg-transparent">
                Today
              </button>
              {(clearable ?? !required) && value && (
                <button type="button" onClick={() => { commit(''); close(); }} className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-slate-600 hover:bg-slate-100">
                  Clear
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

/**
 * Date and time ("YYYY-MM-DDTHH:mm", local time, as datetime-local inputs use): the DatePicker for
 * the day and a time field, laid out as one control. For follow-ups and notes.
 */
export const DateTimePicker: React.FC<Omit<DatePickerProps, 'value' | 'onChange' | 'min' | 'max'> & { value: string; onChange: (value: string) => void; min?: string; max?: string }> = ({ value, onChange, min, max, label, required, error, helperText, id, disabled, 'aria-label': ariaLabel, wrapperClassName }) => {
  const autoId = useId();
  const baseId = id ?? `dt-${autoId}`;
  const [date, time] = value ? value.split('T') : ['', ''];
  const minDate = min?.slice(0, 10);
  const maxDate = max?.slice(0, 10);
  // Time limits only apply on the boundary day.
  const minTime = minDate && date === minDate ? min!.slice(11, 16) : undefined;
  const maxTime = maxDate && date === maxDate ? max!.slice(11, 16) : undefined;
  const set = (d: string, t: string) => onChange(d ? `${d}T${t || '10:00'}` : '');
  const timeProblem = date && time && ((minTime && time < minTime) || (maxTime && time > maxTime)) ? (minTime && time < minTime ? 'Choose a later time.' : 'Choose an earlier time.') : null;
  const shownError = error ?? timeProblem ?? undefined;
  return (
    <div className={cn('w-full space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={baseId} className="block text-[13px] font-semibold text-slate-600">
          {label}
          {required && <RequiredMark />}
        </label>
      )}
      <div className="flex gap-2">
        <DatePicker id={baseId} aria-label={label ? `${label}: date` : ariaLabel ? `${ariaLabel}: date` : 'Date'} value={date} onChange={(d) => set(d, time)} min={minDate} max={maxDate} required={required} disabled={disabled} clearable={!required} wrapperClassName="flex-1" error={shownError ? ' ' : undefined} />
        <input
          type="time"
          aria-label={label ? `${label}: time` : 'Time'}
          value={time ?? ''}
          min={minTime}
          max={maxTime}
          disabled={disabled || !date}
          required={required}
          onChange={(e) => set(date, e.target.value)}
          className={cn('h-10 w-[118px] shrink-0 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-900 tabular-nums transition-colors hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400', shownError && 'border-rose-500')}
        />
      </div>
      {shownError && shownError.trim() && <p className="text-xs text-rose-600 font-medium" role="alert">{shownError}</p>}
      {helperText && !shownError && <p className="text-xs text-slate-500">{helperText}</p>}
    </div>
  );
};
