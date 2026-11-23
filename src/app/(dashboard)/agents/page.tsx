/**
 * Agent Master (GET /v1/app/agents, agents.read): the company's agents and sub-agents.
 *
 * - Create sub-agent (agents.manage): a record with name, email, mobile, pincode, agent code, the
 *   agent they report to and joining date. Policies can be assigned to it at once; a login
 *   invitation is optional (sent now or later from the agent's page).
 * - Invite by email (team.invite): someone who should sign in straight away (they accept with
 *   their own password; an agent of another company accepts with their existing login).
 * - Directory: search by name, mobile, email, agent code or pincode; filter by status and by main /
 *   sub-agent; grid or table view (remembered on this device); page size.
 * - Per agent: view, edit details, activate / deactivate, delete (only a record never used: no
 *   login, policies or commission records — the server checks).
 * - Summary card: agents (active, sub-agents, can sign in) and the plan's policy credits (given to
 *   agents, free, remaining) in one card.
 * - Policy credits per agent: a Credits column / line and a "Credits" action on each agent with a
 *   login (allocate, change, take back unused), so they can upload policies from their portal.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BadgeCheck, Coins, Eye, LayoutGrid, List, Mail, MapPin, Pencil, Phone, Plus, Power, RefreshCw, Search, Trash2, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Agent, AgentCreditRow, Invitation } from '../../../types';
import { inr } from '../../../lib/workflow';
import { cn, formatDate } from '../../../lib/utils';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { CreateSubAgentModal, EditAgentModal } from '../../../components/agents/AgentForm';
import { control } from '../../../lib/ui';
import { SortTh, useSort } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';
import { AllocateCreditsModal, CreditUsage, useCreditOverview } from '../../../components/credits/AgentCreditsPanel';
import { num } from '../../../lib/credits';
import { Pagination } from '../../../components/ui/Pagination';
import { SearchInput } from '../../../components/ui/SearchInput';

const VIEW_KEY = 'insuraa.agents.view';
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

const LoginBadge = ({ a }: { a: Agent }) =>
  a.login === 'active' ? <Badge variant="success">Can sign in</Badge> : a.login === 'invited' ? <Badge variant="warning">Invitation sent</Badge> : <Badge variant="neutral">No login</Badge>;

export default function AgentsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can('agents.manage');
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [kind, setKind] = useState<'all' | 'main' | 'sub'>('all');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [pageSize, setPageSize] = useState(12);
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [toggling, setToggling] = useState<Agent | null>(null);
  const [deleting, setDeleting] = useState<Agent | null>(null);
  const [inviting, setInviting] = useState(false);
  const credits = useCreditOverview();
  const [allocating, setAllocating] = useState<AgentCreditRow | null>(null);
  const company = credits.data?.company;
  const unlimited = company?.total === null;

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === 'grid' || v === 'table') setView(v);
    } catch {
      /* storage unavailable: keep the default */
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

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get('/v1/app/agents', { params: { status, kind, ...(search.trim() ? { search: search.trim() } : {}) } });
      setAgents(res.data.data);
    } catch (err) {
      setAgents([]);
      setError(getErrorMessage(err, 'Could not load agents.'));
    }
    if (can('team.read')) api.get('/v1/app/team/invitations').then((r) => setInvites((r.data.data as Invitation[]).filter((i) => i.role === 'agent' && i.status === 'PENDING')), () => setInvites([]));
  }, [status, kind, search, can]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => setPage(1), [status, kind, search, pageSize]);

  const totals = useMemo(() => {
    const list = agents ?? [];
    return { all: list.length, active: list.filter((a) => a.status === 'active').length, sub: list.filter((a) => a.parent).length, login: list.filter((a) => a.login === 'active').length };
  }, [agents]);
  const pages = Math.max(1, Math.ceil((agents?.length ?? 0) / pageSize));
  const { sorted, sort, setSort } = useSort(agents, {
    name: (a) => a.name,
    code: (a) => a.profile?.agentCode,
    policies: (a) => a.stats.activePolicies,
    premium: (a) => a.stats.premiumPaise,
    due: (a) => (a.stats.commission.Pending?.payoutPaise ?? 0) + (a.stats.commission.Approved?.payoutPaise ?? 0),
    joined: (a) => (a.joinedAt ? new Date(a.joinedAt) : null),
  });
  const shown = sorted.slice((page - 1) * pageSize, page * pageSize);
  const filtered = search.trim() || status !== 'all' || kind !== 'all';

  const toggle = async () => {
    if (!toggling) return;
    const res = await api.post(`/v1/app/agents/${toggling.userId}/status`, { status: toggling.status === 'active' ? 'inactive' : 'active' });
    toast.success(res.data.data.status === 'active' ? `${toggling.name} is active again.` : `${toggling.name} is deactivated.`);
    await load();
  };
  const remove = async () => {
    if (!deleting) return;
    await api.delete(`/v1/app/agents/${deleting.userId}`);
    toast.success(`${deleting.name} was deleted.`);
    await load();
  };

  if (!can('agents.read')) return <p className="text-[13.5px] text-slate-600">Your role can’t view agents.</p>;

  const actions = (a: Agent) => {
    const creditRow = credits.byAgent.get(a.userId);
    return (
    <>
      {canManage && creditRow && company && (
        <button type="button" onClick={() => setAllocating(creditRow)} aria-label={`Policy credits for ${a.name}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-2.5 text-[12.5px] font-semibold text-primary-700 hover:bg-primary-100"><Coins className="w-3.5 h-3.5" />Credits</button>
      )}
      <Link href={`/agents/${a.userId}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/[0.1] px-2.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100"><Eye className="w-3.5 h-3.5" />View</Link>
      {canManage && <button type="button" onClick={() => setEditing(a)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/[0.1] px-2.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100"><Pencil className="w-3.5 h-3.5" />Edit</button>}
      {canManage && <button type="button" onClick={() => setToggling(a)} aria-label={`${a.status === 'active' ? 'Deactivate' : 'Activate'} ${a.name}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/[0.1] px-2.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100"><Power className="w-3.5 h-3.5" />{a.status === 'active' ? 'Deactivate' : 'Activate'}</button>}
      {canManage && a.login !== 'active' && a.stats.policies === 0 && a.subAgentCount === 0 && (
        <button type="button" onClick={() => setDeleting(a)} aria-label={`Delete ${a.name}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 text-[12.5px] font-semibold text-rose-700 hover:bg-rose-50"><Trash2 className="w-3.5 h-3.5" />Delete</button>
      )}
    </>
    );
  };

  const refreshAll = () => {
    void load();
    void credits.load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><BadgeCheck className="w-6 h-6 text-primary-600" />Agents &amp; sub-agents</h1>
          <p className="text-[13px] text-slate-500 mt-1">Assign policies to them; with a login they see only their own business (and a main agent also their sub-agents’).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refreshAll}><RefreshCw className="w-4 h-4 mr-1.5" />Refresh</Button>
          {can('team.invite') && <Button variant="outline" onClick={() => setInviting(true)}><UserPlus className="w-4 h-4 mr-1.5" />Invite by email</Button>}
          {canManage && <Button onClick={() => setCreating(true)}><Plus className="w-4 h-4 mr-1.5" />Create sub-agent</Button>}
        </div>
      </div>

      <Card id="credits" className="scroll-mt-24 p-0">
        <div className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x divide-slate-900/[0.06] py-1">
          {[
            { label: filtered ? 'Agents in this filter' : 'Agents', value: agents ? String(totals.all) : '—', note: agents ? `${totals.active} active · ${totals.sub} sub-agent${totals.sub === 1 ? '' : 's'}` : '' },
            { label: 'Can sign in', value: agents ? String(totals.login) : '—', note: invites.length ? `${invites.length} invitation${invites.length === 1 ? '' : 's'} pending` : 'Agents with a login' },
            { label: 'Credits given to agents', value: company ? num(company.allocatedToAgents) : '—', note: company ? `${num(company.usedByAgents)} used by agents` : '' },
            { label: 'Credits free to allocate', value: !company ? '—' : unlimited ? 'Unlimited' : num(company.unallocated ?? 0), note: !company || unlimited ? '' : `${num(company.remaining ?? 0)} of ${num(company.total!)} left in your plan`, strong: true },
          ].map((t) => (
            <div key={t.label} className="px-5 py-4">
              <p className={cn('text-[12.5px] font-semibold', t.strong ? 'text-primary-700' : 'text-slate-500')}>{t.label}</p>
              <p className="mt-1.5 text-[24px] font-semibold tracking-tight leading-none tabular-nums text-slate-900">{t.value}</p>
              {t.note && <p className="mt-1.5 text-[12px] text-slate-500">{t.note}</p>}
            </div>
          ))}
        </div>
        {(credits.error || company?.low || credits.removed.length > 0) && (
          <div className="border-t border-slate-900/[0.06] px-5 py-3 space-y-2 text-[13px]">
            {credits.error && (
              <p role="alert" className="text-rose-700">{credits.error} <button type="button" onClick={credits.load} className="font-semibold underline">Retry</button></p>
            )}
            {company?.low && <p className="flex items-start gap-2 text-amber-800"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />Your plan is running low on credits. Contact Insuraa to upgrade before uploads stop.</p>}
            {credits.removed.map((r) => (
              <p key={r.membershipId} className="flex flex-wrap items-center gap-2 text-slate-600">
                <span><span className="font-semibold text-slate-800">{r.name}</span> (removed) still holds {num(r.remaining)} unused credits.</span>
                {canManage && <button type="button" onClick={() => setAllocating(r)} className="font-semibold text-primary-700 hover:underline">Take back</button>}
              </p>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <SearchInput aria-label="Search agents" value={search} onChange={setSearch} placeholder="Name, mobile, email, agent code or pincode" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Dropdown aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={control}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Dropdown>
          <Dropdown aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={control}>
            <option value="all">Agents and sub-agents</option>
            <option value="main">Main agents</option>
            <option value="sub">Sub-agents</option>
          </Dropdown>
          <div role="group" aria-label="View" className="inline-flex rounded-xl border border-slate-900/[0.12] bg-white p-0.5">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => chooseView('grid')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'grid' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><LayoutGrid className="w-4 h-4" />Grid</button>
            <button type="button" aria-pressed={view === 'table'} onClick={() => chooseView('table')} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', view === 'table' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100')}><List className="w-4 h-4" />Table</button>
          </div>
        </div>
      </Card>

      {error && <div role="alert" className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

      {agents === null ? (
        <Card className="p-10 text-center text-[13.5px] text-slate-500">Loading agents...</Card>
      ) : agents.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Users className="w-10 h-10 mx-auto text-primary-500" />
          <p className="text-[15px] font-semibold text-slate-900">{filtered ? 'No agents match.' : 'No agents yet'}</p>
          {!filtered && <p className="text-[13px] text-slate-500 max-w-md mx-auto">Create a sub-agent to start assigning policies. They can get a login later.</p>}
          {!filtered && canManage && <Button onClick={() => setCreating(true)}><Plus className="w-4 h-4 mr-1.5" />Create sub-agent</Button>}
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((a) => (
            <Card key={a.userId} className="p-5 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-[14px] font-bold text-primary-700">{initials(a.name) || 'A'}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/agents/${a.userId}`} className="block truncate text-[15px] font-semibold text-slate-900 hover:underline">{a.name}</Link>
                  <p className="text-[12.5px] text-slate-500">{a.parent ? <>Sub-agent of <span className="font-semibold text-slate-700">{a.parent.name}</span></> : a.subAgentCount ? `Main agent · ${a.subAgentCount} sub-agent${a.subAgentCount === 1 ? '' : 's'}` : 'Agent'}</p>
                </div>
                <Badge variant={a.status === 'active' ? 'success' : 'neutral'}>{a.status === 'active' ? 'Active' : 'Inactive'}</Badge>
              </div>
              <dl className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-[13px] text-slate-700">
                <div className="flex items-center gap-2 min-w-0"><Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" /><dd className="truncate">{a.email || '—'}</dd></div>
                <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" /><dd>{a.profile?.workPhone || '—'}</dd></div>
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" /><dd>{a.profile?.pincode ? `Pincode ${a.profile.pincode}` : '—'}</dd></div>
              </dl>
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-slate-600">
                {a.profile?.agentCode && <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700">{a.profile.agentCode}</span>}
                <LoginBadge a={a} />
                <span className="ml-auto tabular-nums">{a.stats.policies} polic{a.stats.policies === 1 ? 'y' : 'ies'} · {inr(a.stats.premiumPaise)}</span>
              </div>
              {credits.data && (
                <div className="flex items-center gap-3 rounded-xl border border-slate-900/[0.06] px-3 py-2">
                  <Coins className="w-4 h-4 shrink-0 text-primary-600" />
                  <span className="text-[12.5px] font-semibold text-slate-600">Policy credits</span>
                  <div className="ml-auto"><CreditUsage row={credits.byAgent.get(a.userId)} /></div>
                </div>
              )}
              <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-900/[0.06] pt-3">{actions(a)}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-0 overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
            <thead>
              <tr>
                <SortTh className="py-3 px-4" label="Agent" sortKey="name" sort={sort} onSort={setSort} />
                <th className="py-3 px-4">Reports to</th>
                <SortTh className="py-3 px-4" label="Agent code" sortKey="code" sort={sort} onSort={setSort} />
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Pincode</th>
                <th className="py-3 px-4">Login</th>
                <th className="py-3 px-4">Status</th>
                <SortTh className="py-3 px-4" align="right" label="Policies" sortKey="policies" sort={sort} onSort={setSort} />
                <SortTh className="py-3 px-4" align="right" label="Premium" sortKey="premium" sort={sort} onSort={setSort} />
                <SortTh className="py-3 px-4" align="right" label="Commission due" sortKey="due" sort={sort} onSort={setSort} />
                <th className="py-3 px-4">Policy credits</th>
                <SortTh className="py-3 px-4" label="Joined" sortKey="joined" sort={sort} onSort={setSort} />
                <th className="py-3 px-4" />
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.userId}>
                  <td className="py-3 px-4"><Link href={`/agents/${a.userId}`} className="font-semibold text-slate-900 hover:underline">{a.name}</Link><span className="block text-slate-500">{a.email || '—'}</span></td>
                  <td className="py-3 px-4 text-slate-700">{a.parent?.name ?? (a.subAgentCount ? `Main · ${a.subAgentCount} sub` : 'Agency')}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">{a.profile?.agentCode ?? '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{a.profile?.workPhone || '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{a.profile?.pincode || '—'}</td>
                  <td className="py-3 px-4"><LoginBadge a={a} /></td>
                  <td className="py-3 px-4"><Badge variant={a.status === 'active' ? 'success' : 'neutral'}>{a.status === 'active' ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="py-3 px-4 text-right tabular-nums">{a.stats.activePolicies} / {a.stats.policies}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{inr(a.stats.premiumPaise)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{inr((a.stats.commission.Pending?.payoutPaise ?? 0) + (a.stats.commission.Approved?.payoutPaise ?? 0))}</td>
                  <td className="py-3 px-4">{credits.data ? <CreditUsage row={credits.byAgent.get(a.userId)} /> : <span className="text-slate-400">—</span>}</td>
                  <td className="py-3 px-4 text-slate-600">{a.joinedAt ? formatDate(a.joinedAt) : '—'}</td>
                  <td className="py-3 px-4"><div className="flex gap-1.5">{actions(a)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {agents && agents.length > 0 && (
        <Pagination page={page} totalPages={pages} total={agents.length} pageSize={pageSize} pageSizeOptions={[12, 24, 48]} onPageChange={setPage} onPageSizeChange={setPageSize} itemLabel={agents.length === 1 ? 'agent' : 'agents'} />
      )}
      {view === 'table' && agents && agents.length > 0 && <p className="text-[12.5px] text-slate-500">Policies: active / all assigned. Commission due: pending and approved payouts. Policy credits: left / allocated (one credit per PDF read; agents need a login to get credits).</p>}

      {invites.length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="text-[15px] font-semibold text-slate-900">Pending agent invitations</h2>
          <ul className="divide-y divide-slate-900/[0.06] text-[13.5px]">
            {invites.map((i) => (
              <li key={i.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2"><Mail className="w-4 h-4 text-slate-500" />{i.email}</span>
                <span className="text-slate-500">expires {formatDate(i.expiresAt)} · <Link href="/team" className="text-primary-700 hover:underline">resend or revoke in Staff and team</Link></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <CreateSubAgentModal isOpen={creating} onClose={() => setCreating(false)} onCreated={(a) => { setCreating(false); toast.success(`${a.name} was added${a.login === 'invited' ? ' and invited to sign in' : ''}.`); load(); }} />
      <EditAgentModal agent={editing} onClose={() => setEditing(null)} onSaved={(a) => { setEditing(null); toast.success(`${a.name} was saved.`); load(); }} />
      {company && <AllocateCreditsModal row={allocating} unallocated={company.unallocated} onClose={() => setAllocating(null)} onSaved={credits.saved} />}
      <InviteByEmailModal isOpen={inviting} onClose={() => setInviting(false)} onSent={(email) => { setInviting(false); toast.success(`Invitation sent to ${email}.`); load(); }} />
      <ConfirmDialog
        isOpen={!!toggling}
        title={toggling?.status === 'active' ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        message={toggling?.status === 'active'
          ? 'No new policies can be assigned to them, and with a login they can no longer open this company. Their policies, follow-ups and commission records are kept.'
          : toggling?.login === 'active' ? 'They can sign in to this company again and be given policies. This uses one user seat of your plan.' : 'Policies can be assigned to them again.'}
        confirmLabel={toggling?.status === 'active' ? 'Deactivate' : 'Activate'}
        tone={toggling?.status === 'active' ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(null)}
      />
      <ConfirmDialog isOpen={!!deleting} title={`Delete ${deleting?.name}?`} message="This agent has no login, policies or commission records, so the record is removed. This cannot be undone." confirmLabel="Delete" tone="danger" onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  );
}

const InviteByEmailModal: React.FC<{ isOpen: boolean; onClose: () => void; onSent: (email: string) => void }> = ({ isOpen, onClose, onSent }) => {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (isOpen) {
      setEmail('');
      setError(null);
    }
  }, [isOpen]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await api.post('/v1/app/team/invitations', { email: email.trim(), role: 'agent' });
      onSent(email.trim());
    } catch (err) {
      setError(getErrorMessage(err, 'Could not send the invitation.'));
    } finally {
      setSending(false);
    }
  };
  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={sending} title="Invite agent by email" description="They get an email to join this company as an agent with their own login."
      footer={<><Button variant="outline" onClick={onClose} disabled={sending}>Cancel</Button><Button type="submit" form="invite-agent" isLoading={sending}>Send invitation</Button></>}>
      <form id="invite-agent" onSubmit={submit} className="space-y-3">
        <Input label="Agent's email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="agent@example.com" />
        <p className="text-[13px] text-slate-600">The agent chooses their own password when they accept. If they already work for another company on Insuraa, they accept with their existing login and pick the company each time they sign in. To set up their details first, use Create sub-agent instead.</p>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};
