/**
 * One family member (/customer/family/members/:id): details and which of the customer's OWN policies
 * cover them (GET /family/members/:id). Offers relationship correction / removal requests.
 */
'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { capi, unwrap } from '../../../../../../lib/customerApi';
import { FamilyMemberDetail, fmtDate } from '../../../../../../lib/customerTypes';
import { Async, Facts, List, PageTitle, Panel, PolicyRow, useCustomerData } from '../../../../../../components/customer/kit';
import { Button } from '../../../../../../components/ui/Button';

export default function FamilyMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useCustomerData(() => unwrap<FamilyMemberDetail>(capi.get(`/family/members/${id}`)), [id]);
  return (
    <Async q={q} lines={6}>
      {(m) => {
        const req = (type: string) => `/customer/requests?new=${type}&group=${m.familyGroup?.id ?? ''}&member=${m.id}`;
        return (
          <>
            <PageTitle
              back="/customer/family"
              title={m.name}
              subtitle={`${m.relationship}${m.familyGroup ? ` · ${m.familyGroup.name}` : ''}`}
              action={
                !m.isMe && m.familyGroup ? (
                  <>
                    <Link href={req('relationship_correction')}><Button variant="outline">Correct relationship</Button></Link>
                    <Link href={req('family_remove')}><Button variant="ghost">Ask to remove</Button></Link>
                  </>
                ) : undefined
              }
            />
            <Panel title="Details">
              <Facts rows={[['Relationship', m.relationship], ['Gender', m.gender], ['Date of birth', m.dateOfBirth ? fmtDate(m.dateOfBirth) : null]]} />
            </Panel>
            <Panel title="Covered by your policies" flush>
              <List empty={<p className="px-5 py-6 text-[13px] text-slate-500">None of your policies list {m.isMe ? 'you' : m.name} as insured.</p>}>
                {m.coveredBy.map((p) => <PolicyRow key={p.id} p={p} />)}
              </List>
            </Panel>
          </>
        );
      }}
    </Async>
  );
}
