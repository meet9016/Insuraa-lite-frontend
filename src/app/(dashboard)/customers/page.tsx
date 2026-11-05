/**
 * Customer Book (customers.read): every customer the member may see, in one place.
 * Staff see the whole company; agents see their own customers and the customers of their policies
 * (and their sub-agents'), enforced by the backend.
 *
 *   Figures (GET /customers/book/summary): customers, multi-policy customers, premium under
 *   management, premium at risk (live policies ending in 30 days), unreachable customers (no usable
 *   mobile), overdue renewals (ended in the last 90 days); an insight line; top customers; policy
 *   status breakdown; new customers per month; book mix by insurer, insurer group or insurance type.
 *   Directory (GET /customers/book): search by name, mobile, email or policy number; All / Multi-
 *   policy / Due soon / Overdue / Unreachable; sort by premium, name, policies, renewal or newest;
 *   grid or table (remembered on this device); page size.
 *   Portal links (GET /customers/portal-links): every customer portal link, its status and use.
 * Add customer (customers.create) checks for possible existing customers first; ?new=1 opens it.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Clock3, IndianRupee, LayoutGrid, Layers, Link2, List, PhoneOff, Plus, RefreshCw, Search, Sparkles, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { BookCustomer, BookSummary, PortalLinkInfo } from '../../../types';
import { inr } from '../../../lib/workflow';
import { cn, formatDate } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { StatCard } from '../../../components/ui/StatCard';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { CustomerFormModal } from '../../../components/customers/CustomerFormModal';
import { control } from '../../../lib/ui';
import { SortTh, useSort, type SortDir, type SortState } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';

const VIEW_KEY = 'insuraa.customers.view';
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'multi', label: 'Multi-policy' },
  { key: 'renewals', label: 'Due soon' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'unreachable', label: 'Unreachable' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const compact = (paise: number) => {
  const r = paise / 100;
  if (r >= 1e7) return `₹${(r / 1e7).toFixed(1)}Cr`;
  if (r >= 1e5) return `₹${(r / 1e5).toFixed(1)}L`;
  if (r >= 1e3) return `₹${(r / 1e3).toFixed(0)}K`;
  return `₹${Math.round(r)}`;
};

type BookSortKey = 'premium' | 'name' | 'policies' | 'renewal' | 'newest';
/** Each Customer Book sort's usual direction (matches the server). */
const USUAL_DIR: Record<BookSortKey, SortDir> = { premium: 'desc', name: 'asc', policies: 'desc', renewal: 'asc', newest: 'desc' };

function CustomerBook() {
  const { can, role } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const isAgent = role === 'agent';
  const [summary, setSummary] = useState<BookSummary | null>(null);
  const [rows, setRows] = useState<BookCustomer[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [links, setLinks] = useState<PortalLinkInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState('premium');
  // Direction chosen from a column header ('' = the sort's usual direction).
  const [dir, setDir] = useState<'' | SortDir>('');
  const headerSort: SortState<BookSortKey> = { key: sort as BookSortKey, dir: dir || USUAL_DIR[sort as BookSortKey] };
  const onHeaderSort = (s: SortState<BookSortKey>) => {
    setSort(s.key ?? 'premium');
    setDir(s.key ? s.dir : '');
  };
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [mix, setMix] = useState<'insurer' | 'group' | 'type'>('insurer');
  const [adding, setAdding] = useState(false);
  const [revoking, setRevoking] = useState<PortalLinkInfo | null>(null);
  const [linkSearch, setLinkSearch] = useState('');

  useEffect(() => {
    if (params.get('new') === '1' && can('customers.create')) setAdding(true);
  }, [params, can]);
  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === 'grid' || v === 'table') setView(v);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const chooseView = (v: 'grid' | 'table') => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };

  const loadSummary = useCallback(() => {
    api.get('/v1/app/customers/book/summary').then((r) => setSummary(r.data.data), (err) => setError(getErrorMessage(err, 'Could not load the customer book.')));
    api.get('/v1/app/customers/portal-links').then((r) => setLinks(r.data.data), () => setLinks([]));
  }, []);
  const loadRows = useCallback(async () => {
    try {
      const res = await api.get('/v1/app/customers/book', { params: { page, limit, filter, sort, ...(dir ? { dir } : {}), ...(search.trim() ? { search: search.trim() } : {}) } });
      setRows(res.data.data);
      setMeta({ total: res.data.meta.total, totalPages: res.data.meta.totalPages || 1 });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load customers.'));
    }
  }, [page, limit, filter, sort, dir, search]);
  useEffect(() => loadSummary(), [loadSummary]);
  useEffect(() => {
    const t = setTimeout(loadRows, 250);
    return () => clearTimeout(t);
  }, [loadRows]);
  useEffect(() => setPage(1), [filter, sort, dir, search, limit]);
  const refresh = () => {
    loadSummary();
    loadRows();
  };

  const insight = useMemo(() => {
    if (!summary) return null;
    if (summary.unreachable.customers > 0) return <><strong>{summary.unreachable.customers} customer{summary.unreachable.customers === 1 ? '' : 's'}</strong> {summary.unreachable.customers === 1 ? 'has' : 'have'} no usable mobile on file — <strong>{compact(summary.unreachable.premiumPaise)}</strong> of live premium you can’t call about.</>;
    if (summary.atRisk.policies > 0) return <><strong>{summary.atRisk.policies} polic{summary.atRisk.policies === 1 ? 'y' : 'ies'}</strong> worth <strong>{compact(summary.atRisk.premiumPaise)}</strong> end in the next 30 days.</>;
    if (summary.top[0]) return <>Your top customer, <strong>{summary.top[0].name}</strong>, carries <strong>{compact(summary.top[0].premiumPaise)}</strong> across your book.</>;
    return null;
  }, [summary]);

  const mixRows = summary ? (mix === 'insurer' ? summary.byInsurer : mix === 'group' ? summary.byGroup : summary.byType) : [];
  const mixTotal = mixRows.reduce((n, r) => n + r.premiumPaise, 0) || 1;
  const maxMonth = Math.max(1, ...(summary?.newCustomersByMonth.map((m) => m.count) ?? [1]));
  const statusTotal = Object.values(summary?.statusBreakdown ?? {}).reduce((n, x) => n + (x ?? 0), 0) || 1;
  const linksFiltered = links.filter((l) => !linkSearch.trim() || (l.customer?.name ?? '').toLowerCase().includes(linkSearch.trim().toLowerCase()) || (l.customer?.phone ?? '').includes(linkSearch.trim()));
  const { sorted: shownLinks, sort: linkSort, setSort: setLinkSort } = useSort(linksFiltered, {
    customer: (l) => l.customer?.name,
    created: (l) => new Date(l.createdAt),
    opened: (l) => (l.lastAccessAt ? new Date(l.lastAccessAt) : null),
    opens: (l) => l.accessCount,
  });

  if (!can('customers.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view customers.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Users className="w-6 h-6 text-primary-600" />Customer Book</h1>
          <p className="text-[13px] text-slate-500 mt-1">{isAgent ? 'Your customers and the customers of your policies, in one place.' : 'Every customer you’ve sold to, in one place.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh}><RefreshCw className="w-4 h-4 mr-1.5" />Refresh</Button>
          {can('customers.create') && <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 mr-1.5" />Add customer</Button>}
        </div>
      </div>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
      {insight && (
        <Card className="p-4 flex items-center gap-3 text-[13.5px] text-slate-700">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-600 px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-wide text-white"><Sparkles className="w-3.5 h-3.5" />Insight</span>
          <span>{insight}</span>
        </Card>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard tone={1} icon={<Users />} title="Customers" value={summary?.customers ?? '—'} subtitle={summary ? `${summary.livePolicies} live policies` : 'Loading…'} />
        <StatCard tone={2} icon={<Layers />} title="Multi-policy" value={summary?.multiPolicy ?? '—'} subtitle={summary ? `${summary.customers ? Math.round((summary.multiPolicy / summary.customers) * 100) : 0}% hold more than one` : ''} />
        <StatCard tone={3} icon={<IndianRupee />} title="Premium under management" value={summary ? compact(summary.premiumUnderManagementPaise) : '—'} subtitle="Live policies" />
        <StatCard tone={4} icon={<Clock3 />} title="Premium at risk" value={summary ? compact(summary.atRisk.premiumPaise) : '—'} subtitle={summary ? `${summary.atRisk.policies} due in 30 days${summary.atRisk.firstDue ? ` · first ${formatDate(summary.atRisk.firstDue)}` : ''}` : ''} />
        <StatCard tone={1} icon={<PhoneOff />} title="Unreachable" value={summary?.unreachable.customers ?? '—'} subtitle={summary ? 'No usable mobile on file' : ''} />
        <StatCard tone={2} icon={<AlertTriangle />} title="Overdue renewals" value={summary?.overdue.policies ?? '—'} subtitle={summary ? `${compact(summary.overdue.premiumPaise)} ended in 90 days` : ''} />
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-slate-900">Customers <span className="text-slate-500 font-normal">· {meta.total}</span></h2>
            <div role="group" aria-label="View" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
              <button type="button" aria-pressed={view === 'grid'} onClick={() => chooseView('grid')} className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'grid' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><LayoutGrid className="w-4 h-4" />Grid</button>
              <button type="button" aria-pressed={view === 'table'} onClick={() => chooseView('table')} className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'table' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><List className="w-4 h-4" />Table</button>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Customer filter">
              {FILTERS.map((f) => (
                <button key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)} className={cn('h-9 px-3 rounded-full text-[13px] font-semibold border', filter === f.key ? 'bg-primary-600 border-primary-600 text-white' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-100')}>{f.label}</button>
              ))}
            </div>
            <Dropdown aria-label="Sort" value={sort} onChange={(e) => { setSort(e.target.value); setDir(''); }} className={control}>
              <option value="premium">Sort: premium</option>
              <option value="name">Sort: name</option>
              <option value="policies">Sort: policies</option>
              <option value="renewal">Sort: next renewal</option>
              <option value="newest">Sort: newest</option>
            </Dropdown>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search customers" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, mobile, email or policy number" className={`${control} w-full pl-9`} />
          </div>

          {rows === null ? (
            <p className="py-10 text-center text-[13.5px] text-slate-500">Loading customers...</p>
          ) : rows.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Users className="w-9 h-9 mx-auto text-primary-500" />
              <p className="text-[14px] font-semibold text-slate-900">{search || filter !== 'all' ? 'No customers match.' : 'No customers yet'}</p>
              {!search && filter === 'all' && can('customers.create') && <Button size="sm" onClick={() => setAdding(true)}><Plus className="w-4 h-4 mr-1" />Add customer</Button>}
            </div>
          ) : view === 'grid' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {rows.map((c) => (
                <Link key={c._id} href={`/customers/${c._id}`} className="block rounded-2xl border border-slate-900/[0.08] bg-white p-4 hover:border-primary-300 transition-colors">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-[13px] font-bold text-primary-700">{initials(c.name) || '?'}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold text-slate-900">{c.name}</p>
                      <p className="truncate text-[12.5px] text-slate-500">{c.phone}{c.email ? ` · ${c.email}` : ''}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[14.5px] font-semibold tabular-nums text-slate-900">{compact(c.premiumPaise)}</p>
                      <p className="text-[11.5px] font-semibold uppercase text-slate-500">{c.policies} polic{c.policies === 1 ? 'y' : 'ies'}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
                    {!c.reachable && <Badge variant="danger">Unreachable</Badge>}
                    {c.overdue > 0 && <Badge variant="danger">{c.overdue} overdue</Badge>}
                    {c.dueSoon > 0 && <Badge variant="warning">{c.dueSoon} due soon</Badge>}
                    {c.reachable && !c.overdue && !c.dueSoon && c.livePolicies > 0 && <Badge variant="success">On track</Badge>}
                    {c.family && <Badge variant="info">{c.family.name}</Badge>}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                    <div><dt className="text-slate-500">Insurers</dt><dd className="truncate text-slate-800">{c.insurers.join(', ') || '—'}</dd></div>
                    <div><dt className="text-slate-500">Next renewal</dt><dd className="text-slate-800">{c.nextRenewal ? formatDate(c.nextRenewal.date) : '—'}</dd></div>
                    <div className="col-span-2"><dt className="sr-only">Agent</dt><dd className="truncate text-slate-600">{c.agents.length ? `Agent: ${c.agents.map((a) => a.name).join(', ')}` : c.owner ? `Owner: ${c.owner}` : 'No agent'}</dd></div>
                  </dl>
                </Link>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto -mx-5">
              <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
                <thead>
                  <tr><SortTh className="py-3 px-4" label="Customer" sortKey="name" sort={headerSort} onSort={onHeaderSort} /><th className="py-3 px-4">Mobile</th><SortTh className="py-3 px-4" align="right" label="Policies" sortKey="policies" sort={headerSort} onSort={onHeaderSort} /><SortTh className="py-3 px-4" align="right" label="Premium" sortKey="premium" sort={headerSort} onSort={onHeaderSort} /><th className="py-3 px-4">Insurers</th><SortTh className="py-3 px-4" label="Next renewal" sortKey="renewal" sort={headerSort} onSort={onHeaderSort} /><th className="py-3 px-4">Agent</th><th className="py-3 px-4">Family</th></tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c._id} className="cursor-pointer" onClick={() => router.push(`/customers/${c._id}`)}>
                      <td className="py-3 px-4"><Link href={`/customers/${c._id}`} className="font-semibold text-slate-900 hover:underline">{c.name}</Link><span className="block text-slate-500">{c.email ?? '—'}</span></td>
                      <td className="py-3 px-4">{c.phone}{!c.reachable && <Badge variant="danger" className="ml-1.5">Unreachable</Badge>}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{c.policies}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{inr(c.premiumPaise)}</td>
                      <td className="py-3 px-4 max-w-[200px] truncate">{c.insurers.join(', ') || '—'}</td>
                      <td className="py-3 px-4">{c.nextRenewal ? `${formatDate(c.nextRenewal.date)} · ${c.nextRenewal.policyNumber}` : '—'}</td>
                      <td className="py-3 px-4">{c.agents.map((a) => a.name).join(', ') || '—'}</td>
                      <td className="py-3 px-4">{c.family?.name ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows && rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-slate-600">
              <span>Showing {(page - 1) * limit + 1}–{Math.min(page * limit, meta.total)} of {meta.total}</span>
              <div className="flex items-center gap-2">
                <label htmlFor="cb-limit">Show</label>
                <Dropdown id="cb-limit" value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={control}>{[12, 24, 48].map((n) => <option key={n} value={n}>{n}</option>)}</Dropdown>
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-slate-900 mb-3">Top customers <span className="text-slate-500 font-normal">· by premium</span></h2>
            {summary && summary.top.length ? (
              <ol className="space-y-3">
                {summary.top.map((t, i) => (
                  <li key={t._id}>
                    <Link href={`/customers/${t._id}`} className="flex items-center gap-3 hover:underline">
                      <span className="w-4 text-[12.5px] font-semibold text-slate-500">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-900">{t.name}<span className="block text-[12px] font-normal text-slate-500">{t.policies} polic{t.policies === 1 ? 'y' : 'ies'}</span></span>
                      <span className="tabular-nums text-[13.5px] font-semibold">{compact(t.premiumPaise)}</span>
                    </Link>
                    <div className="mt-1.5 ml-7 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${Math.max(4, (t.premiumPaise / (summary.top[0].premiumPaise || 1)) * 100)}%` }} /></div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-[13px] text-slate-500">No policies yet.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-slate-900 mb-3">Policy status</h2>
            <ul className="space-y-2.5">
              {(['Active', 'Expired', 'Draft', 'Lapsed', 'Cancelled'] as const).filter((s) => summary?.statusBreakdown[s]).map((s) => (
                <li key={s}>
                  <div className="flex items-center justify-between text-[13px]"><StatusBadge status={s} /><span className="tabular-nums text-slate-700">{summary!.statusBreakdown[s]} · {Math.round(((summary!.statusBreakdown[s] ?? 0) / statusTotal) * 100)}%</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${((summary!.statusBreakdown[s] ?? 0) / statusTotal) * 100}%` }} /></div>
                </li>
              ))}
              {summary && !Object.keys(summary.statusBreakdown).length && <li className="text-[13px] text-slate-500">No policies yet.</li>}
            </ul>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[15px] font-semibold text-slate-900">New customers by month <span className="text-slate-500 font-normal">· last 12 months</span></h2>
          <div className="mt-4 flex h-40 items-end gap-1.5" role="img" aria-label="New customers per month">
            {summary?.newCustomersByMonth.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-1" title={`${m.month}: ${m.count}`}>
                <span className="text-[11px] tabular-nums text-slate-600">{m.count || ''}</span>
                <div className="w-full rounded-t-md bg-primary-500/80" style={{ height: `${(m.count / maxMonth) * 100}%`, minHeight: m.count ? 4 : 1 }} />
                <span className="text-[10.5px] text-slate-500">{new Date(`${m.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-slate-900">Book mix</h2>
            <div role="group" aria-label="Book mix by" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
              {(['insurer', 'group', 'type'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={mix === k} onClick={() => setMix(k)} className={cn('h-8 rounded-lg px-3 text-[13px] font-semibold', mix === k ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>{k === 'insurer' ? 'Insurer' : k === 'group' ? 'Group' : 'Insurance type'}</button>
              ))}
            </div>
          </div>
          <ul className="mt-4 space-y-2.5">
            {mixRows.slice(0, 8).map((r) => (
              <li key={r.name}>
                <div className="flex items-center justify-between text-[13px]"><span className="font-semibold text-slate-800 truncate">{r.name}</span><span className="tabular-nums text-slate-600">{r.count} · {compact(r.premiumPaise)} · {Math.round((r.premiumPaise / mixTotal) * 100)}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-sky-500" style={{ width: `${(r.premiumPaise / mixTotal) * 100}%` }} /></div>
              </li>
            ))}
            {!mixRows.length && <li className="text-[13px] text-slate-500">No policies yet.</li>}
          </ul>
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Link2 className="w-4 h-4 text-primary-600" />Customer portal links</h2>
          <input aria-label="Search links" value={linkSearch} onChange={(e) => setLinkSearch(e.target.value)} placeholder="Search by customer" className={`${control} w-full sm:w-64`} />
        </div>
        {links.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-900/[0.15] p-4 text-[13px] text-slate-600">
            <p className="font-semibold text-slate-900">Give customers their own policy portal</p>
            <p className="mt-1">Open a customer and choose <strong>Create portal link</strong>. They get a private page with their policies (and PDFs), opened with a PIN. The link and PIN are shown once; regenerate to replace them.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
              <thead>
                <tr><SortTh className="py-3 px-4" label="Customer" sortKey="customer" sort={linkSort} onSort={setLinkSort} /><th className="py-3 px-4">Link</th><th className="py-3 px-4">Status</th><SortTh className="py-3 px-4" label="Created" sortKey="created" sort={linkSort} onSort={setLinkSort} /><SortTh className="py-3 px-4" label="Last opened" sortKey="opened" sort={linkSort} onSort={setLinkSort} /><SortTh className="py-3 px-4" align="right" label="Opens" sortKey="opens" sort={linkSort} onSort={setLinkSort} /><th className="py-3 px-4" /></tr>
              </thead>
              <tbody>
                {shownLinks.map((l) => (
                  <tr key={l._id}>
                    <td className="py-3 px-4">{l.customer ? <Link href={`/customers/${l.customer._id}`} className="font-semibold text-primary-700 hover:underline">{l.customer.name}</Link> : '—'}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{l.linkHint}</td>
                    <td className="py-3 px-4"><Badge variant={l.status === 'active' ? (l.locked ? 'warning' : 'success') : 'neutral'}>{l.status === 'active' ? (l.locked ? 'Locked (wrong PINs)' : 'Active') : 'Revoked'}</Badge></td>
                    <td className="py-3 px-4">{formatDate(l.createdAt)}{l.createdBy ? ` · ${l.createdBy.name}` : ''}</td>
                    <td className="py-3 px-4">{l.lastAccessAt ? formatDate(l.lastAccessAt) : 'Never'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{l.accessCount}</td>
                    <td className="py-3 px-4 text-right">{l.status === 'active' && can('customers.update') && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setRevoking(l)}>Revoke</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CustomerFormModal isOpen={adding} onClose={() => setAdding(false)} onSaved={(c) => { setAdding(false); toast.success(`${c.name} was added.`); router.push(`/customers/${c._id}`); }} />
      <ConfirmDialog isOpen={!!revoking} title="Revoke this portal link?" message={<>The link for <strong>{revoking?.customer?.name}</strong> stops working at once. You can create a new one from the customer.</>} confirmLabel="Revoke link" tone="danger"
        onConfirm={async () => { await api.post(`/v1/app/customers/portal-links/${revoking!._id}/revoke`); toast.success('Portal link revoked.'); loadSummary(); }} onClose={() => setRevoking(null)} />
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
