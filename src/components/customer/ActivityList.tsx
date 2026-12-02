/** Vault activity: who opened, shared or changed which document (GET /activity or /documents/:id/activity). */
'use client';

import React from 'react';
import { capi, unwrap } from '../../lib/customerApi';
import { ActivityItem, fmtDateTime, humanize } from '../../lib/customerTypes';
import { Async, useCustomerData } from './kit';

export const ActivityList = ({ documentId }: { documentId?: string }) => {
  const q = useCustomerData(() => unwrap<ActivityItem[]>(capi.get(documentId ? `/documents/${documentId}/activity` : '/activity')), [documentId]);
  return (
    <Async q={q}>
      {(rows) =>
        rows.length ? (
          <ul className="divide-y divide-slate-900/[0.06]">
            {rows.map((a) => (
              <li key={a.id} className="px-5 py-2.5 text-[13px]">
                <span className="font-semibold text-slate-900">{a.actor.name}</span> <span className="text-slate-600">{humanize(a.action).toLowerCase()}</span>
                {!documentId && a.documentName && <span className="text-slate-600"> · {a.documentName}</span>}
                {a.version ? <span className="text-slate-500"> (v{a.version})</span> : null}
                <span className="block text-[12px] text-slate-500">{fmtDateTime(a.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-6 text-[13px] text-slate-500">No activity yet.</p>
        )
      }
    </Async>
  );
};
