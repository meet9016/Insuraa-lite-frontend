/**
 * The three-dot menu of a policy row: View details, View / Download policy PDF (when one is attached), Edit, Assign agent, Assign family group,
 * Follow-up, Commission and Delete. Items appear only with the matching permission (the backend
 * enforces every one again). The menu is rendered in a portal on document.body (so the sticky table
 * cell, the scrolling table and the content below can't cover or clip it) and positioned on screen;
 * closes on Escape, an outside click, scrolling, or after choosing an item, and supports arrow keys.
 */
'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { MoreVertical, Eye, Download, FileText, Pencil, UserCheck, Home, CalendarClock, IndianRupee, Trash2 } from 'lucide-react';
import { Permission, Policy } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { getErrorMessage } from '../../lib/api';
import { downloadPolicyDocument, openPolicyDocument, prefetchPolicyDocument } from '../../lib/insurers';
import { useToast } from '../ui/Toast';

export type PolicyAction = 'agent' | 'family' | 'followup' | 'commission' | 'delete';

interface Item {
  key: string;
  label: string;
  icon: typeof Eye;
  href?: string;
  action?: PolicyAction;
  /** Done here in the menu (the policy PDF). */
  run?: () => Promise<unknown>;
  permission?: Permission;
  show?: boolean;
  danger?: boolean;
}

export const PolicyActionsMenu = ({ policy, onAction }: { policy: Policy; onAction: (a: PolicyAction, p: Policy) => void }) => {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const closed = policy.status === 'Cancelled';
  const toast = useToast();
  const pdf = policy.documents?.[0] ?? null;

  const all: Item[] = [
    { key: 'view', label: 'View details', icon: Eye, href: `/policies/${policy._id}` },
    { key: 'pdf', label: 'View policy PDF', icon: FileText, show: !!pdf, run: () => openPolicyDocument(policy._id, pdf!.documentId) },
    { key: 'download', label: 'Download policy PDF', icon: Download, show: !!pdf, run: () => downloadPolicyDocument(policy._id, pdf!.documentId, pdf!.fileName) },
    { key: 'edit', label: 'Edit policy', icon: Pencil, href: `/policies/${policy._id}/edit`, permission: 'policies.update', show: !closed },
    { key: 'agent', label: 'Assign agent', icon: UserCheck, action: 'agent', permission: 'policies.assign', show: !closed },
    { key: 'family', label: 'Assign family group', icon: Home, action: 'family', permission: 'familyGroups.manage' },
    { key: 'followup', label: 'Follow-up', icon: CalendarClock, action: 'followup', permission: 'followups.read' },
    { key: 'commission', label: 'Commission', icon: IndianRupee, action: 'commission', permission: 'commissions.read' },
    { key: 'delete', label: 'Delete', icon: Trash2, action: 'delete', permission: 'policies.delete', show: policy.status === 'Draft', danger: true },
  ];
  const items = all.filter((i) => (i.show ?? true) && (!i.permission || can(i.permission)));

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const height = items.length * 40 + 12;
    const width = 220;
    const top = r.bottom + height + 8 > window.innerHeight ? Math.max(8, r.top - height - 4) : r.bottom + 4;
    setPos({ top, left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const nodes = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
        const i = nodes.indexOf(document.activeElement as HTMLElement);
        nodes[(i + (e.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length]?.focus();
      }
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
    if (open && pos) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, pos]);

  // Opening the menu warms the PDF cache, so View or Download starts at once (small files only).
  useEffect(() => {
    if (open && pdf) prefetchPolicyDocument(policy._id, pdf.documentId, pdf.sizeBytes);
  }, [open, pdf, policy._id]);

  const itemClass = (danger?: boolean) =>
    cn('flex w-full items-center gap-2.5 rounded-lg px-3 h-10 text-[13.5px] font-medium text-left outline-none', danger ? 'text-rose-700 hover:bg-rose-50 focus:bg-rose-50' : 'text-slate-800 hover:bg-slate-100 focus:bg-slate-100');

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Actions for policy ${policy.policyNumber}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/[0.1] text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && pos && createPortal(
        <div ref={menu} role="menu" aria-label={`Policy ${policy.policyNumber}`} style={{ top: pos.top, left: pos.left }} className="fixed z-[55] w-[220px] rounded-xl bg-white p-1.5 shadow-lift border border-slate-900/[0.08] ins-fade-in">
          {items.map((i) => {
            const Icon = i.icon;
            return i.href ? (
              <Link key={i.key} href={i.href} role="menuitem" className={itemClass(i.danger)} onClick={() => setOpen(false)}>
                <Icon className="w-4 h-4 shrink-0 opacity-80" />
                {i.label}
              </Link>
            ) : (
              <button key={i.key} type="button" role="menuitem" className={itemClass(i.danger)} onClick={() => {
                setOpen(false);
                if (i.run) i.run().catch((err) => toast.error(getErrorMessage(err, 'The policy PDF could not be opened.')));
                else onAction(i.action!, policy);
              }}>
                <Icon className="w-4 h-4 shrink-0 opacity-80" />
                {i.label}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
};
