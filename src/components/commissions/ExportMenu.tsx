/**
 * Export: one click downloads what is on screen (with the current filters); the arrow beside it
 * lists the other reports. The request starts on that click, and the button shows it is working.
 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export const ExportMenu = ({ primary, options, busy, primaryDisabled, onExport }: { primary: string; options: { value: string; label: string }[]; busy: boolean; primaryDisabled?: boolean; onExport: (report: string) => void }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const part = 'inline-flex h-10 items-center justify-center bg-white text-[13.5px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-60';
  return (
    <div ref={box} className="relative inline-flex rounded-xl border border-slate-900/[0.12] shadow-sm">
      <button type="button" disabled={busy || primaryDisabled} onClick={() => onExport(primary)} title={primaryDisabled ? 'Nothing to export in this view' : `Export ${options.find((o) => o.value === primary)?.label.toLowerCase()}`} className={cn(part, 'gap-2 rounded-l-xl px-4')}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy ? 'Exporting…' : 'Export'}
      </button>
      <button type="button" disabled={busy} aria-label="Choose what to export" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn(part, 'w-9 rounded-r-xl border-l border-slate-900/[0.12]')}>
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" aria-label="Export" className="absolute right-0 top-full z-40 mt-1.5 w-60 overflow-hidden rounded-xl border border-slate-900/[0.1] bg-white py-1 shadow-lift">
          {options.map((o) => (
            <button key={o.value} type="button" role="menuitem" onClick={() => { setOpen(false); onExport(o.value); }} className={cn('block w-full px-3.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-100', o.value === primary && 'font-semibold text-slate-900')}>
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
