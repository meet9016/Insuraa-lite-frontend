/**
 * Follow-ups (GET /v1/app/follow-ups): the company's follow-ups (agents: only those of their own
 * and their sub-agents' policies, enforced by the backend). Times are India time.
 * Lists (a pending follow-up is in exactly one of the first three):
 *   Today     pending, later today
 *   Pending   pending, from tomorrow on
 *   Overdue   pending, its time has passed
 *   All open, Completed, Cancelled (cancelled and rescheduled), All
 * Filters: type, priority; search by policy number, insured name or notes.
 * Calendar: a month view (GET /follow-ups/calendar) with each day's follow-ups (time, type, status:
 * Overdue in red); click one to open it, or a day to list it. Previous / next month.
 * "Open" shows the policy's follow-up dialog (history, complete, reschedule, cancel, schedule).
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, List, Plus, Search } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { FOLLOW_UP_PRIORITIES, FOLLOW_UP_TYPES, FollowUp, Policy } from '../../../types';
import { agentLabel, indiaDateTime, indiaToday } from '../../../lib/workflow';
import { cn, formatDate } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusBadge } from '../../../components/ui/Badge';
import { FollowUpModal } from '../../../components/policies/actions/FollowUpModal';
import { ChoosePolicyModal } from '../../../components/policies/actions/ChoosePolicyModal';
import { control } from '../../../lib/ui';
import { SortTh, type SortState } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';
import { SearchInput } from '../../../components/ui/SearchInput';
import { ChooseCustomerModal } from '../../../components/crm/ChooseCustomerModal';
import { Pagination } from '../../../components/ui/Pagination';

const VIEWS = [
  { key: 'today', label: 'Today', help: 'Pending follow-ups due later today.' },
  { key: 'pending', label: 'Pending', help: 'Pending follow-ups from tomorrow on.' },
  { key: 'overdue', label: 'Overdue', help: 'Pending follow-ups whose time has passed.' },
  { key: 'open', label: 'All open', help: 'Every pending follow-up: overdue, today and later.' },
  { key: 'completed', label: 'Completed', help: 'Done, with the outcome recorded.' },
  { key: 'cancelled', label: 'Cancelled', help: 'Cancelled, and earlier dates of rescheduled follow-ups.' },
  { key: 'all', label: 'All', help: 'Everything, newest first.' },
] as const;
const PRIORITY_TONE: Record<string, string> = { High: 'bg-rose-50 text-rose-700', Normal: 'bg-slate-100 text-slate-700', Low: 'bg-sky-50 text-sky-700' };
const time = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
type View = (typeof VIEWS)[number]['key'];

const monthOf = (d: string) => d.slice(0, 7);
const shiftMonth = (m: string, by: number) => {
  const [y, mm] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mm - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export default function FollowUpsPage() {
  const { can, role } = useAuth();
  const [view, setView] = useState<View>('today');
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [month, setMonth] = useState(monthOf(indiaToday()));
  const [calendar, setCalendar] = useState<Record<string, Record<string, number>>>({});
  const [events, setEvents] = useState<FollowUp[]>([]);
  const [type, setType] = useState('');
  const [priority, setPriority] = useState('');
  const [rows, setRows] = useState<FollowUp[] | null>(null);
  const [counts, setCounts] = useState({ today: 0, pending: 0, overdue: 0 });
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  // Column sort, done by the server across all pages (off = the list's default order).
  const [sort, setSort] = useState<SortState<'dueAt' | 'type' | 'status'>>({ key: null, dir: 'asc' });
  const onSort = (s: SortState<'dueAt' | 'type' | 'status'>) => { setPage(1); setSort(s); };
  const sortParams: Record<string, string> = sort.key ? { sortBy: sort.key, sortDir: sort.dir } : {};
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<FollowUp | null>(null);
  // Add follow-up: choose the policy, then the usual follow-up dialog for it.
  const [choosing, setChoosing] = useState(false);
  const [newFor, setNewFor] = useState<Policy | null>(null);
  const [choosingCustomer, setChoosingCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState<{ _id: string; name: string; phone?: string } | null>(null);
  const changed = () => { load(); if (mode === 'calendar') loadCalendar(); };

  const load = useCallback(async () => {
    setError(null);
    try {
      const params: Record<string, string | number> = { view: day ? 'all' : view, page, limit: 20, ...sortParams };
      if (search.trim()) params.search = search.trim();
      if (type) params.type = type;
      if (priority) params.priority = priority;
      if (day) Object.assign(params, { from: day, to: day });
      const res = await api.get('/v1/app/follow-ups', { params });
      setRows(res.data.data.followUps);
      setCounts(res.data.data.counts);
      setMeta({ page: res.data.meta.page, totalPages: res.data.meta.totalPages || 1, total: res.data.meta.total });
    } catch (err) {
      setRows([]);
      setError(getErrorMessage(err, 'Could not load follow-ups.'));
    }
  }, [view, page, search, day, type, priority, sort]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const loadCalendar = useCallback(async () => {
    try {
      const data = (await api.get('/v1/app/follow-ups/calendar', { params: { month } })).data.data;
      setCalendar(data.days);
      setEvents(data.events ?? []);
    } catch {
      setCalendar({});
      setEvents([]);
    }
  }, [month]);
  useEffect(() => {
    if (mode === 'calendar') loadCalendar();
  }, [mode, loadCalendar]);

  const cells = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = (first + 6) % 7; // weeks start on Monday
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  }, [month]);

  if (!can('followups.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view follow-ups.</p>;
  const today = indiaToday();
  const badge = (k: View) => (k === 'today' ? counts.today : k === 'pending' ? counts.pending : k === 'overdue' ? counts.overdue : null);
  const byDay = events.reduce<Record<string, FollowUp[]>>((acc, e) => ((acc[dayOf(e.dueAt)] ??= []).push(e), acc), {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><CalendarClock className="w-6 h-6 text-primary-600" />Follow-ups</h1>
          <p className="text-[13px] text-slate-500 mt-1">{role === 'agent' ? 'Follow-ups of the policies assigned to you.' : 'Calls and visits planned for your policies and customers.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {can('followups.manage') && <Button onClick={() => setChoosing(true)}><Plus className="w-4 h-4 mr-1.5" />Add follow-up</Button>}
        {can('followups.manage') && can('customers.read') && <Button variant="outline" onClick={() => setChoosingCustomer(true)}>For a customer</Button>}
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="View">
          <button role="tab" aria-selected={mode === 'list'} onClick={() => setMode('list')} className={cn('inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-semibold', mode === 'list' ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}><List className="w-4 h-4" />List</button>
          <button role="tab" aria-selected={mode === 'calendar'} onClick={() => setMode('calendar')} className={cn('inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-semibold', mode === 'calendar' ? 'bg-white shadow-card text-slate-900' : 'text-slate-600')}><CalendarDays className="w-4 h-4" />Calendar</button>
        </div>
        </div>
      </div>

      {mode === 'calendar' && (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <Button size="sm" variant="outline" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="w-4 h-4" /></Button>
            <h2 className="text-[15px] font-semibold text-slate-900">{new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
            <Button size="sm" variant="outline" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="w-4 h-4" /></Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold text-slate-500 mb-1">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} />;
              const c = calendar[d] ?? {};
              const pending = c.Pending ?? 0;
              const overdue = c.Overdue ?? 0;
              const done = c.Completed ?? 0;
              const list = byDay[d] ?? [];
              return (
                <div key={d} className={cn('min-h-[78px] rounded-lg border p-1.5 text-left text-[12px] transition-colors', day === d ? 'border-primary-500 bg-primary-50/70' : 'border-slate-900/[0.08]', d === today && 'ring-2 ring-primary-500/30')}>
                  <button type="button" onClick={() => { setDay(day === d ? null : d); setPage(1); }} aria-pressed={day === d} aria-label={`${formatDate(d)}: ${pending} pending, ${overdue} overdue, ${done} completed`} className={cn('block w-full rounded text-left font-semibold hover:underline', d === today ? 'text-primary-700' : 'text-slate-700')}>{Number(d.slice(8))}</button>
                  <span className="hidden sm:block">
                    {list.slice(0, 2).map((e) => (
                      <button key={e._id} type="button" onClick={() => setOpen(e)} title={`${time(e.dueAt)} ${e.type ?? ''} · ${e.policy?.policyNumber ?? ''} · ${e.policy?.customer?.name ?? e.customer?.name ?? ''}`}
                        className={cn('mt-1 block w-full truncate rounded px-1 text-left font-semibold', e.effectiveStatus === 'Overdue' ? 'bg-rose-50 text-rose-700' : e.effectiveStatus === 'Completed' ? 'bg-emerald-50 text-emerald-700' : e.effectiveStatus === 'Cancelled' ? 'bg-slate-100 text-slate-500 line-through' : 'bg-sky-50 text-sky-700')}>
                        {time(e.dueAt)} {e.policy?.customer?.name ?? e.customer?.name ?? e.type}
                      </button>
                    ))}
                    {list.length > 2 && <button type="button" onClick={() => { setDay(d); setPage(1); }} className="mt-0.5 block text-[11.5px] font-semibold text-primary-700 hover:underline">+{list.length - 2} more</button>}
                  </span>
                  <span className="sm:hidden">
                    {pending + overdue > 0 && <span className={cn('mt-1 block rounded px-1 font-semibold', overdue ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700')}>{pending + overdue}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="p-4 space-y-3">
        {day ? (
          <p className="text-[13.5px] text-slate-700 flex items-center gap-2">Showing follow-ups on <strong>{formatDate(day)}</strong><button className="text-primary-700 font-semibold hover:underline" onClick={() => setDay(null)}>Show all</button></p>
        ) : (
          <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Follow-up filter">
            {VIEWS.map((v) => (
              <button key={v.key} role="tab" aria-selected={view === v.key} onClick={() => { setView(v.key); setPage(1); }}
                className={cn('h-9 px-3.5 rounded-full text-[13px] font-semibold border inline-flex items-center gap-1.5', view === v.key ? 'bg-primary-600 border-primary-600 text-white' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-100')}>
                {v.label}
                {badge(v.key) ? <span className={cn('rounded-full px-1.5 text-[12px]', view === v.key ? 'bg-white/25' : v.key === 'overdue' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700')}>{badge(v.key)}</span> : null}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] text-slate-500">{VIEWS.find((v) => v.key === view)?.help}</p>
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <SearchInput aria-label="Search follow-ups" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Policy number, customer name or notes" />
          </div>
          <Dropdown aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={control}>
            <option value="">All types</option>
            {FOLLOW_UP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Dropdown>
          <Dropdown aria-label="Priority" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} className={control}>
            <option value="">All priorities</option>
            {FOLLOW_UP_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </Dropdown>
        </div>
      </Card>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead>
            <tr><SortTh className="py-3 px-4" label="When" sortKey="dueAt" sort={sort} onSort={onSort} /><SortTh className="py-3 px-4" label="Type" sortKey="type" sort={sort} onSort={onSort} /><th className="py-3 px-4">Policy</th><th className="py-3 px-4">Insured</th>{role !== 'agent' && <th className="py-3 px-4">Agent</th>}<th className="py-3 px-4">Notes</th><SortTh className="py-3 px-4" label="Status" sortKey="status" sort={sort} onSort={onSort} /><th className="py-3 px-4">Created by</th><th className="py-3 px-4" /></tr>
          </thead>
          <tbody>
            {rows === null ? (
              <tr><td colSpan={9} className="py-10 text-center text-slate-500">Loading follow-ups...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={9} className="py-12 text-center text-slate-500">{search || type || priority ? 'No follow-ups match.' : day ? 'No follow-ups on this day.' : view === 'today' ? 'Nothing else due today.' : view === 'overdue' ? 'No overdue follow-ups.' : view === 'pending' ? 'Nothing scheduled after today.' : 'No follow-ups here.'}</td></tr>
            ) : (
              rows.map((f) => (
                <tr key={f._id} className="align-top">
                  <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-900">{indiaDateTime(f.dueAt)}</td>
                  <td className="py-3 px-4 whitespace-nowrap">{f.type ?? 'General'}{f.priority && f.priority !== 'Normal' && <span className={cn('ml-1.5 rounded px-1.5 py-0.5 text-[11.5px] font-semibold', PRIORITY_TONE[f.priority])}>{f.priority}</span>}</td>
                  <td className="py-3 px-4 whitespace-nowrap">{f.policy ? <Link href={`/policies/${f.policy._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{f.policy.policyNumber}</Link> : '—'}<span className="block text-slate-500">{f.policy ? `${f.policy.type} · ${f.policy.insurer}` : ''}</span></td>
                  <td className="py-3 px-4">{f.customer ? <Link href={`/customers/${f.customer._id}`} className="font-semibold text-primary-700 hover:underline">{f.customer.name}</Link> : (f.policy?.customer?.name ?? '—')}<span className="block text-slate-500">{f.policy?.customer?.phone ?? f.customer?.phone}</span></td>
                  {role !== 'agent' && <td className="py-3 px-4 whitespace-nowrap">{agentLabel(f.policy?.agent)}</td>}
                  <td className="py-3 px-4 max-w-[320px] text-slate-700">{f.notes ?? '—'}{f.outcome && <span className="block text-slate-500">{f.outcome}</span>}</td>
                  <td className="py-3 px-4"><StatusBadge status={f.effectiveStatus} /></td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-600">{f.createdBy?.name ?? '—'}</td>
                  <td className="py-3 px-4">{(f.policy || f.customer) && <Button size="sm" variant="outline" onClick={() => setOpen(f)}>Open</Button>}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Pagination page={page} totalPages={meta.totalPages} total={meta.total} pageSize={20} onPageChange={setPage} itemLabel={meta.total === 1 ? 'follow-up' : 'follow-ups'} />

      <ChoosePolicyModal isOpen={choosing} onClose={() => setChoosing(false)} onChoose={(p) => { setChoosing(false); setNewFor(p); }} />
      {newFor && (
        <FollowUpModal policy={newFor} onClose={() => setNewFor(null)} onChanged={() => { load(); if (mode === 'calendar') loadCalendar(); }} />
      )}
      {open?.customer && <FollowUpModal customer={open.customer} onClose={() => setOpen(null)} onChanged={changed} />}
      {newCustomer && <FollowUpModal customer={newCustomer} onClose={() => setNewCustomer(null)} onChanged={changed} />}
      {choosingCustomer && <ChooseCustomerModal title="Follow-up for a customer" onClose={() => setChoosingCustomer(false)} onChoose={(c) => { setChoosingCustomer(false); setNewCustomer({ _id: c._id, name: c.name, phone: c.phone }); }} />}
      {open?.policy && (
        <FollowUpModal
          policy={{ ...open.policy, customer: open.policy.customer ? { _id: '', ...open.policy.customer } : null } as unknown as Policy}
          onClose={() => setOpen(null)}
          onChanged={() => { load(); if (mode === 'calendar') loadCalendar(); }}
        />
      )}
    </div>
  );
}
