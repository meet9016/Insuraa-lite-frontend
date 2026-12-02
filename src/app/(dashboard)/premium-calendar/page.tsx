/**
 * Premium calendar (policies.read; GET /v1/app/renewals/*): the renewals of an Indian financial year,
 * and the premium dates and maturities of life policies, as
 *   Year    twelve months with counts, premium and progress; a month narrows the list below
 *   Month   a calendar; a day opens its events, and narrows the list when chosen
 *   List    the whole period as one table
 * Search and filters apply to the figures, the calendar, the list and the export alike (stage and
 * event type narrow the calendar and the list only). Everything chosen is in the address, so a reload,
 * a shared link and the back button return to the same view. Agents see only their own policies.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List, SlidersHorizontal, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { addMonth, ALL_STAGES, CalendarMonth, CalendarOverview, compactInr, fyChoices, fyOfMonth, inr, isOpenStage, KIND_LABEL, monthName, monthWeeks, RenewalRow, STAGE_VARIANT } from '../../../lib/crm';
import { indiaToday } from '../../../lib/workflow';
import { cn, formatDate } from '../../../lib/utils';
import { control } from '../../../lib/ui';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Modal } from '../../../components/ui/Modal';
import { SearchInput } from '../../../components/ui/SearchInput';
import { SearchSelect } from '../../../components/ui/SearchSelect';
import { Dropdown } from '../../../components/ui/Dropdown';
import { Pagination } from '../../../components/ui/Pagination';
import { ExportButton } from '../../../components/ui/ExportButton';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { ErrorState, LoadingBlock } from '../../../components/ui/States';
import { type SortState } from '../../../components/ui/Table';
import { Figures, GroupChip, StageBadge } from '../../../components/crm/parts';
import { BulkBar } from '../../../components/crm/BulkRenewals';
import { RenewalSortKey, RenewalTable, useRenewalActions } from '../../../components/crm/RenewalTable';

type View = 'year' | 'month' | 'list';
const VIEWS = [['year', CalendarRange, 'Year'], ['month', CalendarDays, 'Month'], ['list', List, 'List']] as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_ITEMS = 3;
/** The coloured edge of a calendar entry (here, not in lib/: Tailwind reads classes from app/ and components/). */
const STAGE_BAR = { neutral: 'border-l-slate-400', warning: 'border-l-amber-500', info: 'border-l-sky-500', success: 'border-l-emerald-500', danger: 'border-l-rose-500' };

const thisMonth = () => indiaToday().slice(0, 7);
const defaults = () => ({ view: 'year', fy: fyOfMonth(thisMonth()), month: '', day: '', search: '', kind: 'renewal', stage: '', agentId: '', insuranceType: '', insurer: '', groupCode: '', sortBy: '', sortDir: 'asc', page: '1', limit: '25' });
type Query = ReturnType<typeof defaults>;
const FILTERS = ['kind', 'stage', 'agentId', 'insuranceType', 'insurer', 'groupCode'] as const;
const clean = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v.trim() !== ''));

/** A month of the year view. */
const MonthTile = ({ m, selected, onClick }: { m: CalendarMonth; selected: boolean; onClick: () => void }) => {
  const current = m.month === thisMonth();
  const done = m.stages.Renewed ?? 0;
  const expired = m.stages.Expired ?? 0;
  const lost = m.stages.Lost ?? 0;
  const share = (n: number) => `${m.renewals ? (n / m.renewals) * 100 : 0}%`;
  const status = [done && `${done} renewed`, expired && `${expired} expired`, lost && `${lost} lost`].filter(Boolean).join(', ');
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cn('min-w-0 rounded-xl border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', selected ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600' : 'border-slate-900/[0.1] bg-white hover:border-slate-900/25')}>
      <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-900">{monthName(m.month, 'short')}{current && <span className="rounded bg-primary-600 px-1.5 text-[11px] text-white">Now</span>}</span>
      <span className="mt-2 flex items-baseline gap-1.5"><span className={cn('text-[22px] font-semibold tabular-nums leading-none', m.renewals ? 'text-slate-900' : 'text-slate-400')}>{m.renewals}</span><span className="text-[12px] text-slate-500">renewal{m.renewals === 1 ? '' : 's'}</span></span>
      <span className="mt-1 block text-[13px] tabular-nums text-slate-700">{m.renewals ? compactInr(m.estimatedPremiumPaise) : <span className="text-slate-400">—</span>}</span>
      <span aria-hidden="true" className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-200"><span className="bg-emerald-500" style={{ width: share(done) }} /><span className="bg-rose-500" style={{ width: share(expired) }} /><span className="bg-slate-400" style={{ width: share(lost) }} /></span>
      <span className="mt-1.5 block min-h-[17px] truncate text-[12px] text-slate-500">{status || (m.premiumDues ? `${m.premiumDues} premium date${m.premiumDues === 1 ? '' : 's'}` : '')}</span>
    </button>
  );
};

const Entry = ({ r }: { r: RenewalRow }) => {
  const variant = r.stage ? STAGE_VARIANT[r.stage] : 'neutral';
  return (
    <Link href={`/policies/${r.policyId}${r.kind === 'renewal' ? '?tab=renewals' : ''}`} onClick={(e) => e.stopPropagation()} title={`${r.customer?.name ?? ''} · ${r.policyNumber} · ${r.insurer} · ${inr(r.premiumPaise)} · ${r.stage ?? KIND_LABEL[r.kind]}`} className={cn('block rounded border-l-[3px] bg-slate-50 px-1.5 py-0.5 text-[12px] leading-tight hover:bg-slate-100', STAGE_BAR[variant])}>
      <span className="block truncate font-semibold text-slate-900">{r.customer?.name ?? r.policyNumber}</span>
      <span className="block truncate text-slate-600">{r.kind === 'renewal' ? r.insurer : KIND_LABEL[r.kind]}{r.kind !== 'maturity' && ` · ${compactInr(r.estimatedPremiumPaise)}`}</span>
    </Link>
  );
};

/** Every event of one day, with its actions. */
const DayModal = ({ day, rows, onClose, onList, onChanged }: { day: string; rows: RenewalRow[]; onClose: () => void; onList: () => void; onChanged: () => void }) => {
  const { can } = useAuth();
  const { items, dialogs, openStage } = useRenewalActions(onChanged);
  return (
    <>
      <Modal isOpen onClose={onClose} size="2xl" title={formatDate(day)} description={`${rows.length} event${rows.length === 1 ? '' : 's'}`} footer={<><Button variant="outline" onClick={onClose}>Close</Button><Button onClick={onList}>Show in the list</Button></>}>
        <ul className="-my-2 divide-y divide-slate-900/[0.06]">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 py-2.5 text-[13px]">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">{r.customer && <Link href={`/customers/${r.customer._id}`} className="font-semibold text-slate-900 hover:underline">{r.customer.name}</Link>}<GroupChip group={r.group} link={can('familyGroups.read')} /></p>
                <p className="truncate text-slate-600"><Link href={`/policies/${r.policyId}`} className="font-mono text-primary-700 hover:underline">{r.policyNumber}</Link> · {r.typeName} · {r.insurer}</p>
              </div>
              <span className="tabular-nums">{r.kind === 'maturity' ? '' : inr(r.estimatedPremiumPaise)}</span>
              {r.kind !== 'renewal' ? <Badge>{KIND_LABEL[r.kind]}</Badge> : can('followups.manage') ? <button type="button" title="Update renewal" onClick={() => openStage(r)} className="rounded-full"><StageBadge stage={r.stage} /></button> : <StageBadge stage={r.stage} />}
              <ActionMenu label={`Actions for ${r.policyNumber}`} items={items(r)} />
            </li>
          ))}
        </ul>
      </Modal>
      {dialogs}
    </>
  );
};

function PremiumCalendar() {
  const { can } = useAuth();
  const pathname = usePathname();
  const params = useSearchParams();
  const base = useMemo(defaults, []);
  const [q, setQ] = useState<Query>(() => {
    const out = Object.fromEntries(Object.keys(base).map((k) => [k, params.get(k) ?? base[k as keyof Query]])) as Query;
    if (!/^\d{4}-\d{2}$/.test(out.fy)) out.fy = base.fy;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(out.month)) out.month = '';
    if (out.month) out.fy = fyOfMonth(out.month);
    return out;
  });
  const [overview, setOverview] = useState<CalendarOverview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [rows, setRows] = useState<RenewalRow[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [days, setDays] = useState<Record<string, RenewalRow[]> | null>(null);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(() => FILTERS.some((k) => params.get(k)));
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const runs = useRef({ overview: 0, rows: 0, days: 0 });
  const view = (VIEWS.some(([v]) => v === q.view) ? q.view : 'year') as View;
  // The month view always shows a month: the chosen one, else this month, else the year's first.
  const shownMonth = q.month || (fyOfMonth(thisMonth()) === q.fy ? thisMonth() : `${q.fy.slice(0, 4)}-04`);

  const change = (next: Partial<Query>) => setQ((old) => ({ ...old, page: '1', ...next }));
  const goMonth = (month: string) => change({ month, day: '', fy: fyOfMonth(month) });
  const reload = useCallback(() => setRefresh((n) => n + 1), []);

  const shared = useMemo(() => clean({ fy: q.fy, search: q.search, agentId: q.agentId, insuranceType: q.insuranceType, insurer: q.insurer, groupCode: q.groupCode }), [q.fy, q.search, q.agentId, q.insuranceType, q.insurer, q.groupCode]);
  const narrowed = useMemo(() => ({ ...shared, ...clean({ kind: q.kind, stage: q.stage }) }), [shared, q.kind, q.stage]);
  const listParams = useMemo(() => ({ ...narrowed, ...clean({ month: view === 'month' ? shownMonth : q.month, day: q.day, sortBy: q.sortBy, sortDir: q.sortBy ? q.sortDir : '' }) }), [narrowed, view, shownMonth, q.month, q.day, q.sortBy, q.sortDir]);

  const loadOverview = useCallback(async () => {
    const run = ++runs.current.overview;
    setOverviewError(null);
    try {
      const res = await api.get('/v1/app/renewals/overview', { params: shared });
      if (run === runs.current.overview) setOverview(res.data.data);
    } catch (err) {
      if (run === runs.current.overview) setOverviewError(getErrorMessage(err, 'The figures could not be loaded.'));
    }
  }, [shared]);
  const loadRows = useCallback(async () => {
    const run = ++runs.current.rows;
    setRowsError(null);
    try {
      const res = await api.get('/v1/app/renewals', { params: { ...listParams, page: q.page, limit: q.limit } });
      if (run !== runs.current.rows) return;
      setRows(res.data.data);
      setMeta(res.data.meta);
      // Only what is on screen can be selected.
      setSelected((old) => new Set((res.data.data as RenewalRow[]).map((r) => r.key).filter((k) => old.has(k))));
      if (!res.data.data.length && res.data.meta.total > 0) setQ((old) => ({ ...old, page: '1' }));
    } catch (err) {
      if (run === runs.current.rows) setRowsError(getErrorMessage(err, 'The renewals could not be loaded.'));
    }
  }, [listParams, q.page, q.limit]);
  const loadDays = useCallback(async () => {
    const run = ++runs.current.days;
    setDaysError(null);
    try {
      const res = await api.get('/v1/app/renewals/month', { params: { ...narrowed, month: shownMonth } });
      if (run === runs.current.days) setDays(res.data.data.days);
    } catch (err) {
      if (run === runs.current.days) setDaysError(getErrorMessage(err, 'The month could not be loaded.'));
    }
  }, [narrowed, shownMonth]);

  useEffect(() => {
    const t = setTimeout(loadOverview, 250);
    return () => clearTimeout(t);
  }, [loadOverview, refresh]);
  useEffect(() => {
    const t = setTimeout(loadRows, 250);
    return () => clearTimeout(t);
  }, [loadRows, refresh]);
  useEffect(() => {
    if (view !== 'month') return;
    const t = setTimeout(loadDays, 250);
    return () => clearTimeout(t);
  }, [view, loadDays, refresh]);
  useEffect(() => {
    const qs = new URLSearchParams(Object.entries(q).filter(([k, v]) => v && v !== base[k as keyof Query])).toString();
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
  }, [q, base, pathname]);

  const s = overview?.summary;
  const f = overview?.filters;
  const filterCount = FILTERS.filter((k) => q[k] !== base[k]).length;
  const clearFilters = () => change({ search: '', kind: base.kind, stage: '', agentId: '', insuranceType: '', insurer: '', groupCode: '' });
  const monthInfo = overview?.months.find((m) => m.month === shownMonth);
  const sort: SortState<RenewalSortKey> = { key: (q.sortBy || null) as RenewalSortKey | null, dir: q.sortDir === 'desc' ? 'desc' : 'asc' };
  const period = q.day ? formatDate(q.day) : view === 'month' ? monthName(shownMonth) : q.month ? monthName(q.month) : `FY ${q.fy}`;
  const what = q.kind === 'renewal' ? 'Renewals' : q.kind === 'premium' ? 'Premium dates' : q.kind === 'maturity' ? 'Maturities' : 'All events';
  const any = (label: string) => ({ value: '', label });
  // A filter kept from another year stays listed, so it can be seen and cleared.
  const keep = (options: { value: string; label: string }[], value: string) => (value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options);
  const navBtn = 'grid h-10 w-10 place-items-center rounded-xl border border-slate-900/[0.12] bg-white text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

  if (!can('policies.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view policies.</p>;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Premium Calendar</h1>
          <p className="mt-0.5 text-[13px] text-slate-500">Renewals and premium dates by financial year.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Dropdown aria-label="Financial year" value={q.fy} onChange={(e) => change({ fy: e.target.value, month: '', day: '' })} className={control} searchable={false}>
            {fyChoices(base.fy, q.fy).map((y) => <option key={y} value={y}>{`FY ${y}`}</option>)}
          </Dropdown>
          <div role="group" aria-label="View" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
            {VIEWS.map(([v, Icon, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => change({ view: v, day: '' })} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === v ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><Icon className="h-4 w-4" />{label}</button>)}
          </div>
          {can('policies.export') && <ExportButton disabled={!meta.total} request={{ path: '/v1/app/renewals/export', params: listParams as Record<string, string>, fileName: 'premium-calendar.csv', label: what }} />}
        </div>
      </div>

      {overviewError ? <ErrorState compact message={overviewError} onRetry={loadOverview} /> : (
        <Figures
          items={[
            { label: 'Renewals this year', value: s?.total ?? '—', note: s && (s.premiumDues || s.maturities) ? [s.premiumDues && `${s.premiumDues} premium dates`, s.maturities && `${s.maturities} maturities`].filter(Boolean).join(', ') : undefined },
            { label: 'Upcoming', value: s?.upcoming ?? '—', note: s ? `${s.dueSoon} due in 30 days` : undefined, tone: s?.dueSoon ? 'warning' : undefined },
            { label: 'Renewed', value: s?.renewed ?? '—', note: s ? `${s.lost} lost` : undefined, tone: s?.renewed ? 'success' : undefined },
            { label: 'Expired, not renewed', value: s?.expired ?? '—', tone: s?.expired ? 'danger' : undefined },
            { label: 'Estimated premium', value: s ? compactInr(s.estimatedPremiumPaise) : '—', note: s ? `${compactInr(s.openPremiumPaise)} still open` : undefined },
            { label: 'Renewed premium', value: s ? compactInr(s.renewedPremiumPaise) : '—', note: s ? `${compactInr(s.receivedPremiumPaise)} received this year` : undefined },
          ]}
        />
      )}

      <Card className="space-y-3 p-4">
        <div className="flex flex-col gap-2 md:flex-row">
          <SearchInput aria-label="Search the calendar" value={q.search} onChange={(search) => change({ search })} placeholder="Customer, mobile, customer ID, group code, policy number or insurer" />
          <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} className={cn('inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-[13.5px] font-semibold', filtersOpen || filterCount ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-slate-900/[0.12] bg-white text-slate-700 hover:bg-slate-100')}><SlidersHorizontal className="h-4 w-4" />Filters{filterCount > 0 && ` (${filterCount})`}</button>
          {(filterCount > 0 || q.search) && <Button variant="ghost" className="shrink-0 whitespace-nowrap" onClick={clearFilters}>Clear all</Button>}
        </div>
        {filtersOpen && (
          <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <Dropdown aria-label="Event type" className={cn(control, 'w-full')} value={q.kind} onChange={(e) => change({ kind: e.target.value })}><option value="renewal">Renewals</option><option value="premium">Premium dates</option><option value="maturity">Maturities (life)</option><option value="all">All events</option></Dropdown>
            <Dropdown aria-label="Renewal status" className={cn(control, 'w-full')} searchable={false} value={q.stage} onChange={(e) => change({ stage: e.target.value })}><option value="">Any renewal status</option><option value="Open">All open</option>{ALL_STAGES.map((x) => <option key={x} value={x}>{x}</option>)}</Dropdown>
            <SearchSelect aria-label="Agent" className="w-full" value={q.agentId} onChange={(agentId) => change({ agentId })} options={keep([any('Any agent'), { value: 'none', label: 'No agent' }, ...(f?.agents ?? []).map((a) => ({ value: a._id, label: a.name }))], q.agentId)} />
            <SearchSelect aria-label="Insurance type" className="w-full" value={q.insuranceType} onChange={(insuranceType) => change({ insuranceType })} options={keep([any('Any insurance type'), ...(f?.types ?? []).map((t) => ({ value: t.code, label: t.name }))], q.insuranceType)} />
            <SearchSelect aria-label="Insurer" className="w-full" value={q.insurer} onChange={(insurer) => change({ insurer })} options={keep([any('Any insurer'), ...(f?.insurers ?? []).map((i) => ({ value: i, label: i }))], q.insurer)} />
            <SearchSelect aria-label="Group code" className="w-full" value={q.groupCode} onChange={(groupCode) => change({ groupCode })} options={keep([any('Any group'), { value: 'none', label: 'Not in a group' }, ...(f?.groups ?? []).filter((g) => g.code).map((g) => ({ value: g.code!, label: `${g.code} · ${g.name}` }))], q.groupCode)} />
          </div>
        )}
      </Card>

      {view === 'year' && !overviewError && (
        <section aria-label="Twelve months" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {overview ? overview.months.map((m) => <MonthTile key={m.month} m={m} selected={q.month === m.month} onClick={() => change({ month: q.month === m.month ? '' : m.month, day: '' })} />) : Array.from({ length: 12 }, (_, i) => <div key={i} aria-hidden="true" className="h-[132px] animate-pulse rounded-xl bg-slate-200/70" />)}
        </section>
      )}

      {view === 'month' && (
        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:px-4">
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Previous month" className={navBtn} onClick={() => goMonth(addMonth(shownMonth, -1))}><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" aria-label="Next month" className={navBtn} onClick={() => goMonth(addMonth(shownMonth, 1))}><ChevronRight className="h-4 w-4" /></button>
              <Dropdown aria-label="Month" className={control} searchable={false} value={shownMonth} onChange={(e) => goMonth(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => addMonth(`${q.fy.slice(0, 4)}-04`, i)).map((m) => {
                  const n = overview?.months.find((x) => x.month === m)?.renewals;
                  return <option key={m} value={m}>{`${monthName(m, 'short')}${n ? ` (${n})` : ''}`}</option>;
                })}
              </Dropdown>
              {shownMonth !== thisMonth() && <Button variant="ghost" onClick={() => goMonth(thisMonth())}>Today</Button>}
            </div>
            {monthInfo && <p className="text-[13px] text-slate-600"><strong className="text-slate-900">{monthInfo.renewals}</strong> renewal{monthInfo.renewals === 1 ? '' : 's'}, {compactInr(monthInfo.estimatedPremiumPaise)}</p>}
          </div>
          {daysError ? <div className="p-4"><ErrorState message={daysError} onRetry={loadDays} /></div> : days === null ? <div className="p-4"><LoadingBlock lines={6} /></div> : (
            <div role="grid" aria-label={monthName(shownMonth)} className="border-t border-slate-900/[0.08]">
              <div role="row" className="grid grid-cols-7 border-b border-slate-900/[0.08] bg-slate-100">{WEEKDAYS.map((d) => <div key={d} role="columnheader" className="py-2 text-center text-[12px] font-semibold text-slate-500">{d}</div>)}</div>
              {monthWeeks(shownMonth).map((week, i) => (
                <div key={i} role="row" className="grid grid-cols-7 border-b border-slate-900/[0.06] last:border-b-0">
                  {week.map((date, j) => {
                    if (!date) return <div key={j} role="gridcell" className="min-h-[56px] border-r border-slate-900/[0.06] bg-slate-50/60 last:border-r-0 md:min-h-[112px]" />;
                    const list = days[date] ?? [];
                    const urgent = list.some((r) => r.stage === 'Expired');
                    const open = list.some((r) => isOpenStage(r.stage));
                    const today = date === indiaToday();
                    return (
                      <div key={j} role="gridcell" aria-selected={q.day === date} className={cn('min-h-[56px] min-w-0 border-r border-slate-900/[0.06] p-1 last:border-r-0 md:min-h-[112px]', q.day === date && 'bg-primary-50')}>
                        <button type="button" disabled={!list.length} onClick={() => setOpenDay(date)} aria-label={`${formatDate(date)}: ${list.length} event${list.length === 1 ? '' : 's'}`} className={cn('flex w-full items-center justify-between gap-1 rounded-md px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', list.length > 0 && 'hover:bg-slate-100')}>
                          <span className={cn('grid h-6 w-6 place-items-center rounded-full text-[12.5px] tabular-nums', today ? 'bg-primary-600 font-semibold text-white' : 'text-slate-700')}>{Number(date.slice(8))}</span>
                          {list.length > 0 && <span className={cn('rounded-full px-1.5 text-[12px] font-semibold tabular-nums', urgent ? 'bg-rose-50 text-rose-700' : open ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{list.length}</span>}
                        </button>
                        <div className="mt-1 hidden space-y-1 md:block">
                          {list.slice(0, list.length > DAY_ITEMS ? DAY_ITEMS - 1 : DAY_ITEMS).map((r) => <Entry key={r.key} r={r} />)}
                          {list.length > DAY_ITEMS && <button type="button" onClick={() => setOpenDay(date)} className="w-full rounded px-1.5 text-left text-[12px] font-semibold text-primary-700 hover:underline">{list.length - DAY_ITEMS + 1} more</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
          <h2 className="text-[15px] font-semibold text-slate-900">{what} <span className="font-normal text-slate-500">{period}, {meta.total}</span></h2>
          {(q.day || (q.month && view !== 'month')) && <button type="button" onClick={() => change(q.day ? { day: '' } : { month: '' })} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[12.5px] font-semibold text-primary-700 hover:bg-primary-100">{period}<X className="h-3.5 w-3.5" aria-label="Clear" /></button>}
        </div>
        {rowsError ? <div className="px-5 pb-5"><ErrorState message={rowsError} onRetry={loadRows} /></div> : (
          <RenewalTable rows={rows} onChanged={reload} selected={selected} onSelect={can('followups.manage') || can('policies.assign') ? setSelected : undefined} sort={sort} onSort={(x) => change({ sortBy: x.key ?? '', sortDir: x.dir })} empty={filterCount || q.search ? 'Nothing matches the search and filters in this period.' : 'Nothing is due in this period.'} />
        )}
        {rows && selected.size > 0 && <BulkBar rows={rows.filter((r) => selected.has(r.key))} onClear={() => setSelected(new Set())} onDone={reload} />}
        {rows && rows.length > 0 && <div className="border-t border-slate-900/[0.06] p-4"><Pagination page={Number(q.page)} totalPages={meta.totalPages} total={meta.total} pageSize={Number(q.limit)} pageSizeOptions={[10, 25, 50, 100]} onPageChange={(n) => change({ page: String(n) })} onPageSizeChange={(n) => change({ limit: String(n) })} itemLabel={q.kind === 'renewal' ? 'renewals' : 'events'} /></div>}
      </Card>

      {openDay && days?.[openDay] && <DayModal day={openDay} rows={days[openDay]} onClose={() => setOpenDay(null)} onList={() => { change({ day: openDay, month: shownMonth }); setOpenDay(null); }} onChanged={reload} />}
    </div>
  );
}

export default function PremiumCalendarPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading calendar...</div>}>
      <PremiumCalendar />
    </Suspense>
  );
}
