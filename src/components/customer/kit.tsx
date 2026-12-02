/**
 * Small building blocks shared by the customer website pages (/customer/*).
 *
 *   const q = useCustomerData(() => unwrap(capi.get('/dashboard')));   loads, reloads when the agency changes
 *   <Async q={q}>{(data) => ...}</Async>                                 loading / error / content
 *   <PageTitle title="Policies" subtitle="..." action={...} back="/customer" />
 *   <Panel title="..." action={...}>...</Panel>     a card section
 *   <Facts rows={[['Label', value], ...]} />         label / value pairs
 *   <PolicyRow p={policy} />                          one policy in a list, links to its page
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { getErrorMessage } from '../../lib/api';
import { fmtDate, PolicyBrief, renewalBucketLabel, rupees, statusTone, Tone, humanize } from '../../lib/customerTypes';
import { Badge } from '../ui/Badge';
import { ErrorState, LoadingBlock } from '../ui/States';
import { cn } from '../../lib/utils';

export interface Query<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  set: (d: T) => void;
}

/** Loads agency data; reloads when the active agency changes so data never mixes between agencies. */
export const useCustomerData = <T,>(load: () => Promise<T>, deps: unknown[] = []): Query<T> => {
  const { activeLinkId } = useCustomerAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const run = useCallback(async () => {
    if (!activeLinkId) return;
    setLoading(true);
    setError(null);
    try {
      setData(await loadRef.current());
    } catch (e) {
      setError(getErrorMessage(e, 'Could not load this. Please try again.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLinkId, ...deps]);
  useEffect(() => {
    run();
  }, [run]);
  return { data, error, loading, reload: run, set: setData };
};

export const Async = <T,>({ q, lines = 4, children }: { q: Query<T>; lines?: number; children: (d: T) => React.ReactNode }) => {
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (q.data === null) return <div className="rounded-card bg-white p-5 shadow-card"><LoadingBlock lines={lines} /></div>;
  return <>{children(q.data)}</>;
};

export const PageTitle = ({ title, subtitle, action, back }: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; back?: string }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      {back && (
        <Link href={back} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      )}
      <h1 className="text-[22px] font-bold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-[13.5px] text-slate-500">{subtitle}</p>}
    </div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
);

export const Panel = ({ title, action, children, className, flush }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) => (
  <section className={cn('rounded-card bg-white shadow-card', className)}>
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 border-b border-slate-900/[0.07] px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
    )}
    <div className={flush ? '' : 'p-5'}>{children}</div>
  </section>
);

export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
    {rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== '—').map(([k, v]) => (
      <div key={k} className="min-w-0">
        <dt className="text-[12.5px] font-medium text-slate-500">{k}</dt>
        <dd className="mt-0.5 break-words text-[14px] text-slate-900">{v}</dd>
      </div>
    ))}
  </dl>
);

export const Tile = ({ label, value, hint, href, icon: Icon }: { label: string; value: React.ReactNode; hint?: string; href?: string; icon?: React.ComponentType<{ className?: string }> }) => {
  const body = (
    <div className="flex h-full items-start gap-3 rounded-card bg-white p-4 shadow-card transition-shadow hover:shadow-lift">
      {Icon && <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600"><Icon className="h-5 w-5" /></span>}
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 text-[20px] font-bold tabular-nums text-slate-900">{value}</p>
        {hint && <p className="text-[12px] text-slate-500">{hint}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
};

export const Status = ({ s, label }: { s?: string | null; label?: string }) => <Badge variant={statusTone(s) as Tone}>{label ?? humanize(s)}</Badge>;

export const PolicyRow = ({ p }: { p: PolicyBrief }) => (
  <Link href={`/customer/policies/${p.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600"><ShieldCheck className="h-5 w-5" /></span>
    <div className="min-w-0 flex-1">
      <p className="truncate text-[14px] font-semibold text-slate-900">{humanize(p.type)} · {p.insurer}</p>
      <p className="truncate text-[12.5px] text-slate-500">
        {p.planName ? `${p.planName} · ` : ''}No. {p.policyNumber} · Sum insured {rupees(p.sumInsuredPaise)}
      </p>
    </div>
    <div className="hidden text-right sm:block">
      <p className="text-[13px] font-semibold tabular-nums text-slate-900">{rupees(p.premiumPaise)}<span className="font-normal text-slate-500"> / {p.premiumFrequency?.toLowerCase()}</span></p>
      <p className="text-[12px] text-slate-500">{p.bucket ? renewalBucketLabel(p.bucket) : `Ends ${fmtDate(p.endDate)}`}</p>
    </div>
    <Status s={p.bucket === 'overdue' ? 'overdue' : p.status} label={p.bucket === 'overdue' ? 'Overdue' : undefined} />
    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
  </Link>
);

export const List = ({ children, empty }: { children: React.ReactNode[]; empty: React.ReactNode }) =>
  children.length ? <div className="divide-y divide-slate-900/[0.06]">{children}</div> : <>{empty}</>;
