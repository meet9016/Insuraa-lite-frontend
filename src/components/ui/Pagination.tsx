/**
 * Pagination: the one footer for every paged list (server-side or client-side). Same file in the
 * Super Admin app.
 *
 *   <Pagination page={page} totalPages={meta.totalPages} total={meta.total} pageSize={limit}
 *     onPageChange={setPage} onPageSizeChange={(n) => { setLimit(n); setPage(1); }} itemLabel="policies" />
 *
 * Left: "Showing 21–40 of 134 policies". Right: page size (optional), previous, page numbers with
 * gaps (1 … 4 5 6 … 12), next. On phones the numbers become "Page 5 of 12". Nothing is shown when
 * the list is empty. `disabled` (e.g. while loading) keeps people from paging twice.
 * Callers reset `page` to 1 when search, filters or sorting change.
 *
 * usePagedRows(rows, size, resetKey): paging for a list the API returns in full (a capped list, a config
 * table that can grow). Keeps the page in range when the list shrinks (e.g. after approving the
 * last item on the last page) and goes back to page 1 when `resetKey` (e.g. the search and
 * filters joined) changes; spread `pager` into <Pagination />.
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Total number of records (for "Showing a–b of n"). */
  total?: number;
  /** Records per page (for "Showing a–b of n" and the size menu). */
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  /** Plural noun for the records, e.g. "clients". */
  itemLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** 1 … 4 5 6 … 12: the first, the last, and the current page with one neighbour each side. */
const pageList = (page: number, total: number): (number | 'gap')[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, page - 1, page, page + 1].filter((n) => n >= 1 && n <= total));
  if (page <= 3) [2, 3, 4].forEach((n) => set.add(n));
  if (page >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => set.add(n));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return out;
};

const btn = 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-[13px] font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40';

export const Pagination: React.FC<PaginationProps> = ({ page, totalPages, onPageChange, total, pageSize, onPageSizeChange, pageSizeOptions = [10, 20, 50, 100], itemLabel = 'records', disabled, className }) => {
  const pages = Math.max(1, totalPages || 1);
  const current = Math.min(Math.max(1, page), pages);
  if (total === 0) return null;
  const go = (n: number) => {
    if (!disabled && n >= 1 && n <= pages && n !== current) onPageChange(n);
  };
  const from = total !== undefined && pageSize ? (current - 1) * pageSize + 1 : null;
  const to = total !== undefined && pageSize ? Math.min(current * pageSize, total) : null;

  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center justify-between gap-3 text-[13px] text-slate-600', className)}>
      <p className="tabular-nums" aria-live="polite">
        {from !== null && to !== null ? (
          <>Showing <span className="font-semibold text-slate-800">{from.toLocaleString('en-IN')}–{to.toLocaleString('en-IN')}</span> of <span className="font-semibold text-slate-800">{total!.toLocaleString('en-IN')}</span> {itemLabel}</>
        ) : total !== undefined ? (
          <><span className="font-semibold text-slate-800">{total.toLocaleString('en-IN')}</span> {itemLabel}</>
        ) : (
          <>Page {current} of {pages}</>
        )}
      </p>

      <div className="flex items-center gap-2">
        {onPageSizeChange && pageSize && (
          <label className="flex items-center gap-1.5">
            <span className="hidden sm:inline">Rows</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              disabled={disabled}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-lg border border-slate-900/[0.12] bg-white px-2 text-[13px] text-slate-900 hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            >
              {[...new Set([...pageSizeOptions, pageSize])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}

        {pages > 1 && (
          <div className="flex items-center gap-1">
            <button type="button" className={cn(btn, 'border border-slate-900/[0.1] bg-white text-slate-700 hover:bg-slate-100')} onClick={() => go(current - 1)} disabled={disabled || current <= 1} aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-1 tabular-nums sm:hidden">Page {current} of {pages}</span>
            <span className="hidden sm:flex items-center gap-1">
              {pageList(current, pages).map((n, i) =>
                n === 'gap' ? (
                  <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden="true">…</span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => go(n)}
                    disabled={disabled && n !== current}
                    aria-label={`Page ${n}`}
                    aria-current={n === current ? 'page' : undefined}
                    className={cn(btn, n === current ? 'bg-primary-600 text-white hover:bg-primary-600' : 'text-slate-700 hover:bg-slate-100')}
                  >
                    {n}
                  </button>
                )
              )}
            </span>
            <button type="button" className={cn(btn, 'border border-slate-900/[0.1] bg-white text-slate-700 hover:bg-slate-100')} onClick={() => go(current + 1)} disabled={disabled || current >= pages} aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

/** Client-side paging of a fully loaded list. */
export const usePagedRows = <T,>(rows: T[] | null | undefined, initialSize = 20, resetKey?: string) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  // A new search or filter starts again on the first page.
  useEffect(() => setPage(1), [resetKey]);
  const total = rows?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const pageRows = useMemo(() => (rows ?? []).slice((page - 1) * pageSize, page * pageSize), [rows, page, pageSize]);
  return {
    pageRows,
    setPage,
    pager: {
      page: Math.min(page, totalPages),
      totalPages,
      total,
      pageSize,
      onPageChange: setPage,
      onPageSizeChange: (n: number) => {
        setPageSize(n);
        setPage(1);
      },
    },
  };
};
