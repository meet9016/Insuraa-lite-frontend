/**
 * Tabs of a workspace page (Customer 360, Policy 360).
 *
 *   const [tab, setTab] = useTab(TABS, 'overview');
 *   <Tabs label="Customer" tabs={TABS} value={tab} onChange={setTab} />
 *   <TabPanel value={tab}>...</TabPanel>
 *
 * The open tab is in the address (?tab=policies), so it survives a reload, the back button and a
 * shared link. Arrow keys, Home and End move between tabs; on small screens the bar scrolls sideways
 * and keeps the selected tab in view.
 */
'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { cn } from '../../lib/utils';

export interface TabItem<K extends string = string> {
  key: K;
  label: string;
  count?: number;
}

export const useTab = <K extends string>(tabs: TabItem<K>[], first: K): [K, (k: K) => void] => {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const asked = params.get('tab') as K | null;
  const value = asked && tabs.some((t) => t.key === asked) ? asked : first;
  const set = useCallback(
    (k: K) => {
      const next = new URLSearchParams(params.toString());
      if (k === first) next.delete('tab');
      else next.set('tab', k);
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router, first]
  );
  return [value, set];
};

export const Tabs = <K extends string>({ tabs, value, onChange, label }: { tabs: TabItem<K>[]; value: K; onChange: (k: K) => void; label: string }) => {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    // Only the bar scrolls, never the page.
    if (el && bar.current) bar.current.scrollTo({ left: el.offsetLeft - bar.current.clientWidth / 2 + el.clientWidth / 2 });
  }, [value]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === value);
    const to = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].key);
    bar.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  return (
    <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative flex gap-1 overflow-x-auto border-b border-slate-900/[0.1] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          id={`tab-${t.key}`}
          aria-selected={t.key === value}
          aria-controls="tab-panel"
          tabIndex={t.key === value ? 0 : -1}
          onClick={() => onChange(t.key)}
          className={cn(
            'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:bg-slate-100',
            t.key === value ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cn('rounded-full px-1.5 text-[12px] tabular-nums', t.key === value ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-600')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
};

export const TabPanel = ({ value, children }: { value: string; children: React.ReactNode }) => (
  <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${value}`} className="space-y-5">
    {children}
  </div>
);
