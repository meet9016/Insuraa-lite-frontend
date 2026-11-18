/**
 * Policy credits for agents (Agents page): the company's pool and how it is shared.
 *
 *   - summary: plan total, allocated to agents, unallocated (free to use or allocate), used;
 *   - one row per agent login: allocated, used, remaining (with a bar), and Allocate / Change;
 *   - the Allocate dialog: a whole number between what the agent already used and what is free
 *     (their current allocation + unallocated), with the effect shown before saving; "Take back
 *     unused" lowers it to what they used, after a confirmation.
 * GET /v1/app/policy-credits (agents.read); changes PUT /policy-credits/agents/:membershipId
 * (agents.manage). The backend re-checks every limit, so two admins editing at once can't overshoot.
 * Agents without a login are not listed: they can't upload until their login exists.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Coins, RefreshCw } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { getCreditOverview, num, setAllocation } from '../../lib/credits';
import { AgentCreditRow, CreditOverview } from '../../types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';

const STATUS: Record<AgentCreditRow['status'], string> = { active: '', inactive: 'Deactivated', removed: 'Removed' };

export function AgentCreditsPanel({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [data, setData] = useState<CreditOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AgentCreditRow | null>(null);
  const [revoking, setRevoking] = useState<AgentCreditRow | null>(null);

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

  const saved = (row: AgentCreditRow, allocated: number, result: Awaited<ReturnType<typeof setAllocation>>) => {
    setData((d) => (d ? { company: result.company, agents: d.agents.map((a) => (a.membershipId === row.membershipId ? { ...a, ...result.agent } : a)) } : d));
    toast.success(allocated > row.allocated ? `${row.name} now has ${num(allocated)} credits.` : `${row.name}: allocation lowered to ${num(allocated)}; ${num(row.allocated - allocated)} credits are free again.`);
  };

  const company = data?.company;
  const unlimited = company?.total === null;

  return (
    <section className="ins-card p-5 sm:p-6 space-y-5" aria-labelledby="agent-credits">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 id="agent-credits" className="text-[15px] font-semibold text-slate-900 flex items-center gap-2"><Coins className="w-4 h-4 text-primary-600" />Policy credits for agents</h2>
          <p className="text-[13px] text-slate-500 mt-0.5 max-w-2xl">Give agents part of your plan’s credits so they can upload policies from their portal. One credit per PDF read. Allocations come out of your plan, never on top of it.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5 mr-1.5" />Refresh</Button>
      </div>

      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-[13px]" role="alert">
          {error}
          <button type="button" onClick={load} className="font-semibold underline">Retry</button>
        </p>
      )}

      {!data && !error && <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" aria-hidden="true" />}

      {company && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Plan total', value: unlimited ? 'Unlimited' : num(company.total!), note: `${num(company.used)} used` },
            { label: 'Allocated to agents', value: num(company.allocatedToAgents), note: `${num(company.usedByAgents)} used by agents` },
            { label: 'Unallocated', value: unlimited ? 'Unlimited' : num(company.unallocated ?? 0), note: 'Free to use or allocate', strong: true },
            { label: 'Remaining overall', value: unlimited ? 'Unlimited' : num(company.remaining ?? 0), note: `${num(company.usedByCompany)} used by your team` },
          ].map((t) => (
            <div key={t.label} className={cn('rounded-2xl px-4 py-3.5', t.strong ? 'bg-primary-50' : 'bg-slate-100')}>
              <p className={cn('text-[12.5px] font-semibold', t.strong ? 'text-primary-700' : 'text-slate-500')}>{t.label}</p>
              <p className="mt-1 text-[22px] font-semibold tracking-tight tabular-nums text-slate-900">{t.value}</p>
              <p className="text-[12px] text-slate-500 mt-0.5">{t.note}</p>
            </div>
          ))}
        </div>
      )}
      {company?.low && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 text-amber-800 px-3 py-2.5 text-[13px]"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />Your plan is running low on credits. Contact Insuraa to upgrade before uploads stop.</p>
      )}

      {data && data.agents.length === 0 && (
        <p className="rounded-2xl bg-slate-100 px-4 py-6 text-center text-[13px] text-slate-500">No agent can sign in yet. Send an agent a login invitation, then allocate credits here.</p>
      )}

      {data && data.agents.length > 0 && (
        <div className="overflow-x-auto -mx-5 sm:mx-0">
          <table className="w-full text-left text-[13px] min-w-[640px]">
            <thead className="text-[12.5px] font-semibold text-slate-500 border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 sm:px-3 py-2.5">Agent</th>
                <th className="px-3 py-2.5 text-right">Allocated</th>
                <th className="px-3 py-2.5 text-right">Used</th>
                <th className="px-3 py-2.5 text-right">Remaining</th>
                <th className="px-3 py-2.5 w-40">Usage</th>
                {canManage && <th className="px-5 sm:px-3 py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {data.agents.map((a) => {
                const pct = a.allocated ? Math.min(100, Math.round((a.used / a.allocated) * 100)) : 0;
                return (
                  <tr key={a.membershipId} className="align-middle">
                    <td className="px-5 sm:px-3 py-3 min-w-[180px]">
                      <p className="font-semibold text-slate-900">{a.name}{STATUS[a.status] && <span className="ml-2 ins-pill bg-slate-100 text-slate-600">{STATUS[a.status]}</span>}</p>
                      <p className="text-[12px] text-slate-500">{[a.agentCode, a.email].filter(Boolean).join(' · ') || '—'}</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums font-semibold text-slate-900">{num(a.allocated)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-700">{num(a.used)}</td>
                    <td className={cn('px-3 py-3 text-right tabular-nums font-semibold', a.allocated > 0 && a.remaining === 0 ? 'text-rose-700' : a.low ? 'text-amber-700' : 'text-slate-900')}>{num(a.remaining)}</td>
                    <td className="px-3 py-3">
                      {a.allocated > 0 ? (
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden" title={`${pct}% used`}>
                          <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-rose-500' : a.low ? 'bg-amber-500' : 'bg-primary-600')} style={{ width: `${pct}%` }} />
                        </div>
                      ) : (
                        <span className="text-[12px] text-slate-400">No credits</span>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-5 sm:px-3 py-3 text-right whitespace-nowrap">
                        <span className="inline-flex gap-1.5">
                          {a.status !== 'removed' && <Button size="sm" variant={a.allocated ? 'outline' : 'primary'} onClick={() => setEditing(a)}>{a.allocated ? 'Change' : 'Allocate'}</Button>}
                          {a.remaining > 0 && <Button size="sm" variant="ghost" onClick={() => setRevoking(a)}>Take back</Button>}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {company && <AllocateModal row={editing} unallocated={company.unallocated} onClose={() => setEditing(null)} onSaved={saved} />}
      <ConfirmDialog
        isOpen={!!revoking}
        title="Take back unused credits?"
        message={revoking ? <>{revoking.name} keeps the {num(revoking.used)} credits already used; the other <strong>{num(revoking.remaining)}</strong> go back to your unallocated credits. They can’t upload again until you allocate more.</> : null}
        confirmLabel="Take back"
        onConfirm={async () => {
          if (!revoking) return;
          try {
            saved(revoking, revoking.used, await setAllocation(revoking.membershipId, revoking.used));
          } catch (err) {
            toast.error(getErrorMessage(err, 'Could not change the allocation.'));
            void load();
          }
        }}
        onClose={() => setRevoking(null)}
      />
    </section>
  );
}

function AllocateModal({ row, unallocated, onClose, onSaved }: { row: AgentCreditRow | null; unallocated: number | null; onClose: () => void; onSaved: (row: AgentCreditRow, allocated: number, result: Awaited<ReturnType<typeof setAllocation>>) => void }) {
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

  const quick = [100, 500, 1000, 2000].filter((q) => q >= row.used && (max === null || q <= max) && q !== row.allocated);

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
        {quick.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Quick amounts">
            {quick.map((q) => (
              <button key={q} type="button" onClick={() => setValue(String(q))} className="px-3 py-1.5 rounded-full bg-slate-100 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-200">{num(q)}</button>
            ))}
            {max !== null && max >= row.used && max !== row.allocated && <button type="button" onClick={() => setValue(String(max))} className="px-3 py-1.5 rounded-full bg-slate-100 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-200">All free ({num(max)})</button>}
          </div>
        )}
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
