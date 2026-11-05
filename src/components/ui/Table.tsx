/**
 * Shared table pieces. Every table uses the .ins-table styles (globals.css): header band, row
 * padding, separators, hover and number alignment, in light and dark mode.
 *
 * Sorting (only on columns that can sort):
 *   SortTh      a header cell with a sort button and arrow; aria-sort tells screen readers.
 *   nextSort    click cycle: ascending -> descending -> back to the default order.
 *   useSort     sorts rows already on the page (tables loaded in full). Tables paged on the
 *               server pass the sort to the API instead (policies, Customer Book).
 */
'use client';

import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export type SortDir = 'asc' | 'desc';
export interface SortState<K extends string = string> {
  key: K | null;
  dir: SortDir;
}

/** Ascending, then descending, then off (the table's default order). */
export const nextSort = <K extends string>(s: SortState<K>, key: K): SortState<K> =>
  s.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : { key: null, dir: 'asc' };

export const SortTh = <K extends string>({ label, sortKey, sort, onSort, align = 'left', className }: { label: React.ReactNode; sortKey: K; sort: SortState<K>; onSort: (s: SortState<K>) => void; align?: 'left' | 'right'; className?: string }) => {
  const on = sort.key === sortKey;
  const Icon = !on ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn(align === 'right' && 'text-right', className)}>
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, sortKey))}
        title={!on ? 'Sort ascending' : sort.dir === 'asc' ? 'Sort descending' : 'Back to the default order'}
        className={cn('ins-sort inline-flex items-center gap-1 rounded-md -mx-1 px-1 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30', on && 'text-slate-900', align === 'right' && 'flex-row-reverse')}
      >
        <span>{label}</span>
        <Icon aria-hidden="true" className={cn('w-3.5 h-3.5 shrink-0', on ? 'text-primary-600' : 'text-slate-400')} />
      </button>
    </th>
  );
};

type Getter<T> = (row: T) => string | number | Date | null | undefined;

const compare = (a: unknown, b: unknown) => {
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  if (empty(a) && empty(b)) return 0;
  if (empty(a)) return 1; // blanks last in both directions
  if (empty(b)) return -1;
  if (a instanceof Date || b instanceof Date) return new Date(a as Date).getTime() - new Date(b as Date).getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'en-IN', { numeric: true, sensitivity: 'base' });
};

/** Client-side sort for a fully loaded list. Off = the list's own order. */
export const useSort = <T, K extends string>(rows: T[] | null | undefined, getters: Record<K, Getter<T>>) => {
  const [sort, setSort] = useState<SortState<K>>({ key: null, dir: 'asc' });
  const sorted = useMemo(() => {
    const list = rows ?? [];
    if (!sort.key) return list;
    const get = getters[sort.key];
    const blank = (v: unknown) => v === null || v === undefined || v === '';
    return [...list].sort((x, y) => {
      const a = get(x);
      const b = get(y);
      if (blank(a) || blank(b)) return compare(a, b);
      return sort.dir === 'asc' ? compare(a, b) : compare(b, a);
    });
    // getters are defined inline by callers; the sort key and rows decide the order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);
  return { sorted, sort, setSort };
};
