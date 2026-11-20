/**
 * SearchSelect: the app's searchable dropdown, for long lists (agents, insurance companies).
 * Same look as the other controls (lib/ui.ts) in light and dark mode.
 *
 * - Click or Enter / Space / ArrowDown opens it; type to filter; ArrowUp / ArrowDown move,
 *   Enter picks, Escape closes. A search box appears when there are more than 7 options.
 * - Selected option is ticked; disabled options are greyed and cannot be picked.
 * - Optional clear button (clearable) sets the value back to ''.
 * - The list opens in a layer above dialogs and tables (portal + fixed position), flips upward
 *   when there is no room below, scrolls, and wraps long labels.
 * Value in, value out (a string), like a native <select>, so existing filter state keeps working.
 */
'use client';

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SearchSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SearchSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchSelectOption[];
  /** Shown when nothing is chosen (value ''). */
  placeholder?: string;
  'aria-label'?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  clearable?: boolean;
  /** Force the search box on or off (default: on for more than 7 options). */
  searchable?: boolean;
  emptyText?: string;
  /** sm: the 32px control used in table footers and inside table rows. */
  size?: 'sm' | 'md';
  /** Red outline, like an input with an error. */
  invalid?: boolean;
  /** Announced to screen readers as required (the label shows the red star). */
  required?: boolean;
  title?: string;
}

export const SearchSelect = ({ value, onChange, options, placeholder = 'Select…', id, className, disabled, clearable, searchable, emptyText = 'No matches', size = 'md', invalid, required, title, ...rest }: SearchSelectProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const showSearch = searchable ?? options.length > 7;
  const selected = options.find((o) => o.value === value);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  // Wide enough for the longest label on one line (words are never split), at most 360px or the
  // screen width; very long labels wrap between words.
  const contentWidth = useMemo(() => {
    if (typeof document === 'undefined') return 0;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return 0;
    const family = (button.current && getComputedStyle(button.current).fontFamily) || 'sans-serif';
    ctx.font = `600 13px ${family}`;
    const longest = options.reduce((w, o) => Math.max(w, ctx.measureText(o.label).width), 0);
    return Math.ceil(longest) + 62; // list + option padding, tick, scrollbar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, open]);

  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const width = Math.min(Math.max(r.width, size === 'sm' ? 120 : 200, Math.min(contentWidth, 360)), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    if (below >= 240 || below >= above) setPos({ left, width, top: r.bottom + 4, maxHeight: Math.min(400, below - 4) });
    else setPos({ left, width, bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(400, above - 4) });
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const onMove = () => place();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const i = options.findIndex((o) => o.value === value);
    setActive(i >= 0 ? i : 0);
    const t = setTimeout(() => (showSearch ? search.current : panel.current)?.focus(), 0);
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onDown);
    };
    // Only when opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (o?: SearchSelectOption) => {
    if (!o || o.disabled) return;
    onChange(o.value);
    setOpen(false);
    button.current?.focus();
  };

  const step = (dir: 1 | -1) => {
    if (!shown.length) return;
    let i = active;
    for (let n = 0; n < shown.length; n++) {
      i = (i + dir + shown.length) % shown.length;
      if (!shown[i].disabled) break;
    }
    setActive(i);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape' || e.key === 'Tab') {
      // Escape closes only this list, not a dialog behind it.
      if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); button.current?.focus(); }
      setOpen(false);
    }
  };

  return (
    <div className={cn('relative inline-flex', className)} title={title}>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={rest['aria-label']}
        aria-required={required || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-invalid={invalid || undefined}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(true); } }}
        className={cn(
          'flex w-full items-center gap-2 border border-slate-900/[0.12] bg-white pl-3 text-left text-slate-900 transition-colors hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:hover:border-slate-900/[0.12]',
          size === 'sm' ? 'h-8 rounded-lg text-[13px]' : 'h-10 rounded-xl text-[13.5px]',
          clearable && value ? 'pr-14' : 'pr-9',
          invalid && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20',
          open && 'border-primary-500 ring-2 ring-primary-500/20'
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-slate-500', disabled && 'text-slate-500')}>{selected?.label ?? placeholder}</span>
      </button>
      {clearable && value && !disabled && (
        <button type="button" aria-label="Clear selection" onClick={() => onChange('')} className="absolute right-8 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <ChevronDown aria-hidden="true" className={cn('pointer-events-none absolute top-1/2', size === 'sm' ? 'right-2' : 'right-3', ' -translate-y-1/2 w-4 h-4 text-slate-500 transition-transform', open && 'rotate-180')} />

      {open && pos && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panel}
            tabIndex={-1}
            // Lets a surrounding popover (e.g. the DatePicker calendar) treat clicks here as inside it.
            data-floating-panel=""
            onKeyDown={onKey}
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
            className="fixed z-[65] flex flex-col overflow-hidden rounded-xl border border-slate-900/[0.08] bg-white shadow-lift outline-none ins-pop"
          >
            {showSearch && (
              <div className="relative border-b border-slate-900/[0.06] p-2">
                <Search aria-hidden="true" className="pointer-events-none absolute left-[18px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  ref={search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search…"
                  aria-label="Search options"
                  aria-controls={listId}
                  className="h-9 w-full rounded-lg border border-slate-900/[0.08] bg-slate-50 pl-8 pr-2 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-primary-500/60 focus:bg-white"
                />
              </div>
            )}
            <ul id={listId} role="listbox" aria-label={rest['aria-label']} className="overflow-y-auto p-1" style={{ maxHeight: pos.maxHeight - (showSearch ? 53 : 0) }}>
              {shown.length === 0 ? (
                <li className="px-3 py-6 text-center text-[13px] text-slate-500">{emptyText}</li>
              ) : (
                shown.map((o, i) => {
                  const isSel = o.value === value;
                  return (
                    <li
                      key={o.value || '__empty'}
                      data-index={i}
                      role="option"
                      aria-selected={isSel}
                      aria-disabled={o.disabled || undefined}
                      onMouseEnter={() => !o.disabled && setActive(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(o)}
                      className={cn(
                        'flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-[13px] leading-snug',
                        o.disabled ? 'cursor-not-allowed text-slate-400' : 'text-slate-800',
                        i === active && !o.disabled && 'bg-slate-100',
                        isSel && 'font-semibold text-primary-700'
                      )}
                    >
                      <span className="min-w-0 flex-1 [overflow-wrap:break-word] [word-break:normal] hyphens-none">{o.label}</span>
                      {isSel && <Check aria-hidden="true" className="mt-0.5 w-3.5 h-3.5 shrink-0 text-primary-600" />}
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body
        )}
    </div>
  );
};
