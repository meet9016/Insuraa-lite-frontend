/**
 * Family (/customer/family): the family groups the customer is in (names and relationships only,
 * GET /family). Changes are requests the agency approves (see /customer/requests).
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, UserPlus, Users } from 'lucide-react';
import { capi, unwrap } from '../../../../lib/customerApi';
import { FamilyGroup } from '../../../../lib/customerTypes';
import { Async, PageTitle, Panel, useCustomerData } from '../../../../components/customer/kit';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/States';

export default function CustomerFamilyPage() {
  const q = useCustomerData(() => unwrap<FamilyGroup[]>(capi.get('/family')));
  return (
    <>
      <PageTitle
        title="My family"
        subtitle="The family members your agency has on record. Changes are sent to your agency for approval."
        action={<Link href="/customer/requests?new=family_add"><Button variant="outline"><UserPlus className="mr-2 h-4 w-4" />Add a member</Button></Link>}
      />
      <Async q={q}>
        {(groups) =>
          groups.length === 0 ? (
            <Panel><EmptyState icon={Users} title="No family group yet" description="Ask your agency to add your family, or send a request to add a member." /></Panel>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <Panel key={g.id} title={`${g.name} · ${g.members.length} members`} action={<span className="text-[12.5px] text-slate-500">{g.myPoliciesCount} of your policies</span>} flush>
                  <div className="divide-y divide-slate-900/[0.06]">
                    {g.members.map((m) => (
                      <Link key={m.id} href={`/customer/family/members/${m.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-50 text-[13px] font-bold text-primary-700">{m.name.slice(0, 1).toUpperCase()}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-slate-900">{m.name}</p>
                          <p className="text-[12.5px] text-slate-500">{m.relationship}</p>
                        </div>
                        {m.isMe && <Badge variant="info">You</Badge>}
                        {m.isPrimary && <Badge>Head of family</Badge>}
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </Link>
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
          )
        }
      </Async>
    </>
  );
}
