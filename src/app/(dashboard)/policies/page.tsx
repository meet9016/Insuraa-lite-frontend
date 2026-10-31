/**
 * Policies of the current workspace (GET /v1/app/policies): search, status/type filters, paging.
 * The status shown is the server's effectiveStatus (an Active policy past its end date shows as
 * Expired). "New policy" appears with policies.create.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, Plus, Search, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Policy, POLICY_TYPES } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../lib/utils';
import { fromPaise } from '../../../lib/validation';

const STATUSES = ['Draft', 'Active', 'Lapsed', 'Cancelled', 'Expired'];

export default function PoliciesPage() {
  const { can } = useAuth();
  const [rows, setRows] = useState<Policy[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (search) params.search = search;
      if (status) params.status = status;
      if (type) params.type = type;
      const res = await api.get('/v1/app/policies', { params });
      setRows(res.data.data);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load policies.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, type]);

  useEffect(() => {
    load();
  }, [load]);

  const select = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center space-x-2">
            <FileText className="w-6 h-6 text-primary-600" />
            <span>Policies</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Insurance policies held by your customers.</p>
        </div>
        {can('policies.create') && (
          <Link href="/policies/new">
            <Button className="space-x-1.5"><Plus className="w-4 h-4" /><span>New policy</span></Button>
          </Link>
        )}
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Policy number, insurer or plan..." className="w-full rounded-lg border border-slate-200 pl-9 pr-4 py-2 text-xs" />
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

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
            <tr>
              <th className="py-3 px-4">Policy</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Sum insured</th>
              <th className="py-3 px-4">Premium</th>
              <th className="py-3 px-4">Period</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-400">Loading policies...</td></tr>
            ) : error ? (
              <tr><td colSpan={7} className="py-10 text-center text-rose-600">{error}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-400">No policies found.</td></tr>
            ) : (
              rows.map((p) => (
                <tr key={p._id} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4"><Link href={`/policies/${p._id}`} className="font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link><p className="text-slate-500">{p.insurer}</p></td>
                  <td className="py-3 px-4">{p.customer?.name ?? '—'}</td>
                  <td className="py-3 px-4">{p.type}</td>
                  <td className="py-3 px-4">{formatCurrency(fromPaise(p.sumInsuredPaise))}</td>
                  <td className="py-3 px-4">{formatCurrency(fromPaise(p.premiumPaise))} <span className="text-slate-400">/ {p.premiumFrequency}</span></td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(p.startDate)} – {formatDate(p.endDate)}</td>
                  <td className="py-3 px-4"><StatusBadge status={p.effectiveStatus} /></td>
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
