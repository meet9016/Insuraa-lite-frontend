/**
 * Agent Master form: create a sub-agent (POST /v1/app/agents) or edit an agent's details
 * (PUT /v1/app/agents/:id/profile). agents.manage only (the backend checks it).
 *
 * Fields: first / last name, email, mobile, pincode, agent code (unique in the company), the agent
 * they report to (main agents only: one level of sub-agents), joining date and address. On create,
 * "Send login invitation" emails them an invitation to sign in and see their own policies; without
 * it the sub-agent is a record only (policies can still be assigned to them).
 *
 * CreateSubAgentModal wraps the form in a dialog; `initial` pre-fills it (e.g. from a policy PDF).
 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import api, { getErrorMessage } from '../../lib/api';
import { Agent } from '../../types';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { SearchSelect } from '../ui/SearchSelect';

export interface AgentFormValues {
  firstName: string;
  lastName: string;
  contactEmail: string;
  workPhone: string;
  pincode: string;
  agentCode: string;
  parentAgentId: string;
  joiningDate: string;
  address: string;
}
export const EMPTY_AGENT: AgentFormValues = { firstName: '', lastName: '', contactEmail: '', workPhone: '', pincode: '', agentCode: '', parentAgentId: '', joiningDate: '', address: '' };

/** Splits "Harshit Kapadia" into first and last name. */
export const splitName = (name?: string | null) => {
  const words = (name ?? '').replace(/^(mr|mrs|ms|dr|shri|smt)\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return { firstName: words.slice(0, -1).join(' ') || words[0] || '', lastName: words.length > 1 ? words[words.length - 1] : '' };
};

export const agentToForm = (a: Agent): AgentFormValues => {
  const fallback = splitName(a.name);
  return {
    firstName: a.profile?.firstName ?? fallback.firstName,
    lastName: a.profile?.lastName ?? (a.profile?.firstName ? '' : fallback.lastName),
    contactEmail: a.profile?.contactEmail ?? '',
    workPhone: a.profile?.workPhone ?? '',
    pincode: a.profile?.pincode ?? '',
    agentCode: a.profile?.agentCode ?? '',
    parentAgentId: a.parent?.userId ?? '',
    joiningDate: a.profile?.joiningDate ? a.profile.joiningDate.slice(0, 10) : '',
    address: a.profile?.address ?? '',
  };
};

export const validateAgent = (f: AgentFormValues, sendInvite = false): Partial<Record<keyof AgentFormValues, string>> => {
  const e: Partial<Record<keyof AgentFormValues, string>> = {};
  if (!f.firstName.trim()) e.firstName = 'Enter the first name.';
  if (f.contactEmail && !/^\S+@\S+\.\S+$/.test(f.contactEmail.trim())) e.contactEmail = 'Enter a valid email.';
  if (sendInvite && !f.contactEmail.trim()) e.contactEmail = 'Needed to send the login invitation.';
  if (f.workPhone && !/^[0-9+\-\s]{10,20}$/.test(f.workPhone.trim())) e.workPhone = 'Enter a 10-digit mobile number.';
  if (f.pincode && !/^\d{6}$/.test(f.pincode.trim())) e.pincode = 'Enter a 6-digit pincode.';
  if (f.agentCode && !/^[A-Za-z0-9/_-]{1,40}$/.test(f.agentCode.trim())) e.agentCode = 'Letters, digits, / _ or - (up to 40).';
  return e;
};

/** Main agents a sub-agent can report to (active, not sub-agents themselves). */
export const useParentOptions = (enabled: boolean, exceptId?: string) => {
  const [options, setOptions] = useState<{ userId: string; name: string }[]>([]);
  useEffect(() => {
    if (!enabled) return;
    api.get('/v1/app/agents', { params: { status: 'active', kind: 'main' } }).then(
      (r) => setOptions((r.data.data as Agent[]).filter((a) => a.userId !== exceptId).map((a) => ({ userId: a.userId, name: a.name }))),
      () => setOptions([])
    );
  }, [enabled, exceptId]);
  return options;
};

interface FieldsProps {
  value: AgentFormValues;
  onChange: (v: AgentFormValues) => void;
  errors: Partial<Record<keyof AgentFormValues, string>>;
  parents: { userId: string; name: string }[];
  disabled?: boolean;
  /** The agent has sub-agents: they can't report to anyone. */
  hasSubAgents?: boolean;
  idPrefix: string;
}

export const AgentFields: React.FC<FieldsProps> = ({ value, onChange, errors, parents, disabled, hasSubAgents, idPrefix }) => {
  const set = (k: keyof AgentFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Input id={id('first')} label="First name *" value={value.firstName} onChange={set('firstName')} error={errors.firstName} disabled={disabled} maxLength={60} placeholder="e.g. Rahul" />
      <Input id={id('last')} label="Last name" value={value.lastName} onChange={set('lastName')} disabled={disabled} maxLength={60} placeholder="e.g. Sharma" />
      <div className="sm:col-span-2"><Input id={id('email')} label="Email ID" type="email" value={value.contactEmail} onChange={set('contactEmail')} error={errors.contactEmail} disabled={disabled} maxLength={120} placeholder="rahul@example.com" /></div>
      <Input id={id('mobile')} label="Mobile number" inputMode="tel" value={value.workPhone} onChange={set('workPhone')} error={errors.workPhone} disabled={disabled} maxLength={20} placeholder="9876543210" />
      <Input id={id('pincode')} label="Pincode" inputMode="numeric" value={value.pincode} onChange={set('pincode')} error={errors.pincode} disabled={disabled} maxLength={6} placeholder="380001" />
      <Input id={id('code')} label="Agent code" value={value.agentCode} onChange={set('agentCode')} error={errors.agentCode} disabled={disabled} maxLength={40} helperText="Unique in your company; used to match policy PDFs." />
      <div className="space-y-1.5">
        <label htmlFor={id('parent')} className="block text-[13px] font-semibold text-slate-600">Reports to</label>
        <SearchSelect
          id={id('parent')}
          className="w-full"
          value={value.parentAgentId}
          onChange={(v) => onChange({ ...value, parentAgentId: v })}
          disabled={disabled || hasSubAgents}
          emptyText="No agent matches"
          options={[
            { value: '', label: 'Directly under the agency' },
            ...(value.parentAgentId && !parents.some((p) => p.userId === value.parentAgentId) ? [{ value: value.parentAgentId, label: 'Current parent agent' }] : []),
            ...parents.map((p) => ({ value: p.userId, label: p.name })),
          ]}
        />
        <p className="text-xs text-slate-500">{hasSubAgents ? 'This agent has sub-agents, so they report to the agency.' : 'The parent agent also sees this sub-agent’s policies.'}</p>
      </div>
      <Input id={id('joined')} label="Joining date" type="date" value={value.joiningDate} onChange={set('joiningDate')} disabled={disabled} />
      <div className="sm:col-span-2 space-y-1.5">
        <label htmlFor={id('address')} className="block text-[13px] font-semibold text-slate-600">Address</label>
        <textarea id={id('address')} rows={2} maxLength={300} value={value.address} onChange={set('address')} disabled={disabled} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px] text-slate-900 disabled:bg-slate-100" />
      </div>
    </div>
  );
};

/** Request body from the form (empty optional fields left out on create). */
export const agentBody = (f: AgentFormValues, create: boolean) => {
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) {
    const t = v.trim();
    if (k === 'parentAgentId') body[k] = t || null;
    else if (!create || t) body[k] = t;
  }
  return body;
};

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (agent: Agent) => void;
  initial?: Partial<AgentFormValues>;
  /** Shown above the form, e.g. "From the policy PDF: ...". */
  note?: React.ReactNode;
}

export const CreateSubAgentModal: React.FC<ModalProps> = ({ isOpen, onClose, onCreated, initial, note }) => {
  const [form, setForm] = useState<AgentFormValues>(EMPTY_AGENT);
  const [sendInvite, setSendInvite] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof AgentFormValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parents = useParentOptions(isOpen);

  // Filled once each time it opens (not again while it is open).
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (!isOpen) return;
    setForm({ ...EMPTY_AGENT, ...initialRef.current });
    setSendInvite(false);
    setErrors({});
    setError(null);
  }, [isOpen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateAgent(form, sendInvite);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post('/v1/app/agents', { ...agentBody(form, true), sendInvite });
      onCreated(res.data.data as Agent);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create the sub-agent.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="xl" title="Create sub-agent" description="Policies can be assigned to them straight away. A login is optional."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="create-sub-agent" isLoading={saving}>Create sub-agent</Button></>}>
      <form id="create-sub-agent" onSubmit={submit} className="space-y-4" noValidate>
        {note && <div className="rounded-xl border border-primary-200 bg-primary-50 p-3 text-[13px] text-primary-900">{note}</div>}
        <AgentFields value={form} onChange={setForm} errors={errors} parents={parents} idPrefix="new-agent" />
        <label className="flex items-start gap-2.5 rounded-xl border border-slate-900/[0.08] bg-slate-50 p-3 text-[13px] text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={sendInvite} onChange={(e) => setSendInvite(e.target.checked)} />
          <span><span className="font-semibold text-slate-900">Send login invitation</span><br />They get an email to choose their own password and then see only their own policies, follow-ups and commission. They can’t upload policies.</span>
        </label>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};

/** Edit an agent's details (PUT /v1/app/agents/:id/profile). */
export const EditAgentModal: React.FC<{ agent: Agent | null; onClose: () => void; onSaved: (a: Agent) => void }> = ({ agent, onClose, onSaved }) => {
  const [form, setForm] = useState<AgentFormValues | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof AgentFormValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parents = useParentOptions(!!agent, agent?.userId);
  useEffect(() => {
    setForm(agent ? agentToForm(agent) : null);
    setErrors({});
    setError(null);
  }, [agent]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agent || !form) return;
    const found = validateAgent(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      onSaved((await api.put(`/v1/app/agents/${agent.userId}/profile`, agentBody(form, false))).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the agent.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen={!!agent} onClose={onClose} busy={saving} size="xl" title={`Edit ${agent?.name ?? 'agent'}`}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="edit-agent" isLoading={saving}>Save</Button></>}>
      {form && (
        <form id="edit-agent" onSubmit={submit} className="space-y-4" noValidate>
          <AgentFields value={form} onChange={setForm} errors={errors} parents={parents} hasSubAgents={(agent?.subAgentCount ?? 0) > 0} idPrefix="edit-agent" />
          {agent?.loginEmail && <p className="text-[12.5px] text-slate-500">Signs in as {agent.loginEmail}. The login’s name and password belong to the agent.</p>}
          {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        </form>
      )}
    </Modal>
  );
};
