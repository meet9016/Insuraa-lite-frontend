/**
 * Commissions: what insurers owe the agency and what the agency owes its agents, kept apart.
 *
 * - Summary: From insurers (expected, received, outstanding) and To agents (payable, paid,
 *   outstanding), for the current filters; the two are never added together.
 * - Policies: one row per policy commission, with filters, sorting and paging. Agencies without
 *   agent commission don't see agent columns. Opening a row shows the full breakdown.
 * - Payments: receipts and payouts, with allocation and controlled reversal.
 * - By agent: each agent's commission, paid and outstanding.
 * Agents see only their own commission and the payouts made to them (enforced by the backend).
 * ?agentId= presets the agent filter.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, FilePlus2, IndianRupee, Info, Link2, Plus, SlidersHorizontal, Wallet, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { AgentCommissionRow, Commission, CommissionPayment, CommissionSummary, InsuranceCompany, Policy } from '../../../types';
import { useInsuranceTypes } from '../../../lib/masters';
import { agentLabel, inr } from '../../../lib/workflow';
import { EXPORTS, SETTLEMENT_TONE, getCommissionSummary, listPayments, primaryExport } from '../../../lib/commissions';
import { listInsurers } from '../../../lib/insurers';
import { cn, formatDate } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { useToast } from '../../../components/ui/Toast';
import { CommissionModal } from '../../../components/policies/actions/CommissionModal';
import { CommissionDetailModal } from '../../../components/commissions/CommissionDetailModal';
import { PaymentDetailModal } from '../../../components/commissions/PaymentDetailModal';
import { RecordPaymentModal } from '../../../components/commissions/RecordPaymentModal';
import { CommissionStatusActions } from '../../../components/commissions/CommissionStatusActions';
import { ExportMenu } from '../../../components/commissions/ExportMenu';
import { useExport } from '../../../components/ui/ExportButton';
import { ChoosePolicyModal } from '../../../components/policies/actions/ChoosePolicyModal';
import { Modal } from '../../../components/ui/Modal';
import { control } from '../../../lib/ui';
import { SortTh, useSort, type SortState } from '../../../components/ui/Table';
import { SearchSelect } from '../../../components/ui/SearchSelect';
import { Dropdown } from '../../../components/ui/Dropdown';
import { DatePicker } from '../../../components/ui/DatePicker';
import { Pagination } from '../../../components/ui/Pagination';
import { SearchInput } from '../../../components/ui/SearchInput';
import { TableSkeleton } from '../../../components/ui/States';

type View = 'policies' | 'payments' | 'agents';
type SortKey = 'policyNumber' | 'createdAt';
const PAGE_SIZE = 20;
const filterLabel = 'mb-1.5 text-[12px] font-semibold text-slate-500';
const STEPS = [
  { icon: FilePlus2, title: 'Add commission', text: 'Pick a policy and enter what the insurer owes you. The customer, insurer and agent come from the policy.' },
  { icon: CheckCircle2, title: 'Approve it', text: 'Check the amount and approve it. Only approved commissions can be settled.' },
  { icon: Wallet, title: 'Record payment', text: 'When money actually arrives from the insurer, or you pay an agent, record it.' },
  { icon: Link2, title: 'Match to policies', text: 'Say which policies the money covers. One payment can cover many policies, or only part of one.' },
];

const Figure = ({ label, value, strong }: { label: string; value?: number; strong?: boolean }) => (
  <div className="min-w-0">
    <p className="truncate text-[12.5px] font-semibold opacity-70">{label}</p>
    <p className={cn('mt-1 truncate font-semibold tracking-tight tabular-nums', strong ? 'text-[21px]' : 'text-[17px]')}>{value === undefined ? '—' : inr(value)}</p>
  </div>
);

function Commissions() {
  const productTypes = useInsuranceTypes().filter((t) => t.code === t.formType);
  const { can, role } = useAuth();
  const toast = useToast();
  const params = useSearchParams();
  const isAgent = role === 'agent';
  const canSettle = can('commissions.approve');
  const [view, setView] = useState<View>('policies');
  const [filters, setFilters] = useState({ search: '', customer: '', settlement: '', agentId: params.get('agentId') ?? '', product: '', insuranceCompanyId: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState<SortKey>>({ key: null, dir: 'asc' });
  const onSort = (s: SortState<SortKey>) => { setPage(1); setSort(s); };
  const [rows, setRows] = useState<Commission[] | null>(null);
  const [meta, setMeta] = useState({ totalPages: 1, total: 0 });
  const [summary, setSummary] = useState<CommissionSummary | null>(null);
  const [byAgent, setByAgent] = useState<AgentCommissionRow[] | null>(null);
  const { sorted: agentRows, sort: agentSort, setSort: setAgentSort } = useSort(byAgent, {
    agent: (r) => (r.agent ? agentLabel(r.agent) : null),
    policies: (r) => r.policies,
    payable: (r) => r.payablePaise,
    paid: (r) => r.paidPaise,
    outstanding: (r) => r.outstandingPaise,
  });
  const [direction, setDirection] = useState<'incoming' | 'outgoing'>(isAgent ? 'outgoing' : 'incoming');
  const [payments, setPayments] = useState<CommissionPayment[] | null>(null);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentMeta, setPaymentMeta] = useState({ totalPages: 1, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [agents, setAgents] = useState<{ _id: string; name: string; agentCode: string | null }[]>([]);
  const [insurers, setInsurers] = useState<InsuranceCompany[]>([]);
  const [recording, setRecording] = useState(false);
  const [openCommission, setOpenCommission] = useState<string | null>(null);
  const [openPayment, setOpenPayment] = useState<{ id: string; allocate?: boolean } | null>(null);
  const [editing, setEditing] = useState<Policy | null>(null);
  const exporter = useExport();
  const [choosingPolicy, setChoosingPolicy] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showFilters, setShowFilters] = useState(!!params.get('agentId'));

  useEffect(() => {
    if (can('policies.assign')) api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => setAgents([]));
    if (!isAgent) listInsurers().then(setInsurers, () => setInsurers([]));
  }, [can, isAgent]);

  const query = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim() !== '')), [filters]);
  const pick = (k: keyof typeof filters, v: string) => { setPage(1); setPaymentPage(1); setFilters((f) => ({ ...f, [k]: v })); };
  const clearFilters = () => { setPage(1); setPaymentPage(1); setFilters({ search: '', customer: '', settlement: '', agentId: '', product: '', insuranceCompanyId: '', from: '', to: '' }); };
  const anyFilter = Object.keys(query).length > 0;
  const moreCount = (['product', 'agentId', 'insuranceCompanyId'] as const).filter((k) => filters[k]).length + (filters.from || filters.to ? 1 : 0);
  // Payments have no search or status, so their few filters are always visible.
  const filtersOpen = showFilters || view === 'payments';
  const set = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => pick(k, e.target.value);
  // Filters a payment actually has; a policy or customer search doesn't apply to it.
  const paymentQuery = useMemo(() => {
    const { insuranceCompanyId, agentId, from, to } = filters;
    return Object.fromEntries(Object.entries({ insuranceCompanyId: direction === 'incoming' ? insuranceCompanyId : '', agentId: direction === 'outgoing' ? agentId : '', from, to }).filter(([, v]) => v));
  }, [filters, direction]);
  const summaryQuery = useMemo(() => {
    const { settlement: _settlement, ...rest } = query;
    return { ...rest, ...(filters.settlement ? (isAgent ? { agentSettlement: filters.settlement } : { settlement: filters.settlement }) : {}) } as Record<string, string>;
  }, [query, filters.settlement, isAgent]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSummary(await getCommissionSummary(summaryQuery));
      if (view === 'policies') {
        const res = await api.get('/v1/app/commissions', { params: { ...summaryQuery, page, limit: PAGE_SIZE, ...(sort.key ? { sortBy: sort.key, sortDir: sort.dir } : {}) } });
        setRows(res.data.data.commissions);
        setMeta({ totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
      } else if (view === 'agents') {
        setByAgent((await api.get('/v1/app/commissions/by-agent', { params: summaryQuery })).data.data);
      } else {
        const r = await listPayments({ ...paymentQuery, direction, page: paymentPage, limit: PAGE_SIZE });
        setPayments(r.payments);
        setPaymentMeta({ totalPages: r.meta.totalPages || 1, total: r.meta.total });
      }
    } catch (err) {
      setRows((r) => r ?? []);
      setByAgent((r) => r ?? []);
      setPayments((r) => r ?? []);
      setError(getErrorMessage(err, 'Could not load commissions.'));
    }
  }, [view, summaryQuery, paymentQuery, direction, page, paymentPage, sort]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const editPolicy = async (c: Commission) => {
    try {
      const policy = (await api.get(`/v1/app/policies/${c.policyId}`)).data.data as Policy;
      setOpenCommission(null);
      setEditing(policy);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not open the policy.'));
    }
  };
  const exportFile = (report: string) => {
    const paymentReport = report === 'payments' || report === 'allocations';
    const q = paymentReport ? { ...paymentQuery, direction } : { ...summaryQuery, ...(sort.key ? { sortBy: sort.key, sortDir: sort.dir } : {}) };
    return exporter.run({ path: '/v1/app/commissions/export', params: { ...q, report }, fileName: `commissions-${report}.csv`, label: EXPORTS.find((x) => x.value === report)?.label ?? 'Commissions' });
  };

  if (!can('commissions.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view commissions.</p>;

  // Agencies without agent commission aren't shown empty agent columns or a payouts section.
  const showAgentSide = isAgent || agents.length > 0 || !!summary?.hasAgentCommission;
  const unallocated = summary?.unallocated.incoming.amountPaise ?? 0;
  const views: { key: View; label: string }[] = [{ key: 'policies', label: 'Policies' }, { key: 'payments', label: 'Payments' }, ...(showAgentSide && !isAgent ? [{ key: 'agents' as View, label: 'By agent' }] : [])];
  const settlementOptions = isAgent ? ['Payable', 'Partially Paid', 'Paid', 'On Hold', 'Cancelled'] : ['Pending', 'Partially Settled', 'Settled', 'On Hold', 'Cancelled', 'Paid Earlier'];
  const columns = isAgent ? 7 : showAgentSide ? 11 : 8;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><IndianRupee className="w-6 h-6 text-primary-600" />Commissions</h1>
            {!isAgent && <button type="button" onClick={() => setShowHelp(true)} title="How commissions work" aria-label="How commissions work" className="grid h-8 w-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"><Info className="w-[18px] h-[18px]" /></button>}
          </div>
          <p className="text-[13px] text-slate-500 mt-1">{isAgent ? 'Your commission and the payments made to you.' : 'Track commission earnings, agent payouts and settlements.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can('commissions.export') && <ExportMenu primary={primaryExport(view)} busy={exporter.busy} primaryDisabled={view === 'policies' ? rows === null || meta.total === 0 : view === 'payments' ? payments === null || paymentMeta.total === 0 : !byAgent?.length} onExport={(r) => void exportFile(r)} options={EXPORTS.filter((x) => !(isAgent && (x.agency || x.value === 'by-agent')) && (showAgentSide || !(x.value.startsWith('agent') || x.value === 'by-agent')))} />}
          {can('commissions.manage') && !isAgent && <Button variant="outline" onClick={() => setChoosingPolicy(true)}><FilePlus2 className="w-4 h-4 mr-1.5" />Add commission</Button>}
          {canSettle && <Button onClick={() => setRecording(true)}><Plus className="w-4 h-4 mr-1.5" />Record payment</Button>}
        </div>
      </div>

      <div className={cn('grid gap-4', !isAgent && showAgentSide && 'lg:grid-cols-2')}>
        {!isAgent && (
          <section className="ins-kpi bg-tile-1" aria-label="From insurers">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold"><ArrowDownLeft className="h-4 w-4" />From insurers to agency</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Figure label="Expected" value={summary?.agency?.expectedPaise} />
              <Figure label="Received" value={summary?.agency?.receivedPaise} />
              <Figure label="Outstanding" value={summary?.agency?.outstandingPaise} strong />
            </div>
          </section>
        )}
        {showAgentSide && (
          <section className="ins-kpi bg-tile-2" aria-label="To agents">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold"><ArrowUpRight className="h-4 w-4" />{isAgent ? 'Your commission' : 'From agency to agents'}</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Figure label="Payable" value={summary?.agent.payablePaise} />
              <Figure label="Paid" value={summary?.agent.paidPaise} />
              <Figure label="Outstanding" value={summary?.agent.outstandingPaise} strong />
            </div>
          </section>
        )}
      </div>

      {!isAgent && summary && (unallocated > 0 || summary.unallocated.outgoing.amountPaise > 0 || summary.needsShare > 0) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {unallocated > 0 && <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => { setDirection('incoming'); setPaymentPage(1); setView('payments'); }}>{inr(unallocated)} received, not allocated</button>}
          {summary.unallocated.outgoing.amountPaise > 0 && <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => { setDirection('outgoing'); setPaymentPage(1); setView('payments'); }}>{inr(summary.unallocated.outgoing.amountPaise)} paid to agents, not allocated</button>}
          {summary.needsShare > 0 && <span>{summary.needsShare} {summary.needsShare === 1 ? 'record needs' : 'records need'} an agent share</span>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="View">
          {views.map((v) => <button key={v.key} type="button" role="tab" aria-selected={view === v.key} onClick={() => setView(v.key)} className={cn('h-8 px-3.5 rounded-lg text-[13px] font-semibold', view === v.key ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}>{v.label}</button>)}
        </div>
        {view === 'payments' && !isAgent && showAgentSide && (
          <div className="inline-flex rounded-xl border border-slate-900/[0.1] bg-white p-0.5" role="radiogroup" aria-label="Payment type">
            {([['incoming', 'Agency receipts'], ['outgoing', 'Agent payouts']] as const).map(([d, label]) => <button key={d} type="button" role="radio" aria-checked={direction === d} onClick={() => { setDirection(d); setPaymentPage(1); }} className={cn('h-8 rounded-lg px-3 text-[12.5px] font-semibold', direction === d ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>{label}</button>)}
          </div>
        )}
      </div>

      <Card className="p-3 sm:p-4 space-y-3">
        {view !== 'payments' && (
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
              <SearchInput aria-label="Policy number" value={filters.search} onChange={(v) => pick('search', v)} placeholder="Search policy number" />
              <SearchInput aria-label="Customer" value={filters.customer} onChange={(v) => pick('customer', v)} placeholder="Search customer" />
            </div>
            <div className="flex items-center gap-2">
              {view === 'policies' && <div className="min-w-0 flex-1 lg:w-48 lg:flex-none"><Dropdown aria-label="Settlement status" value={filters.settlement} onChange={set('settlement')} className={cn(control, 'w-full')}><option value="">All statuses</option>{settlementOptions.map((s) => <option key={s}>{s}</option>)}</Dropdown></div>}
              <button type="button" aria-expanded={filtersOpen} aria-controls="commission-filters" onClick={() => setShowFilters((o) => !o)} className={cn('inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', filtersOpen || moreCount ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-900/[0.12] bg-white text-slate-700 hover:bg-slate-100')}>
                <SlidersHorizontal className="h-4 w-4" />Filters
                {moreCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary-600 px-1 text-[11px] font-bold tabular-nums text-white">{moreCount}</span>}
              </button>
              {anyFilter && <button type="button" onClick={clearFilters} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"><X className="h-4 w-4" />Clear</button>}
            </div>
          </div>
        )}
        {filtersOpen && (
          <div id="commission-filters" className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4', view !== 'payments' && 'border-t border-slate-900/[0.08] pt-3')}>
            {view !== 'payments' && <div><p className={filterLabel}>Product</p><Dropdown aria-label="Product" value={filters.product} onChange={set('product')} className={cn(control, 'w-full')}><option value="">All products</option>{productTypes.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</Dropdown></div>}
            {!isAgent && can('policies.assign') && agents.length > 0 && !(view === 'payments' && direction === 'incoming') && (
              <div><p className={filterLabel}>Agent</p><SearchSelect aria-label="Agent" className="w-full" value={filters.agentId} onChange={(v) => pick('agentId', v)} clearable searchable emptyText="No agent matches" options={[{ value: '', label: 'All agents' }, ...agents.map((a) => ({ value: a._id, label: agentLabel(a) })), ...(filters.agentId && !agents.some((a) => a._id === filters.agentId) ? [{ value: filters.agentId, label: 'Selected agent' }] : [])]} /></div>
            )}
            {!isAgent && !(view === 'payments' && direction === 'outgoing') && <div><p className={filterLabel}>Insurance company</p><SearchSelect aria-label="Insurance company" className="w-full" value={filters.insuranceCompanyId} onChange={(v) => pick('insuranceCompanyId', v)} clearable emptyText="No insurance company matches" options={[{ value: '', label: 'All insurance companies' }, ...insurers.map((c) => ({ value: c.id, label: c.name }))]} /></div>}
            <div>
              <p className={filterLabel}>Date range</p>
              <div className="grid grid-cols-2 gap-2">
                <DatePicker aria-label="From date" placeholder="From" value={filters.from} max={filters.to || undefined} onChange={(v) => pick('from', v)} />
                <DatePicker aria-label="To date" placeholder="To" value={filters.to} min={filters.from || undefined} onChange={(v) => pick('to', v)} />
              </div>
            </div>
            {view === 'payments' && anyFilter && <div className="flex items-end"><button type="button" onClick={clearFilters} className="inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"><X className="h-4 w-4" />Clear</button></div>}
          </div>
        )}
      </Card>

      {error && <div role="alert" className="flex items-center gap-3 p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700"><span className="flex-1">{error}</span><button type="button" className="font-semibold underline" onClick={() => void load()}>Retry</button></div>}

      {view === 'policies' && (
        <>
          <Card className="p-0 overflow-x-auto">
            <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
              <thead>
                <tr>
                  <SortTh className="py-3 px-4" label="Policy" sortKey="policyNumber" sort={sort} onSort={onSort} />
                  <th className="py-3 px-4">Insurer</th>
                  {!isAgent && showAgentSide && <th className="py-3 px-4">Agent</th>}
                  {!isAgent && <><th className="py-3 px-4 text-right">Agency expected</th><th className="py-3 px-4 text-right">Received</th><th className="py-3 px-4 text-right">Balance</th></>}
                  {showAgentSide && <><th className="py-3 px-4 text-right">{isAgent ? 'Your commission' : 'Agent payable'}</th><th className="py-3 px-4 text-right">{isAgent ? 'Paid to you' : 'Agent paid'}</th></>}
                  {isAgent && <th className="py-3 px-4 text-right">Outstanding</th>}
                  <th className="py-3 px-4">Status</th>
                  <SortTh className="py-3 px-4" label="Date" sortKey="createdAt" sort={sort} onSort={onSort} />
                </tr>
              </thead>
              <tbody>
                {rows === null ? (
                  <TableSkeleton cols={columns} />
                ) : rows.length === 0 ? (
                  <tr><td colSpan={columns} className="whitespace-normal py-10 px-4 text-center text-slate-500">{Object.keys(query).length || isAgent ? (isAgent ? 'No commission yet.' : 'No commissions match these filters.') : (
                    <div className="mx-auto max-w-3xl space-y-4">
                      <p className="text-[15px] font-semibold text-slate-900">No commissions yet. Start by adding one to a policy.</p>
                      <ol className="grid gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
                        {STEPS.map((s, i) => <li key={s.title} className="rounded-xl bg-slate-100/70 p-3"><s.icon className="h-4 w-4 text-primary-600" /><p className="mt-1.5 text-[13px] font-semibold text-slate-900">{i + 1}. {s.title}</p><p className="mt-0.5 text-[12px] leading-relaxed text-slate-600">{s.text}</p></li>)}
                      </ol>
                      {can('commissions.manage') && <Button onClick={() => setChoosingPolicy(true)}><FilePlus2 className="w-4 h-4 mr-1.5" />Add commission</Button>}
                    </div>
                  )}</td></tr>
                ) : (
                  rows.map((c) => {
                    const l = c.ledger;
                    const status = isAgent ? l.agent?.status ?? (c.status === 'Paid' ? 'Paid' : 'Payable') : l.agency!.status;
                    return (
                      <tr key={c._id} className="cursor-pointer hover:bg-slate-100/60" onClick={() => setOpenCommission(c._id)}>
                        <td className="py-2.5 px-4"><button type="button" onClick={(e) => { e.stopPropagation(); setOpenCommission(c._id); }} className="font-mono font-semibold text-primary-700 hover:underline">{c.policyNumber}</button><span className="block max-w-[180px] truncate text-[12px] text-slate-500">{c.customer ?? '—'}</span></td>
                        <td className="py-2.5 px-4"><span className="block max-w-[180px] truncate">{c.insurer}</span><span className="block text-[12px] text-slate-500">{c.product}</span></td>
                        {!isAgent && showAgentSide && <td className="py-2.5 px-4">{c.agent ? <span className="block max-w-[140px] truncate">{c.agent.name}</span> : <span className="text-slate-400">—</span>}</td>}
                        {!isAgent && <><td className="py-2.5 px-4 text-right tabular-nums">{inr(l.agency!.expectedPaise)}</td><td className="py-2.5 px-4 text-right tabular-nums">{inr(l.agency!.receivedPaise)}</td><td className="py-2.5 px-4 text-right font-semibold tabular-nums text-slate-900">{inr(l.agency!.outstandingPaise)}</td></>}
                        {showAgentSide && (isAgent
                          ? <><td className="py-2.5 px-4 text-right tabular-nums">{inr(l.agent?.payablePaise ?? c.payoutPaise)}</td><td className="py-2.5 px-4 text-right tabular-nums">{inr(l.agent?.paidPaise ?? (c.status === 'Paid' ? c.payoutPaise : 0))}</td></>
                          : <><td className="py-2.5 px-4 text-right tabular-nums">{l.agent ? inr(l.agent.payablePaise) : l.needsShare ? <span className="text-[12px] text-amber-700">Share not set</span> : <span className="text-slate-400">—</span>}</td><td className="py-2.5 px-4 text-right tabular-nums">{l.agent ? inr(l.agent.paidPaise) : <span className="text-slate-400">—</span>}</td></>)}
                        {isAgent && <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-slate-900">{inr(l.agent?.outstandingPaise ?? (c.status === 'Paid' ? 0 : c.payoutPaise))}</td>}
                        <td className="py-2.5 px-4"><Badge variant={SETTLEMENT_TONE[status]}>{status}</Badge>{c.status === 'Pending' && (canSettle && !isAgent ? <span className="mt-1 block" onClick={(e) => e.stopPropagation()}><CommissionStatusActions commission={c} only={['Approved']} onChanged={() => void load()} /></span> : <span className="block mt-0.5 text-[11.5px] text-slate-500">Needs approval</span>)}</td>
                        <td className="py-2.5 px-4 text-slate-600">{formatDate(c.createdAt)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </Card>
          <Pagination page={page} totalPages={meta.totalPages} total={meta.total} pageSize={PAGE_SIZE} onPageChange={setPage} itemLabel={meta.total === 1 ? 'policy' : 'policies'} />
        </>
      )}

      {view === 'payments' && (
        <>
          <Card className="p-0 overflow-x-auto">
            <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
              <thead><tr><th className="py-3 px-4">Reference</th><th className="py-3 px-4">{direction === 'incoming' ? 'Insurer' : 'Agent'}</th><th className="py-3 px-4 text-right">Amount</th><th className="py-3 px-4">Date</th><th className="py-3 px-4 text-right">Allocated</th><th className="py-3 px-4 text-right">Unallocated</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
              <tbody>
                {payments === null ? (
                  <TableSkeleton cols={8} />
                ) : payments.length === 0 ? (
                  <tr><td colSpan={8} className="py-12 text-center text-slate-500">{direction === 'incoming' ? 'No receipts recorded. Use Record payment when an insurer pays you.' : 'No agent payouts recorded yet.'}</td></tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-100/60">
                      <td className="py-2.5 px-4"><button type="button" onClick={() => setOpenPayment({ id: p._id })} className="font-mono font-semibold text-primary-700 hover:underline">{p.reference}</button>{p.transactionRef && <span className="block text-[12px] text-slate-500">{p.transactionRef}</span>}</td>
                      <td className="py-2.5 px-4"><span className="block max-w-[200px] truncate">{p.party}</span></td>
                      <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-slate-900">{inr(p.amountPaise)}</td>
                      <td className="py-2.5 px-4 text-slate-600">{formatDate(p.paymentDate)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{inr(p.allocatedPaise)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{inr(p.unallocatedPaise)}</td>
                      <td className="py-2.5 px-4"><Badge variant={SETTLEMENT_TONE[p.paymentStatus]}>{p.paymentStatus}</Badge></td>
                      <td className="py-2.5 px-4 text-right">
                        <span className="inline-flex gap-1.5">
                          {canSettle && p.state === 'Active' && p.unallocatedPaise > 0 && <Button size="sm" onClick={() => setOpenPayment({ id: p._id, allocate: true })}>Allocate</Button>}
                          <Button size="sm" variant="outline" onClick={() => setOpenPayment({ id: p._id })}>View</Button>
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
          <Pagination page={paymentPage} totalPages={paymentMeta.totalPages} total={paymentMeta.total} pageSize={PAGE_SIZE} onPageChange={setPaymentPage} itemLabel={paymentMeta.total === 1 ? 'payment' : 'payments'} />
        </>
      )}

      {view === 'agents' && (
        <Card className="p-0 overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
            <thead><tr><SortTh className="py-3 px-4" label="Agent" sortKey="agent" sort={agentSort} onSort={setAgentSort} /><SortTh className="py-3 px-4" align="right" label="Policies" sortKey="policies" sort={agentSort} onSort={setAgentSort} /><SortTh className="py-3 px-4" align="right" label="Agent commission" sortKey="payable" sort={agentSort} onSort={setAgentSort} /><SortTh className="py-3 px-4" align="right" label="Paid" sortKey="paid" sort={agentSort} onSort={setAgentSort} /><SortTh className="py-3 px-4" align="right" label="Outstanding" sortKey="outstanding" sort={agentSort} onSort={setAgentSort} /><th className="py-3 px-4">Status</th><th className="py-3 px-4" /></tr></thead>
            <tbody>
              {byAgent === null ? (
                <TableSkeleton cols={7} />
              ) : byAgent.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-slate-500">No agent commission yet.</td></tr>
              ) : (
                agentRows.map((r, i) => (
                  <tr key={r.agent?._id ?? `none-${i}`}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{r.agent ? agentLabel(r.agent) : 'Unknown agent'}{r.needsShare > 0 && <span className="block text-[12px] font-normal text-amber-700">{r.needsShare} without a share</span>}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{r.policies}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{inr(r.payablePaise)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{inr(r.paidPaise)}</td>
                    <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-slate-900">{inr(r.outstandingPaise)}</td>
                    <td className="py-2.5 px-4"><Badge variant={r.paymentStatus in SETTLEMENT_TONE ? SETTLEMENT_TONE[r.paymentStatus as keyof typeof SETTLEMENT_TONE] : 'neutral'}>{r.paymentStatus}</Badge></td>
                    <td className="py-2.5 px-4 text-right">{r.agent && <Button size="sm" variant="outline" onClick={() => { pick('agentId', r.agent!._id); setView('policies'); }}>View policies</Button>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}

      {recording && <RecordPaymentModal insurers={insurers} agents={agents} initialDirection={view === 'payments' ? direction : 'incoming'} onClose={() => setRecording(false)} onSaved={(p) => { setRecording(false); setDirection(p.direction); void load(); }} />}
      {openCommission && <CommissionDetailModal commissionId={openCommission} onClose={() => setOpenCommission(null)} onChanged={() => void load()} onEdit={(c) => void editPolicy(c)} />}
      {openPayment && <PaymentDetailModal paymentId={openPayment.id} startAllocating={openPayment.allocate} onClose={() => setOpenPayment(null)} onChanged={() => void load()} />}
      <ChoosePolicyModal isOpen={choosingPolicy} title="Add commission" description="Which policy is this commission for? Its customer, insurer and agent are filled in for you." onClose={() => setChoosingPolicy(false)} onChoose={(p) => { setChoosingPolicy(false); setEditing(p); }} />
      <Modal isOpen={showHelp} onClose={() => setShowHelp(false)} size="lg" title="How commissions work" description="Commission is tracked per policy, so the customer always comes from the policy." footer={<Button variant="outline" onClick={() => setShowHelp(false)}>Close</Button>}>
        <ol className="space-y-3">
          {STEPS.map((s, i) => <li key={s.title} className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-700"><s.icon className="h-4 w-4" /></span><span><span className="block text-[13.5px] font-semibold text-slate-900">{i + 1}. {s.title}</span><span className="block text-[13px] text-slate-600">{s.text}</span></span></li>)}
        </ol>
        <p className="mt-4 rounded-xl bg-slate-100/70 px-3 py-2.5 text-[12.5px] text-slate-600"><strong className="text-slate-800">Example:</strong> ICICI pays ₹5,000 for two policies of ₹3,000 each. Record ₹5,000, then match ₹3,000 to the first and ₹2,000 to the second. The first is Settled, and the second shows ₹1,000 outstanding.</p>
      </Modal>
      {editing && <CommissionModal policy={editing} onClose={() => { setEditing(null); void load(); }} />}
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
