/**
 * Customer home (/customer): counts, total cover, upcoming renewals, recent claims and the
 * agency's contact (GET /dashboard, GET /agency).
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { HeartPulse, Mail, Phone, RefreshCw, ShieldCheck, Users, Wallet } from 'lucide-react';
import { useCustomerAuth } from '../../../context/CustomerAuthContext';
import { capi, unwrap } from '../../../lib/customerApi';
import { AgencyInfo, Dashboard, fmtDate, humanize, rupees } from '../../../lib/customerTypes';
import { Async, List, PageTitle, Panel, PolicyRow, Status, Tile, useCustomerData } from '../../../components/customer/kit';
import { EmptyState } from '../../../components/ui/States';

export default function CustomerHomePage() {
  const { account } = useCustomerAuth();
  const dash = useCustomerData(() => unwrap<Dashboard>(capi.get('/dashboard')));
  const agency = useCustomerData(() => unwrap<AgencyInfo>(capi.get('/agency')));

  return (
    <>
      <PageTitle title={`Hello, ${account?.name?.split(' ')[0] ?? ''}`} subtitle="Here’s an overview of your insurance." />
      <Async q={dash}>
        {(d) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Tile icon={ShieldCheck} label="Active policies" value={d.counts.activePolicies} href="/customer/policies" />
              <Tile icon={Wallet} label="Total cover" value={rupees(d.totalSumInsuredPaise)} hint="Sum insured of active policies" />
              <Tile icon={RefreshCw} label="Renewals due" value={d.counts.renewalsDue60d} hint="In the next 60 days" href="/customer/renewals" />
              <Tile icon={Users} label="Family members" value={d.counts.familyMembers} href="/customer/family" />
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-6">
                <Panel title="Upcoming renewals" action={<Link href="/customer/renewals" className="text-[13px] font-semibold text-primary-600">See all</Link>} flush>
                  <List empty={<EmptyState icon={RefreshCw} title="Nothing due soon" description="No policy needs renewing in the next 60 days." />}>
                    {d.upcomingRenewals.map((p) => <PolicyRow key={p.id} p={p} />)}
                  </List>
                </Panel>
                <Panel title={`Claims${d.counts.openClaims ? ` · ${d.counts.openClaims} open` : ''}`} action={<Link href="/customer/claims" className="text-[13px] font-semibold text-primary-600">See all</Link>} flush>
                  <List empty={<EmptyState icon={HeartPulse} title="No claims" description="Need to make a claim? Ask your agency for help from the Claims page." />}>
                    {d.recentClaims.map((c) => (
                      <Link key={c.id} href={`/customer/claims/${c.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-slate-900">Claim {c.claimNumber}</p>
                          <p className="truncate text-[12.5px] text-slate-500">{c.policy ? `${humanize(c.policy.type)} · ${c.policy.insurer}` : ''} · Reported {fmtDate(c.reportedDate)}</p>
                        </div>
                        <span className="hidden text-[13px] font-semibold tabular-nums sm:block">{rupees(c.claimedAmountPaise)}</span>
                        <Status s={c.status} />
                      </Link>
                    ))}
                  </List>
                </Panel>
              </div>
              <Panel title="Your agency">
                <Async q={agency} lines={3}>
                  {(a) => (
                    <div className="space-y-4 text-[13.5px]">
                      <div>
                        <p className="text-[15px] font-semibold text-slate-900">{a.name}</p>
                        {a.address && <p className="mt-0.5 text-slate-500">{a.address}</p>}
                        {a.phone && <a href={`tel:${a.phone}`} className="mt-2 inline-flex items-center gap-2 font-semibold text-primary-600"><Phone className="h-4 w-4" />{a.phone}</a>}
                      </div>
                      {a.agents.length > 0 && (
                        <div className="space-y-3 border-t border-slate-900/[0.07] pt-4">
                          <p className="text-[12.5px] font-medium text-slate-500">Your agent{a.agents.length > 1 ? 's' : ''}</p>
                          {a.agents.map((ag) => (
                            <div key={ag.name} className="space-y-1">
                              <p className="font-semibold text-slate-900">{ag.name}</p>
                              {ag.phone && <a href={`tel:${ag.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-primary-600"><Phone className="h-3.5 w-3.5" />{ag.phone}</a>}
                              {ag.email && <a href={`mailto:${ag.email}`} className="flex items-center gap-2 text-slate-600 hover:text-primary-600"><Mail className="h-3.5 w-3.5" />{ag.email}</a>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </Async>
              </Panel>
            </div>
          </>
        )}
      </Async>
    </>
  );
}
