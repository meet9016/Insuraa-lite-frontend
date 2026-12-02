/**
 * Claims (/customer/claims):
 *   Claim help  requests to the agency for help with a claim (GET /claim-assistance), with "Ask for help"
 *   My claims   the claims the agency records with the insurer (GET /claims, read-only)
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, HeartPulse, LifeBuoy, Plus } from 'lucide-react';
import { capi, unwrap, unwrapPage } from '../../../../lib/customerApi';
import { ASSIST_TYPE_LABEL, Claim, ClaimAssistance, fmtDate, humanize, rupees } from '../../../../lib/customerTypes';
import { Async, List, PageTitle, Panel, Status, useCustomerData } from '../../../../components/customer/kit';
import { Button } from '../../../../components/ui/Button';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/States';

export default function CustomerClaimsPage() {
  const help = useCustomerData(() => unwrap<ClaimAssistance[]>(capi.get('/claim-assistance')));
  const claims = useCustomerData(() => unwrapPage<Claim>(capi.get('/claims', { params: { limit: 100 } })));

  return (
    <>
      <PageTitle
        title="Claims"
        subtitle="Ask your agency for help with a claim, and follow the claims they handle for you."
        action={<Link href="/customer/claims/assistance/new"><Button><Plus className="mr-2 h-4 w-4" />Ask for claim help</Button></Link>}
      />
      <Panel title="Claim help requests" flush>
        <Async q={help}>
          {(rows) => (
            <List empty={<EmptyState icon={LifeBuoy} title="No requests yet" description="Something happened? Tell your agency and they’ll guide you through the claim." />}>
              {rows.map((a) => (
                <Link key={a.id} href={`/customer/claims/assistance/${a.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-slate-900">{a.reference} · {ASSIST_TYPE_LABEL[a.claimType] ?? humanize(a.claimType)}</p>
                    <p className="truncate text-[12.5px] text-slate-500">{a.policy.policyNumber ? `Policy ${a.policy.policyNumber} · ` : ''}Incident {fmtDate(a.incidentDate)}</p>
                  </div>
                  {a.awaitingCustomer && <Badge variant="warning">Your reply needed</Badge>}
                  <Status s={a.status} />
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
              ))}
            </List>
          )}
        </Async>
      </Panel>
      <Panel title="My claims" flush>
        <Async q={claims}>
          {(r) => (
            <List empty={<EmptyState icon={HeartPulse} title="No claims recorded" description="Claims your agency files with the insurer appear here." />}>
              {r.items.map((c) => (
                <Link key={c.id} href={`/customer/claims/${c.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-slate-900">Claim {c.claimNumber}</p>
                    <p className="truncate text-[12.5px] text-slate-500">{c.policy ? `${humanize(c.policy.type)} · ${c.policy.insurer} · ` : ''}Reported {fmtDate(c.reportedDate)}</p>
                  </div>
                  <span className="hidden text-[13px] font-semibold tabular-nums sm:block">{rupees(c.claimedAmountPaise)}</span>
                  <Status s={c.status} />
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
              ))}
            </List>
          )}
        </Async>
      </Panel>
    </>
  );
}
