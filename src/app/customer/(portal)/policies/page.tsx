/** The customer's policies (/customer/policies), filtered by status and type (GET /policies). */
'use client';

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { capi, unwrapPage } from '../../../../lib/customerApi';
import { PolicyBrief } from '../../../../lib/customerTypes';
import { Async, List, PageTitle, Panel, PolicyRow, useCustomerData } from '../../../../components/customer/kit';
import { EmptyState } from '../../../../components/ui/States';
import { Pagination } from '../../../../components/ui/Pagination';
import { cn } from '../../../../lib/utils';

const STATUSES = ['', 'Active', 'Expired', 'Lapsed', 'Cancelled'];
const TYPES = ['', 'Health', 'Life', 'Motor', 'Home', 'Travel', 'Commercial', 'Other'];

const Chips = ({ values, value, onChange, all }: { values: string[]; value: string; onChange: (v: string) => void; all: string }) => (
  <div className="flex flex-wrap gap-1.5">
    {values.map((v) => (
      <button key={v || 'all'} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className={cn('rounded-full border px-3 py-1 text-[13px] font-semibold', value === v ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
        {v || all}
      </button>
    ))}
  </div>
);

export default function CustomerPoliciesPage() {
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const q = useCustomerData(
    () => unwrapPage<PolicyBrief>(capi.get('/policies', { params: { page, limit: 20, ...(status ? { status } : {}), ...(type ? { type } : {}) } })),
    [status, type, page],
  );
  const pick = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };

  return (
    <>
      <PageTitle title="My policies" subtitle="Every policy your agency manages for you." />
      <div className="space-y-2">
        <Chips values={STATUSES} value={status} onChange={pick(setStatus)} all="All statuses" />
        <Chips values={TYPES} value={type} onChange={pick(setType)} all="All types" />
      </div>
      <Async q={q}>
        {(r) => (
          <Panel flush>
            <List empty={<EmptyState icon={ShieldCheck} title="No policies here" description={status || type ? 'Try another filter.' : 'Your agency hasn’t added any policies for you yet.'} />}>
              {r.items.map((p) => <PolicyRow key={p.id} p={p} />)}
            </List>
            {r.totalPages > 1 && <div className="border-t border-slate-900/[0.07] px-5 py-3"><Pagination page={page} totalPages={r.totalPages} total={r.total} pageSize={20} itemLabel="policies" onPageChange={setPage} /></div>}
          </Panel>
        )}
      </Async>
    </>
  );
}
