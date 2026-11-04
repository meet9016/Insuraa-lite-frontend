/**
 * One agent or sub-agent (GET /v1/app/agents/:userId): details (name, email, mobile, pincode,
 * agent code, who they report to, joining date, address), login (can sign in / invitation sent /
 * no login), business (policies, premium by product, policies added per month), commission by
 * status, their sub-agents, and their latest assigned policies.
 * agents.manage: edit the details (PUT /profile), send a login invitation (POST /invite) and
 * activate / deactivate (POST /status). A deactivated agent can't be given policies, and with a
 * login can't open this company; their other companies are not affected. Login details belong to
 * the agent (they reset their own password with "Forgot password").
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BadgeCheck, FileText, IndianRupee, Mail, Power } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Agent } from '../../../../types';
import { inr } from '../../../../lib/workflow';
import { formatDate } from '../../../../lib/utils';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../../components/ui/Badge';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import { AgentFields, AgentFormValues, EMPTY_AGENT, agentBody, agentToForm, useParentOptions, validateAgent } from '../../../../components/agents/AgentForm';

export default function AgentPage() {
  const { userId } = useParams<{ userId: string }>();
  const { can } = useAuth();
  const toast = useToast();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<AgentFormValues>(EMPTY_AGENT);
  const [errors, setErrors] = useState<Partial<Record<keyof AgentFormValues, string>>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const canManage = can('agents.manage');
  const parents = useParentOptions(canManage, userId);

  const show = (a: Agent) => {
    setAgent(a);
    setForm(agentToForm(a));
  };

  const load = useCallback(async () => {
    try {
      show((await api.get(`/v1/app/agents/${userId}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Agent not found.'));
    }
  }, [userId]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateAgent(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setFormError(null);
    try {
      show((await api.put(`/v1/app/agents/${userId}/profile`, agentBody(form, false))).data.data);
      toast.success('Agent details saved.');
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not save the agent.'));
    } finally {
      setSaving(false);
    }
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setInviteError(null);
    try {
      show((await api.post(`/v1/app/agents/${userId}/invite`, inviteEmail.trim() ? { email: inviteEmail.trim() } : {})).data.data);
      setInviting(false);
      toast.success('Login invitation sent.');
    } catch (err) {
      setInviteError(getErrorMessage(err, 'Could not send the invitation.'));
    } finally {
      setSending(false);
    }
  };

  const toggle = async () => {
    if (!agent) return;
    const res = await api.post(`/v1/app/agents/${userId}/status`, { status: agent.status === 'active' ? 'inactive' : 'active' });
    show(res.data.data);
    toast.success(res.data.data.status === 'active' ? `${agent.name} can use this company again.` : `${agent.name} is deactivated in this company.`);
  };

  if (error) return <div className="space-y-3"><Link href="/agents" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Agents</Link><p className="text-[13.5px] text-rose-700">{error}</p></div>;
  if (!agent) return <p className="text-[13.5px] text-slate-500">Loading agent...</p>;

  const c = agent.stats.commission;
  const policies = agent.recentPolicies ?? [];
  const tiles = [
    { label: 'Policies assigned', value: String(agent.stats.policies), note: `${agent.stats.activePolicies} active`, tone: 'bg-tile-1' },
    { label: 'Premium', value: inr(agent.stats.premiumPaise), note: 'all assigned policies', tone: 'bg-tile-2' },
    { label: 'Commission paid', value: inr(c.Paid?.payoutPaise ?? 0), note: `${c.Paid?.count ?? 0} records`, tone: 'bg-tile-3' },
    { label: 'Commission due', value: inr((c.Pending?.payoutPaise ?? 0) + (c.Approved?.payoutPaise ?? 0)), note: `${c.Pending?.count ?? 0} pending · ${c.Approved?.count ?? 0} approved`, tone: 'bg-tile-4' },
  ];

  return (
    <div className="space-y-6">
      <Link href="/agents" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Agents</Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><BadgeCheck className="w-6 h-6 text-primary-600" />{agent.name}</h1>
          <p className="text-[13px] text-slate-500 mt-1 flex flex-wrap items-center gap-2">
            {agent.parent ? <>Sub-agent of <Link href={`/agents/${agent.parent.userId}`} className="font-semibold text-primary-700 hover:underline">{agent.parent.name}</Link></> : agent.subAgentCount ? `Main agent · ${agent.subAgentCount} sub-agent${agent.subAgentCount === 1 ? '' : 's'}` : 'Agent of the agency'}
            <Badge variant={agent.status === 'active' ? 'success' : 'neutral'}>{agent.status === 'active' ? 'Active' : 'Inactive'}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/policies?agentId=${agent.userId}`}><Button variant="outline"><FileText className="w-4 h-4 mr-1.5" />Assigned policies</Button></Link>
          {can('commissions.read') && <Link href={`/commissions?agentId=${agent.userId}`}><Button variant="outline"><IndianRupee className="w-4 h-4 mr-1.5" />Commission report</Button></Link>}
          {canManage && agent.login !== 'active' && agent.status === 'active' && <Button variant="outline" onClick={() => { setInviteEmail(agent.profile?.contactEmail ?? ''); setInviteError(null); setInviting(true); }}><Mail className="w-4 h-4 mr-1.5" />{agent.login === 'invited' ? 'Send invitation again' : 'Send login invitation'}</Button>}
          {canManage && <Button variant={agent.status === 'active' ? 'danger' : 'primary'} onClick={() => setToggling(true)}><Power className="w-4 h-4 mr-1.5" />{agent.status === 'active' ? 'Deactivate' : 'Activate'}</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((t) => (
          <div key={t.label} className={`ins-kpi ${t.tone}`}>
            <p className="text-[13px] font-semibold opacity-70">{t.label}</p>
            <p className="mt-3 text-[22px] font-semibold tracking-tight leading-none tabular-nums">{t.value}</p>
            <p className="mt-auto pt-3 text-xs font-semibold opacity-70">{t.note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-[15px] font-semibold text-slate-900 mb-4">Agent details</h2>
          <form onSubmit={save} className="space-y-4" noValidate>
            <AgentFields value={form} onChange={setForm} errors={errors} parents={parents} disabled={!canManage} hasSubAgents={agent.subAgentCount > 0} idPrefix="agent" />
            {formError && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{formError}</p>}
            {canManage && <div className="flex justify-end"><Button type="submit" isLoading={saving}>Save details</Button></div>}
          </form>
        </Card>
        <Card className="p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-slate-900">Login & access</h2>
          {agent.login === 'active' ? (
            <dl className="space-y-3 text-[13.5px]">
              <div><dt className="text-slate-500 text-[12.5px]">Login email</dt><dd className="font-semibold text-slate-900 break-all">{agent.loginEmail}</dd></div>
              <div><dt className="text-slate-500 text-[12.5px]">Access to this company</dt><dd className="font-semibold text-slate-900">{agent.status === 'active' ? 'Active' : 'Deactivated'}</dd></div>
              <div><dt className="text-slate-500 text-[12.5px]">Account</dt><dd className="font-semibold text-slate-900">{agent.accountStatus === 'blocked' ? 'Blocked by the platform' : 'Can sign in'}</dd></div>
              <div><dt className="text-slate-500 text-[12.5px]">Last sign-in</dt><dd className="font-semibold text-slate-900">{agent.lastLoginAt ? formatDate(agent.lastLoginAt) : 'Never'}</dd></div>
              <div><dt className="text-slate-500 text-[12.5px]">Joined this company</dt><dd className="font-semibold text-slate-900">{agent.joinedAt ? formatDate(agent.joinedAt) : '—'}</dd></div>
            </dl>
          ) : (
            <p className="text-[13.5px] text-slate-700">{agent.login === 'invited' ? <>A login invitation was sent to <span className="font-semibold">{agent.invitedEmail}</span>. Once they accept, they see the policies already assigned to them.</> : 'No login yet. Policies can still be assigned to this agent; send a login invitation when they should sign in.'}</p>
          )}
          <p className="text-[12.5px] text-slate-500">Agents manage their own password (Forgot password on the sign-in page) and can’t upload policies. Deactivating affects this company only.</p>
          {(agent.byProduct ?? []).length > 0 && (
            <div className="pt-3 border-t border-slate-900/[0.06]">
              <h3 className="text-[13.5px] font-semibold text-slate-900 mb-2">Business by product</h3>
              <ul className="space-y-1.5 text-[13px]">
                {agent.byProduct!.map((b) => <li key={b.type} className="flex justify-between"><span>{b.type} · {b.count}</span><span className="tabular-nums">{inr(b.premiumPaise)}</span></li>)}
              </ul>
            </div>
          )}
          {(agent.monthly ?? []).length > 0 && (
            <div className="pt-3 border-t border-slate-900/[0.06]">
              <h3 className="text-[13.5px] font-semibold text-slate-900 mb-2">Policies added (last 6 months)</h3>
              <ul className="space-y-1.5 text-[13px]">
                {agent.monthly!.map((m) => <li key={m.month} className="flex justify-between"><span>{new Date(`${m.month}-01`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · {m.count}</span><span className="tabular-nums">{inr(m.premiumPaise)}</span></li>)}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {(agent.subAgents ?? []).length > 0 && (
        <Card className="p-0 overflow-x-auto">
          <h2 className="px-5 pt-5 pb-3 text-[15px] font-semibold text-slate-900">Sub-agents ({agent.subAgents!.length})</h2>
          <table className="w-full text-left text-[13px] whitespace-nowrap">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold border-y border-slate-900/[0.06]">
              <tr><th className="py-2.5 px-4">Sub-agent</th><th className="py-2.5 px-4">Agent code</th><th className="py-2.5 px-4">Status</th><th className="py-2.5 px-4 text-right">Policies</th><th className="py-2.5 px-4 text-right">Premium</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {agent.subAgents!.map((s) => (
                <tr key={s.userId}>
                  <td className="py-2.5 px-4"><Link href={`/agents/${s.userId}`} className="font-semibold text-primary-700 hover:underline">{s.name}</Link></td>
                  <td className="py-2.5 px-4 font-mono">{s.agentCode ?? '—'}</td>
                  <td className="py-2.5 px-4"><Badge variant={s.status === 'active' ? 'success' : 'neutral'}>{s.status === 'active' ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{s.stats.policies}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{inr(s.stats.premiumPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card className="p-0 overflow-x-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-[15px] font-semibold text-slate-900">Latest assigned policies</h2>
          <Link href={`/policies?agentId=${agent.userId}`} className="text-[13px] font-semibold text-primary-700 hover:underline">View all</Link>
        </div>
        <table className="w-full text-left text-[13px] whitespace-nowrap">
          <thead className="bg-slate-100/70 text-slate-500 font-semibold border-y border-slate-900/[0.06]">
            <tr><th className="py-2.5 px-4">Policy no.</th><th className="py-2.5 px-4">Product</th><th className="py-2.5 px-4">Insurer</th><th className="py-2.5 px-4 text-right">Premium</th><th className="py-2.5 px-4">End date</th><th className="py-2.5 px-4">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06]">
            {policies.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">No policies assigned yet. Use Assign agent in the policy list.</td></tr>
            ) : (
              policies.map((p) => (
                <tr key={p._id}>
                  <td className="py-2.5 px-4"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link></td>
                  <td className="py-2.5 px-4">{p.type}</td>
                  <td className="py-2.5 px-4">{p.insurer}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{inr(p.premiumPaise)}</td>
                  <td className="py-2.5 px-4">{formatDate(p.endDate)}</td>
                  <td className="py-2.5 px-4"><StatusBadge status={p.status} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal isOpen={inviting} onClose={() => setInviting(false)} busy={sending} title={`Login for ${agent.name}`} description="They get an email to choose their own password, then see only their own policies, follow-ups and commission."
        footer={<><Button variant="outline" onClick={() => setInviting(false)} disabled={sending}>Cancel</Button><Button type="submit" form="agent-invite" isLoading={sending}>Send invitation</Button></>}>
        <form id="agent-invite" onSubmit={sendInvite} className="space-y-3">
          <Input label="Email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="agent@example.com" />
          {inviteError && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{inviteError}</p>}
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={toggling}
        title={agent.status === 'active' ? `Deactivate ${agent.name}?` : `Activate ${agent.name}?`}
        message={agent.status === 'active'
          ? 'No new policies can be assigned to them, and with a login they can no longer open this company. Their policies, follow-ups and commission records are kept. Their other companies are not affected.'
          : agent.login === 'active' ? 'They can sign in to this company again and be given policies. This uses one user seat of your plan.' : 'Policies can be assigned to them again.'}
        confirmLabel={agent.status === 'active' ? 'Deactivate' : 'Activate'}
        tone={agent.status === 'active' ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(false)}
      />
    </div>
  );
}
