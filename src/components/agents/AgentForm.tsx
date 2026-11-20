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
import api, { getErrorCode, getErrorMessage } from '../../lib/api';
import { Agent } from '../../types';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { SearchSelect } from '../ui/SearchSelect';
import { DatePicker } from '../ui/DatePicker';
import { todayISO } from '../../lib/dates';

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

type AgentErrors = Partial<Record<keyof AgentFormValues, string>>;

const EMAIL_RX = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/;
/** "+91 98765-43210" / "098765 43210" -> "9876543210" (other input is returned as typed, digits only). */
export const mobileDigits = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
};

export const validateAgent = (f: AgentFormValues, sendInvite = false): AgentErrors => {
  const e: AgentErrors = {};
  const email = f.contactEmail.trim();
  const phone = f.workPhone.trim();
  if (!f.firstName.trim()) e.firstName = 'Enter the first name.';
  else if (!/[A-Za-zऀ-ॿ]/.test(f.firstName)) e.firstName = 'Enter a real name (letters).';
  if (!email && sendInvite) e.contactEmail = 'Enter the agent’s email to send the login invitation.';
  else if (email && !EMAIL_RX.test(email)) e.contactEmail = 'Enter a valid email, e.g. rahul@example.com.';
  if (phone && !/^[6-9]\d{9}$/.test(mobileDigits(phone))) e.workPhone = 'Enter a valid 10-digit mobile number (starts with 6, 7, 8 or 9).';
  if (f.pincode && !/^[1-9]\d{5}$/.test(f.pincode.trim())) e.pincode = 'Enter a valid 6-digit pincode.';
  if (f.agentCode && !/^[A-Za-z0-9/_-]{1,40}$/.test(f.agentCode.trim())) e.agentCode = 'Letters, digits, / _ or - (up to 40).';
  return e;
};

/** Backend error codes that belong to one field (shown under it instead of at the bottom). */
const FIELD_OF_CODE: Record<string, keyof AgentFormValues> = {
  DUPLICATE_EMAIL: 'contactEmail',
  DUPLICATE_MOBILE: 'workPhone',
  DUPLICATE: 'agentCode',
  DUPLICATE_AGENT_CODE: 'agentCode',
  EMAIL_REQUIRED: 'contactEmail',
  INVALID_PARENT: 'parentAgentId',
  AGENT_NOT_FOUND: 'parentAgentId',
  AGENT_INACTIVE: 'parentAgentId',
};

const FIELD_IDS: [keyof AgentFormValues, string][] = [
  ['firstName', 'first'],
  ['contactEmail', 'email'],
  ['workPhone', 'mobile'],
  ['pincode', 'pincode'],
  ['agentCode', 'code'],
  ['parentAgentId', 'parent'],
];
/** Moves the cursor to the first field with a problem. */
const focusFirstError = (errors: AgentErrors, idPrefix: string) => {
  const hit = FIELD_IDS.find(([k]) => errors[k]);
  if (hit) requestAnimationFrame(() => document.getElementById(`${idPrefix}-${hit[1]}`)?.focus());
};

/**
 * Form state for the create / edit dialogs: errors appear on submit and then update as the user
 * types; a backend error for one field (duplicate email or mobile, agent code) shows under it.
 */
export const useAgentFormErrors = (idPrefix: string) => {
  const [errors, setErrors] = useState<AgentErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverField, setServerField] = useState<AgentErrors>({});
  const reset = () => {
    setErrors({});
    setSubmitted(false);
    setServerField({});
  };
  /** Validate on submit; true when the form can be sent. */
  const check = (f: AgentFormValues, sendInvite = false) => {
    const found = validateAgent(f, sendInvite);
    setSubmitted(true);
    setServerField({});
    setErrors(found);
    focusFirstError(found, idPrefix);
    return Object.keys(found).length === 0;
  };
  /** Re-check while typing once the user has tried to submit. */
  const recheck = (f: AgentFormValues, sendInvite = false, changed?: keyof AgentFormValues) => {
    if (changed && serverField[changed]) setServerField((s) => ({ ...s, [changed]: undefined }));
    if (submitted) setErrors(validateAgent(f, sendInvite));
  };
  /** A backend error: under its field when it belongs to one, else null (show it at the bottom). */
  const fromServer = (err: unknown): string | null => {
    const field = FIELD_OF_CODE[getErrorCode(err) ?? ''];
    const message = getErrorMessage(err, 'Could not save the agent.');
    if (!field) return message;
    const next = { [field]: message } as AgentErrors;
    setServerField(next);
    focusFirstError(next, idPrefix);
    return null;
  };
  return { errors: { ...errors, ...Object.fromEntries(Object.entries(serverField).filter(([, v]) => v)) } as AgentErrors, check, recheck, fromServer, reset };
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
  /** `changed`: the field that changed (lets the form clear that field's server error). */
  onChange: (v: AgentFormValues, changed?: keyof AgentFormValues) => void;
  errors: Partial<Record<keyof AgentFormValues, string>>;
  /** Email is required (a login invitation will be sent). */
  emailRequired?: boolean;
  parents: { userId: string; name: string }[];
  disabled?: boolean;
  /** The agent has sub-agents: they can't report to anyone. */
  hasSubAgents?: boolean;
  idPrefix: string;
  /** Tighter layout for dialogs: email + mobile side by side, no helper lines. */
  compact?: boolean;
}

export const AgentFields: React.FC<FieldsProps> = ({ value, onChange, errors, parents, disabled, hasSubAgents, idPrefix, emailRequired, compact }) => {
  const set = (k: keyof AgentFormValues, clean?: (v: string) => string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: clean ? clean(e.target.value) : e.target.value }, k);
  const id = (k: string) => `${idPrefix}-${k}`;
  /** Helper lines are left out in the compact (dialog) layout; errors always show. */
  const help = (text: string) => (compact ? undefined : text);
  return (
    <div className={compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
      <Input id={id('first')} label="First name" required aria-required="true" value={value.firstName} onChange={set('firstName')} error={errors.firstName} disabled={disabled} maxLength={60} placeholder="e.g. Rahul" autoComplete="off" />
      <Input id={id('last')} label="Last name" value={value.lastName} onChange={set('lastName')} disabled={disabled} maxLength={60} placeholder="e.g. Sharma" autoComplete="off" />
      <div className={compact ? undefined : 'sm:col-span-2'}>
        <Input id={id('email')} label="Email ID" type="email" required={emailRequired} aria-required={emailRequired || undefined} value={value.contactEmail} onChange={set('contactEmail', (v) => v.replace(/\s/g, ''))} error={errors.contactEmail} disabled={disabled} maxLength={120} placeholder="rahul@example.com" autoComplete="off"
          helperText={help(emailRequired ? 'The login invitation is sent to this email.' : 'Each agent needs their own email.')} />
      </div>
      <Input id={id('mobile')} label="Mobile number" type="tel" inputMode="numeric" value={value.workPhone} onChange={set('workPhone', (v) => v.replace(/[^\d+\s-]/g, ''))} error={errors.workPhone} disabled={disabled} maxLength={15} placeholder="9876543210" autoComplete="off" helperText={help('10 digits; each agent needs their own number.')} />
      <Input id={id('pincode')} label="Pincode" inputMode="numeric" value={value.pincode} onChange={set('pincode', (v) => v.replace(/\D/g, ''))} error={errors.pincode} disabled={disabled} maxLength={6} placeholder="380001" />
      {compact && <DatePicker id={id('joined')} label="Joining date" value={value.joiningDate} onChange={(v) => onChange({ ...value, joiningDate: v }, 'joiningDate')} disabled={disabled} max={todayISO()} />}
      <Input id={id('code')} label="Agent code" value={value.agentCode} onChange={set('agentCode')} error={errors.agentCode} disabled={disabled} maxLength={40} placeholder={compact ? 'Unique, e.g. AG-001' : undefined} helperText={help('Unique in your company; used to match policy PDFs.')} />
      <div className="space-y-1.5">
        <label htmlFor={id('parent')} className="block text-[13px] font-semibold text-slate-600">Reports to</label>
        <SearchSelect
          id={id('parent')}
          className="w-full"
          value={value.parentAgentId}
          onChange={(v) => onChange({ ...value, parentAgentId: v }, 'parentAgentId')}
          disabled={disabled || hasSubAgents}
          emptyText="No agent matches"
          options={[
            { value: '', label: 'Directly under the agency' },
            ...(value.parentAgentId && !parents.some((p) => p.userId === value.parentAgentId) ? [{ value: value.parentAgentId, label: 'Current parent agent' }] : []),
            ...parents.map((p) => ({ value: p.userId, label: p.name })),
          ]}
        />
        {errors.parentAgentId ? (
          <p className="text-xs text-rose-600 font-medium" role="alert">{errors.parentAgentId}</p>
        ) : (
          !compact && <p className="text-xs text-slate-500">{hasSubAgents ? 'This agent has sub-agents, so they report to the agency.' : 'The parent agent also sees this sub-agent’s policies.'}</p>
        )}
      </div>
      {!compact && <DatePicker id={id('joined')} label="Joining date" value={value.joiningDate} onChange={(v) => onChange({ ...value, joiningDate: v }, 'joiningDate')} disabled={disabled} max={todayISO()} />}
      <div className="sm:col-span-2 space-y-1.5">
        <label htmlFor={id('address')} className="block text-[13px] font-semibold text-slate-600">Address</label>
        <textarea id={id('address')} rows={compact ? 1 : 2} maxLength={300} value={value.address} onChange={set('address')} disabled={disabled} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px] text-slate-900 disabled:bg-slate-100" />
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
  const v = useAgentFormErrors('new-agent');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parents = useParentOptions(isOpen);

  // Filled once each time it opens (not again while it is open).
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const resetErrors = v.reset;
  useEffect(() => {
    if (!isOpen) return;
    setForm({ ...EMPTY_AGENT, ...initialRef.current });
    setSendInvite(false);
    resetErrors();
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const change = (next: AgentFormValues, changed?: keyof AgentFormValues) => {
    setForm(next);
    v.recheck(next, sendInvite, changed);
  };
  const toggleInvite = (on: boolean) => {
    setSendInvite(on);
    v.recheck(form, on, 'contactEmail');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!v.check(form, sendInvite)) return;
    setSaving(true);
    try {
      const res = await api.post('/v1/app/agents', { ...agentBody(form, true), ...(form.workPhone.trim() ? { workPhone: mobileDigits(form.workPhone) } : {}), sendInvite });
      onCreated(res.data.data as Agent);
    } catch (err) {
      setError(v.fromServer(err));
    } finally {
      setSaving(false);
    }
  };

  const inviteNeedsEmail = sendInvite && !form.contactEmail.trim();
  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="xl" title="Create sub-agent" description="Policies can be assigned to them straight away. A login is optional."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="create-sub-agent" isLoading={saving}>Create sub-agent</Button></>}>
      <form id="create-sub-agent" onSubmit={submit} className="space-y-3" noValidate>
        {note && <div className="rounded-xl border border-primary-200 bg-primary-50 p-3 text-[13px] text-primary-900">{note}</div>}
        <AgentFields value={form} onChange={change} errors={v.errors} parents={parents} idPrefix="new-agent" emailRequired={sendInvite} compact />
        <div>
          <label className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] text-slate-700 ${inviteNeedsEmail ? 'border-amber-300 bg-amber-50' : 'border-slate-900/[0.08] bg-slate-50'}`}>
            <input type="checkbox" className="mt-0.5" checked={sendInvite} onChange={(e) => toggleInvite(e.target.checked)} />
            <span><span className="font-semibold text-slate-900">Send login invitation</span><span className="block text-[12.5px] text-slate-500">They set their own password and see only their own policies, follow-ups and commission.</span></span>
          </label>
          {inviteNeedsEmail && <p className="mt-1.5 text-xs font-medium text-amber-800" role="status">Enter the agent’s Email ID above. The invitation can’t be sent without it.</p>}
        </div>
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};

/** Edit an agent's details (PUT /v1/app/agents/:id/profile). */
export const EditAgentModal: React.FC<{ agent: Agent | null; onClose: () => void; onSaved: (a: Agent) => void }> = ({ agent, onClose, onSaved }) => {
  const [form, setForm] = useState<AgentFormValues | null>(null);
  const v = useAgentFormErrors('edit-agent');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parents = useParentOptions(!!agent, agent?.userId);
  const resetErrors = v.reset;
  useEffect(() => {
    setForm(agent ? agentToForm(agent) : null);
    resetErrors();
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent]);
  const change = (next: AgentFormValues, changed?: keyof AgentFormValues) => {
    setForm(next);
    v.recheck(next, false, changed);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agent || !form) return;
    setError(null);
    if (!v.check(form)) return;
    setSaving(true);
    try {
      const body = { ...agentBody(form, false), workPhone: form.workPhone.trim() ? mobileDigits(form.workPhone) : '' };
      onSaved((await api.put(`/v1/app/agents/${agent.userId}/profile`, body)).data.data);
    } catch (err) {
      setError(v.fromServer(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen={!!agent} onClose={onClose} busy={saving} size="xl" title={`Edit ${agent?.name ?? 'agent'}`}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="edit-agent" isLoading={saving}>Save</Button></>}>
      {form && (
        <form id="edit-agent" onSubmit={submit} className="space-y-3" noValidate>
          <AgentFields value={form} onChange={change} errors={v.errors} parents={parents} hasSubAgents={(agent?.subAgentCount ?? 0) > 0} idPrefix="edit-agent" compact />
          {agent?.loginEmail && <p className="text-[12.5px] text-slate-500">Signs in as {agent.loginEmail}. The login’s name and password belong to the agent.</p>}
          {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        </form>
      )}
    </Modal>
  );
};
