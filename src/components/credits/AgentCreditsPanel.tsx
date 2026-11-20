/**
 * Policy credits for agents, shown inside the Agents page (no separate panel):
 *
 *   - useCreditOverview(): the company's pool and every agent login's allocation
 *     (GET /v1/app/policy-credits, agents.read), keyed by agent userId for the list;
 *   - CreditUsage: "used / allocated" with a bar, for a table cell or a grid card;
 *   - AllocateCreditsModal: a whole number between what the agent already used and what is free
 *     (their current allocation + unallocated), with the effect shown before saving; "Take back
 *     unused" sets it to what they used. PUT /policy-credits/agents/:membershipId (agents.manage).
 * The backend re-checks every limit, so two admins editing at once can't overshoot.
 * Agents without a login have no credit row: they can't upload until their login exists.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getErrorMessage } from '../../lib/api';
import { getCreditOverview, num, setAllocation } from '../../lib/credits';
import { AgentCreditRow, CreditOverview } from '../../types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';

type SaveResult = Awaited<ReturnType<typeof setAllocation>>;

export function useCreditOverview() {
  const toast = useToast();
  const [data, setData] = useState<CreditOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getCreditOverview());
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load policy credits.'));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Credit row per agent userId (removed agents are listed separately). */
  const byAgent = useMemo(() => new Map((data?.agents ?? []).filter((a) => a.status !== 'removed').map((a) => [a.agentId, a])), [data]);
  const removed = useMemo(() => (data?.agents ?? []).filter((a) => a.status === 'removed' && a.remaining > 0), [data]);

  const saved = useCallback(
    (row: AgentCreditRow, allocated: number, result: SaveResult) => {
      setData((d) => (d ? { company: result.company, agents: d.agents.map((a) => (a.membershipId === row.membershipId ? { ...a, ...result.agent } : a)) } : d));
      toast.success(allocated > row.allocated ? `${row.name} now has ${num(allocated)} credits.` : `${row.name}: allocation lowered to ${num(allocated)}; ${num(row.allocated - allocated)} credits are free again.`);
    },
    [toast]
  );

  return { data, error, load, byAgent, removed, saved };
}

export function CreditUsage({ row, compact }: { row: AgentCreditRow | undefined; compact?: boolean }) {
  if (!row) return <span className="text-[12px] text-slate-400">Needs a login</span>;
  if (!row.allocated) return <span className="text-[12px] text-slate-400">No credits</span>;
  const pct = Math.min(100, Math.round((row.used / row.allocated) * 100));
  const tone = pct >= 100 ? 'bg-rose-500' : row.low ? 'bg-amber-500' : 'bg-primary-600';
  return (
    <div className={cn('min-w-[110px]', compact && 'flex-1')} title={`${num(row.remaining)} left · ${pct}% used`}>
      <p className="text-[12.5px] tabular-nums text-slate-700">
        <span className={cn('font-semibold', row.remaining === 0 ? 'text-rose-700' : row.low ? 'text-amber-700' : 'text-slate-900')}>{num(row.remaining)}</span> left
        <span className="text-slate-400"> / {num(row.allocated)}</span>
      </p>
      <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function AllocateCreditsModal({ row, unallocated, onClose, onSaved }: { row: AgentCreditRow | null; unallocated: number | null; onClose: () => void; onSaved: (row: AgentCreditRow, allocated: number, result: SaveResult) => void }) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (row) {
      setValue(String(row.allocated || ''));
      setError(null);
    }
  }, [row]);
  if (!row) return null;

  const max = unallocated === null ? null : row.allocated + unallocated;
  const n = value.trim() === '' ? NaN : Number(value);
  const valid = Number.isInteger(n) && n >= row.used && (max === null || n <= max);
  const change = valid ? n - row.allocated : 0;
  const problem = value.trim() === '' ? null : !Number.isInteger(n) || n < 0 ? 'Enter a whole number.' : n < row.used ? `${row.name} already used ${num(row.used)}; the allocation can’t be lower.` : max !== null && n > max ? `Only ${num(max)} can be allocated to ${row.name} (${num(unallocated ?? 0)} unallocated + ${num(row.allocated)} they have).` : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const result = await setAllocation(row.membershipId, n);
      onSaved(row, n, result);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the allocation.'));
    } finally {
      setSaving(false);
    }
  };

  const quick = row.status === 'removed' ? [] : [100, 500, 1000, 2000].filter((q) => q >= row.used && (max === null || q <= max) && q !== row.allocated);
  const chip = 'px-3 py-1.5 rounded-full bg-slate-100 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-200';

  return (
    <Modal isOpen onClose={onClose} busy={saving} title={`Policy credits for ${row.name}`} description="The most they can upload from their portal. It comes out of your plan’s credits.">
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-xl bg-rose-50 text-rose-700 px-3 py-2.5 text-[13px]" role="alert">{error}</p>}
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Now allocated', num(row.allocated)],
            ['Already used', num(row.used)],
            ['You can give up to', max === null ? 'Unlimited' : num(max)],
          ].map(([label, v]) => (
            <div key={label} className="rounded-xl bg-slate-100 px-2 py-2.5">
              <p className="text-[11.5px] font-semibold text-slate-500">{label}</p>
              <p className="text-[15px] font-semibold tabular-nums text-slate-900">{v}</p>
            </div>
          ))}
        </div>
        <Input label="Allocated credits" type="number" inputMode="numeric" min={row.used} max={max ?? undefined} step={1} autoFocus required value={value} onChange={(e) => setValue(e.target.value)} error={problem ?? undefined} />
        <div className="flex flex-wrap gap-1.5" aria-label="Quick amounts">
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => setValue(String(q))} className={chip}>{num(q)}</button>
          ))}
          {row.status !== 'removed' && max !== null && max >= row.used && max !== row.allocated && <button type="button" onClick={() => setValue(String(max))} className={chip}>All free ({num(max)})</button>}
          {row.remaining > 0 && <button type="button" onClick={() => setValue(String(row.used))} className="px-3 py-1.5 rounded-full bg-amber-50 text-[12.5px] font-semibold text-amber-800 hover:bg-amber-100">Take back unused ({num(row.remaining)})</button>}
        </div>
        {valid && change !== 0 && (
          <p className={cn('rounded-xl px-3 py-2.5 text-[13px]', change > 0 ? 'bg-primary-50 text-primary-800' : 'bg-amber-50 text-amber-800')}>
            {change > 0 ? `${num(change)} credits move from your unallocated credits to ${row.name}.` : `${num(-change)} credits go back to your unallocated credits.`} {row.name} will have {num(n - row.used)} left to use.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={saving} disabled={!valid || change === 0}>Save allocation</Button>
        </div>
      </form>
    </Modal>
  );
}
