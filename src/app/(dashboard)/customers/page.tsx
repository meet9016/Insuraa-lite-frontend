/**
 * Customer Book (customers.read): every customer the member may see, in one place.
 * Staff see the whole company; agents see their own customers and the customers of their policies
 * (and their sub-agents'), enforced by the backend.
 *
 *   Figures (GET /customers/book/summary): customers, premium, renewals due and overdue, unreachable.
 *   Directory (GET /customers/book): search by name, mobile, email, customer ID, group code or policy
 *   number; quick filters; agent, group, status, insurance type, active policies, renewal and creation
 *   date filters; sortable columns the person can show or hide; table or cards (both remembered on
 *   this device). The search and filters are in the address, so going back from a customer returns to
 *   the same list. A customer whose name someone else also has is marked, with what tells them apart.
 *   Row actions: open, call, WhatsApp, add note, add policy, group.
 *   Book insights (top customers, status, new customers, mix) open on request below the list.
 * Add customer (customers.create) checks for possible existing customers first; ?new=1 opens it.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BarChart3, Columns3, Eye, FilePlus2, LayoutGrid, List, MessageCircle, MessageSquarePlus, Phone, Plus, RefreshCw, SlidersHorizontal, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { AgentOption, BookCustomer, BookSummary, FamilyGroup, InsuranceTypeMaster } from '../../../types';
import { callLink, compactInr, inr, whatsAppLink } from '../../../lib/crm';
import { cn, formatDate } from '../../../lib/utils';
import { control } from '../../../lib/ui';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { SearchInput } from '../../../components/ui/SearchInput';
import { SearchSelect } from '../../../components/ui/SearchSelect';
import { Dropdown } from '../../../components/ui/Dropdown';
import { DatePicker } from '../../../components/ui/DatePicker';
import { Pagination } from '../../../components/ui/Pagination';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { SortTh, type SortDir, type SortState } from '../../../components/ui/Table';
import { EmptyState, ErrorState, TableSkeleton } from '../../../components/ui/States';
import { useToast } from '../../../components/ui/Toast';
import { CustomerFormModal } from '../../../components/customers/CustomerFormModal';
import { BookInsights } from '../../../components/customers/BookInsights';
import { CodeChip, Figures, GroupChip } from '../../../components/crm/parts';
import { NoteModal } from '../../../components/crm/NoteModal';
import { AssignGroupModal } from '../../../components/crm/GroupPanel';

const VIEW_KEY = 'insuraa.customers.view';
const COLUMNS_KEY = 'insuraa.customers.columns';
const QUICK = [
  { key: 'all', label: 'All' },
  { key: 'multi', label: 'Multi-policy' },
  { key: 'renewals', label: 'Due soon' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'unreachable', label: 'Unreachable' },
] as const;

const COLUMNS = { group: 'Group', contact: 'Contact', agent: 'Agent', policies: 'Policies', renewal: 'Next renewal', premium: 'Premium', status: 'Status', activity: 'Last activity' } as const;
type Column = keyof typeof COLUMNS;
const ALL_COLUMNS = Object.keys(COLUMNS) as Column[];

type SortKey = 'premium' | 'name' | 'policies' | 'renewal' | 'newest';
/** Each sort's usual direction (matches the server). */
const USUAL_DIR: Record<SortKey, SortDir> = { premium: 'desc', name: 'asc', policies: 'desc', renewal: 'asc', newest: 'desc' };

/** Everything that decides which rows are shown, kept in the address. */
const EMPTY = { search: '', filter: 'all', agentId: '', groupCode: '', status: '', insuranceType: '', active: '', renewal: '', createdFrom: '', createdTo: '', sort: 'newest', dir: '', page: '1', limit: '25' };
type Query = typeof EMPTY;
const MORE = ['agentId', 'groupCode', 'status', 'insuranceType', 'active', 'renewal', 'createdFrom', 'createdTo'] as const;

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const agentNames = (c: BookCustomer) => [...new Set([...(c.owner ? [c.owner] : []), ...c.agents.map((a) => a.name)])].join(', ');
const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

function CustomerBook() {
  const { can, role } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const isAgent = role === 'agent';
  const [q, setQ] = useState<Query>(() => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, params.get(k) ?? EMPTY[k as keyof Query]])) as Query);
  const [summary, setSummary] = useState<BookSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [rows, setRows] = useState<BookCustomer[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'table' | 'grid'>('table');
  const [columns, setColumns] = useState<Column[]>(ALL_COLUMNS);
  const [panel, setPanel] = useState<'filters' | 'columns' | null>(() => (MORE.some((k) => params.get(k)) ? 'filters' : null));
  const [insights, setInsights] = useState(false);
  const [adding, setAdding] = useState(false);
  const [noteFor, setNoteFor] = useState<BookCustomer | null>(null);
  const [groupFor, setGroupFor] = useState<BookCustomer | null>(null);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [types, setTypes] = useState<InsuranceTypeMaster[]>([]);
  const [groups, setGroups] = useState<FamilyGroup[]>([]);
  const latest = useRef(0);
  const canAgents = can('agents.read');
  const canGroups = can('familyGroups.read');

  /** Any change starts again on page 1, unless the change is the page itself. */
  const change = (next: Partial<Query>) => setQ((old) => ({ ...old, page: '1', ...next }));

  useEffect(() => {
    if (params.get('new') === '1' && can('customers.create')) setAdding(true);
  }, [params, can]);
  useEffect(() => {
    const v = stored(VIEW_KEY);
    if (v === 'grid' || v === 'table') setView(v);
    const c = stored(COLUMNS_KEY);
    if (c !== null) setColumns(ALL_COLUMNS.filter((k) => c.split(',').includes(k)));
  }, []);
  useEffect(() => {
    if (canAgents) api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => undefined);
    if (canGroups) api.get('/v1/app/family-groups/options').then((r) => setGroups(r.data.data), () => undefined);
    api.get('/v1/app/insurance-types').then((r) => setTypes(r.data.data), () => undefined);
  }, [canAgents, canGroups]);

  const loadSummary = useCallback(() => {
    setSummaryError(null);
    api.get('/v1/app/customers/book/summary').then((r) => setSummary(r.data.data), (err) => setSummaryError(getErrorMessage(err, 'The figures could not be loaded.')));
  }, []);
  const loadRows = useCallback(async () => {
    const run = ++latest.current;
    setError(null);
    try {
      const clean = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== ''));
      const res = await api.get('/v1/app/customers/book', { params: clean });
      if (run !== latest.current) return;
      setRows(res.data.data);
      setMeta({ total: res.data.meta.total, totalPages: res.data.meta.totalPages || 1 });
      // The list got shorter than the page asked for (a filter in an old link, a merge).
      if (!res.data.data.length && res.data.meta.total > 0) setQ((old) => ({ ...old, page: '1' }));
    } catch (err) {
      if (run === latest.current) setError(getErrorMessage(err, 'The customers could not be loaded.'));
    }
  }, [q]);
  useEffect(() => loadSummary(), [loadSummary]);
  useEffect(() => {
    const t = setTimeout(() => {
      loadRows();
      const qs = new URLSearchParams(Object.entries(q).filter(([k, v]) => v && v !== EMPTY[k as keyof Query])).toString();
      window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
    }, 250);
    return () => clearTimeout(t);
  }, [loadRows, q, pathname]);
  const refresh = () => {
    loadSummary();
    loadRows();
  };

  const sort: SortState<SortKey> = { key: q.sort as SortKey, dir: (q.dir || USUAL_DIR[q.sort as SortKey]) as SortDir };
  const onSort = (s: SortState<SortKey>) => change({ sort: s.key ?? EMPTY.sort, dir: s.key ? s.dir : '' });
  const toggleColumn = (c: Column) => {
    const next = ALL_COLUMNS.filter((k) => (k === c ? !columns.includes(k) : columns.includes(k)));
    setColumns(next);
    store(COLUMNS_KEY, next.join(','));
  };
  const chooseView = (v: 'grid' | 'table') => {
    setView(v);
    store(VIEW_KEY, v);
  };
  const has = (c: Column) => columns.includes(c);
  const moreCount = MORE.filter((k) => q[k]).length;
  const narrowed = !!q.search || q.filter !== 'all' || moreCount > 0;
  const clear = () => change(Object.fromEntries([...MORE, 'search'].map((k) => [k, '']).concat([['filter', 'all']])));
  const groupOptions = useMemo(() => [{ value: '', label: 'Any group' }, { value: 'none', label: 'Not in a group' }, ...groups.filter((g) => g.code).map((g) => ({ value: g.code!, label: `${g.code} · ${g.name}` })), ...(q.groupCode && q.groupCode !== 'none' && !groups.some((g) => g.code === q.groupCode) ? [{ value: q.groupCode, label: q.groupCode }] : [])], [groups, q.groupCode]);

  if (!can('customers.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view customers.</p>;

  const actions = (c: BookCustomer) => {
    const [call, wa] = [callLink(c.phone), whatsAppLink(c.phone)];
    return (
      <ActionMenu
        label={`Actions for ${c.name}`}
        items={[
          { label: 'Open customer', icon: Eye, href: `/customers/${c._id}` },
          call && { label: 'Call', icon: Phone, href: call, external: true },
          wa && { label: 'WhatsApp', icon: MessageCircle, href: wa, external: true },
          can('customers.update') && { label: 'Add note', icon: MessageSquarePlus, onClick: () => setNoteFor(c) },
          can('policies.create') && !isAgent && { label: 'Add policy', icon: FilePlus2, href: `/policies/new?customerId=${c._id}` },
          can('familyGroups.manage') && { label: c.family ? 'Change group' : 'Add to a group', icon: Users, onClick: () => setGroupFor(c) },
        ]}
      />
    );
  };
  const renewal = (c: BookCustomer) => (
    <>
      {c.overdue > 0 && <Badge variant="danger">{c.overdue} overdue</Badge>}
      {c.dueSoon > 0 && <Badge variant="warning">{c.dueSoon} due soon</Badge>}
    </>
  );
  const toggle = (on: boolean) => cn('inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[13.5px] font-semibold', on ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-slate-900/[0.12] bg-white text-slate-700 hover:bg-slate-100');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Customer Book</h1>
          <p className="mt-0.5 text-[13px] text-slate-500">{isAgent ? 'Your customers and the customers of your policies.' : 'Every customer of your company, with their policies, renewals and group.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh}><RefreshCw className="mr-1.5 h-4 w-4" />Refresh</Button>
          {can('customers.create') && <Button onClick={() => setAdding(true)}><Plus className="mr-1.5 h-4 w-4" />Add customer</Button>}
        </div>
      </div>

      {summaryError ? (
        <ErrorState compact message={summaryError} onRetry={loadSummary} />
      ) : (
        <Figures
          items={[
            { label: 'Customers', value: summary?.customers ?? '—', note: summary ? `${summary.multiPolicy} multi-policy` : undefined },
            { label: 'Active policies', value: summary?.livePolicies ?? '—' },
            { label: 'Active premium', value: summary ? compactInr(summary.premiumUnderManagementPaise) : '—', note: 'Per year' },
            { label: 'Due in 30 days', value: summary?.atRisk.policies ?? '—', note: summary ? compactInr(summary.atRisk.premiumPaise) : undefined, tone: summary?.atRisk.policies ? 'warning' : undefined },
            { label: 'Overdue renewals', value: summary?.overdue.policies ?? '—', note: summary ? `${compactInr(summary.overdue.premiumPaise)} in 90 days` : undefined, tone: summary?.overdue.policies ? 'danger' : undefined },
            { label: 'Unreachable', value: summary?.unreachable.customers ?? '—', note: 'No usable mobile' },
          ]}
        />
      )}

      <Card className="min-w-0">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <SearchInput aria-label="Search customers" value={q.search} onChange={(search) => change({ search })} placeholder="Name, mobile, email, customer ID, group code or policy number" />
            <div className="flex shrink-0 gap-2">
              <button type="button" aria-expanded={panel === 'filters'} onClick={() => setPanel(panel === 'filters' ? null : 'filters')} className={toggle(panel === 'filters' || moreCount > 0)}><SlidersHorizontal className="h-4 w-4" />Filters{moreCount > 0 && <span className="tabular-nums">({moreCount})</span>}</button>
              {view === 'table' && <button type="button" aria-expanded={panel === 'columns'} onClick={() => setPanel(panel === 'columns' ? null : 'columns')} className={cn(toggle(panel === 'columns'), 'hidden md:inline-flex')}><Columns3 className="h-4 w-4" />Columns</button>}
              <div role="group" aria-label="View" className="hidden rounded-xl border border-slate-900/[0.12] bg-white p-0.5 md:inline-flex">
                {([['table', List, 'Table'], ['grid', LayoutGrid, 'Cards']] as const).map(([v, Icon, label]) => (
                  <button key={v} type="button" aria-label={label} title={label} aria-pressed={view === v} onClick={() => chooseView(v)} className={cn('grid h-9 w-9 place-items-center rounded-lg', view === v ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><Icon className="h-4 w-4" /></button>
                ))}
              </div>
            </div>
          </div>

          {panel === 'filters' && (
            <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {canAgents && <SearchSelect aria-label="Agent" className="w-full" value={q.agentId} onChange={(agentId) => change({ agentId })} options={[{ value: '', label: 'Any agent' }, { value: 'none', label: 'No agent' }, ...agents.map((a) => ({ value: a._id, label: a.agentCode ? `${a.name} (${a.agentCode})` : a.name }))]} />}
              {canGroups && <SearchSelect aria-label="Group code" className="w-full" value={q.groupCode} onChange={(groupCode) => change({ groupCode })} options={groupOptions} />}
              <Dropdown aria-label="Customer status" className={cn(control, 'w-full')} value={q.status} onChange={(e) => change({ status: e.target.value })}><option value="">Any status</option><option value="Active">Active</option><option value="Lead">Lead</option><option value="Inactive">Inactive</option></Dropdown>
              <Dropdown aria-label="Insurance type" className={cn(control, 'w-full')} value={q.insuranceType} onChange={(e) => change({ insuranceType: e.target.value })}><option value="">Any insurance type</option>{types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</Dropdown>
              <Dropdown aria-label="Active policies" className={cn(control, 'w-full')} value={q.active} onChange={(e) => change({ active: e.target.value })}><option value="">With or without active policies</option><option value="yes">Has active policies</option><option value="no">No active policy</option></Dropdown>
              <Dropdown aria-label="Renewal" className={cn(control, 'w-full')} value={q.renewal} onChange={(e) => change({ renewal: e.target.value })}><option value="">Any renewal date</option><option value="30">Renewal within 30 days</option><option value="60">Renewal within 60 days</option><option value="90">Renewal within 90 days</option><option value="overdue">Renewal overdue</option></Dropdown>
              <DatePicker aria-label="Added from" placeholder="Added from" value={q.createdFrom} max={q.createdTo || undefined} onChange={(createdFrom) => change({ createdFrom })} />
              <DatePicker aria-label="Added until" placeholder="Added until" value={q.createdTo} min={q.createdFrom || undefined} onChange={(createdTo) => change({ createdTo })} />
            </div>
          )}
          {panel === 'columns' && view === 'table' && (
            <div role="group" aria-label="Columns" className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-slate-50 p-3">
              {ALL_COLUMNS.map((c) => <label key={c} className="inline-flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={has(c)} onChange={() => toggleColumn(c)} className="h-4 w-4 accent-primary-600" />{COLUMNS[c]}</label>)}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick filter">
              {QUICK.map((f) => <button key={f.key} type="button" aria-pressed={q.filter === f.key} onClick={() => change({ filter: f.key })} className={cn('h-8 rounded-full border px-3 text-[13px] font-semibold', q.filter === f.key ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-100')}>{f.label}</button>)}
              {narrowed && <button type="button" onClick={clear} className="h-8 px-2 text-[13px] font-semibold text-primary-700 hover:underline">Clear all</button>}
            </div>
            <Dropdown aria-label="Sort" value={q.sort} onChange={(e) => change({ sort: e.target.value, dir: '' })} className={control}>
              <option value="newest">Newest first</option>
              <option value="name">Name</option>
              <option value="premium">Premium</option>
              <option value="policies">Policies</option>
              <option value="renewal">Next renewal</option>
            </Dropdown>
          </div>
        </div>

        {error ? (
          <div className="px-5 pb-5"><ErrorState message={error} onRetry={loadRows} /></div>
        ) : rows !== null && rows.length === 0 ? (
          <EmptyState icon={Users} title={narrowed ? 'No customers match' : 'No customers yet'} description={narrowed ? 'Change or clear the search and filters.' : 'Add your first customer, or upload a policy and Insuraa adds them for you.'} action={narrowed ? <Button size="sm" variant="outline" onClick={clear}>Clear all</Button> : can('customers.create') ? <Button size="sm" onClick={() => setAdding(true)}><Plus className="mr-1 h-4 w-4" />Add customer</Button> : undefined} />
        ) : (
          <>
            {/* Phones always get cards: a wide table would only scroll sideways. */}
            <div className={cn('relative max-h-[72vh] overflow-auto border-t border-slate-900/[0.06]', view === 'table' ? 'hidden md:block' : 'hidden')}>
              <table className="ins-table w-full text-left text-[13px]">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <SortTh className="px-4 py-3" label="Customer" sortKey="name" sort={sort} onSort={onSort} />
                    {has('group') && <th className="px-4 py-3">Group</th>}
                    {has('contact') && <th className="px-4 py-3">Contact</th>}
                    {has('agent') && <th className="px-4 py-3">Agent</th>}
                    {has('policies') && <SortTh className="px-4 py-3" align="right" label="Policies" sortKey="policies" sort={sort} onSort={onSort} />}
                    {has('renewal') && <SortTh className="px-4 py-3" label="Next renewal" sortKey="renewal" sort={sort} onSort={onSort} />}
                    {has('premium') && <SortTh className="px-4 py-3" align="right" label="Premium" sortKey="premium" sort={sort} onSort={onSort} />}
                    {has('status') && <th className="px-4 py-3">Status</th>}
                    {has('activity') && <th className="px-4 py-3">Last activity</th>}
                    <th className="w-12 px-4 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows === null ? <TableSkeleton cols={columns.length + 2} rows={8} /> : rows.map((c) => (
                    <tr key={c._id} className="cursor-pointer" onClick={() => router.push(`/customers/${c._id}`)}>
                      <td className="px-4 py-2.5">
                        <Link href={`/customers/${c._id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-slate-900 hover:underline">{c.name}</Link>
                        <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500">
                          <span className="font-mono">{c.code}</span>
                          {c.sameName && <span className="rounded bg-amber-50 px-1.5 font-semibold text-amber-800" title="Another customer has this name. Check the customer ID, mobile and group.">Same name</span>}
                        </span>
                      </td>
                      {has('group') && <td className="px-4 py-2.5"><GroupChip group={c.family} link={canGroups} />{c.family && <span className="block max-w-[150px] truncate text-[12px] text-slate-500">{c.family.name}</span>}</td>}
                      {has('contact') && <td className="px-4 py-2.5"><span className={cn('whitespace-nowrap', !c.reachable && 'text-rose-700')}>{c.phone}</span><span className="block max-w-[190px] truncate text-[12px] text-slate-500">{c.email ?? (c.reachable ? '' : 'No usable mobile')}</span></td>}
                      {has('agent') && <td className="max-w-[160px] truncate px-4 py-2.5" title={agentNames(c)}>{agentNames(c) || <span className="text-slate-400">—</span>}</td>}
                      {has('policies') && <td className="px-4 py-2.5 text-right">{c.policies}<span className="block text-[12px] text-slate-500">{c.livePolicies} active</span></td>}
                      {has('renewal') && <td className="px-4 py-2.5"><span className="whitespace-nowrap">{c.nextRenewal ? formatDate(c.nextRenewal.date) : <span className="text-slate-400">—</span>}</span><span className="flex flex-wrap gap-1">{renewal(c)}</span></td>}
                      {has('premium') && <td className="whitespace-nowrap px-4 py-2.5 text-right">{inr(c.premiumPaise)}</td>}
                      {has('status') && <td className="px-4 py-2.5"><StatusBadge status={c.status} /></td>}
                      {has('activity') && <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{formatDate(c.lastActivity)}</td>}
                      <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>{actions(c)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className={cn('grid gap-3 border-t border-slate-900/[0.06] p-4 sm:grid-cols-2 xl:grid-cols-3', view === 'table' && 'md:hidden')}>
              {rows === null && <li className="py-8 text-center text-[13px] text-slate-500">Loading customers</li>}
              {rows?.map((c) => (
                <li key={c._id} className="min-w-0 rounded-2xl border border-slate-900/[0.08] p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-[13px] font-bold text-primary-700">{initials(c.name) || '?'}</span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/customers/${c._id}`} className="block truncate text-[14.5px] font-semibold text-slate-900 hover:underline">{c.name}</Link>
                      <p className="flex flex-wrap items-center gap-1.5"><CodeChip code={c.code} /><GroupChip group={c.family} link={canGroups} />{c.sameName && <span className="rounded bg-amber-50 px-1.5 text-[12px] font-semibold text-amber-800">Same name</span>}</p>
                    </div>
                    {actions(c)}
                  </div>
                  <p className="mt-2 truncate text-[13px] text-slate-600">{[c.phone, c.email].filter(Boolean).join(' · ')}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5"><StatusBadge status={c.status} />{!c.reachable && <Badge variant="danger">Unreachable</Badge>}{renewal(c)}</div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-[12.5px]">
                    <div><dt className="text-slate-500">Policies</dt><dd className="text-slate-900">{c.policies} ({c.livePolicies} active)</dd></div>
                    <div><dt className="text-slate-500">Premium</dt><dd className="text-slate-900">{compactInr(c.premiumPaise)}</dd></div>
                    <div><dt className="text-slate-500">Next renewal</dt><dd className="text-slate-900">{c.nextRenewal ? formatDate(c.nextRenewal.date) : '—'}</dd></div>
                  </dl>
                  <p className="mt-2 truncate text-[12.5px] text-slate-500">{agentNames(c) || 'No agent'} · active {formatDate(c.lastActivity)}</p>
                </li>
              ))}
            </ul>
            {rows && <div className="border-t border-slate-900/[0.06] p-4"><Pagination page={Number(q.page)} totalPages={meta.totalPages} total={meta.total} pageSize={Number(q.limit)} pageSizeOptions={[10, 25, 50, 100]} onPageChange={(n) => change({ page: String(n) })} onPageSizeChange={(n) => change({ limit: String(n) })} itemLabel="customers" /></div>}
          </>
        )}
      </Card>

      <div>
        <button type="button" aria-expanded={insights} onClick={() => setInsights(!insights)} className={toggle(insights)}><BarChart3 className="h-4 w-4" />{insights ? 'Hide book insights' : 'Show book insights'}</button>
      </div>
      {insights && <BookInsights summary={summary} />}

      <CustomerFormModal isOpen={adding} onClose={() => setAdding(false)} onSaved={(c) => { setAdding(false); toast.success(`${c.name} was added.`); router.push(`/customers/${c._id}`); }} />
      {noteFor && <NoteModal customerId={noteFor._id} customerName={noteFor.name} onClose={() => setNoteFor(null)} onSaved={loadRows} />}
      {groupFor && <AssignGroupModal customer={groupFor} current={groupFor.family} onClose={() => setGroupFor(null)} onSaved={refresh} />}
    </div>
  );
}

export default function CustomerBookPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading customers...</div>}>
      <CustomerBook />
    </Suspense>
  );
}
