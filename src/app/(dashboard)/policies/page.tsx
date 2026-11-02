/**
 * My Policies (GET /v1/app/policies): search (policy number, insurer, plan, customer name),
 * status / type filters, paging, and ?customerId= for one customer's policies. Columns follow the
 * policy passport: policy no., insured name, insurance company, product, sub-product, broker,
 * reference by, gross premium, sum insured, reg. no. (Motor), issue / start / end dates, status.
 * ?search= and ?status= (from the top-bar search and the dashboard) preset the filters.
 * The status shown is the server's effectiveStatus (an Active policy past its end date shows as
 * Expired). "Upload Policy" and "New policy" appear with policies.create.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileText, Plus, Search, RefreshCw, UploadCloud, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Policy, POLICY_TYPES } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../lib/utils';
import { fromPaise } from '../../../lib/validation';

const STATUSES = ['Draft', 'Active', 'Lapsed', 'Cancelled', 'Expired'];

const SUB_PRODUCT: Record<string, string> = { Single: 'Individual', Floater: 'Family Floater', Group: 'Group' };
const subProductOf = (p: Policy) => {
  const d = p.details ?? {};
  if (p.type === 'Health') return SUB_PRODUCT[String(d.health_cover_type ?? '')] ?? null;
  if (p.type === 'Motor') return (d.motor_cover_type as string) ?? null;
  return (d.policy_category as string) ?? null;
};
const lakh = (rupees: number) => (rupees >= 1e7 ? `₹${+(rupees / 1e7).toFixed(2)}Cr` : rupees >= 1e5 ? `₹${+(rupees / 1e5).toFixed(2)}L` : formatCurrency(rupees));

function Policies() {
  const { can } = useAuth();
  const params = useSearchParams();
  const customerId = params.get('customerId') ?? '';
  const [rows, setRows] = useState<Policy[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const urlSearch = params.get('search') ?? '';
  const urlStatus = params.get('status') ?? '';
  const [search, setSearch] = useState(urlSearch);
  const [status, setStatus] = useState(urlStatus);
  // The top-bar search and dashboard links open this page with ?search= / ?status=.
  useEffect(() => {
    setSearch(urlSearch);
    setStatus(urlStatus);
    setPage(1);
  }, [urlSearch, urlStatus]);
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query: Record<string, string | number> = { page, limit: 20 };
      if (search) query.search = search;
      if (status) query.status = status;
      if (type) query.type = type;
      if (customerId) query.customerId = customerId;
      const res = await api.get('/v1/app/policies', { params: query });
      setRows(res.data.data);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load policies.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, type, customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const select = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-primary-600" />
            <span>Policies</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Insurance policies held by your customers.</p>
        </div>
        {can('policies.create') && (
          <div className="flex gap-2">
            <Link href="/policies/upload"><Button className="space-x-1.5"><UploadCloud className="w-4 h-4" /><span>Upload Policy</span></Button></Link>
            <Link href="/policies/new"><Button variant="outline" className="space-x-1.5"><Plus className="w-4 h-4" /><span>New policy</span></Button></Link>
          </div>
        )}
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Policy number, customer, insurer or plan..." className="w-full rounded-lg border border-slate-200 pl-9 pr-4 py-2 text-xs" />
        </div>
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className={select}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={type} onChange={(e) => { setPage(1); setType(e.target.value); }} className={select}>
          <option value="">All types</option>
          {POLICY_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <button onClick={() => load()} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
      </Card>

      {customerId && (
        <p className="text-xs text-slate-600 flex items-center gap-2">Showing one customer’s policies<Link href="/policies" className="inline-flex items-center gap-1 text-primary-700 hover:underline"><X className="w-3.5 h-3.5" />Show all</Link></p>
      )}

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-[13px] whitespace-nowrap">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[11.5px] border-b border-slate-900/[0.06]">
            <tr>
              <th className="py-3 px-4">Policy no.</th>
              <th className="py-3 px-4">Insured name</th>
              <th className="py-3 px-4">Insurance company</th>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">Sub-product</th>
              <th className="py-3 px-4">Broker</th>
              <th className="py-3 px-4">Reference by</th>
              <th className="py-3 px-4 text-right">Gross premium</th>
              <th className="py-3 px-4 text-right">Sum insured</th>
              <th className="py-3 px-4">Reg. no.</th>
              <th className="py-3 px-4">Issue date</th>
              <th className="py-3 px-4">Start date</th>
              <th className="py-3 px-4">End date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 sticky right-0 bg-slate-100">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {loading ? (
              <tr><td colSpan={15} className="py-10 text-center text-slate-400">Loading policies...</td></tr>
            ) : error ? (
              <tr><td colSpan={15} className="py-10 text-center text-rose-600">{error}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={15} className="py-10 text-center text-slate-400">No policies found.</td></tr>
            ) : (
              rows.map((p) => (
                <tr key={p._id} className="hover:bg-slate-100/60">
                  <td className="py-3 px-4"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 bg-primary-50 border border-primary-100 rounded px-2 py-0.5 hover:underline">{p.policyNumber}</Link></td>
                  <td className="py-3 px-4 font-medium text-slate-900">{p.customer?.name ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{p.insurer}</td>
                  <td className="py-3 px-4"><span className="rounded bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 font-semibold uppercase text-[10px]">{p.type}</span></td>
                  <td className="py-3 px-4 text-slate-600">{subProductOf(p) ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{p.intermediary?.name ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-600">{p.referenceBy ?? '—'}</td>
                  <td className="py-3 px-4 text-right font-mono">{formatCurrency(fromPaise(p.premiumPaise))}</td>
                  <td className="py-3 px-4 text-right font-mono">{lakh(fromPaise(p.sumInsuredPaise))}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{(p.details?.registration_number as string) ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-500">{p.issueDate ? formatDate(p.issueDate) : '—'}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(p.startDate)}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(p.endDate)}</td>
                  <td className="py-3 px-4"><StatusBadge status={p.effectiveStatus} /></td>
                  <td className="py-3 px-4 sticky right-0 bg-white">
                    <span className="inline-flex gap-2">
                      <Link href={`/policies/${p._id}`} className="rounded border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50">View</Link>
                      {can('policies.update') && p.status !== 'Cancelled' && <Link href={`/policies/${p._id}/edit`} className="rounded border border-primary-200 bg-primary-50 px-2 py-1 text-primary-700 hover:bg-primary-100">Edit</Link>}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{meta.total} polic{meta.total === 1 ? 'y' : 'ies'}</span>
        <div className="space-x-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}

export default function PoliciesPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading policies...</div>}>
      <Policies />
    </Suspense>
  );
}
