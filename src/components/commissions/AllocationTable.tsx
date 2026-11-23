/**
 * Choose how much of a payment settles each policy: the policies with a balance, an amount for each,
 * and live totals. "Fill automatically" covers the oldest policies first; nothing is saved here.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { Wand2 } from 'lucide-react';
import { autoAllocate, checkAllocation, countPendingFor } from '../../lib/commissions';
import { inr } from '../../lib/workflow';
import { cn } from '../../lib/utils';
import { blockNumberKeys } from '../../lib/validation';
import { EligibleCommission } from '../../types';
import { field } from '../../lib/ui';
import { LoadingBlock } from '../ui/States';

export const AllocationTable = ({ rows, values, onChange, availablePaise, direction, error, partyId }: { rows: EligibleCommission[] | null; values: Record<string, string>; onChange: (v: Record<string, string>) => void; availablePaise: number; direction: 'incoming' | 'outgoing'; error?: string | null; partyId?: string | null }) => {
  // Nothing to match: say why, because the next step differs.
  const [pending, setPending] = useState<number | null>(null);
  const empty = rows !== null && rows.length === 0;
  useEffect(() => {
    setPending(null);
    if (!empty || !partyId) return;
    let live = true;
    countPendingFor(direction === 'incoming' ? { insuranceCompanyId: partyId } : { agentId: partyId }).then((n) => live && setPending(n), () => live && setPending(0));
    return () => {
      live = false;
    };
  }, [empty, partyId, direction]);
  if (error) return <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{error}</p>;
  if (rows === null) return <LoadingBlock lines={3} />;
  if (rows.length === 0) {
    const who = direction === 'incoming' ? 'this insurer' : 'this agent';
    return (
      <div className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
        {pending ? (
          <><p className="font-semibold">{pending} {pending === 1 ? 'commission is' : 'commissions are'} waiting for approval</p><p className="mt-0.5">Approve {pending === 1 ? 'it' : 'them'} in the Policies list, then match this payment. You can save the payment now.</p></>
        ) : (
          <><p className="font-semibold">No commission to match for {who} yet</p><p className="mt-0.5">{direction === 'incoming' ? 'Use Add commission on the Commissions page for the policy first.' : 'Set the agent’s share on their policy commission and approve it first.'} You can save this payment now and match it later.</p></>
        )}
      </div>
    );
  }
  const check = checkAllocation(availablePaise, rows, values);
  const settledLabel = direction === 'incoming' ? 'Received' : 'Paid';
  const expectedLabel = direction === 'incoming' ? 'Expected' : 'Payable';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-slate-700">{rows.length} {rows.length === 1 ? 'policy' : 'policies'} with a balance</p>
        <button type="button" disabled={availablePaise <= 0} onClick={() => onChange(autoAllocate(availablePaise, rows))} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50"><Wand2 className="w-3.5 h-3.5" />Fill automatically</button>
      </div>
      <div className="max-h-72 overflow-auto rounded-xl border border-slate-900/[0.08]">
        <table className="w-full min-w-[560px] text-left text-[13px]">
          <thead className="sticky top-0 z-[1] bg-slate-50 text-[12px] text-slate-500">
            <tr><th className="px-3 py-2 font-semibold">Policy</th><th className="px-3 py-2 text-right font-semibold">{expectedLabel}</th><th className="px-3 py-2 text-right font-semibold">{settledLabel}</th><th className="px-3 py-2 text-right font-semibold">Balance</th><th className="w-32 px-3 py-2 font-semibold">Allocate (₹)</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {rows.map((r) => (
              <tr key={r.commissionId}>
                <td className="px-3 py-2"><span className="block font-mono font-semibold text-slate-900">{r.policyNumber}</span><span className="block text-[12px] text-slate-500">{r.customer ?? '—'}</span></td>
                <td className="px-3 py-2 text-right tabular-nums">{inr(r.expectedPaise)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{inr(r.settledPaise)}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{inr(r.remainingPaise)}</td>
                <td className="px-3 py-2">
                  <input aria-label={`Allocate to policy ${r.policyNumber}`} aria-invalid={!!check.errors[r.commissionId]} type="number" min={0} step="0.01" onKeyDown={blockNumberKeys} value={values[r.commissionId] ?? ''} onChange={(e) => onChange({ ...values, [r.commissionId]: e.target.value })} className={cn(field, 'h-9 text-right', check.errors[r.commissionId] && 'border-rose-500')} />
                  {check.errors[r.commissionId] && <span className="mt-0.5 block text-[11.5px] font-medium text-rose-600">{check.errors[r.commissionId]}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100/70 px-3 py-2 text-[12.5px]" aria-live="polite">
        <div><dt className="text-slate-500">Available</dt><dd className="font-semibold tabular-nums text-slate-900">{inr(availablePaise)}</dd></div>
        <div><dt className="text-slate-500">Allocated</dt><dd className="font-semibold tabular-nums text-slate-900">{inr(check.allocatedPaise)}</dd></div>
        <div><dt className="text-slate-500">{check.overPaise ? 'Over by' : 'Left unallocated'}</dt><dd className={cn('font-semibold tabular-nums', check.overPaise ? 'text-rose-700' : 'text-slate-900')}>{inr(check.overPaise || check.remainingPaise)}</dd></div>
      </dl>
    </div>
  );
};
