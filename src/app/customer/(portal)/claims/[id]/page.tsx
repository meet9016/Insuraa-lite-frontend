/** One claim the agency records with the insurer (/customer/claims/:id, read-only; GET /claims/:id). */
'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { capi, unwrap } from '../../../../../lib/customerApi';
import { Claim, fmtDate, fmtDateTime, humanize, rupees } from '../../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../../components/customer/kit';

export default function CustomerClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useCustomerData(() => unwrap<Claim>(capi.get(`/claims/${id}`)), [id]);
  return (
    <Async q={q} lines={6}>
      {(c) => (
        <>
          <PageTitle back="/customer/claims" title={<span className="flex flex-wrap items-center gap-3">Claim {c.claimNumber} <Status s={c.status} /></span>} subtitle={c.policy ? `${humanize(c.policy.type)} · ${c.policy.insurer} · Policy ${c.policy.policyNumber}` : undefined} />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel title="Details">
              <Facts
                rows={[
                  ['Incident date', fmtDate(c.incidentDate)],
                  ['Reported on', fmtDate(c.reportedDate)],
                  ['Amount claimed', rupees(c.claimedAmountPaise)],
                  ['Amount approved', c.approvedAmountPaise != null ? rupees(c.approvedAmountPaise) : null],
                  ['Amount settled', c.settledAmountPaise != null ? rupees(c.settledAmountPaise) : null],
                  ['What happened', c.description],
                ]}
              />
              {c.policy && <Link href={`/customer/policies/${c.policy.id}`} className="mt-4 inline-block text-[13px] font-semibold text-primary-600">Open the policy</Link>}
            </Panel>
            <Panel title="Progress">
              {c.timeline?.length ? (
                <ol className="space-y-3 border-l-2 border-primary-100 pl-4">
                  {c.timeline.map((s, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full bg-primary-500 ring-4 ring-white" />
                      <p className="text-[13.5px] font-semibold text-slate-900">{humanize(s.status)}</p>
                      <p className="text-[12px] text-slate-500">{fmtDateTime(s.at)}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[13px] text-slate-500">No updates yet.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </Async>
  );
}
