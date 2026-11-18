/**
 * My Policies (GET /v1/app/policies): every policy the member may see. Agents see only the
 * policies assigned to them: the backend applies that to the list, search, filters and export.
 *
 * Filters (all applied on the backend): search (policy number, insured / customer name, insurance
 * company, plan), product, sub-product, status, agent (or "Not assigned"), insurance company, IMD,
 * financial year, issue / start / end date ranges; page size 10-100. ?search=, ?status=,
 * ?customerId=, ?agentId= and ?familyGroupId= in the URL preset them (top-bar search, dashboard,
 * agent and family group pages).
 * Export: the filtered list as a CSV file for Excel (up to 10,000 rows).
 * Row actions (three-dot menu): view, edit, assign agent, assign family group, follow-up,
 * commission, delete (drafts only), each shown only with its permission.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileText, Plus, Search, RefreshCw, UploadCloud, X, SlidersHorizontal, Download } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { InsuranceCompany, InsuranceTypeMaster, Policy } from '../../../types';
import { masterTypeFor, useInsuranceTypes } from '../../../lib/masters';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { PolicyActionsMenu, PolicyAction } from '../../../components/policies/PolicyActionsMenu';
import { AssignAgentModal } from '../../../components/policies/actions/AssignAgentModal';
import { AssignFamilyGroupModal } from '../../../components/policies/actions/AssignFamilyGroupModal';
import { FollowUpModal } from '../../../components/policies/actions/FollowUpModal';
import { CommissionModal } from '../../../components/policies/actions/CommissionModal';
import { listInsurers } from '../../../lib/insurers';
import { agentLabel, downloadExport, financialYears } from '../../../lib/workflow';
import { formatCurrency, formatDate, cn } from '../../../lib/utils';
import { fromPaise } from '../../../lib/validation';
import { SearchSelect } from '../../../components/ui/SearchSelect';
import { SortTh, type SortState } from '../../../components/ui/Table';
import { control, controlSm } from '../../../lib/ui';
import { Dropdown } from '../../../components/ui/Dropdown';

const STATUSES = ['Draft', 'Active', 'Lapsed', 'Cancelled', 'Expired'];
const PAGE_SIZES = [10, 20, 50, 100];

/** A policy's sub-type name from the Insurance Type Master (its sub-type field in policy.details). */
const subProductOf = (types: InsuranceTypeMaster[], p: Policy) => {
  const t = masterTypeFor(types, p.insuranceTypeCode, p.type);
  const value = t?.subTypeField ? String(p.details?.[t.subTypeField] ?? '') : '';
  if (!value) return null;
  return t!.subTypes.find((s) => s.code === value)?.name ?? value;
};
const lakh = (rupees: number) => (rupees >= 1e7 ? `₹${+(rupees / 1e7).toFixed(2)}Cr` : rupees >= 1e5 ? `₹${+(rupees / 1e5).toFixed(2)}L` : formatCurrency(rupees));

type Filters = Record<'search' | 'status' | 'insuranceType' | 'subProduct' | 'agentId' | 'insuranceCompanyId' | 'insurerGroupId' | 'imd' | 'fy' | 'issueFrom' | 'issueTo' | 'startFrom' | 'startTo' | 'endFrom' | 'endTo' | 'customerId' | 'familyGroupId', string>;
const EMPTY: Filters = { search: '', status: '', insuranceType: '', subProduct: '', agentId: '', insuranceCompanyId: '', insurerGroupId: '', imd: '', fy: '', issueFrom: '', issueTo: '', startFrom: '', startTo: '', endFrom: '', endTo: '', customerId: '', familyGroupId: '' };
const MORE_KEYS: (keyof Filters)[] = ['insuranceCompanyId', 'insurerGroupId', 'imd', 'fy', 'issueFrom', 'issueTo', 'startFrom', 'startTo', 'endFrom', 'endTo'];

const lbl = 'block text-[12.5px] font-semibold text-slate-600 mb-1';

function Policies() {
  const { can, role } = useAuth();
  const toast = useToast();
  const params = useSearchParams();
  const fromUrl = useMemo<Filters>(() => ({ ...EMPTY, search: params.get('search') ?? '', status: params.get('status') ?? '', customerId: params.get('customerId') ?? '', agentId: params.get('agentId') ?? '', familyGroupId: params.get('familyGroupId') ?? '' }), [params]);
  const [filters, setFilters] = useState<Filters>(fromUrl);
  const [typing, setTyping] = useState({ search: fromUrl.search, imd: '' });
  useEffect(() => {
    setFilters(fromUrl);
    setTyping({ search: fromUrl.search, imd: '' });
    setPage(1);
  }, [fromUrl]);
  // Text fields are applied 300 ms after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.search === typing.search && f.imd === typing.imd ? f : { ...f, search: typing.search, imd: typing.imd })), 300);
    return () => clearTimeout(t);
  }, [typing]);
  const [page, setPage] = useState(1);
  // Column sort, done by the server across all pages (off = newest first).
  const [sort, setSort] = useState<SortState<PolicySortKey>>({ key: null, dir: 'asc' });
  const onSort = (s: SortState<PolicySortKey>) => { setPage(1); setSort(s); };
  const [limit, setLimit] = useState(20);
  const [more, setMore] = useState(false);
  const [rows, setRows] = useState<Policy[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [agents, setAgents] = useState<{ _id: string; name: string; agentCode: string | null }[]>([]);
  const [insurers, setInsurers] = useState<InsuranceCompany[]>([]);
  const [action, setAction] = useState<{ kind: PolicyAction; policy: Policy } | null>(null);
  const isAgent = role === 'agent';
  const types = useInsuranceTypes();
  const groups = useMemo(() => [...new Map(insurers.filter((i) => i.catalog?.group).map((i) => [i.catalog!.group!.id, i.catalog!.group!])).values()].sort((a, b) => a.name.localeCompare(b.name)), [insurers]);

  useEffect(() => {
    if (can('policies.assign')) api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => setAgents([]));
    listInsurers().then(setInsurers, () => setInsurers([]));
  }, [can]);

  const set = (k: keyof Filters, v: string) => {
    setPage(1);
    setFilters((f) => ({ ...f, [k]: v, ...(k === 'insuranceType' ? { subProduct: '' } : {}) }));
  };
  const query = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')), [filters]);
  const moreCount = MORE_KEYS.filter((k) => filters[k]).length;
  const anyFilter = Object.keys(query).length > 0;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/v1/app/policies', { params: { ...query, page, limit, ...(sort.key ? { sortBy: sort.key, sortDir: sort.dir } : {}) } });
      setRows(res.data.data);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load policies.'));
    } finally {
      setLoading(false);
    }
  }, [query, page, limit, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const exportFile = async () => {
    setExporting(true);
    try {
      const truncated = await downloadExport('/v1/app/policies/export', query, 'policies.csv');
      toast.success(truncated ? 'Exported the first 10,000 policies. Narrow the filters to export the rest.' : `Exported ${meta.total} polic${meta.total === 1 ? 'y' : 'ies'}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not export policies.'));
    } finally {
      setExporting(false);
    }
  };

  const replaceRow = (p: Policy) => setRows((list) => list.map((r) => (r._id === p._id ? { ...r, ...p } : r)));
  const remove = async (p: Policy) => {
    await api.delete(`/v1/app/policies/${p._id}`);
    toast.success(`Policy ${p.policyNumber} deleted.`);
    await load();
  };

  const subProducts = (types.find((t) => t.code === filters.insuranceType)?.subTypes ?? []).map((s) => ({ value: s.code, label: s.name }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-primary-600" />
            <span>{isAgent ? 'My policies' : 'Policies'}</span>
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">{isAgent ? 'The policies assigned to you in this company.' : 'Insurance policies held by your customers.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportFile} isLoading={exporting} disabled={loading || meta.total === 0}><Download className="w-4 h-4 mr-1.5" />Export to Excel</Button>
          {can('policies.create') && (
            <>
              <Link href="/policies/upload"><Button className="space-x-1.5"><UploadCloud className="w-4 h-4" /><span>Upload Policy</span></Button></Link>
              {!isAgent && <Link href="/policies/new"><Button variant="outline" className="space-x-1.5"><Plus className="w-4 h-4" /><span>New policy</span></Button></Link>}
            </>
          )}
        </div>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search this list" value={typing.search} onChange={(e) => { setPage(1); setTyping((t) => ({ ...t, search: e.target.value })); }} placeholder="Policy number, insured name, insurance company or plan..." className={cn(control, 'w-full pl-9')} />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-3">
            <Dropdown aria-label="Product" value={filters.insuranceType} onChange={(e) => set('insuranceType', e.target.value)} className={control}>
              <option value="">All products</option>
              {types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
            </Dropdown>
            <Dropdown aria-label="Sub-product" value={filters.subProduct} onChange={(e) => set('subProduct', e.target.value)} className={control} disabled={!subProducts.length} title={filters.insuranceType ? undefined : 'Choose a product first'}>
              <option value="">All sub-products</option>
              {subProducts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Dropdown>
            <Dropdown aria-label="Status" value={filters.status} onChange={(e) => set('status', e.target.value)} className={control}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </Dropdown>
            {!isAgent && can('policies.assign') && (
              <SearchSelect
                aria-label="Agent"
                value={filters.agentId}
                onChange={(v) => set('agentId', v)}
                className="w-[200px]"
                clearable
                searchable
                emptyText="No agent matches"
                options={[
                  { value: '', label: 'All agents' },
                  { value: 'none', label: 'Not assigned' },
                  ...agents.map((a) => ({ value: a._id, label: agentLabel(a) })),
                  ...(filters.agentId && filters.agentId !== 'none' && !agents.some((a) => a._id === filters.agentId) ? [{ value: filters.agentId, label: 'Selected agent' }] : []),
                ]}
              />
            )}
            <Button variant={more || moreCount ? 'secondary' : 'outline'} onClick={() => setMore((m) => !m)} aria-expanded={more}>
              <SlidersHorizontal className="w-4 h-4 mr-1.5" />More filters{moreCount ? ` (${moreCount})` : ''}
            </Button>
            <button onClick={() => load()} className="h-10 w-10 inline-flex items-center justify-center border border-slate-900/[0.12] rounded-xl hover:bg-slate-100 text-slate-600" title="Refresh" aria-label="Refresh"><RefreshCw className="w-4 h-4" /></button>
          </div>
        </div>
        {more && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-900/[0.06]">
            <div>
              <label htmlFor="f-insurer" className={lbl}>Insurance company</label>
              <SearchSelect
                id="f-insurer"
                value={filters.insuranceCompanyId}
                onChange={(v) => set('insuranceCompanyId', v)}
                className="w-full"
                clearable
                emptyText="No insurance company matches"
                options={[{ value: '', label: 'All companies' }, ...insurers.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </div>
            <div>
              <label htmlFor="f-group" className={lbl}>Insurer group</label>
              <Dropdown id="f-group" value={filters.insurerGroupId} onChange={(e) => set('insurerGroupId', e.target.value)} className={cn(control, 'w-full')}>
                <option value="">All groups</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Dropdown>
            </div>
            <div>
              <label htmlFor="f-imd" className={lbl}>IMD / broker</label>
              <input id="f-imd" value={typing.imd} onChange={(e) => { setPage(1); setTyping((t) => ({ ...t, imd: e.target.value })); }} placeholder="IMD name or code" className={cn(control, 'w-full')} />
            </div>
            <div>
              <label htmlFor="f-fy" className={lbl}>Financial year (by issue date)</label>
              <Dropdown id="f-fy" value={filters.fy} onChange={(e) => set('fy', e.target.value)} className={cn(control, 'w-full')}>
                <option value="">Any year</option>
                {financialYears().map((y) => <option key={y} value={y}>FY {y}</option>)}
              </Dropdown>
            </div>
            <div className="hidden lg:block" />
            {([['issue', 'Issue date'], ['start', 'Start date'], ['end', 'End date']] as const).map(([k, text]) => (
              <fieldset key={k} className="sm:col-span-1 lg:col-span-1">
                <legend className={lbl}>{text}</legend>
                <div className="flex items-center gap-1.5">
                  <input type="date" aria-label={`${text} from`} value={filters[`${k}From`]} max={filters[`${k}To`] || undefined} onChange={(e) => set(`${k}From`, e.target.value)} className={cn(control, 'w-full px-2')} />
                  <span className="text-slate-400 text-xs">to</span>
                  <input type="date" aria-label={`${text} to`} value={filters[`${k}To`]} min={filters[`${k}From`] || undefined} onChange={(e) => set(`${k}To`, e.target.value)} className={cn(control, 'w-full px-2')} />
                </div>
              </fieldset>
            ))}
            <div className="flex items-end">
              <Button variant="ghost" onClick={() => { setTyping({ search: '', imd: '' }); setFilters(EMPTY); setPage(1); }} disabled={!anyFilter}><X className="w-4 h-4 mr-1" />Clear all filters</Button>
            </div>
          </div>
        )}
      </Card>

      {(filters.customerId || filters.familyGroupId || (filters.agentId && !can('policies.assign'))) && (
        <p className="text-[13px] text-slate-600 flex items-center gap-2">
          Showing {filters.customerId ? 'one customer’s' : filters.familyGroupId ? 'one family group’s' : 'one agent’s'} policies
          <Link href="/policies" className="inline-flex items-center gap-1 text-primary-700 hover:underline"><X className="w-3.5 h-3.5" />Show all</Link>
        </p>
      )}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead>
            <tr>
              <SortTh className="py-3 px-4" label="Policy no." sortKey="policyNumber" sort={sort} onSort={onSort} />
              <th className="py-3 px-4">Insured name</th>
              <SortTh className="py-3 px-4" label="Insurance company" sortKey="insurer" sort={sort} onSort={onSort} />
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">Sub-product</th>
              {!isAgent && <th className="py-3 px-4">Agent</th>}
              <th className="py-3 px-4">Broker / IMD</th>
              <th className="py-3 px-4">Reference by</th>
              <SortTh className="py-3 px-4" label="Gross premium" sortKey="premiumPaise" sort={sort} onSort={onSort} align="right" />
              <SortTh className="py-3 px-4" label="Sum insured" sortKey="sumInsuredPaise" sort={sort} onSort={onSort} align="right" />
              <th className="py-3 px-4">Reg. no.</th>
              <SortTh className="py-3 px-4" label="Issue date" sortKey="issueDate" sort={sort} onSort={onSort} />
              <SortTh className="py-3 px-4" label="Start date" sortKey="startDate" sort={sort} onSort={onSort} />
              <SortTh className="py-3 px-4" label="End date" sortKey="endDate" sort={sort} onSort={onSort} />
              <SortTh className="py-3 px-4" label="Status" sortKey="status" sort={sort} onSort={onSort} />
              <th className="py-3 px-4 sticky right-0 bg-slate-100">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <tr key={i} aria-hidden="true">
                  <td colSpan={16} className="py-3 px-4"><div className="h-5 rounded-md bg-slate-100 animate-pulse" /></td>
                </tr>
              ))
            ) : error ? (
              <tr><td colSpan={16} className="py-10 text-center text-rose-600">{error} <button className="ml-2 underline" onClick={() => load()}>Try again</button></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={16} className="py-12 text-center text-slate-500">{anyFilter ? 'No policies match these filters.' : isAgent ? 'No policies are assigned to you in this company yet.' : 'No policies yet.'}</td></tr>
            ) : (
              rows.map((p) => (
                <tr key={p._id} className="hover:bg-slate-100/60">
                  <td className="py-3 px-4"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 bg-primary-50 border border-primary-100 rounded px-2 py-0.5 hover:underline">{p.policyNumber}</Link></td>
                  <td className="py-3 px-4 font-medium text-slate-900">{p.customer?.name ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{p.insurer}</td>
                  <td className="py-3 px-4"><span className="rounded bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 font-semibold uppercase text-[12px]">{types.find((t) => t.code === p.insuranceTypeCode)?.name ?? p.type}</span></td>
                  <td className="py-3 px-4 text-slate-600">{subProductOf(types, p) ?? '—'}</td>
                  {!isAgent && <td className="py-3 px-4 text-slate-700">{p.agent ? agentLabel(p.agent) : <span className="text-slate-400">Not assigned</span>}</td>}
                  <td className="py-3 px-4 text-slate-700">{p.intermediary?.name ?? p.imdName ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-600">{p.referenceBy ?? '—'}</td>
                  <td className="py-3 px-4 text-right font-mono">{formatCurrency(fromPaise(p.premiumPaise))}</td>
                  <td className="py-3 px-4 text-right font-mono">{lakh(fromPaise(p.sumInsuredPaise))}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{(p.details?.registration_number as string) ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-600">{p.issueDate ? formatDate(p.issueDate) : '—'}</td>
                  <td className="py-3 px-4 text-slate-600">{formatDate(p.startDate)}</td>
                  <td className="py-3 px-4 text-slate-600">{formatDate(p.endDate)}</td>
                  <td className="py-3 px-4"><StatusBadge status={p.effectiveStatus} /></td>
                  <td className="py-3 px-4 sticky right-0 bg-white">
                    <span className="inline-flex items-center gap-2">
                      <Link href={`/policies/${p._id}`} className="rounded-lg border border-slate-900/[0.1] px-2.5 py-1 text-slate-700 hover:bg-slate-100">View</Link>
                      <PolicyActionsMenu policy={p} onAction={(kind, policy) => setAction({ kind, policy })} />
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-slate-600">
        <span className="flex items-center gap-2">
          {meta.total} polic{meta.total === 1 ? 'y' : 'ies'} ·
          <label htmlFor="page-size">Show</label>
          <Dropdown id="page-size" value={limit} onChange={(e) => { setPage(1); setLimit(Number(e.target.value)); }} className={controlSm}>
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </Dropdown>
          per page
        </span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {meta.page} of {meta.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= meta.totalPages || loading} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div>

      {action?.kind === 'agent' && <AssignAgentModal policy={action.policy} onClose={() => setAction(null)} onSaved={replaceRow} />}
      {action?.kind === 'family' && <AssignFamilyGroupModal policy={action.policy} onClose={() => setAction(null)} onSaved={load} />}
      {action?.kind === 'followup' && <FollowUpModal policy={action.policy} onClose={() => setAction(null)} />}
      {action?.kind === 'commission' && <CommissionModal policy={action.policy} onClose={() => setAction(null)} />}
      <ConfirmDialog
        isOpen={action?.kind === 'delete'}
        title="Delete this draft policy?"
        message={action ? <>Policy <strong className="font-mono">{action.policy.policyNumber}</strong> ({action.policy.customer?.name ?? '—'}) and its follow-ups will be deleted. This cannot be undone. Policies with commission records are kept and can't be deleted.</> : null}
        confirmLabel="Delete policy"
        onConfirm={() => remove(action!.policy)}
        onClose={() => setAction(null)}
      />
    </div>
  );
}

type PolicySortKey = 'policyNumber' | 'insurer' | 'premiumPaise' | 'sumInsuredPaise' | 'issueDate' | 'startDate' | 'endDate' | 'status';

export default function PoliciesPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading policies...</div>}>
      <Policies />
    </Suspense>
  );
}
