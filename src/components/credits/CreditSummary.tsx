/**
 * Policy credits at a glance: what is left (big), a usage bar, and the breakdown. The company sees
 * its plan total, used, remaining, allocated to agents and unallocated; an agent sees the credits
 * their company allocated to them. A low balance shows a warning, an empty one says what to do.
 * `compact` is the one-line strip used above the upload area.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Coins } from 'lucide-react';
import { PolicyCredits } from '../../types';
import { blockedReason, num, usableCredits, usedPercent } from '../../lib/credits';
import { cn } from '../../lib/utils';

/** Usage bar; any use shows at least a small sliver. `onTint`: on a grey / coloured strip. */
const Bar = ({ pct, used, tone, onTint }: { pct: number; used: number; tone: 'ok' | 'low' | 'empty'; onTint?: boolean }) => (
  <div className={cn('h-2 rounded-full overflow-hidden', onTint ? 'bg-white shadow-ring' : 'bg-slate-100')} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Policy credits used">
    <div className={cn('h-full rounded-full transition-[width] duration-500', tone === 'ok' ? 'bg-primary-600' : tone === 'low' ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${used > 0 ? Math.max(3, pct) : 0}%` }} />
  </div>
);

const Figure = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className="min-w-0">
    <p className="text-[12px] font-semibold text-slate-500 truncate">{label}</p>
    <p className={cn('mt-0.5 tabular-nums', strong ? 'text-[15px] font-semibold text-slate-900' : 'text-[14px] font-semibold text-slate-800')}>{value}</p>
  </div>
);

export function CreditSummary({ credits, compact = false, manageHref }: { credits: PolicyCredits; compact?: boolean; manageHref?: string }) {
  const agent = credits.scope === 'agent';
  const total = agent ? credits.allocated : credits.total;
  const usable = usableCredits(credits);
  const blocked = blockedReason(credits);
  const unlimited = total === null;
  const pct = usedPercent(credits);
  const tone = blocked ? 'empty' : credits.low ? 'low' : 'ok';
  const left = unlimited ? 'Unlimited' : num(agent ? credits.remaining : (credits.remaining ?? 0));

  if (compact) {
    return (
      <div className={cn('rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3', tone === 'empty' ? 'bg-rose-50' : tone === 'low' ? 'bg-amber-50' : 'bg-slate-100')}>
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', tone === 'empty' ? 'bg-rose-100 text-rose-700' : tone === 'low' ? 'bg-amber-100 text-amber-800' : 'bg-white text-primary-700 shadow-ring')}>
            {tone === 'ok' ? <Coins className="w-[18px] h-[18px]" /> : <AlertTriangle className="w-[18px] h-[18px]" />}
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-slate-900">
              {unlimited ? 'Unlimited policy credits' : `${num(usable ?? 0)} policy ${usable === 1 ? 'credit' : 'credits'} available`}
              {!unlimited && <span className="font-medium text-slate-500"> · {num(credits.used)} of {num(total!)} used</span>}
            </p>
            <p className={cn('text-[12.5px]', blocked ? 'text-rose-700' : credits.low ? 'text-amber-800' : 'text-slate-500')}>
              {blocked ?? (credits.low ? 'Running low. ' : '') + 'Each policy PDF read uses 1 credit; failed readings are refunded.'}
            </p>
          </div>
        </div>
        {!unlimited && (
          <div className="sm:w-44 shrink-0 space-y-1">
            <Bar pct={pct} used={credits.used} tone={tone} onTint />
            <p className="text-[11.5px] font-semibold text-slate-500 text-right tabular-nums">{pct}% used</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] font-semibold text-slate-500">{agent ? 'Your credits left' : 'Credits left this plan period'}</p>
          <p className="text-[30px] font-semibold tracking-tight tabular-nums text-slate-900 leading-none mt-1">{left}</p>
        </div>
        {!unlimited && <p className="text-[13px] font-semibold text-slate-500 tabular-nums">{pct}% used</p>}
      </div>
      {!unlimited && <Bar pct={pct} used={credits.used} tone={tone} />}
      <div className={cn('grid gap-3', agent ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3')}>
        <Figure label={agent ? 'Allocated to you' : 'Plan total'} value={unlimited ? 'Unlimited' : num(total!)} strong />
        <Figure label="Used" value={num(credits.used)} />
        <Figure label="Remaining" value={left} />
        {!agent && (
          <>
            <Figure label="Allocated to agents" value={num(credits.allocatedToAgents)} />
            <Figure label="Used by agents" value={num(credits.usedByAgents)} />
            <Figure label="Unallocated" value={credits.unallocated === null ? 'Unlimited' : num(credits.unallocated)} />
          </>
        )}
      </div>
      {(blocked || credits.low) && (
        <p className={cn('flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px]', blocked ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800')} role="status">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{blocked ?? (agent ? 'You are running low on credits. Ask your company admin to allocate more.' : 'You are running low on policy credits. Contact Insuraa to upgrade before you run out.')}</span>
        </p>
      )}
      {manageHref && !agent && (
        <Link href={manageHref} className="inline-flex text-[13px] font-semibold text-primary-700 hover:underline">
          Allocate credits to agents →
        </Link>
      )}
    </div>
  );
}
