/**
 * Commissions (GET /v1/app/commissions, commissions.read): every commission record with totals by
 * status, filtered by status, agent, product, insurance company, policy number and date added
 * (India time). Agents see only their own records (the backend ignores an agent filter for them).
 * Views: Records (with Open = the policy's commission dialog, and the approve / pay / cancel actions
 * for approvers) and By agent (GET /commissions/by-agent: count and payout per agent and status).
 * Export: the filtered records as a CSV file for Excel. ?agentId= presets the agent filter.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Download, IndianRupee, Search } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { AgentRef, Commission, CommissionStatus, CommissionTotals, InsuranceCompany, Policy, POLICY_TYPES } from '../../../types';
import { agentLabel, downloadExport, inr } from '../../../lib/workflow';
import { listInsurers } from '../../../lib/insurers';
import { cn, formatDate } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { useToast } from '../../../components/ui/Toast';
import { CommissionModal } from '../../../components/policies/actions/CommissionModal';
import { CommissionStatusActions } from '../../../components/commissions/CommissionStatusActions';

const STATUSES: CommissionStatus[] = ['Pending', 'Approved', 'Paid', 'Cancelled'];
const control = 'h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-800';
type ByAgent = { agent: AgentRef | null; byStatus: CommissionTotals }[];

function Commissions() {
  const { can, role } = useAuth();
  const toast = useToast();
  const params = useSearchParams();
  const isAgent = role === 'agent';
  const [view, setView] = useState<'records' | 'agents'>('records');
  const [filters, setFilters] = useState({ status: '', agentId: params.get('agentId') ?? '', product: '', insuranceCompanyId: '', search: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Commission[] | null>(null);
  const [totals, setTotals] = useState<CommissionTotals>({});
  const [byAgent, setByAgent] = useState<ByAgent | null>(null);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [agents, setAgents] = useState<{ _id: string; name: string; agentCode: string | null }[]>([]);
  const [insurers, setInsurers] = useState<InsuranceCompany[]>([]);
  const [open, setOpen] = useState<Policy | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (can('policies.assign')) api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => setAgents([]));
    listInsurers().then(setInsurers, () => setInsurers([]));
  }, [can]);

  const query = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim() !== '')), [filters]);
  const set = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setPage(1); setFilters((f) => ({ ...f, [k]: e.target.value })); };

  const load = useCallback(async () => {
    setError(null);
    try {
      if (view === 'records') {
        const res = await api.get('/v1/app/commissions', { params: { ...query, page, limit: 20 } });
        setRows(res.data.data.commissions);
        setTotals(res.data.data.totals);
        setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
      } else {
        setByAgent((await api.get('/v1/app/commissions/by-agent', { params: query })).data.data);
      }
    } catch (err) {
      setRows([]);
      setByAgent([]);
      setError(getErrorMessage(err, 'Could not load commissions.'));
    }
  }, [view, query, page]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const openPolicy = async (c: Commission) => {
    try {
      setOpen((await api.get(`/v1/app/policies/${c.policyId}`)).data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not open the policy.'));
    }
  };
  const exportFile = async () => {
    setExporting(true);
    try {
      const truncated = await downloadExport('/v1/app/commissions/export', query, 'commissions.csv');
      toast.success(truncated ? 'Exported the first 10,000 records. Narrow the filters to export the rest.' : 'Commission report exported.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not export commissions.'));
    } finally {
      setExporting(false);
    }
  };

  if (!can('commissions.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view commissions.</p>;

  const tiles: { status: CommissionStatus; tone: string }[] = [{ status: 'Pending', tone: 'bg-tile-3' }, { status: 'Approved', tone: 'bg-tile-1' }, { status: 'Paid', tone: 'bg-tile-2' }, { status: 'Cancelled', tone: 'bg-tile-4' }];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><IndianRupee className="w-6 h-6 text-primary-600" />Commissions</h1>
          <p className="text-[13px] text-slate-500 mt-1">{isAgent ? 'Your commission on the policies assigned to you.' : 'Commission and payout per policy. Add one from a policy’s Commission action.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isAgent && (
            <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="View">
              <button role="tab" aria-selected={view === 'records'} onClick={() => setView('records')} className={cn('h-8 px-3 rounded-lg text-[13px] font-semibold', view === 'records' ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}>Records</button>
              <button role="tab" aria-selected={view === 'agents'} onClick={() => setView('agents')} className={cn('h-8 px-3 rounded-lg text-[13px] font-semibold', view === 'agents' ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}>By agent</button>
            </div>
          )}
          <Button variant="outline" onClick={exportFile} isLoading={exporting}><Download className="w-4 h-4 mr-1.5" />Export to Excel</Button>
        </div>
      </div>

      {view === 'records' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {tiles.map((t) => (
            <button key={t.status} type="button" onClick={() => { setPage(1); setFilters((f) => ({ ...f, status: f.status === t.status ? '' : t.status })); }} aria-pressed={filters.status === t.status} className={cn('ins-kpi text-left', t.tone, filters.status === t.status && 'ring-2 ring-primary-500')}>
              <p className="text-[13px] font-semibold opacity-70">{t.status}</p>
              <p className="mt-3 text-[22px] font-semibold tracking-tight leading-none tabular-nums">{inr(totals[t.status]?.payoutPaise ?? 0)}</p>
              <p className="mt-auto pt-3 text-xs font-semibold opacity-70">{totals[t.status]?.count ?? 0} record{totals[t.status]?.count === 1 ? '' : 's'} · payout after TDS</p>
            </button>
          ))}
        </div>
      )}

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Policy number" value={filters.search} onChange={set('search')} placeholder="Policy number" className={`${control} w-full pl-9`} />
        </div>
        <select aria-label="Status" value={filters.status} onChange={set('status')} className={control}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Product" value={filters.product} onChange={set('product')} className={control}><option value="">All products</option>{POLICY_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        {!isAgent && can('policies.assign') && (
          <select aria-label="Agent" value={filters.agentId} onChange={set('agentId')} className={control}>
            <option value="">All agents</option>
            {agents.map((a) => <option key={a._id} value={a._id}>{agentLabel(a)}</option>)}
            {filters.agentId && !agents.some((a) => a._id === filters.agentId) && <option value={filters.agentId}>Selected agent</option>}
          </select>
        )}
        <select aria-label="Insurance company" value={filters.insuranceCompanyId} onChange={set('insuranceCompanyId')} className={control}><option value="">All insurance companies</option>{insurers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <div className="flex items-center gap-1.5 lg:col-span-2">
          <input type="date" aria-label="Added from" value={filters.from} max={filters.to || undefined} onChange={set('from')} className={`${control} w-full`} />
          <span className="text-slate-400 text-xs">to</span>
          <input type="date" aria-label="Added to" value={filters.to} min={filters.from || undefined} onChange={set('to')} className={`${control} w-full`} />
        </div>
      </Card>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

      {view === 'records' ? (
        <>
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-left text-[13px] whitespace-nowrap">
              <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]">
                <tr><th className="py-3 px-4">Policy</th><th className="py-3 px-4">Product</th><th className="py-3 px-4">Insurance company</th>{!isAgent && <th className="py-3 px-4">Agent</th>}<th className="py-3 px-4">Premium</th><th className="py-3 px-4 text-right">Rate</th><th className="py-3 px-4 text-right">Commission</th><th className="py-3 px-4 text-right">TDS</th><th className="py-3 px-4 text-right">Total payout</th><th className="py-3 px-4">Status</th><th className="py-3 px-4">Added</th><th className="py-3 px-4" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.06]">
                {rows === null ? (
                  <tr><td colSpan={12} className="py-10 text-center text-slate-500">Loading commissions...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={12} className="py-12 text-center text-slate-500">{Object.keys(query).length ? 'No commission records match.' : 'No commission records yet.'}</td></tr>
                ) : (
                  rows.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-100/60">
                      <td className="py-3 px-4"><Link href={`/policies/${c.policyId}`} className="font-mono font-semibold text-primary-700 hover:underline">{c.policyNumber}</Link></td>
                      <td className="py-3 px-4">{c.product}</td>
                      <td className="py-3 px-4">{c.insurer}</td>
                      {!isAgent && <td className="py-3 px-4">{agentLabel(c.agent)}</td>}
                      <td className="py-3 px-4">{c.premiumBasis} · <span className="tabular-nums">{inr(c.premiumPaise)}</span></td>
                      <td className="py-3 px-4 text-right tabular-nums">{c.calculation === 'Percentage' ? `${(c.rateBp ?? 0) / 100}%` : 'Fixed'}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{inr(c.commissionPaise)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{inr(c.tdsPaise)} <span className="text-slate-500">({c.tdsBp / 100}%)</span></td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900">{inr(c.payoutPaise)}</td>
                      <td className="py-3 px-4"><StatusBadge status={c.status} />{c.paidAt && <span className="block text-[12px] text-slate-500 mt-0.5">{formatDate(c.paidAt)}{c.paymentReference ? ` · ${c.paymentReference}` : ''}</span>}</td>
                      <td className="py-3 px-4 text-slate-600">{formatDate(c.createdAt)}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex gap-1.5 items-center">
                          <Button size="sm" variant="outline" onClick={() => openPolicy(c)}>Open</Button>
                          <CommissionStatusActions commission={c} onChanged={load} />
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
          <div className="flex items-center justify-between text-[13px] text-slate-600">
            <span>{meta.total} record{meta.total === 1 ? '' : 's'}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {meta.page} of {meta.totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      ) : (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full text-left text-[13px] whitespace-nowrap">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold border-b border-slate-900/[0.06]">
              <tr><th className="py-3 px-4">Agent</th>{STATUSES.map((s) => <th key={s} className="py-3 px-4 text-right">{s}</th>)}<th className="py-3 px-4 text-right">Due (pending + approved)</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {byAgent === null ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-500">Loading...</td></tr>
              ) : byAgent.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-slate-500">No commission records.</td></tr>
              ) : (
                byAgent.map((r, i) => (
                  <tr key={r.agent?._id ?? `none-${i}`}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{r.agent ? <Link href={`/agents/${r.agent._id}`} className="hover:underline">{agentLabel(r.agent)}</Link> : 'No agent'}</td>
                    {STATUSES.map((s) => <td key={s} className="py-3 px-4 text-right tabular-nums">{inr(r.byStatus[s]?.payoutPaise ?? 0)}<span className="block text-[12px] text-slate-500">{r.byStatus[s]?.count ?? 0} records</span></td>)}
                    <td className="py-3 px-4 text-right tabular-nums font-semibold">{inr((r.byStatus.Pending?.payoutPaise ?? 0) + (r.byStatus.Approved?.payoutPaise ?? 0))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {open && <CommissionModal policy={open} onClose={() => { setOpen(null); load(); }} />}
    </div>
  );
}

export default function CommissionsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading commissions...</div>}>
      <Commissions />
    </Suspense>
  );
}
