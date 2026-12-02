/**
 * One policy (/customer/policies/:id): cover, premium, insured people, nominee, add-ons, the agent
 * and the policy PDFs (GET /policies/:id; PDFs via /policies/:id/documents/:documentId/content).
 * Only customer-visible fields are sent by the backend.
 */
'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { Download, Eye, FileText, HeartPulse, Mail, Phone } from 'lucide-react';
import { capi, openCustomerFile, unwrap } from '../../../../../lib/customerApi';
import { fmtBytes, fmtDate, humanize, PolicyDetail, rupees } from '../../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../../components/customer/kit';
import { Button } from '../../../../../components/ui/Button';
import { useToast } from '../../../../../components/ui/Toast';

export default function CustomerPolicyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const q = useCustomerData(() => unwrap<PolicyDetail>(capi.get(`/policies/${id}`)), [id]);

  const open = (docId: string, fileName: string, download = false) =>
    openCustomerFile(`/policies/${id}/documents/${docId}/content`, { download, fileName }).catch((e) => toast.apiError(e, 'The document could not be opened.'));

  return (
    <Async q={q} lines={8}>
      {(p) => (
        <>
          <PageTitle
            back="/customer/policies"
            title={<span className="flex flex-wrap items-center gap-3">{humanize(p.type)} · {p.insurer} <Status s={p.status} /></span>}
            subtitle={`Policy no. ${p.policyNumber}${p.planName ? ` · ${p.planName}` : ''}`}
            action={
              <Link href={`/customer/claims/assistance/new?policyId=${p.id}`}>
                <Button variant="outline"><HeartPulse className="mr-2 h-4 w-4" />Get claim help</Button>
              </Link>
            }
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-6">
              <Panel title="Cover and dates">
                <Facts
                  rows={[
                    ['Sum insured', rupees(p.sumInsuredPaise)],
                    ['Start date', fmtDate(p.startDate)],
                    ['End / renewal date', fmtDate(p.endDate)],
                    ['Days left', p.status === 'Active' ? (p.daysToExpiry < 0 ? `Ended ${-p.daysToExpiry} days ago` : `${p.daysToExpiry} days`) : null],
                    ['Issue date', p.issueDate ? fmtDate(p.issueDate) : null],
                    ['Plan type', p.planType],
                    ['Policy term', p.policyTermYears ? `${p.policyTermYears} years` : null],
                    ['Premium paying term', p.premiumTermYears ? `${p.premiumTermYears} years` : null],
                    ['Premiums end', p.premiumEndDate ? fmtDate(p.premiumEndDate) : null],
                    ['Maturity amount', p.maturityAmountPaise ? rupees(p.maturityAmountPaise) : null],
                    ['TPA', p.tpaName],
                  ]}
                />
              </Panel>
              <Panel title="Premium">
                <Facts
                  rows={[
                    ['Total premium', `${rupees(p.premiumPaise)} / ${p.premiumFrequency?.toLowerCase()}`],
                    ['Net premium', p.netPremiumPaise ? rupees(p.netPremiumPaise) : null],
                    ['GST', p.gstPaise ? rupees(p.gstPaise) : null],
                  ]}
                />
                {p.addons.length > 0 && (
                  <div className="mt-4 border-t border-slate-900/[0.07] pt-4">
                    <p className="mb-2 text-[12.5px] font-medium text-slate-500">Add-ons</p>
                    <ul className="space-y-1 text-[14px]">
                      {p.addons.map((a) => (
                        <li key={a.name} className="flex justify-between gap-3"><span>{a.name}</span>{a.premiumPaise ? <span className="tabular-nums text-slate-600">{rupees(a.premiumPaise)}</span> : null}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>
              {(p.insuredPersons.length > 0 || p.nominee) && (
                <Panel title="People on this policy">
                  {p.insuredPersons.length > 0 && (
                    <ul className="divide-y divide-slate-900/[0.06]">
                      {p.insuredPersons.map((i, n) => (
                        <li key={`${i.name}-${n}`} className="flex justify-between gap-3 py-2 text-[14px]">
                          <span className="font-semibold text-slate-900">{i.name}</span>
                          <span className="text-slate-500">{[i.relationship, i.gender, i.age ? `${i.age} yrs` : null].filter(Boolean).join(' · ')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {p.nominee && <p className="mt-3 text-[13.5px] text-slate-600">Nominee: <span className="font-semibold text-slate-900">{p.nominee.name}</span>{p.nominee.relationship ? ` (${p.nominee.relationship})` : ''}</p>}
                </Panel>
              )}
            </div>
            <div className="space-y-6">
              <Panel title="Policy documents" flush>
                {p.documents.length ? (
                  <ul className="divide-y divide-slate-900/[0.06]">
                    {p.documents.map((d) => (
                      <li key={d.documentId} className="flex items-center gap-3 px-5 py-3">
                        <FileText className="h-5 w-5 shrink-0 text-rose-500" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-slate-900">{d.fileName}</p>
                          <p className="text-[12px] text-slate-500">{fmtBytes(d.sizeBytes)}{d.pages ? ` · ${d.pages} pages` : ''}</p>
                        </div>
                        <button type="button" onClick={() => open(d.documentId, d.fileName)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={`View ${d.fileName}`}><Eye className="h-4 w-4" /></button>
                        <button type="button" onClick={() => open(d.documentId, d.fileName, true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={`Download ${d.fileName}`}><Download className="h-4 w-4" /></button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-5 py-6 text-[13px] text-slate-500">No documents yet. Ask your agent for a copy of the policy.</p>
                )}
              </Panel>
              {p.agent && (
                <Panel title="Your agent">
                  <div className="space-y-1.5 text-[13.5px]">
                    <p className="font-semibold text-slate-900">{p.agent.name}</p>
                    {p.agent.phone && <a href={`tel:${p.agent.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-primary-600"><Phone className="h-3.5 w-3.5" />{p.agent.phone}</a>}
                    {p.agent.email && <a href={`mailto:${p.agent.email}`} className="flex items-center gap-2 text-slate-600 hover:text-primary-600"><Mail className="h-3.5 w-3.5" />{p.agent.email}</a>}
                  </div>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </Async>
  );
}
