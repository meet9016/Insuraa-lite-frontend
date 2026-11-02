/**
 * Claims of the current workspace (GET /v1/app/claims): search by claim number/description,
 * status filter, optional ?policyId= filter, paging. "New claim" appears with claims.create.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ClipboardList, Plus, Search, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Claim } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../lib/utils';
import { fromPaise } from '../../../lib/validation';

const STATUSES = ['Submitted', 'UnderReview', 'Approved', 'Rejected', 'Settled', 'Closed'];
const claimVariant = (s: string) => (s === 'Approved' || s === 'Settled' ? 'success' : s === 'Rejected' ? 'danger' : s === 'Closed' ? 'neutral' : s === 'UnderReview' ? 'warning' : 'info');

function ClaimsList() {
  const { can } = useAuth();
  const params = useSearchParams();
  const policyId = params.get('policyId') ?? '';
  const [rows, setRows] = useState<Claim[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q: Record<string, string | number> = { page, limit: 20 };
      if (search) q.search = search;
      if (status) q.status = status;
      if (policyId) q.policyId = policyId;
      const res = await api.get('/v1/app/claims', { params: q });
      setRows(res.data.data);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load claims.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, policyId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-primary-600" />
            <span>Claims</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">{policyId ? 'Claims for one policy.' : 'Claims raised on your customers’ policies.'}</p>
        </div>
        {can('claims.create') && (
          <Link href={policyId ? `/claims/new?policyId=${policyId}` : '/claims/new'}>
            <Button className="space-x-1.5"><Plus className="w-4 h-4" /><span>New claim</span></Button>
          </Link>
        )}
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Claim number or description..." className="w-full rounded-lg border border-slate-200 pl-9 pr-4 py-2 text-xs" />
        </div>
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button onClick={() => load()} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[11.5px] border-b border-slate-900/[0.06]">
            <tr>
              <th className="py-3 px-4">Claim</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Policy</th>
              <th className="py-3 px-4">Incident</th>
              <th className="py-3 px-4">Claimed</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {loading ? (
              <tr><td colSpan={6} className="py-10 text-center text-slate-400">Loading claims...</td></tr>
            ) : error ? (
              <tr><td colSpan={6} className="py-10 text-center text-rose-600">{error}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-slate-400">No claims found.</td></tr>
            ) : (
              rows.map((c) => (
                <tr key={c._id} className="hover:bg-slate-100/60">
                  <td className="py-3 px-4"><Link href={`/claims/${c._id}`} className="font-semibold text-primary-700 hover:underline">{c.claimNumber}</Link></td>
                  <td className="py-3 px-4">{c.customer?.name ?? '—'}</td>
                  <td className="py-3 px-4">{c.policy?.policyNumber ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(c.incidentDate)}</td>
                  <td className="py-3 px-4">{formatCurrency(fromPaise(c.claimedAmountPaise))}</td>
                  <td className="py-3 px-4"><Badge variant={claimVariant(c.status)}>{c.status}</Badge></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{meta.total} claim{meta.total === 1 ? '' : 's'}</span>
        <div className="space-x-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}

export default function ClaimsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading claims...</div>}>
      <ClaimsList />
    </Suspense>
  );
}
