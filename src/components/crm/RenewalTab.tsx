/**
 * The Renewals tab of Policy 360: the current renewal, earlier recorded cycles and every stage change.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarClock, History, RefreshCw } from 'lucide-react';
import { daysText, inr, PolicyRenewal } from '../../lib/crm';
import { indiaDateTime } from '../../lib/workflow';
import { formatDate } from '../../lib/utils';
import { Button } from '../ui/Button';
import { EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { Detail, Muted, Section, StageBadge } from './parts';

export const RenewalTab = ({ renewal, error, onRetry, maturity, onUpdate, onFollowUp, children }: { renewal: PolicyRenewal | null; error: string | null; onRetry: () => void; maturity: boolean; onUpdate?: () => void; onFollowUp?: () => void; children?: React.ReactNode }) => {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!renewal) return <LoadingBlock lines={5} />;
  const c = renewal.current;
  const past = renewal.cycles.filter((x) => x.cycleEnd !== c?.date);
  return (
    <>
      <Section title="Current renewal" icon={RefreshCw} action={c && <div className="flex gap-2">{onFollowUp && <Button size="sm" variant="outline" onClick={onFollowUp}><CalendarClock className="mr-1.5 h-3.5 w-3.5" />Follow-up</Button>}{onUpdate && <Button size="sm" onClick={onUpdate}>Update renewal</Button>}</div>}>
        {!c ? (
          <EmptyState icon={RefreshCw} title="No renewal" description={maturity ? 'This life policy matures at its end date, so it is not renewed. Its premium dates are on the Premium tab.' : 'Renewals are tracked for active and expired policies.'} className="py-6" />
        ) : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <Detail label="Status"><StageBadge stage={c.stage} /></Detail>
            <Detail label="Renewal date">{formatDate(c.date)}<span className="block text-[12px] text-slate-500">{daysText(c.daysLeft)}</span></Detail>
            <Detail label={c.stage === 'Renewed' ? 'Renewed at' : 'Renewal premium'}>{inr(c.estimatedPremiumPaise)}</Detail>
            <Detail label="Current premium">{inr(c.premiumPaise)}</Detail>
            <Detail label="Next follow-up">{c.nextFollowUp ? indiaDateTime(c.nextFollowUp.dueAt) : null}</Detail>
            <Detail label="Agent">{c.agent?.name}</Detail>
            {c.renewedAs && <Detail label="Renewed as"><Link href={`/policies/${c.renewedAs._id}`} className="font-mono text-primary-700 hover:underline">{c.renewedAs.policyNumber}</Link></Detail>}
            {c.lostReason && <Detail label="Reason lost" className="col-span-2">{c.lostReason}</Detail>}
            {c.remark && <Detail label="Remark" className="col-span-2">{c.remark}</Detail>}
          </dl>
        )}
      </Section>
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Stage history" icon={History}>
          {renewal.history.length === 0 ? <Muted>No updates recorded for this policy’s renewals.</Muted> : (
            <ol className="space-y-3">
              {renewal.history.map((h, i) => (
                <li key={i} className="text-[13px]">
                  <p className="flex flex-wrap items-center gap-2"><StageBadge stage={h.to} />{h.from && <span className="text-slate-500">from {h.from}</span>}<span className="text-slate-500">renewal of {formatDate(h.cycleEnd)}</span></p>
                  {h.remark && <p className="mt-0.5 text-slate-700">{h.remark}</p>}
                  <p className="text-[12.5px] text-slate-500">{h.by?.name ?? 'Former member'} · {indiaDateTime(h.at)}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>
        {children}
      </div>
      {past.length > 0 && (
        <Section title="Earlier renewals" icon={RefreshCw} flush>
          <ul className="divide-y divide-slate-900/[0.06]">
            {past.map((x) => (
              <li key={x.cycleEnd} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]">
                <span><span className="font-semibold text-slate-900">{formatDate(x.cycleEnd)}</span>{(x.lostReason ?? x.remark) && <span className="text-slate-500"> {x.lostReason ?? x.remark}</span>}</span>
                <span className="flex items-center gap-3">{x.renewedAs && <Link href={`/policies/${x.renewedAs._id}`} className="font-mono text-primary-700 hover:underline">{x.renewedAs.policyNumber}</Link>}{x.renewalPremiumPaise !== null && <span className="tabular-nums">{inr(x.renewalPremiumPaise)}</span>}<StageBadge stage={x.stage} /></span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
};
