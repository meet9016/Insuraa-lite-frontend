/**
 * The floating pill at the bottom right of every dashboard page: "3 policies processing", or
 * "2 ready for review" once the AI has finished. It opens the user's policy readings.
 *
 * The counts come from the backend, so the pill is right after a refresh or on any page. It checks
 * every few seconds while something is running, rarely otherwise, and not at all in a hidden tab.
 * It sits below dialogs, the mobile menu and toasts. A "ready" pill can be closed until the count
 * goes up again; a "processing" pill stays while the work runs.
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, FileCheck2, Loader2, X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { EXTRACTIONS_CHANGED, getExtractionCounts } from '../../../lib/extractions';
import { pillPollDelay, pillState } from '../../../lib/extractionJobs';
import { cn } from '../../../lib/utils';

export const ExtractionStatusPill: React.FC = () => {
  const { can, tenant } = useAuth();
  const pathname = usePathname();
  const allowed = can('policies.create');
  const tenantId = tenant?.id;
  const [counts, setCounts] = useState<{ active: number; review: number } | null>(null);
  const [closedAt, setClosedAt] = useState(0);
  const [tick, setTick] = useState(0);
  const active = counts?.active ?? 0;

  // An answer that started before the user's latest action is out of date and is ignored.
  const latest = useRef(0);
  const load = useCallback(async () => {
    const run = ++latest.current;
    try {
      const fresh = await getExtractionCounts();
      if (run === latest.current) setCounts(fresh);
    } catch {
      /* keep the last counts; the next check tries again */
    }
  }, []);

  useEffect(() => {
    setCounts(null);
    setClosedAt(0);
  }, [tenantId]);

  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load, pathname, tenantId]);

  useEffect(() => {
    if (!allowed) return;
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const changed = (e: Event) => {
      const change = (e as CustomEvent<{ active?: number; review?: number } | null>).detail;
      if (!change) return refresh();
      latest.current++;
      setCounts((c) => (c ? { active: Math.max(0, c.active + (change.active ?? 0)), review: Math.max(0, c.review + (change.review ?? 0)) } : c));
    };
    window.addEventListener(EXTRACTIONS_CHANGED, changed);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener(EXTRACTIONS_CHANGED, changed);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [allowed, load]);

  useEffect(() => {
    if (!allowed) return;
    const t = setTimeout(() => {
      if (!document.hidden) void load();
      setTick((n) => n + 1); // the next check is scheduled even if this one fails
    }, pillPollDelay(active));
    return () => clearTimeout(t);
  }, [allowed, active, tick, load]);

  // A closed "ready" pill comes back only when more readings are ready than when it was closed.
  useEffect(() => {
    if (counts && counts.review < closedAt) setClosedAt(counts.review);
  }, [counts, closedAt]);

  const pill = allowed && counts ? pillState(counts) : null;
  if (!pill || (pill.kind === 'review' && counts!.review <= closedAt)) return null;
  const processing = pill.kind === 'processing';

  return (
    <div role="status" className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] items-center sm:bottom-6 sm:right-6 motion-safe:animate-[pill-in_.25s_ease-out]">
      <style>{'@keyframes pill-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'}</style>
      <Link
        href="/policies/upload#policy-readings"
        className={cn(
          'group flex min-w-0 items-center gap-3 rounded-full py-2 pl-2 shadow-lift transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/40',
          processing ? 'bg-primary-600 pr-4 text-white hover:bg-primary-700' : 'bg-amber-400 pr-10 text-[#2b1b00] hover:bg-amber-300'
        )}
      >
        <span className={cn('relative grid h-10 w-10 shrink-0 place-items-center rounded-full', processing ? 'bg-white/15' : 'bg-white/45')}>
          {processing ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" /> : <FileCheck2 className="h-5 w-5" />}
          {processing && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-300" />
            </span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold leading-tight">{pill.title}</span>
          <span className={cn('block truncate text-[12px] leading-tight mt-0.5', processing ? 'text-white/85' : 'text-[#2b1b00]/80')}>{pill.detail}</span>
        </span>
        {processing && <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />}
      </Link>
      {!processing && (
        <button type="button" onClick={() => setClosedAt(counts!.review)} aria-label="Hide this reminder" className="absolute right-2 grid h-7 w-7 place-items-center rounded-full text-[#2b1b00] hover:bg-black/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2b1b00]/50">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
