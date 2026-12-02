/**
 * ActionMenu: a three-dot (or labelled) menu of links and actions, for table rows and page headers.
 * Rendered in a portal, so a scrolling table never clips it; closes on Escape, an outside click,
 * scrolling or a choice; arrow keys move. Items are shown as given: callers leave out what the
 * person may not do.
 */
'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ActionItem {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  /** Opens outside the app (tel:, mailto:, WhatsApp). */
  external?: boolean;
  onClick?: () => void;
  danger?: boolean;
}

const WIDTH = 220;

export const ActionMenu = ({ items, label, children }: { items: (ActionItem | null | false | '' | undefined)[]; label: string; children?: React.ReactNode }) => {
  const list = items.filter((i): i is ActionItem => !!i);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !button.current) return setPos(null);
    const r = button.current.getBoundingClientRect();
    const height = list.length * 40 + 12;
    const below = r.bottom + 6 + height <= window.innerHeight;
    setPos({ top: below ? r.bottom + 6 : Math.max(8, r.top - height - 6), left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)) });
  }, [open, list.length]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        button.current?.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const i = els.indexOf(document.activeElement as HTMLElement);
      els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  useEffect(() => {
    if (pos) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [pos]);

  if (!list.length) return null;
  const cls = (danger?: boolean) => cn('flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[13.5px] font-medium outline-none', danger ? 'text-rose-700 hover:bg-rose-50 focus:bg-rose-50' : 'text-slate-800 hover:bg-slate-100 focus:bg-slate-100');
  const body = (i: ActionItem) => (
    <>
      <i.icon className="h-4 w-4 shrink-0 opacity-80" />
      <span className="truncate">{i.label}</span>
    </>
  );
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={cn('inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-900/[0.12] bg-white font-semibold text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', children ? 'h-8 px-3 text-xs' : 'h-8 w-8')}
      >
        {children}
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && pos && createPortal(
        // A menu inside a clickable table row: its clicks must not reach the row.
        <div ref={menu} role="menu" aria-label={label} style={{ ...pos, width: WIDTH }} onClick={(e) => e.stopPropagation()} className="ins-pop fixed z-[55] rounded-xl border border-slate-900/[0.08] bg-white p-1.5 shadow-lift">
          {list.map((i) =>
            i.href && !i.external ? (
              <Link key={i.label} href={i.href} role="menuitem" className={cls(i.danger)} onClick={() => setOpen(false)}>{body(i)}</Link>
            ) : i.href ? (
              <a key={i.label} href={i.href} target={i.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" role="menuitem" className={cls(i.danger)} onClick={() => setOpen(false)}>{body(i)}</a>
            ) : (
              <button key={i.label} type="button" role="menuitem" className={cls(i.danger)} onClick={() => { setOpen(false); i.onClick?.(); }}>{body(i)}</button>
            )
          )}
        </div>,
        document.body
      )}
    </>
  );
};
