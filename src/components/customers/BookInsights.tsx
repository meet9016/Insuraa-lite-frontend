/**
 * The Customer Book's insight cards: top customers, policy status, new customers per month and the
 * book mix by insurer, insurer group or insurance type (GET /v1/app/customers/book/summary).
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookSummary } from '../../types';
import { compactInr as compact } from '../../lib/crm';
import { cn } from '../../lib/utils';
import { Card } from '../ui/Card';
import { StatusBadge } from '../ui/Badge';

export const BookInsights = ({ summary }: { summary: BookSummary | null }) => {
  const [mix, setMix] = useState<'insurer' | 'group' | 'type'>('insurer');
  const mixRows = summary ? (mix === 'insurer' ? summary.byInsurer : mix === 'group' ? summary.byGroup : summary.byType) : [];
  const mixTotal = mixRows.reduce((n, r) => n + r.premiumPaise, 0) || 1;
  const maxMonth = Math.max(1, ...(summary?.newCustomersByMonth.map((m) => m.count) ?? [1]));
  const statusTotal = Object.values(summary?.statusBreakdown ?? {}).reduce((n, x) => n + (x ?? 0), 0) || 1;
  return (
      <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-slate-900 mb-3">Top customers <span className="text-slate-500 font-normal">· by premium</span></h2>
            {summary && summary.top.length ? (
              <ol className="space-y-3">
                {summary.top.map((t, i) => (
                  <li key={t._id}>
                    <Link href={`/customers/${t._id}`} className="flex items-center gap-3 hover:underline">
                      <span className="w-4 text-[12.5px] font-semibold text-slate-500">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-900">{t.name}<span className="block text-[12px] font-normal text-slate-500">{t.policies} polic{t.policies === 1 ? 'y' : 'ies'}</span></span>
                      <span className="tabular-nums text-[13.5px] font-semibold">{compact(t.premiumPaise)}</span>
                    </Link>
                    <div className="mt-1.5 ml-7 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${Math.max(4, (t.premiumPaise / (summary.top[0].premiumPaise || 1)) * 100)}%` }} /></div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-[13px] text-slate-500">No policies yet.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-slate-900 mb-3">Policy status</h2>
            <ul className="space-y-2.5">
              {(['Active', 'Expired', 'Draft', 'Lapsed', 'Cancelled'] as const).filter((s) => summary?.statusBreakdown[s]).map((s) => (
                <li key={s}>
                  <div className="flex items-center justify-between text-[13px]"><StatusBadge status={s} /><span className="tabular-nums text-slate-700">{summary!.statusBreakdown[s]} · {Math.round(((summary!.statusBreakdown[s] ?? 0) / statusTotal) * 100)}%</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${((summary!.statusBreakdown[s] ?? 0) / statusTotal) * 100}%` }} /></div>
                </li>
              ))}
              {summary && !Object.keys(summary.statusBreakdown).length && <li className="text-[13px] text-slate-500">No policies yet.</li>}
            </ul>
          </Card>
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold text-slate-900">New customers by month <span className="text-slate-500 font-normal">· last 12 months</span></h2>
          <div className="mt-4 flex h-40 items-end gap-1.5" role="img" aria-label="New customers per month">
            {summary?.newCustomersByMonth.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-1" title={`${m.month}: ${m.count}`}>
                <span className="text-[11px] tabular-nums text-slate-600">{m.count || ''}</span>
                <div className="w-full rounded-t-md bg-primary-500/80" style={{ height: `${(m.count / maxMonth) * 100}%`, minHeight: m.count ? 4 : 1 }} />
                <span className="text-[10.5px] text-slate-500">{new Date(`${m.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-slate-900">Book mix</h2>
            <div role="group" aria-label="Book mix by" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
              {(['insurer', 'group', 'type'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={mix === k} onClick={() => setMix(k)} className={cn('h-8 rounded-lg px-3 text-[13px] font-semibold', mix === k ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>{k === 'insurer' ? 'Insurer' : k === 'group' ? 'Group' : 'Insurance type'}</button>
              ))}
            </div>
          </div>
          <ul className="mt-4 space-y-2.5">
            {mixRows.slice(0, 8).map((r) => (
              <li key={r.name}>
                <div className="flex items-center justify-between text-[13px]"><span className="font-semibold text-slate-800 truncate">{r.name}</span><span className="tabular-nums text-slate-600">{r.count} · {compact(r.premiumPaise)} · {Math.round((r.premiumPaise / mixTotal) * 100)}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-sky-500" style={{ width: `${(r.premiumPaise / mixTotal) * 100}%` }} /></div>
              </li>
            ))}
            {!mixRows.length && <li className="text-[13px] text-slate-500">No policies yet.</li>}
          </ul>
        </Card>
      </div>
  );
};
