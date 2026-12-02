/** Renewals (/customer/renewals): policies ending soon, grouped as overdue / 30 / 60 / 90 days (GET /renewals). */
'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { capi, unwrap } from '../../../../lib/customerApi';
import { PolicyBrief } from '../../../../lib/customerTypes';
import { Async, PageTitle, Panel, PolicyRow, useCustomerData } from '../../../../components/customer/kit';
import { EmptyState } from '../../../../components/ui/States';

const GROUPS: [string, string, string][] = [
  ['overdue', 'Overdue', 'These have ended. Contact your agent to renew.'],
  ['due_30', 'Within 30 days', ''],
  ['due_60', 'Within 60 days', ''],
  ['due_90', 'Within 90 days', ''],
];

export default function CustomerRenewalsPage() {
  const q = useCustomerData(() => unwrap<PolicyBrief[]>(capi.get('/renewals')));
  return (
    <>
      <PageTitle title="Renewals" subtitle="Policies that end soon. Your agent will contact you, or you can call them." />
      <Async q={q}>
        {(rows) =>
          rows.length === 0 ? (
            <Panel><EmptyState icon={RefreshCw} title="Nothing to renew" description="No policy ends in the next 90 days." /></Panel>
          ) : (
            <div className="space-y-6">
              {GROUPS.map(([key, title, note]) => {
                const list = rows.filter((r) => r.bucket === key);
                if (!list.length) return null;
                return (
                  <Panel key={key} title={`${title} · ${list.length}`} flush>
                    {note && <p className="border-b border-slate-900/[0.06] bg-rose-50 px-5 py-2 text-[12.5px] text-rose-700">{note}</p>}
                    <div className="divide-y divide-slate-900/[0.06]">{list.map((p) => <PolicyRow key={p.id} p={p} />)}</div>
                  </Panel>
                );
              })}
            </div>
          )
        }
      </Async>
    </>
  );
}
