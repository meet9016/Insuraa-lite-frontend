/**
 * Loading, empty and error states, so every list and panel says the same thing the same way.
 * Same file in the Super Admin app.
 *
 *   <TableSkeleton cols={6} />                         rows of placeholder cells inside <tbody>
 *   <LoadingBlock lines={3} />                         placeholder lines inside a card or dialog
 *   <EmptyState icon={Users} title="No customers yet" description="..." action={<Button>...} />
 *   <ErrorState message={error} onRetry={load} />      what went wrong, with Try again
 *   <TableMessage cols={6}>No records match.</TableMessage>  one full-width message row
 *
 * Skeletons are hidden from screen readers, which hear "Loading" once instead.
 */
'use client';

import React from 'react';
import { AlertTriangle, Inbox, RotateCw } from 'lucide-react';
import { cn } from '../../lib/utils';

const bar = 'rounded-md bg-slate-200/70 animate-pulse';

/** Placeholder table rows while a page of data loads (use inside <tbody>). */
export const TableSkeleton = ({ cols, rows = 5 }: { cols: number; rows?: number }) => (
  <>
    <tr className="sr-only">
      <td colSpan={cols} role="status">Loading</td>
    </tr>
    {Array.from({ length: rows }, (_, r) => (
      <tr key={r} aria-hidden="true">
        {Array.from({ length: cols }, (_, c) => (
          <td key={c} className="py-3.5 px-4">
            <div className={cn(bar, 'h-3.5')} style={{ width: `${c === 0 ? 70 : 45 + ((r * 7 + c * 13) % 40)}%` }} />
          </td>
        ))}
      </tr>
    ))}
  </>
);

/** Placeholder lines for a card, panel or dialog that is loading. */
export const LoadingBlock = ({ lines = 3, className }: { lines?: number; className?: string }) => (
  <div className={cn('space-y-2.5 py-2', className)} role="status" aria-live="polite">
    <span className="sr-only">Loading</span>
    {Array.from({ length: lines }, (_, i) => (
      <div key={i} aria-hidden="true" className={cn(bar, 'h-3.5')} style={{ width: `${[92, 76, 84, 60, 70][i % 5]}%` }} />
    ))}
  </div>
);

/** Nothing to show: an icon, one line saying why, and what to do next. */
export const EmptyState = ({ icon: Icon = Inbox, title, description, action, className }: { icon?: React.ComponentType<{ className?: string }>; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) => (
  <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-10 text-center', className)}>
    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-primary-600">
      <Icon className="h-5 w-5" />
    </span>
    <p className="text-[15px] font-semibold text-slate-900">{title}</p>
    {description && <div className="max-w-md text-[13px] text-slate-500">{description}</div>}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

/** Something failed to load: the (safe) message and a way to try again. */
export const ErrorState = ({ message, onRetry, className, compact }: { message: string; onRetry?: () => void; className?: string; compact?: boolean }) => (
  <div role="alert" className={cn('flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800', compact ? 'px-3 py-2.5 text-[13px]' : 'px-4 py-3 text-[13.5px]', className)}>
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
    <span className="flex-1">{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
        <RotateCw className="h-3.5 w-3.5" />
        Try again
      </button>
    )}
  </div>
);

/** One message row spanning the table (no results, nothing yet). */
export const TableMessage = ({ cols, children }: { cols: number; children: React.ReactNode }) => (
  <tr>
    <td colSpan={cols} className="px-4 py-10 text-center text-[13px] text-slate-500">
      {children}
    </td>
  </tr>
);
