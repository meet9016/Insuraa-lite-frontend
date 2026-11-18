/**
 * The policy form (FRD 8.2), shared by "Add policy" and "Upload Policy" (prefilled from a PDF).
 *
 * Sections: Customer details · Insurance company & plan · Policy details (with the insurance
 * type's own details) · Vehicle information (Motor only) · Insured persons & nominee · Dates & terms ·
 * Financial details (with add-ons) · Customer payment · Agent & reference · Documents & notes.
 * Fields that don't apply to the insurance type are hidden (Premium term, Premium end date and
 * Maturity: Life only; OD and TP premium, vehicle and TP dates: Motor only). Hidden values are not
 * deleted: switching the insurance type back shows them again, and the saved policy keeps them.
 *
 * Insured persons: any number; relationship from a list (a value outside it is kept as typed); age
 * is filled in from the date of birth; removing a person asks first.
 * Editing (`editing`): the policy number can't change (it is unique in the company and
 * follow-ups and commissions refer to it); members with policies.assign can also change the
 * company's agent here (saved through the Assign agent API after the policy). Leaving with unsaved
 * changes (Cancel, a link, closing or reloading the tab) asks first.
 *
 * From a PDF (`prefill`): every field shows where its value came from (page), or why it needs a
 * look (masked, normalised, calculated, not matched). Nothing is chosen for the user except an exact
 * match with their own insurance company / plan list, shown as such; customers are only suggested.
 * An insurance company / plan read from the PDF that is not in the list is preselected as "new" and
 * added to the list when the policy is saved (the user can pick an existing one instead). Each
 * "page N" hint can show that page of the PDF beside the form (`onShowPage`).
 *
 * Masters (Phase 3): the insurance type and its sub-type come from the Insurance Type Master (types
 * built on another form, e.g. Personal Accident on Other, set that form and their category); the
 * printed insurer is shown with its LEGAL insurer and group from the catalogue, and when the name is
 * only partly recognised (or names only a group such as "HDFC") the possible legal insurers are
 * offered to choose from — nothing is chosen for the user.
 * Customers: suggestions show how sure the match is and any difference with the PDF (another
 * mobile or email on file); insured persons who are already customers are listed.
 * Agent (policies.assign): on a new policy, the agent printed on the PDF is compared with the Agent
 * Master (matches.agent): possible agents are listed with the reasons; only a clear match (same
 * agent code or mobile) is pre-selected. "Create sub-agent" opens the Agent Master form with the
 * printed name, code and number. Leaving it unassigned is fine; the printed values are kept as is.
 * Family group (familyGroups.manage, new policies): households suggested for this policy
 * (matches.familyGroups) with confidence and reasons, "Create new family" (the wizard), or Skip
 * (the default). Nothing is linked unless chosen.
 *
 * Saving (lib/policySave.ts): a new customer (if chosen) is created first through the customers API,
 * then the policy through the normal policy API (with the extraction id, which attaches the PDF),
 * then the chosen agent (Assign agent API) and family (family group API). A failed save keeps
 * everything on screen for a retry; a created customer is reused on the retry. If the policy is
 * saved but the agent or family step fails, the policy is kept and a message says what to redo.
 * Editing (`editing`): the saved policy's values; the customer fields update that customer's record.
 * A masked mobile kept as printed is accepted (it can be completed later).
 */
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calculator, Check, CheckCircle2, EyeOff, FileText, Info, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { createPolicyFromForm, updatePolicyFromForm } from '../../lib/policySave';
import { addInsurer, addPlan, listInsurers } from '../../lib/insurers';
import { CUSTOMER_PAYMENT_MODES, GENDERS, PAYMENT_MODES, PLAN_TYPES, PersonRow, PolicyFormValues, RELATIONSHIP_OPTIONS, VEHICLE_KEYS, addYearsMinusDay, emptyPerson, fromPolicy, appliesTo, detailFieldsFor, emptyPolicyForm, fromPrefill, premiumMismatch, validatePolicyForm } from '../../lib/policyForm';
import { ageFrom, agentLabel } from '../../lib/workflow';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AgentOption, Customer, FieldInfo, InsuranceCompany, Policy, POLICY_TYPES, PolicyPrefill } from '../../types';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';
import { masterTypeFor, useInsuranceTypes } from '../../lib/masters';
import { CreateSubAgentModal, splitName } from '../agents/AgentForm';
import { CreateFamilyWizard, WizardSeed } from '../familyGroups/CreateFamilyWizard';
import { Dropdown } from '../ui/Dropdown';

export interface PolicyFormProps {
  /** Prefilled from an AI extraction (Upload Policy); absent for a manual "Add policy". */
  prefill?: PolicyPrefill | null;
  extraction?: { jobId: string; fileName: string; pages: number | null } | null;
  initialCustomerId?: string;
  onSaved: (policy: Policy) => void;
  onCancel?: () => void;
  idPrefix?: string;
  /** Show this page of the uploaded PDF (the hints' "page N" links). */
  onShowPage?: (page: number) => void;
  /** Editing a saved policy (and its customer's contact details). */
  editing?: { policy: Policy; customer: Customer | null } | null;
}

const NEW = '__new__';
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

const inputCls = (error?: string) =>
  cn(
    'w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2',
    error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20' : 'border-slate-300 focus:border-primary-500 focus:ring-primary-500/20'
  );

/** Where a prefilled value came from, or why it needs a look. */
const Hint = ({ info, onShowPage }: { info?: FieldInfo; onShowPage?: (page: number) => void }) => {
  if (!info) return null;
  const page = info.page ? (onShowPage ? <> (<button type="button" className="underline hover:no-underline" onClick={() => onShowPage(info.page!)}>page {info.page}</button>)</> : ` (page ${info.page})`) : null;
  if (info.status === 'NEEDS_REVIEW') return <p className="text-xs text-amber-700 flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{info.note ?? 'Check this value.'}{page}</span></p>;
  if (info.status === 'MASKED') return <p className="text-xs text-amber-700 flex items-start gap-1"><EyeOff className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{info.note ?? 'Masked in the PDF.'}{info.original ? ` Printed: ${info.original}` : ''}{page}</span></p>;
  if (info.status === 'FOUND')
    return (
      <p className="text-xs text-emerald-700 flex items-start gap-1">
        <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span>From the PDF{page}{info.original ? ` (printed "${info.original}")` : ''}{info.note ? <span className="text-sky-700"> · {info.note}</span> : null}</span>
      </p>
    );
  if (info.status === 'NOT_FOUND') return <p className="text-xs text-slate-400">Not in the PDF</p>;
  return null;
};

const Field = ({ id, label, error, info, children, className, onShowPage }: { id: string; label: string; error?: string; info?: FieldInfo; children: React.ReactNode; className?: string; onShowPage?: (page: number) => void }) => (
  <div className={cn('space-y-1.5', className)}>
    <label htmlFor={id} className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">{label}</label>
    {children}
    {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
    {(!error || info?.status === 'MASKED') && <Hint info={info} onShowPage={onShowPage} />}
  </div>
);

/** A relationship select that keeps an older free-text value (shown as is) instead of dropping it. */
const RelationshipSelect = ({ id, value, onChange, className, label }: { id?: string; value: string; onChange: (v: string) => void; className: string; label?: string }) => (
  <Dropdown id={id} aria-label={label} className={className} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">Relationship</option>
    {value && !RELATIONSHIP_OPTIONS.includes(value) && <option value={value}>{value}</option>}
    {RELATIONSHIP_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
  </Dropdown>
);

const Section = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-slate-200/80 bg-white p-5 space-y-4">
    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-primary-50 text-primary-700 text-xs flex items-center justify-center">{n}</span>{title}</h3>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
  </section>
);

export const PolicyForm: React.FC<PolicyFormProps> = ({ prefill, extraction, initialCustomerId, onSaved, onCancel, idPrefix = 'pf', onShowPage, editing }) => {
  const [f, setF] = useState<PolicyFormValues>(() => {
    if (editing) return fromPolicy(editing.policy, editing.customer);
    const base = prefill ? fromPrefill(prefill) : emptyPolicyForm();
    if (initialCustomerId) return { ...base, customerId: initialCustomerId, customerMode: 'existing' };
    if (!prefill) return { ...base, type: 'Health' };
    return base;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [insurers, setInsurers] = useState<InsuranceCompany[]>([]);
  const [newCompany, setNewCompany] = useState('');
  const [newPlan, setNewPlan] = useState('');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(!prefill || !!editing);
  const [createdCustomerId, setCreatedCustomerId] = useState<string | null>(null);
  const { can, role } = useAuth();
  const toast = useToast();
  const masterTypes = useInsuranceTypes();
  const lockedForAgent = !!editing && role === 'agent';
  const canPickAgent = can('policies.assign');
  const canAssign = !!editing && canPickAgent;
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [creatingAgent, setCreatingAgent] = useState(false);
  const canPickFamily = !editing && can('familyGroups.manage');
  const [familyId, setFamilyId] = useState('');
  const [newFamily, setNewFamily] = useState<{ id: string; name: string } | null>(null);
  const [familySeed, setFamilySeed] = useState<WizardSeed | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  // Unsaved changes: the form compared with what it started with.
  const initial = useRef(JSON.stringify(f));
  const dirty = JSON.stringify(f) !== initial.current;
  const saved = useRef(false);
  // The total-vs-parts warning is shown live under Financial details (it follows your edits), so the
  // PDF reading's own copy of it is not repeated under the total.
  const info = (k: string) => {
    const i = prefill?.fields[k];
    return k === 'premium' && i?.note?.startsWith('The printed parts') ? { ...i, status: 'FOUND' as const, note: undefined } : i;
  };
  const id = (k: string) => `${idPrefix}-${k}`;
  const set = <K extends keyof PolicyFormValues>(k: K, v: PolicyFormValues[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const setDetail = (k: string, v: string) => setF((prev) => ({ ...prev, details: { ...prev.details, [k]: v } }));

  useEffect(() => {
    api.get('/v1/app/customers', { params: { limit: 100 } }).then((r) => setCustomers(r.data.data), () => setCustomers([]));
    listInsurers().then(setInsurers, () => setInsurers([]));
  }, []);
  const loadAgents = () => api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => setAgents([]));
  useEffect(() => {
    if (canPickAgent) loadAgents();
  }, [canPickAgent]);

  // Warn before leaving with unsaved changes: closing / reloading the tab, and links inside the app.
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (saved.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || saved.current || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving(() => () => {
        saved.current = true;
        window.location.assign(url.toString());
      });
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);
  const cancel = () => {
    if (!onCancel) return;
    if (dirty) setLeaving(() => () => { saved.current = true; onCancel(); });
    else onCancel();
  };

  const company = insurers.find((c) => c.id === f.insuranceCompanyId) ?? null;
  // Names read from the PDF that are not in the list (added on save if kept).
  // A name not in the company's list: read from the PDF, or (editing) the saved policy's insurer / plan
  // when it was stored as a name only. Kept as is and added to the list on save.
  const keptCompany = editing && !editing.policy.insuranceCompanyId ? editing.policy.insurer : '';
  const keptPlan = editing && !editing.policy.companyPlanId ? (editing.policy.planName ?? '') : '';
  const pdfCompany = typeof prefill?.prefill.newInsuranceCompany === 'string' ? prefill.prefill.newInsuranceCompany : keptCompany;
  const pdfPlan = typeof prefill?.prefill.newCompanyPlan === 'string' ? prefill.prefill.newCompanyPlan : keptPlan;
  const chooseCompany = (value: string) => {
    if (value === NEW) {
      setF((prev) => ({ ...prev, insuranceCompanyId: '', companyPlanId: '', newCompanyName: pdfCompany, newPlanName: pdfPlan, catalogInsurerId: typeof prefill?.prefill.catalogInsurerId === 'string' ? prefill.prefill.catalogInsurerId : '' }));
      return;
    }
    // An existing company: its plan with the PDF's plan name, if it has one; else the PDF plan as new.
    const chosen = insurers.find((c) => c.id === value);
    const plan = pdfPlan ? chosen?.plans.find((p) => sameName(p.name, pdfPlan)) : undefined;
    setF((prev) => ({ ...prev, insuranceCompanyId: value, companyPlanId: plan?.id ?? '', newCompanyName: '', newPlanName: value && !plan ? pdfPlan : '', catalogInsurerId: '' }));
  };
  const mismatch = useMemo(() => premiumMismatch(f), [f]);
  const masterType = masterTypeFor(masterTypes, f.insuranceTypeCode, f.type);
  /** A master type sets the form type, and its category for types built on the Other form. */
  const chooseType = (code: string) => {
    const t = masterTypes.find((x) => x.code === code);
    setF((prev) => ({ ...prev, type: (t?.formType ?? '') as PolicyFormValues['type'], insuranceTypeCode: code, details: t?.category ? { ...prev.details, policy_category: t.category } : prev.details }));
  };
  const extracted = prefill?.matches;
  const suggestedCustomers = extracted?.customers ?? [];
  const detailFields = detailFieldsFor(f.type || 'Other');
  const extraDetails = Object.keys(f.details).filter((k) => !detailFields.some((d) => d.key === k));

  // Agents can't change the company's insurer list: a new company / plan is added with the policy on save.
  const addCompany = async (name: string) => {
    setServerError(null);
    if (role === 'agent') {
      setF((prev) => ({ ...prev, insuranceCompanyId: '', companyPlanId: '', newCompanyName: name.trim(), newPlanName: pdfPlan }));
      setNewCompany('');
      return;
    }
    try {
      const created = await addInsurer(name.trim());
      setInsurers((list) => [...list, created].sort((a, b) => a.name.localeCompare(b.name)));
      setF((prev) => ({ ...prev, insuranceCompanyId: created.id, companyPlanId: '', newCompanyName: '', newPlanName: pdfPlan }));
      setNewCompany('');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not add the insurance company.'));
    }
  };
  const addCompanyPlan = async (name: string) => {
    if (!company) return;
    setServerError(null);
    if (role === 'agent') {
      setF((prev) => ({ ...prev, companyPlanId: '', newPlanName: name.trim() }));
      setNewPlan('');
      return;
    }
    try {
      const plan = await addPlan(company.id, name.trim());
      setInsurers((list) => list.map((c) => (c.id === company.id ? { ...c, plans: [...c.plans, plan] } : c)));
      setF((prev) => ({ ...prev, companyPlanId: plan.id, newPlanName: '' }));
      setNewPlan('');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not add the plan.'));
    }
  };

  // A date of birth also fills in the age (it can still be corrected by hand).
  const setPerson = (i: number, k: keyof PersonRow, v: string) =>
    setF((prev) => ({
      ...prev,
      insuredPersons: prev.insuredPersons.map((p, n) => {
        if (n !== i) return p;
        const age = k === 'dateOfBirth' ? ageFrom(v) : null;
        return { ...p, [k]: v, ...(age !== null ? { age: String(age) } : {}) };
      }),
    }));
  const setAddon = (i: number, k: 'name' | 'premium', v: string) => setF((prev) => ({ ...prev, addons: prev.addons.map((a, n) => (n === i ? { ...a, [k]: v } : a)) }));

  const calc = (target: 'endDate' | 'premiumEndDate') => {
    const years = Number(target === 'endDate' ? f.policyTermYears : f.premiumTermYears);
    if (f.startDate && Number.isInteger(years) && years >= 1) set(target, addYearsMinusDay(f.startDate, years));
  };

  const submit = async () => {
    setServerError(null);
    const found = validatePolicyForm(f);
    setErrors(found);
    if (Object.keys(found).length) {
      setServerError('Some fields need attention (marked in red).');
      return;
    }
    setSaving(true);
    try {
      let result = editing
        ? await updatePolicyFromForm(f, editing.policy._id, editing.customer)
        : await createPolicyFromForm(f, { extractionJobId: extraction?.jobId, createdCustomerId, onCustomerCreated: setCreatedCustomerId });
      // The company's agent is saved through its own (checked and recorded) API.
      if (canAssign && (f.agentId || null) !== (editing!.policy.agentId ?? null)) {
        result = (await api.post(`/v1/app/policies/${editing!.policy._id}/agent`, { agentId: f.agentId || null })).data.data;
      }
      // A new policy: the confirmed agent and family. The policy is saved already, so a failure here
      // is reported and the user finishes it from the policy page.
      if (!editing) {
        if (canPickAgent && f.agentId) {
          try {
            result = (await api.post(`/v1/app/policies/${result._id}/agent`, { agentId: f.agentId })).data.data;
          } catch (err) {
            toast.error(`Policy saved, but the agent could not be assigned: ${getErrorMessage(err, 'try Assign agent on the policy.')}`);
          }
        }
        if (canPickFamily && familyId) {
          try {
            await api.post(`/v1/app/family-groups/${familyId}/policies`, { policyId: result._id });
          } catch (err) {
            toast.error(`Policy saved, but it could not be added to the family: ${getErrorMessage(err, 'try Assign family group on the policy.')}`);
          }
        }
      }
      saved.current = true;
      onSaved(result);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not save the policy.'));
    } finally {
      setSaving(false);
    }
  };

  const text = (k: keyof PolicyFormValues, label: string, opts: { type?: string; placeholder?: string; className?: string } = {}) => (
    <Field id={id(k)} label={label} error={errors[k]} info={info(k)} className={opts.className} onShowPage={onShowPage}>
      <input id={id(k)} type={opts.type ?? 'text'} step={opts.type === 'number' ? 'any' : undefined} placeholder={opts.placeholder} className={inputCls(errors[k])} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );
  const select = (k: keyof PolicyFormValues, label: string, options: { value: string; label: string }[], placeholder = 'Choose…') => (
    <Field id={id(k)} label={label} error={errors[k]} info={info(k)} onShowPage={onShowPage}>
      <Dropdown id={id(k)} className={inputCls(errors[k])} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Dropdown>
    </Field>
  );

  let section = 0;
  const next = () => (section += 1);
  const vehicleFields = f.type === 'Motor' ? detailFields.filter((d) => VEHICLE_KEYS.includes(d.key)) : [];
  const tpDateFields = f.type === 'Motor' ? detailFields.filter((d) => d.key === 'tp_start_date' || d.key === 'tp_end_date') : [];
  const policyDetailFields = detailFields.filter((d) => !vehicleFields.includes(d) && !tpDateFields.includes(d));
  const detailInput = (d: (typeof detailFields)[number]) => {
    const fromMaster = masterType?.subTypeField === d.key && masterType.subTypes.length ? masterType.subTypes.map((s) => ({ value: s.code, label: s.name })) : null;
    const options = fromMaster ?? d.options?.map((o) => ({ value: o, label: o }));
    return (
    <Field key={d.key} id={id(`d-${d.key}`)} label={fromMaster ? 'Sub-type' : d.label} error={errors[`details.${d.key}`]}>
      {options ? (
        <Dropdown id={id(`d-${d.key}`)} className={inputCls()} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)}>
          <option value="">Choose…</option>
          {f.details[d.key] && !options.some((o) => o.value === f.details[d.key]) && <option value={f.details[d.key]}>{f.details[d.key]}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Dropdown>
      ) : (
        <input id={id(`d-${d.key}`)} type={d.kind === 'date' ? 'date' : d.kind === 'number' ? 'number' : 'text'} className={inputCls(errors[`details.${d.key}`])} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)} />
      )}
    </Field>
    );
  };

  return (
    <div className="space-y-5">
      {lockedForAgent && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[13px] text-sky-900">You can correct this policy’s details. The premium figures, insurer and policyholder are kept by your company: changes to them are refused.</p>
      )}
      {/* 1. Customer (not shown when editing without access to the customer) */}
      {(!editing || editing.customer) && (
      <Section n={next()} title="Customer details">
        {editing && <p className="sm:col-span-2 text-xs text-slate-500">Changes here update this customer’s record.</p>}
        <div className={cn('sm:col-span-2 flex flex-wrap gap-2', editing && 'hidden')}>
          <button type="button" onClick={() => set('customerMode', 'existing')} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border', f.customerMode === 'existing' ? 'bg-primary-50 border-primary-200 text-primary-700' : 'border-slate-200 text-slate-600')}><Users className="w-3.5 h-3.5" />Existing customer</button>
          <button type="button" onClick={() => set('customerMode', 'new')} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border', f.customerMode === 'new' ? 'bg-primary-50 border-primary-200 text-primary-700' : 'border-slate-200 text-slate-600')}><UserPlus className="w-3.5 h-3.5" />New customer</button>
        </div>
        {f.customerMode === 'existing' ? (
          <>
            {suggestedCustomers.length > 0 && (
              <div className="sm:col-span-2 rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2">
                <p className="text-xs font-semibold text-amber-800">Possible existing customer from the PDF — select only if it is the same person:</p>
                {suggestedCustomers.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-800">{c.name} <span className="text-xs text-slate-500">· {c.phone}{c.email ? ` · ${c.email}` : ''} · {c.reasons.join(', ')}</span>{c.confidence && <Badge variant={c.confidence === 'High' ? 'success' : c.confidence === 'Medium' ? 'warning' : 'neutral'} className="ml-1.5">{c.confidence}</Badge>}{(c.conflicts ?? []).map((x) => <span key={x} className="block text-xs font-semibold text-rose-700">{x}</span>)}</span>
                    <Button type="button" size="sm" variant={f.customerId === c.id ? 'primary' : 'outline'} onClick={() => set('customerId', c.id)}>{f.customerId === c.id ? 'Selected' : 'Use this customer'}</Button>
                  </div>
                ))}
              </div>
            )}
            <Field id={id('customerId')} label="Customer" error={errors.customerId} className="sm:col-span-2">
              <Dropdown id={id('customerId')} className={inputCls(errors.customerId)} value={f.customerId} onChange={(e) => set('customerId', e.target.value)}>
                <option value="">{customers.length ? 'Select a customer' : 'No customers yet — create a new one'}</option>
                {customers.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.phone}{c.email ? ` · ${c.email}` : ''})</option>)}
              </Dropdown>
            </Field>
            {(extracted?.insuredCustomers ?? []).length > 0 && (
              <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                <p className="font-semibold">Insured persons who are already customers</p>
                {extracted!.insuredCustomers!.map((ic) => <p key={ic.insuredName}>{ic.insuredName}{ic.relationship ? ` (${ic.relationship})` : ''}: {ic.customers.map((c) => `${c.name} · ${c.phone}`).join('; ')}</p>)}
              </div>
            )}
            {prefill && <p className="sm:col-span-2 text-xs text-slate-500">In the PDF: {f.newCustomer.name || '—'}{f.newCustomer.phone ? ` · ${f.newCustomer.phone}` : ''}{f.newCustomer.email ? ` · ${f.newCustomer.email}` : ''}</p>}
          </>
        ) : (
          <>
            <Field id={id('nc-name')} label="Customer name" error={errors['newCustomer.name']} info={info('customerName')} onShowPage={onShowPage}>
              <input id={id('nc-name')} className={inputCls(errors['newCustomer.name'])} value={f.newCustomer.name} onChange={(e) => set('newCustomer', { ...f.newCustomer, name: e.target.value })} />
            </Field>
            <Field id={id('nc-phone')} label="Customer mobile" error={errors['newCustomer.phone']} info={info('customerMobile')} onShowPage={onShowPage}>
              <input id={id('nc-phone')} inputMode="tel" placeholder={f.maskedMobile ? `Full number (PDF: ${f.maskedMobile})` : '10-digit mobile'} className={inputCls(errors['newCustomer.phone'])} value={f.newCustomer.phone} onChange={(e) => set('newCustomer', { ...f.newCustomer, phone: e.target.value })} />
            </Field>
            <Field id={id('nc-email')} label="Customer email (optional)" error={errors['newCustomer.email']} info={info('customerEmail')} onShowPage={onShowPage}>
              <input id={id('nc-email')} type="email" placeholder={prefill?.fields.customerEmail?.status === 'MASKED' ? 'Masked in the PDF — enter it if you know it' : ''} className={inputCls(errors['newCustomer.email'])} value={f.newCustomer.email} onChange={(e) => set('newCustomer', { ...f.newCustomer, email: e.target.value })} />
            </Field>
            <Field id={id('nc-pan')} label="PAN (optional)" error={errors['newCustomer.pan']} info={info('customerPan')} onShowPage={onShowPage}>
              <input id={id('nc-pan')} maxLength={10} autoCapitalize="characters" placeholder="ABCDE1234F" className={cn(inputCls(errors['newCustomer.pan']), 'uppercase tracking-wide')} value={f.newCustomer.pan} onChange={(e) => set('newCustomer', { ...f.newCustomer, pan: e.target.value.toUpperCase() })} />
            </Field>
            <Field id={id('nc-address')} label="Customer address" info={info('customerAddress')} onShowPage={onShowPage}>
              <input id={id('nc-address')} className={inputCls()} value={f.newCustomer.address} onChange={(e) => set('newCustomer', { ...f.newCustomer, address: e.target.value })} />
            </Field>
            <Field id={id('nc-dob')} label="Date of birth" error={errors['newCustomer.dateOfBirth']} info={info('customerDateOfBirth')} onShowPage={onShowPage}>
              <input id={id('nc-dob')} type="date" className={inputCls(errors['newCustomer.dateOfBirth'])} value={f.newCustomer.dateOfBirth} onChange={(e) => set('newCustomer', { ...f.newCustomer, dateOfBirth: e.target.value })} />
            </Field>
            <Field id={id('nc-gender')} label="Gender" info={info('customerGender')} onShowPage={onShowPage}>
              <Dropdown id={id('nc-gender')} className={inputCls()} value={f.newCustomer.gender} onChange={(e) => set('newCustomer', { ...f.newCustomer, gender: e.target.value })}>
                <option value="">Choose…</option>
                {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
              </Dropdown>
            </Field>
            {!editing && <p className="sm:col-span-2 text-xs text-slate-500">The customer is created when you save the policy.</p>}
          </>
        )}
      </Section>
      )}

      {/* Family group (new policies; optional) */}
      {canPickFamily && (
        <Section n={next()} title="Family group (optional)">
          <div className="sm:col-span-2 space-y-2" role="radiogroup" aria-label="Family group">
            {(extracted?.familyGroups ?? []).length > 0 ? (
              <p className="text-xs text-slate-500">Possible families for this policy, from its policyholder, insured persons, nominee and contact details. Nothing is linked unless you choose one.</p>
            ) : (
              <p className="text-xs text-slate-500">No existing family matches this policy. You can create one now, or later from the policy.</p>
            )}
            {(extracted?.familyGroups ?? []).map((s) => (
              <label key={s.groupId} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm', familyId === s.groupId ? 'border-primary-500 bg-primary-50/60' : 'border-slate-200 hover:bg-slate-50')}>
                <input type="radio" name={id('family')} className="mt-1" checked={familyId === s.groupId} onChange={() => setFamilyId(s.groupId)} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">Assign to {s.name} <Badge variant={s.confidence === 'High' ? 'success' : s.confidence === 'Medium' ? 'warning' : 'neutral'}>{s.confidence} confidence</Badge><span className="text-xs font-normal text-slate-500">{s.memberCount} members</span></span>
                  <ul className="mt-1 list-disc pl-4 text-xs text-slate-600">{s.reasons.map((r) => <li key={r.text}>{r.text}</li>)}</ul>
                </span>
              </label>
            ))}
            {newFamily && (
              <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm', familyId === newFamily.id ? 'border-primary-500 bg-primary-50/60' : 'border-slate-200')}>
                <input type="radio" name={id('family')} className="mt-1" checked={familyId === newFamily.id} onChange={() => setFamilyId(newFamily.id)} />
                <span className="font-semibold text-slate-900">{newFamily.name} <span className="font-normal text-slate-500">(just created)</span></span>
              </label>
            )}
            <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm', !familyId ? 'border-primary-500 bg-primary-50/60' : 'border-slate-200 hover:bg-slate-50')}>
              <input type="radio" name={id('family')} checked={!familyId} onChange={() => setFamilyId('')} />
              <span className="text-slate-800">Skip for now</span>
            </label>
            <Button type="button" size="sm" variant="outline" onClick={() => {
              const customer = f.customerMode === 'existing' ? customers.find((c) => c._id === f.customerId) : null;
              const name = customer?.name ?? f.newCustomer.name.trim();
              setFamilySeed({
                mobile: customer?.phone ?? (f.newCustomer.phone && !/[x*]/i.test(f.newCustomer.phone) ? f.newCustomer.phone : ''),
                members: [
                  ...(name ? [{ key: 'holder', name, relationship: '' as const, gender: null, dateOfBirth: null, mobile: customer?.phone ?? null, email: customer?.email ?? null, customerId: customer?._id ?? null, source: 'Policyholder' }] : []),
                  ...f.insuredPersons.filter((p) => p.name.trim() && p.name.trim().toLowerCase() !== name.toLowerCase()).map((p, i) => ({ key: `ip${i}`, name: p.name.trim(), relationship: '' as const, gender: p.gender || null, dateOfBirth: p.dateOfBirth || null, mobile: null, email: null, customerId: null, source: 'Insured on this policy' })),
                ],
              });
            }}><Plus className="w-3.5 h-3.5 mr-1" />Create new family</Button>
          </div>
        </Section>
      )}

      {/* 2. Insurance company & plan */}
      <Section n={next()} title="Insurance company & plan">
        <Field id={id('insuranceCompanyId')} label="Insurance company" error={errors.insuranceCompanyId} info={info('insurer')} onShowPage={onShowPage}>
          <Dropdown id={id('insuranceCompanyId')} className={inputCls(errors.insuranceCompanyId)} value={f.insuranceCompanyId || (f.newCompanyName ? NEW : '')} onChange={(e) => chooseCompany(e.target.value)}>
            <option value="">{insurers.length || pdfCompany ? 'Select the company' : 'No companies yet — add one'}</option>
            {(pdfCompany || f.newCompanyName) && <option value={NEW}>{f.newCompanyName || pdfCompany} (new — added to your list on save)</option>}
            {insurers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Dropdown>
        </Field>
        <Field id={id('companyPlanId')} label="Company plan" info={info('planName')} onShowPage={onShowPage}>
          <Dropdown id={id('companyPlanId')} className={inputCls()} value={f.companyPlanId || (f.newPlanName ? NEW : '')} disabled={!company && !f.newCompanyName} onChange={(e) => (e.target.value === NEW ? setF((prev) => ({ ...prev, companyPlanId: '', newPlanName: pdfPlan })) : setF((prev) => ({ ...prev, companyPlanId: e.target.value, newPlanName: '' })))}>
            <option value="">{company || f.newCompanyName ? 'Select the plan' : 'Select the company first'}</option>
            {pdfPlan && (company || f.newCompanyName) && !company?.plans.some((p) => sameName(p.name, pdfPlan)) && <option value={NEW}>{pdfPlan} (new — added on save)</option>}
            {company?.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Dropdown>
        </Field>
        <div className="sm:col-span-2 space-y-2">
          {extracted?.insurer.catalog?.insurer && (
            <p className="text-xs text-slate-600 flex items-start gap-1"><CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />Legal insurer: <strong>{extracted.insurer.catalog.insurer.legalName}</strong>{extracted.insurer.catalog.insurer.group ? ` · ${extracted.insurer.catalog.insurer.group.name} group` : ''} · {extracted.insurer.catalog.insurer.category}</p>
          )}
          {extracted?.insurer.catalog && !extracted.insurer.catalog.insurer && extracted.insurer.catalog.candidates.length > 0 && !f.insuranceCompanyId && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs">
              <p className="font-semibold text-amber-800">“{extracted.insurer.extractedName}” could be one of these legal insurers. Choose the right one:</p>
              {extracted.insurer.catalog.candidates.map((c) => {
                const mine = insurers.find((i) => i.catalog?.id === c.id);
                const chosen = mine ? f.insuranceCompanyId === mine.id : f.catalogInsurerId === c.id;
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-800"><strong>{c.legalName}</strong>{c.group ? ` · ${c.group.name} group` : ''} · {c.category} <Badge variant={c.confidence === 'Medium' ? 'warning' : 'neutral'}>{c.confidence}</Badge><span className="block text-slate-600">{c.reasons.join(' ')}</span></span>
                    <Button type="button" size="sm" variant={chosen ? 'primary' : 'outline'} onClick={() => (mine ? chooseCompany(mine.id) : setF((prev) => ({ ...prev, insuranceCompanyId: '', companyPlanId: '', newCompanyName: c.displayName, newPlanName: pdfPlan, catalogInsurerId: c.id })))}>{chosen ? 'Selected' : mine ? `Use “${mine.name}”` : 'Use this insurer'}</Button>
                  </div>
                );
              })}
            </div>
          )}
          {extracted && extracted.insurer.candidates.length > 0 && !f.insuranceCompanyId && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-600">Same company as <strong>{extracted.insurer.extractedName}</strong>?</span>
              {extracted.insurer.candidates.map((c) => <Button key={c.id} type="button" size="sm" variant="outline" onClick={() => chooseCompany(c.id)}>Use “{c.name}”</Button>)}
            </div>
          )}
          {extracted && extracted.plan.candidates.length > 0 && company && !f.companyPlanId && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-600">Same plan as <strong>{extracted.plan.extractedName}</strong>?</span>
              {extracted.plan.candidates.map((p) => <Button key={p.id} type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, companyPlanId: p.id, newPlanName: '' }))}>Use “{p.name}”</Button>)}
            </div>
          )}
          {(f.newCompanyName || f.newPlanName) && (
            <p className="text-xs text-sky-700 flex items-start gap-1"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />Added to your list when you save: {[f.newCompanyName && `company “${f.newCompanyName}”`, f.newPlanName && `plan “${f.newPlanName}”`].filter(Boolean).join(' and ')}. Manage the list in Insurance companies.</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="New insurance company name" placeholder="Another insurance company" className={cn(inputCls(), 'sm:max-w-xs')} value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />
            <Button type="button" size="sm" variant="outline" disabled={newCompany.trim().length < 2} onClick={() => addCompany(newCompany)}><Plus className="w-3.5 h-3.5 mr-1" />Add company</Button>
            {company && (
              <>
                <input aria-label="New plan name" placeholder={`Another plan for ${company.name}`} className={cn(inputCls(), 'sm:max-w-xs')} value={newPlan} onChange={(e) => setNewPlan(e.target.value)} />
                <Button type="button" size="sm" variant="outline" disabled={newPlan.trim().length < 2} onClick={() => addCompanyPlan(newPlan)}><Plus className="w-3.5 h-3.5 mr-1" />Add plan</Button>
              </>
            )}
          </div>
        </div>
      </Section>

      {/* 3. Policy details */}
      <Section n={next()} title="Policy details">
        {masterTypes.length ? (
          <Field id={id('type')} label="Insurance type" error={errors.type} info={info('type')} onShowPage={onShowPage}>
            <Dropdown id={id('type')} className={inputCls(errors.type)} value={masterType?.code ?? ''} onChange={(e) => chooseType(e.target.value)}>
              <option value="">Choose…</option>
              {masterTypes.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
            </Dropdown>
            {extracted?.insuranceType?.typeName && <p className="text-xs text-slate-500">From the PDF: {extracted.insuranceType.typeName}{extracted.insuranceType.subTypeName ? ` · ${extracted.insuranceType.subTypeName}` : ''}</p>}
          </Field>
        ) : (
          select('type', 'Insurance type', POLICY_TYPES.map((t) => ({ value: t, label: t })))
        )}
        {masterType?.subTypeField && masterType.subTypes.length > 0 && !detailFields.some((d) => d.key === masterType.subTypeField) && (
          <Field id={id('subtype')} label="Sub-type">
            <Dropdown id={id('subtype')} className={inputCls()} value={f.details[masterType.subTypeField] ?? ''} onChange={(e) => setDetail(masterType.subTypeField!, e.target.value)}>
              <option value="">Choose…</option>
              {masterType.subTypes.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </Dropdown>
          </Field>
        )}
        {editing ? (
          <Field id={id('policyNumber')} label="Policy number">
            <input id={id('policyNumber')} className={cn(inputCls(), 'bg-slate-50')} value={f.policyNumber} disabled aria-describedby={id('policyNumber-why')} />
            <p id={id('policyNumber-why')} className="text-xs text-slate-500">Can’t be changed: it is unique in your company, and follow-ups and commissions refer to it.</p>
          </Field>
        ) : (
          text('policyNumber', 'Policy number')
        )}
        {select('premiumFrequency', 'Payment mode', PAYMENT_MODES)}
        {select('planType', 'Plan type', PLAN_TYPES.map((t) => ({ value: t, label: t })))}
        {text('policyTermYears', 'Policy term (years)', { type: 'number', placeholder: '1–100' })}
        {appliesTo('premiumTermYears', f.type) && text('premiumTermYears', 'Policy premium term (years)', { type: 'number', placeholder: '1–100' })}
        {policyDetailFields.map(detailInput)}
        {extraDetails.length > 0 && (
          <div className="sm:col-span-2 space-y-2">
            <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Other details from the PDF</p>
            {extraDetails.map((k) => (
              <div key={k} className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-40 shrink-0">{k.replace(/_/g, ' ')}</span>
                <input aria-label={k} className={inputCls()} value={f.details[k]} onChange={(e) => setDetail(k, e.target.value)} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Vehicle information (Motor only) */}
      {vehicleFields.length > 0 && (
        <Section n={next()} title="Vehicle information">
          {vehicleFields.map(detailInput)}
          <p className="sm:col-span-2 text-xs text-slate-500">Add-on covers (e.g. zero depreciation, engine protect) go under Financial details → Add-ons.</p>
        </Section>
      )}

      {/* 4. Insured persons & nominee */}
      <Section n={next()} title="Insured persons & nominee">
        <div className="sm:col-span-2 space-y-2">
          <Hint info={info('insuredPersons')} onShowPage={onShowPage} />
          {f.insuredPersons.map((p, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Person {i + 1}</span>
                <button type="button" aria-label={`Remove person ${i + 1}`} className="text-slate-500 hover:text-rose-600" onClick={() => (p.name.trim() || p.dateOfBirth ? setRemoving(i) : setF((prev) => ({ ...prev, insuredPersons: prev.insuredPersons.filter((_, n) => n !== i) })))}><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input aria-label={`Person ${i + 1} name`} placeholder="Name" className={cn(inputCls(errors[`insuredPersons.${i}`]), 'sm:col-span-2')} value={p.name} onChange={(e) => setPerson(i, 'name', e.target.value)} />
                <RelationshipSelect label={`Person ${i + 1} relationship`} className={inputCls()} value={p.relationship} onChange={(v) => setPerson(i, 'relationship', v)} />
                <Dropdown aria-label={`Person ${i + 1} gender`} className={inputCls()} value={p.gender} onChange={(e) => setPerson(i, 'gender', e.target.value)}>
                  <option value="">Gender</option>
                  {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
                </Dropdown>
                <input aria-label={`Person ${i + 1} date of birth`} type="date" max={new Date().toISOString().slice(0, 10)} className={inputCls()} value={p.dateOfBirth} onChange={(e) => setPerson(i, 'dateOfBirth', e.target.value)} />
                <input aria-label={`Person ${i + 1} age`} type="number" min={0} max={120} placeholder="Age (from date of birth)" className={inputCls()} value={p.age} onChange={(e) => setPerson(i, 'age', e.target.value)} />
              </div>
              {errors[`insuredPersons.${i}`] && <p className="text-xs text-rose-600 font-medium">{errors[`insuredPersons.${i}`]}</p>}
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, insuredPersons: [...prev.insuredPersons, emptyPerson()] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add insured person</Button>
        </div>
        {text('nomineeName', 'Nominee name')}
        <Field id={id('nomineeRelationship')} label="Nominee relationship">
          <RelationshipSelect id={id('nomineeRelationship')} className={inputCls()} value={f.nomineeRelationship} onChange={(v) => set('nomineeRelationship', v)} />
        </Field>
        {text('nomineeDateOfBirth', 'Nominee date of birth', { type: 'date' })}
      </Section>

      {/* 5. Dates & terms */}
      <Section n={next()} title="Dates & terms">
        {text('issueDate', 'Policy issue date', { type: 'date' })}
        {text('loginDate', 'Policy login date', { type: 'date' })}
        {tpDateFields.map(detailInput)}
        {text('startDate', 'Policy start date', { type: 'date' })}
        {appliesTo('premiumEndDate', f.type) && (
          <div className="space-y-1">
            {text('premiumEndDate', 'Policy premium end date', { type: 'date' })}
            {f.startDate && f.premiumTermYears && <button type="button" className="text-xs text-primary-700 inline-flex items-center gap-1" onClick={() => calc('premiumEndDate')}><Calculator className="w-3.5 h-3.5" />Calculate from start + premium term</button>}
          </div>
        )}
        <div className="space-y-1">
          {text('endDate', 'Policy end date', { type: 'date' })}
          {f.startDate && f.policyTermYears && <button type="button" className="text-xs text-primary-700 inline-flex items-center gap-1" onClick={() => calc('endDate')}><Calculator className="w-3.5 h-3.5" />Calculate from start + term</button>}
        </div>
      </Section>

      {/* 6. Financial */}
      <Section n={next()} title="Financial details">
        {text('sumInsured', 'Sum assured (₹)', { type: 'number' })}
        {appliesTo('maturityAmount', f.type) && text('maturityAmount', 'Maturity amount (₹)', { type: 'number' })}
        {text('netPremium', 'Net premium (₹)', { type: 'number' })}
        {appliesTo('odPremium', f.type) && text('odPremium', 'OD premium (₹)', { type: 'number' })}
        {appliesTo('tpPremium', f.type) && text('tpPremium', 'TP premium (₹)', { type: 'number' })}
        {text('basePremium', 'Plan premium, before add-ons (₹)', { type: 'number' })}
        {text('addonPremium', 'Add-on premium, part of net (₹)', { type: 'number' })}
        {text('gstAmount', 'GST amount (₹)', { type: 'number' })}
        {text('gstPercent', 'GST %', { type: 'number' })}
        {text('stampDuty', 'Stamp duty (₹)', { type: 'number' })}
        {text('premium', 'Total premium (₹)', { type: 'number' })}
        {mismatch && <p className="sm:col-span-2 text-xs text-amber-700 flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{mismatch}</p>}
        <div className="sm:col-span-2 space-y-2">
          <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Add-ons / riders</p>
          <Hint info={info('addons')} onShowPage={onShowPage} />
          {f.addons.map((a, i) => (
            <div key={i} className="space-y-1">
              <div className="flex gap-2">
                <input aria-label={`Add-on ${i + 1} name`} placeholder="Add-on name" className={inputCls(errors[`addons.${i}`])} value={a.name} onChange={(e) => setAddon(i, 'name', e.target.value)} />
                <input aria-label={`Add-on ${i + 1} premium`} type="number" step="any" placeholder="Premium (₹, if printed)" className={cn(inputCls(), 'max-w-[11rem]')} value={a.premium} onChange={(e) => setAddon(i, 'premium', e.target.value)} />
                <button type="button" aria-label={`Remove add-on ${i + 1}`} className="text-slate-400 hover:text-rose-600 shrink-0" onClick={() => setF((prev) => ({ ...prev, addons: prev.addons.filter((_, n) => n !== i) }))}><Trash2 className="w-4 h-4" /></button>
              </div>
              {errors[`addons.${i}`] && <p className="text-xs text-rose-600 font-medium">{errors[`addons.${i}`]}</p>}
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, addons: [...prev.addons, { name: '', premium: '' }] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add add-on</Button>
        </div>
      </Section>

      {/* 7. Customer payment */}
      <Section n={next()} title="Customer payment details">
        {select('customerPaymentMode', 'Customer payment mode', CUSTOMER_PAYMENT_MODES.map((m) => ({ value: m, label: m })))}
        {text('customerPaymentPrinted', 'As printed / reference', { placeholder: 'e.g. IPG, NEFT, cheque no.' })}
        <p className="sm:col-span-2 text-xs text-slate-500">How the customer paid (cash, online, cheque or ECS) — not the premium frequency.</p>
      </Section>

      {/* 8. Agent & reference */}
      <Section n={next()} title="Agent & reference">
        {editing && (
          canAssign ? (
            <Field id={id('agentId')} label="Assigned agent (your company)">
              <Dropdown id={id('agentId')} className={inputCls()} value={f.agentId} onChange={(e) => set('agentId', e.target.value)}>
                <option value="">Not assigned</option>
                {f.agentId && !agents.some((a) => a._id === f.agentId) && <option value={f.agentId}>{editing.policy.agent ? agentLabel(editing.policy.agent) : 'Current agent'}{editing.policy.agent && !editing.policy.agent.active ? ' (inactive)' : ''}</option>}
                {agents.map((a) => <option key={a._id} value={a._id}>{agentLabel(a)}</option>)}
              </Dropdown>
              <p className="text-xs text-slate-500">The agent sees this policy in their own account. Only active agents can be chosen.</p>
            </Field>
          ) : (
            <Field id={id('agentId')} label="Assigned agent (your company)"><input id={id('agentId')} className={cn(inputCls(), 'bg-slate-50')} value={agentLabel(editing.policy.agent)} disabled /></Field>
          )
        )}
        {!editing && canPickAgent && (
          <div className="sm:col-span-2 space-y-2">
            {extracted?.agent && (extracted.agent.extracted.name || extracted.agent.extracted.code || extracted.agent.extracted.phone) && (
              <p className="text-xs text-slate-600">On the PDF: <span className="font-semibold">{[extracted.agent.extracted.name, extracted.agent.extracted.code, extracted.agent.extracted.phone].filter(Boolean).join(' · ')}</span></p>
            )}
            {(extracted?.agent?.candidates ?? []).map((c) => (
              <div key={c.id} className={cn('flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3 text-sm', f.agentId === c.id ? 'border-primary-500 bg-primary-50/60' : 'border-slate-200')}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">{c.name}{c.agentCode ? <span className="font-mono text-xs text-slate-500">{c.agentCode}</span> : null}<Badge variant={c.confidence === 'High' ? 'success' : c.confidence === 'Medium' ? 'warning' : 'neutral'}>{c.confidence} confidence</Badge></p>
                  {c.parentName && <p className="text-xs text-slate-500">Sub-agent of {c.parentName}</p>}
                  <ul className="mt-1 list-disc pl-4 text-xs text-slate-600">{c.reasons.map((r) => <li key={r.text}>{r.text}</li>)}</ul>
                </div>
                <Button type="button" size="sm" variant={f.agentId === c.id ? 'primary' : 'outline'} onClick={() => set('agentId', f.agentId === c.id ? '' : c.id)}>{f.agentId === c.id ? 'Selected' : 'Use this agent'}</Button>
              </div>
            ))}
            {(extracted?.agent?.candidates ?? []).length > 1 && !f.agentId && <p className="text-xs font-semibold text-amber-700">Several agents could match: choose the right one, or leave it unassigned.</p>}
          </div>
        )}
        {!editing && canPickAgent && (
          <Field id={id('agentId')} label="Assign to agent / sub-agent (optional)">
            <Dropdown id={id('agentId')} className={inputCls()} value={f.agentId} onChange={(e) => set('agentId', e.target.value)}>
              <option value="">Not assigned</option>
              {agents.map((a) => <option key={a._id} value={a._id}>{agentLabel(a)}{a.parentName ? ` — under ${a.parentName}` : ''}</option>)}
            </Dropdown>
            <p className="text-xs text-slate-500">The agent sees this policy in their own account.{' '}<button type="button" className="font-semibold text-primary-700 hover:underline" onClick={() => setCreatingAgent(true)}>Create sub-agent</button>{extracted?.agent?.extracted.name && !(extracted.agent.candidates ?? []).length ? ' from the PDF details' : ''}.</p>
          </Field>
        )}
        {text('intermediaryName', 'Broker / intermediary name (as printed)')}
        {text('imdName', 'IMD name')}
        {text('intermediaryCode', 'Agent code (as printed)')}
        {text('intermediaryPhone', 'Agent number (as printed)')}
        {text('tpaName', 'TPA')}
        {text('referenceBy', 'Reference by', { placeholder: 'Who referred this customer' })}
        {text('commissionPercent', 'Commission %', { type: 'number', placeholder: '0–100' })}
      </Section>

      <CreateSubAgentModal
        isOpen={creatingAgent}
        onClose={() => setCreatingAgent(false)}
        initial={creatingAgent ? { ...splitName(f.intermediaryName || extracted?.agent?.extracted.name), agentCode: f.intermediaryCode || extracted?.agent?.extracted.code || '', workPhone: /^[0-9+\-\s]{10,20}$/.test(f.intermediaryPhone) ? f.intermediaryPhone : '' } : undefined}
        note={f.intermediaryName || f.intermediaryCode ? <>From the policy PDF: {[f.intermediaryName, f.intermediaryCode, f.intermediaryPhone].filter(Boolean).join(' · ')}. Check the details before saving.</> : undefined}
        onCreated={async (a) => {
          setCreatingAgent(false);
          await loadAgents();
          set('agentId', a.userId);
          toast.success(`${a.name} was added and selected for this policy.`);
        }}
      />
      <CreateFamilyWizard
        isOpen={!!familySeed}
        seed={familySeed}
        onClose={() => setFamilySeed(null)}
        onCreated={(g) => {
          setFamilySeed(null);
          setNewFamily({ id: g._id, name: g.name });
          setFamilyId(g._id);
          toast.success(`Family “${g.name}” created. This policy is added to it when you save.`);
        }}
      />

      {/* 9. Documents & notes */}
      <Section n={next()} title="Documents & notes">
        <div className="sm:col-span-2 text-sm">
          {editing ? (
            <p className="text-xs text-slate-500 flex items-center gap-1"><FileText className="w-3.5 h-3.5" />{(editing.policy.documents ?? []).length} PDF(s) attached — shown on the policy page.</p>
          ) : extraction ? (
            <p className="flex items-center gap-2 text-slate-700"><FileText className="w-4 h-4 text-rose-600" />{extraction.fileName}{extraction.pages ? ` · ${extraction.pages} pages` : ''} <span className="text-xs text-slate-500">— attached to the policy when you save</span></p>
          ) : (
            <p className="text-xs text-slate-500 flex items-center gap-1"><Info className="w-3.5 h-3.5" />To attach a policy PDF, use My Policies → Upload Policy.</p>
          )}
        </div>
        <Field id={id('notes')} label="Note" className="sm:col-span-2">
          <textarea id={id('notes')} rows={3} className={inputCls()} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        {!editing && (
          <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={f.activate} onChange={(e) => set('activate', e.target.checked)} />
            <span>Activate now (otherwise saved as a draft; a policy that has already ended is saved as Expired)</span>
          </label>
        )}
      </Section>

      {serverError && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{serverError}</div>}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {prefill && !editing ? (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I have checked these details against the PDF</span>
          </label>
        ) : <span />}
        <div className="flex gap-2 justify-end">
          {onCancel && <Button type="button" variant="outline" onClick={cancel} disabled={saving}>Cancel</Button>}
          <Button type="button" isLoading={saving} disabled={saving || !confirmed} onClick={submit}><CheckCircle2 className="w-4 h-4 mr-1.5" />{editing ? 'Save changes' : 'Save policy'}</Button>
        </div>
      </div>
      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove this insured person?"
        message={removing !== null ? <>{f.insuredPersons[removing]?.name || `Person ${removing + 1}`} will be removed from this policy when you save.</> : null}
        confirmLabel="Remove"
        onConfirm={() => { const i = removing!; setF((prev) => ({ ...prev, insuredPersons: prev.insuredPersons.filter((_, n) => n !== i) })); }}
        onClose={() => setRemoving(null)}
      />
      <ConfirmDialog
        isOpen={!!leaving}
        title="Leave without saving?"
        message="Your changes to this policy have not been saved."
        confirmLabel="Leave without saving"
        onConfirm={() => leaving?.()}
        onClose={() => setLeaving(null)}
      />
    </div>
  );
};
