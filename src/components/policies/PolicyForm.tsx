/**
 * The policy form (FRD 8.2), shared by "Add policy" and "Upload Policy" (prefilled from a PDF).
 *
 * One form for every insurance type: the type is chosen first and decides the fields shown
 * (lib/policyForm.ts layoutFor): Type of insurance · Customer information (customer, policy holder,
 * agent) · Family group · Policy PDF · Insurance information (company, plan, agency code, the
 * type's own fields, policy number, dates, plan type, sum assured, premiums with riders for Life)
 * · Insured members (Health) · Nominee and bank details (Life) · Vehicle documents validity (Motor)
 * · Premises (Fire) · Note · More details (closed: rarely used fields and anything else read from
 * a PDF). Red stars follow the new-policy rules (requiredFor); editing keeps the original rules.
 * Totals are worked out (Life net + riders; Motor OD + TP; GST 18% for Health and Motor; net + GST)
 * but never overwrite an amount typed or read from the PDF. Values of other types are hidden,
 * never deleted.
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
import { AlertTriangle, Calculator, Check, CheckCircle2, ChevronDown, EyeOff, FileText, Info, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { createPolicyFromForm, updatePolicyFromForm } from '../../lib/policySave';
import { addInsurer, addPlan, listInsurers } from '../../lib/insurers';
import { BANK_FIELDS, CUSTOMER_PAYMENT_MODES, ExtraField, FIRE_FIELDS, FormLayout, GENDERS, HEALTH_FIELDS, MOTOR_FIELDS, PAYMENT_MODES, PLAN_TYPES, PersonRow, PolicyFormValues, RELATIONSHIP_OPTIONS, VEHICLE_DOCUMENTS, addYearsMinusDay, autoGstFor, computedTotals, emptyPerson, fromPolicy, detailFieldsFor, newPolicyForm, fromPrefill, layoutFor, premiumMismatch, requiredFor, validatePolicyForm } from '../../lib/policyForm';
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
import { DatePicker } from '../ui/DatePicker';
import { todayISO } from '../../lib/dates';
import { OptionalTag, RequiredMark } from '../ui/FieldLabel';
import { FIELD_FORMATS, blockNumberKeys } from '../../lib/validation';
import { mergeDraft } from '../../lib/extractionJobs';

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
  /** The form has the whole page width (Add / Edit policy): fields in 3–4 columns. */
  wide?: boolean;
  /** A reviewed PDF: the corrections saved earlier, put back over the PDF's values. */
  draftValues?: Record<string, unknown> | null;
  /** A reviewed PDF: called (debounced, and when leaving) with the form so the draft is kept. */
  onDraftChange?: (values: PolicyFormValues) => void;
}

const NEW = '__new__';
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The DatePicker in this form's field style (smaller radius, same border colours as inputCls). */
const dateCls = (error?: string) => cn(error && 'border-rose-500');

const inputCls = (error?: string) =>
  cn(
    'w-full min-h-10 rounded-xl border bg-white px-3.5 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-900/25 focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500',
    error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20' : 'border-slate-900/[0.12] focus:border-primary-500 focus:ring-primary-500/20'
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

/**
 * One field of the form: label (red star when `required`; a label ending in "(optional)" gets the
 * standard Optional tag instead), the control, its error and the PDF hint. Which fields are required
 * follows validatePolicyForm (lib/policyForm.ts): see REQUIRED below and the customer fields.
 */
const Field = ({ id, label, error, info, children, className, onShowPage, required }: { id: string; label: string; error?: string; info?: FieldInfo; children: React.ReactNode; className?: string; onShowPage?: (page: number) => void; required?: boolean }) => {
  const optional = /\s*\(optional\)\s*$/i.test(label);
  return (
  <div className={cn('space-y-1.5', className)}>
    <label htmlFor={id} className="block text-[13px] font-semibold text-slate-600">
      {label.replace(/\s*\(optional\)\s*$/i, '')}
      {required ? <RequiredMark /> : optional ? <OptionalTag /> : null}
    </label>
    {children}
    {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
    {(!error || info?.status === 'MASKED') && <Hint info={info} onShowPage={onShowPage} />}
  </div>
  );
};

/** Always required by validatePolicyForm (the customer fields depend on the customer mode). */
const REQUIRED = new Set<string>(['policyNumber', 'type', 'startDate', 'endDate', 'sumInsured', 'premium', 'insuranceCompanyId']);

/** A relationship select that keeps an older free-text value (shown as is) instead of dropping it. */
const RelationshipSelect = ({ id, value, onChange, className, label }: { id?: string; value: string; onChange: (v: string) => void; className: string; label?: string }) => (
  <Dropdown id={id} aria-label={label} className={className} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">Relationship</option>
    {value && !RELATIONSHIP_OPTIONS.includes(value) && <option value={value}>{value}</option>}
    {RELATIONSHIP_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
  </Dropdown>
);

/** Full-width pages (Add / Edit policy) use more columns; beside a PDF (Upload) two. */
const WideContext = React.createContext(false);
// `n` is kept for callers; sections are no longer numbered (a calmer, simpler form).
const Section = ({ title, children, hint }: { n?: number; title: string; children: React.ReactNode; hint?: string }) => {
  const wide = React.useContext(WideContext);
  return (
    <section className="rounded-2xl bg-white p-5 shadow-card space-y-4">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
        {hint && <p className="text-[12.5px] text-slate-500 mt-0.5">{hint}</p>}
      </div>
      <div className={cn('grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5', wide && 'lg:grid-cols-3 2xl:grid-cols-4')}>{children}</div>
    </section>
  );
};

export const PolicyForm: React.FC<PolicyFormProps> = ({ prefill, extraction, initialCustomerId, onSaved, onCancel, idPrefix = 'pf', onShowPage, editing, wide = false, draftValues, onDraftChange }) => {
  const [f, setF] = useState<PolicyFormValues>(() => {
    if (editing) return fromPolicy(editing.policy, editing.customer);
    const base = prefill ? fromPrefill(prefill) : newPolicyForm();
    // Life: the printed net premium goes in "Net premium" (riders are added on top for the total net).
    const life0 = base.type === 'Life' && !base.basePremium && base.netPremium && !base.addons.some((a) => a.premium.trim()) ? { ...base, basePremium: base.netPremium } : base;
    const life = mergeDraft(life0, draftValues);
    if (initialCustomerId) return { ...life, customerId: initialCustomerId, customerMode: 'existing' };
    return life;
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

  // A reviewed PDF keeps its corrections on the backend, so leaving loses nothing. The figures the form
  // works out when it opens are not a change by the user: only what differs after that is saved.
  const latest = useRef(f);
  latest.current = f;
  const draftChange = useRef(onDraftChange);
  draftChange.current = onDraftChange;
  const lastDraft = useRef<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { lastDraft.current = JSON.stringify(latest.current); }, 400);
    return () => {
      clearTimeout(t);
      const json = JSON.stringify(latest.current);
      if (lastDraft.current !== null && json !== lastDraft.current && !saved.current) draftChange.current?.(latest.current);
    };
  }, []);
  useEffect(() => {
    if (!onDraftChange || lastDraft.current === null || saved.current) return;
    const json = JSON.stringify(f);
    if (json === lastDraft.current) return;
    const t = setTimeout(() => {
      lastDraft.current = json;
      draftChange.current?.(f);
    }, 1200);
    return () => clearTimeout(t);
  }, [f, onDraftChange]);

  // Warn before leaving with unsaved changes: closing / reloading the tab, and links inside the app.
  useEffect(() => {
    if (!dirty || onDraftChange) return;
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
  }, [dirty, onDraftChange]);
  const cancel = () => {
    if (!onCancel) return;
    if (dirty && !onDraftChange) setLeaving(() => () => { saved.current = true; onCancel(); });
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
    const found = validatePolicyForm(f, { isNew: !editing, layout: formLayout });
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

  /** Limits for date fields: end dates not before the start, dates of birth not in the future. */
  const dateLimits = (k: keyof PolicyFormValues): { min?: string; max?: string } =>
    k === 'endDate' || k === 'premiumEndDate' ? { min: f.startDate || undefined } : k === 'nomineeDateOfBirth' ? { max: todayISO() } : {};
  const text = (k: keyof PolicyFormValues, label: string, opts: { type?: string; placeholder?: string; className?: string } = {}) => (
    <Field id={id(k)} label={label} error={errors[k]} info={info(k)} className={opts.className} onShowPage={onShowPage} required={REQUIRED.has(k)}>
      {opts.type === 'date' ? (
        <DatePicker id={id(k)} aria-label={label} value={f[k] as string} onChange={(v) => set(k, v as never)} {...dateLimits(k)} className={dateCls(errors[k])} />
      ) : (
        <input id={id(k)} type={opts.type ?? 'text'} step={opts.type === 'number' ? 'any' : undefined} min={opts.type === 'number' ? 0 : undefined} onKeyDown={opts.type === 'number' ? blockNumberKeys : undefined} placeholder={opts.placeholder} className={inputCls(errors[k])} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} />
      )}
    </Field>
  );
  const select = (k: keyof PolicyFormValues, label: string, options: { value: string; label: string }[], placeholder = 'Choose…') => (
    <Field id={id(k)} label={label} error={errors[k]} info={info(k)} onShowPage={onShowPage} required={REQUIRED.has(k)}>
      <Dropdown id={id(k)} className={inputCls(errors[k])} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Dropdown>
    </Field>
  );

  // Totals the form works out (net, GST, total). A value is only replaced while it is empty or still
  // holds the previous calculation, so an amount typed by hand or read from the PDF is never overwritten.
  const formLayout: FormLayout = layoutFor(f.type, f.details, masterType?.category);
  const lastAuto = useRef<Record<'netPremium' | 'gstAmount' | 'premium', string | null>>({ netPremium: null, gstAmount: null, premium: null });
  useEffect(() => {
    setF((prev) => {
      let nextValues = prev;
      const step = (k: 'netPremium' | 'gstAmount' | 'premium', pick: (t: ReturnType<typeof computedTotals>) => string | null) => {
        const v = pick(computedTotals(nextValues, formLayout));
        if (v === null) return;
        const cur = nextValues[k];
        const followsCalc = cur === '' || cur === lastAuto.current[k];
        if (followsCalc && cur !== v) nextValues = { ...nextValues, [k]: v };
        if (followsCalc || cur === v) lastAuto.current[k] = v;
      };
      step('netPremium', (t) => t.net);
      step('gstAmount', (t) => t.gst);
      step('premium', (t) => t.total);
      return nextValues;
    });
  }, [f.basePremium, f.addons, f.odPremium, f.tpPremium, f.netPremium, f.gstAmount, f.stampDuty, formLayout]);

  let section = 0;
  const next = () => (section += 1);
  const layout: FormLayout = layoutFor(f.type, f.details, masterType?.category);
  const isNew = !editing;
  const required = new Set<string>([...REQUIRED, ...(isNew && f.type ? [...requiredFor(layout), 'companyPlanId'] : [])]);
  const req = (k: string) => required.has(k);

  /** A type-specific value kept in policy.details. */
  const extraInput = (x: ExtraField) => {
    const k = `details.${x.key}`;
    const v = f.details[x.key] ?? '';
    const fid = id(`d-${x.key}`);
    return (
      <Field key={x.key} id={fid} label={x.label} error={errors[k]} info={info(x.key)} onShowPage={onShowPage} className={x.wide ? 'col-span-full' : undefined} required={req(k)}>
        {x.kind === 'date' ? (
          <DatePicker id={fid} aria-label={x.label} value={v} onChange={(d) => setDetail(x.key, d)} className={dateCls(errors[k])} />
        ) : x.kind === 'select' ? (
          <Dropdown id={fid} className={inputCls(errors[k])} value={v} onChange={(e) => setDetail(x.key, e.target.value)}>
            <option value="">Choose…</option>
            {v && !x.options!.includes(v) && <option value={v}>{v}</option>}
            {x.options!.map((o) => <option key={o} value={o}>{o}</option>)}
          </Dropdown>
        ) : x.kind === 'yesno' ? (
          <div role="radiogroup" aria-label={x.label} className="flex gap-2">
            {['Yes', 'No'].map((o) => (
              <button key={o} type="button" role="radio" aria-checked={v === o} onClick={() => setDetail(x.key, v === o ? '' : o)} className={cn('h-10 flex-1 rounded-lg border text-sm font-semibold transition-colors', v === o ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50', errors[k] && v !== o && 'border-rose-400')}>{o}</button>
            ))}
          </div>
        ) : x.kind === 'textarea' ? (
          <textarea id={fid} rows={2} maxLength={500} className={inputCls(errors[k])} value={v} placeholder={x.placeholder} onChange={(e) => setDetail(x.key, e.target.value)} />
        ) : (
          <input id={fid} type={x.kind === 'number' ? 'number' : 'text'} step={x.kind === 'number' ? 'any' : undefined} min={x.kind === 'number' ? 0 : undefined} placeholder={x.placeholder} className={inputCls(errors[k])} value={v} onChange={(e) => setDetail(x.key, e.target.value)} />
        )}
      </Field>
    );
  };

  /** The insurance type's own sub-type list (Health cover, Motor vehicle, Life plan) from the master. */
  const subTypeSelect = (key: string, label: string) => {
    const k = `details.${key}`;
    const fromMaster = masterType?.subTypeField === key && masterType.subTypes.length ? masterType.subTypes.map((s) => ({ value: s.code, label: s.name })) : null;
    const options = fromMaster ?? (detailFieldsFor(f.type).find((d) => d.key === key)?.options ?? []).map((o) => ({ value: o, label: o }));
    const v = f.details[key] ?? '';
    return (
      <Field id={id(`d-${key}`)} label={label} error={errors[k]} info={info(key)} onShowPage={onShowPage} required={req(k)}>
        <Dropdown id={id(`d-${key}`)} className={inputCls(errors[k])} value={v} onChange={(e) => setDetail(key, e.target.value)}>
          <option value="">Choose…</option>
          {v && !options.some((o) => o.value === v) && <option value={v}>{v}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Dropdown>
      </Field>
    );
  };

  // Details shown by this layout; anything else (older entries, extra values read from a PDF) is
  // listed under More details so nothing is lost.
  const layoutKeys = new Set<string>([
    'policy_holder', 'policy_category', 'health_cover_type', 'vehicle_category', 'life_plan_category', 'vehicle_value_idv',
    ...(layout === 'Health' ? HEALTH_FIELDS.map((x) => x.key) : []),
    ...(layout === 'Motor' ? [...MOTOR_FIELDS.map((x) => x.key), ...VEHICLE_DOCUMENTS.flatMap((d) => [`${d.key}_start_date`, `${d.key}_end_date`])] : []),
    ...(layout === 'Life' ? [...BANK_FIELDS.map((x) => x.key), 'maturity_date'] : []),
    ...(layout === 'Fire' ? FIRE_FIELDS.map((x) => x.key) : []),
  ]);
  const otherDetailFields = detailFields.filter((d) => !layoutKeys.has(d.key));
  const otherExtraKeys = extraDetails.filter((k) => !layoutKeys.has(k) && !otherDetailFields.some((d) => d.key === k) && f.details[k]);
  const detailInput = (d: (typeof detailFields)[number]) => {
    const options = d.options?.map((o) => ({ value: o, label: o }));
    return (
      <Field key={d.key} id={id(`d-${d.key}`)} label={d.label} error={errors[`details.${d.key}`]}>
        {options ? (
          <Dropdown id={id(`d-${d.key}`)} className={inputCls()} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)}>
            <option value="">Choose…</option>
            {f.details[d.key] && !options.some((o) => o.value === f.details[d.key]) && <option value={f.details[d.key]}>{f.details[d.key]}</option>}
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Dropdown>
        ) : d.kind === 'date' ? (
          <DatePicker id={id(`d-${d.key}`)} aria-label={d.label} value={f.details[d.key] ?? ''} onChange={(v) => setDetail(d.key, v)} className={dateCls(errors[`details.${d.key}`])} />
        ) : (
          <input id={id(`d-${d.key}`)} type={d.kind === 'number' ? 'number' : 'text'} className={inputCls(errors[`details.${d.key}`])} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)} />
        )}
      </Field>
    );
  };

  // More details: rarely needed fields, closed unless something in it is filled in or wrong.
  const moreKeys: (keyof PolicyFormValues)[] = ['issueDate', 'intermediaryName', 'imdName', 'intermediaryPhone', 'tpaName', 'referenceBy', 'commissionPercent', 'gstPercent', 'stampDuty', 'customerPaymentPrinted'];
  const moreHasValue =
    moreKeys.some((k) => String(f[k] ?? '').trim()) ||
    (layout !== 'Life' && (f.addons.length > 0 || !!f.nomineeName || !!f.customerPaymentMode || !!f.policyTermYears)) ||
    (layout !== 'Health' && f.insuredPersons.length > 0) ||
    otherExtraKeys.length > 0 ||
    otherDetailFields.some((d) => f.details[d.key]);
  const moreHasError = Object.keys(errors).some((k) => moreKeys.includes(k as keyof PolicyFormValues) || k.startsWith('insuredPersons') || k.startsWith('addons') || k === 'nomineeDateOfBirth');
  const [moreOpen, setMoreOpen] = useState(false);
  const [addingNames, setAddingNames] = useState(false);
  const showMore = moreOpen || moreHasError;

  const insuredPersonsBlock = (
    <div className="col-span-full space-y-2">
      <Hint info={info('insuredPersons')} onShowPage={onShowPage} />
      {f.insuredPersons.length === 0 && <p className="text-xs text-slate-500">No members added yet.</p>}
      {f.insuredPersons.map((p, i) => (
        <div key={i} className="rounded-lg border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Member {i + 1}</span>
            <button type="button" aria-label={`Remove member ${i + 1}`} className="text-slate-500 hover:text-rose-600" onClick={() => (p.name.trim() || p.dateOfBirth ? setRemoving(i) : setF((prev) => ({ ...prev, insuredPersons: prev.insuredPersons.filter((_, n) => n !== i) })))}><Trash2 className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input aria-label={`Member ${i + 1} name`} placeholder="Name" className={cn(inputCls(errors[`insuredPersons.${i}`]), 'col-span-full')} value={p.name} onChange={(e) => setPerson(i, 'name', e.target.value)} />
            <RelationshipSelect label={`Member ${i + 1} relationship`} className={inputCls()} value={p.relationship} onChange={(v) => setPerson(i, 'relationship', v)} />
            <Dropdown aria-label={`Member ${i + 1} gender`} className={inputCls()} value={p.gender} onChange={(e) => setPerson(i, 'gender', e.target.value)}>
              <option value="">Gender</option>
              {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
            </Dropdown>
            <DatePicker aria-label={`Member ${i + 1} date of birth`} placeholder="Date of birth" max={todayISO()} className={dateCls()} value={p.dateOfBirth} onChange={(v) => setPerson(i, 'dateOfBirth', v)} />
            <input aria-label={`Member ${i + 1} age`} type="number" min={0} max={120} onKeyDown={blockNumberKeys} placeholder="Age" className={inputCls()} value={p.age} onChange={(e) => setPerson(i, 'age', e.target.value)} />
          </div>
          {errors[`insuredPersons.${i}`] && <p className="text-xs text-rose-600 font-medium">{errors[`insuredPersons.${i}`]}</p>}
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, insuredPersons: [...prev.insuredPersons, emptyPerson()] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add member</Button>
    </div>
  );

  const nomineeBlock = (
    <>
      {text('nomineeName', 'Nominee name')}
      <Field id={id('nomineeRelationship')} label="Nominee relationship">
        <RelationshipSelect id={id('nomineeRelationship')} className={inputCls()} value={f.nomineeRelationship} onChange={(v) => set('nomineeRelationship', v)} />
      </Field>
      {text('nomineeDateOfBirth', 'Nominee date of birth', { type: 'date' })}
    </>
  );

  /** Riders (Life) / add-ons (other types): name and premium. */
  const addonsBlock = (title: string, itemLabel: string) => (
    <div className="col-span-full space-y-2">
      <p className="text-[13px] font-semibold text-slate-600">{title}</p>
      <Hint info={info('addons')} onShowPage={onShowPage} />
      {f.addons.map((a, i) => (
        <div key={i} className="space-y-1">
          <div className="flex gap-2">
            <input aria-label={`${itemLabel} ${i + 1} name`} placeholder={`${itemLabel} name`} className={inputCls(errors[`addons.${i}`])} value={a.name} onChange={(e) => setAddon(i, 'name', e.target.value)} />
            <input aria-label={`${itemLabel} ${i + 1} amount`} type="number" step="any" min={0} onKeyDown={blockNumberKeys} placeholder="Amount (₹)" className={cn(inputCls(), 'max-w-[11rem]')} value={a.premium} onChange={(e) => setAddon(i, 'premium', e.target.value)} />
            <button type="button" aria-label={`Remove ${itemLabel.toLowerCase()} ${i + 1}`} className="text-slate-400 hover:text-rose-600 shrink-0" onClick={() => setF((prev) => ({ ...prev, addons: prev.addons.filter((_, n) => n !== i) }))}><Trash2 className="w-4 h-4" /></button>
          </div>
          {errors[`addons.${i}`] && <p className="text-xs text-rose-600 font-medium">{errors[`addons.${i}`]}</p>}
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, addons: [...prev.addons, { name: '', premium: '' }] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add {itemLabel.toLowerCase()}</Button>
    </div>
  );

  const agentField = editing ? (
    canAssign ? (
      <Field id={id('agentId')} label="Agent">
        <Dropdown id={id('agentId')} className={inputCls()} value={f.agentId} onChange={(e) => set('agentId', e.target.value)}>
          <option value="">Not assigned</option>
          {f.agentId && !agents.some((a) => a._id === f.agentId) && <option value={f.agentId}>{editing.policy.agent ? agentLabel(editing.policy.agent) : 'Current agent'}{editing.policy.agent && !editing.policy.agent.active ? ' (inactive)' : ''}</option>}
          {agents.map((a) => <option key={a._id} value={a._id}>{agentLabel(a)}</option>)}
        </Dropdown>
      </Field>
    ) : (
      <Field id={id('agentId')} label="Agent"><input id={id('agentId')} className={cn(inputCls(), 'bg-slate-50')} value={agentLabel(editing.policy.agent)} disabled /></Field>
    )
  ) : canPickAgent ? (
    <Field id={id('agentId')} label="Agent">
      <Dropdown id={id('agentId')} className={inputCls()} value={f.agentId} onChange={(e) => set('agentId', e.target.value)}>
        <option value="">Not assigned</option>
        {agents.map((a) => <option key={a._id} value={a._id}>{agentLabel(a)}{a.parentName ? ` — under ${a.parentName}` : ''}</option>)}
      </Dropdown>
      <p className="text-xs text-slate-500">They see this policy in their own account. <button type="button" className="font-semibold text-primary-700 hover:underline" onClick={() => setCreatingAgent(true)}>Create sub-agent</button></p>
    </Field>
  ) : null;

  return (
    <WideContext.Provider value={wide}>
    <div className="space-y-5">
      {lockedForAgent && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[13px] text-sky-900">You can correct this policy’s details. The premium figures, insurer and policyholder are kept by your company: changes to them are refused.</p>
      )}

      {/* 1. Insurance type: decides which fields follow (one click) */}
      <Section n={next()} title="What type of insurance is it?" hint={f.type ? 'The form below shows only what this type needs. Fields with a red star are required.' : 'Choose one to see its fields.'}>
        <div className="col-span-full space-y-2">
          <div role="radiogroup" aria-label="Insurance type" aria-required="true" className="flex flex-wrap gap-2">
            {(masterTypes.length ? masterTypes.map((t) => ({ key: t.code, label: t.name.replace(/ Insurance$/, ''), on: !!f.type && masterType?.code === t.code, pick: () => chooseType(t.code) })) : POLICY_TYPES.map((t) => ({ key: t, label: t, on: f.type === t, pick: () => set('type', t) }))).map((t) => (
              <button key={t.key} type="button" role="radio" aria-checked={t.on} onClick={t.pick}
                className={cn('h-10 rounded-full border px-4 text-[13.5px] font-semibold transition-colors', t.on ? 'border-primary-600 bg-primary-600 text-white shadow-sm' : 'border-slate-900/[0.12] bg-white text-slate-700 hover:border-primary-300 hover:bg-primary-50', errors.type && !f.type && 'border-rose-400')}>
                {t.label}
              </button>
            ))}
          </div>
          {errors.type && <p className="text-xs text-rose-600 font-medium">{errors.type}</p>}
          {extracted?.insuranceType?.typeName && <p className="text-xs text-slate-500">From the PDF: {extracted.insuranceType.typeName}{extracted.insuranceType.subTypeName ? ` · ${extracted.insuranceType.subTypeName}` : ''}</p>}
        </div>
      </Section>

      {!f.type ? null : (
        <>
          {/* 2. Customer */}
          {(!editing || editing.customer) && (
            <Section n={next()} title="Customer information">
              {editing && <p className="col-span-full text-xs text-slate-500">Changes here update this customer’s record.</p>}
              <div className={cn('col-span-full flex flex-wrap gap-2', editing && 'hidden')}>
                <button type="button" onClick={() => set('customerMode', 'existing')} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border', f.customerMode === 'existing' ? 'bg-primary-50 border-primary-200 text-primary-700' : 'border-slate-200 text-slate-600')}><Users className="w-3.5 h-3.5" />Existing customer</button>
                <button type="button" onClick={() => set('customerMode', 'new')} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border', f.customerMode === 'new' ? 'bg-primary-50 border-primary-200 text-primary-700' : 'border-slate-200 text-slate-600')}><UserPlus className="w-3.5 h-3.5" />New customer</button>
              </div>
              {f.customerMode === 'existing' ? (
                <>
                  {suggestedCustomers.length > 0 && (
                    <div className="col-span-full rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2">
                      <p className="text-xs font-semibold text-amber-800">Possible existing customer from the PDF — select only if it is the same person:</p>
                      {suggestedCustomers.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-slate-800">{c.name} <span className="text-xs text-slate-500">· {c.phone}{c.email ? ` · ${c.email}` : ''} · {c.reasons.join(', ')}</span>{c.confidence && <Badge variant={c.confidence === 'High' ? 'success' : c.confidence === 'Medium' ? 'warning' : 'neutral'} className="ml-1.5">{c.confidence}</Badge>}{(c.conflicts ?? []).map((x) => <span key={x} className="block text-xs font-semibold text-rose-700">{x}</span>)}</span>
                          <Button type="button" size="sm" variant={f.customerId === c.id ? 'primary' : 'outline'} onClick={() => set('customerId', c.id)}>{f.customerId === c.id ? 'Selected' : 'Use this customer'}</Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Field id={id('customerId')} label="Customer name" error={errors.customerId} required>
                    <Dropdown id={id('customerId')} className={inputCls(errors.customerId)} value={f.customerId} onChange={(e) => set('customerId', e.target.value)}>
                      <option value="">{customers.length ? 'Select the customer' : 'No customers yet — choose New customer'}</option>
                      {customers.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.phone}{c.email ? ` · ${c.email}` : ''})</option>)}
                    </Dropdown>
                  </Field>
                  {(extracted?.insuredCustomers ?? []).length > 0 && (
                    <div className="col-span-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                      <p className="font-semibold">Insured persons who are already customers</p>
                      {extracted!.insuredCustomers!.map((ic) => <p key={ic.insuredName}>{ic.insuredName}{ic.relationship ? ` (${ic.relationship})` : ''}: {ic.customers.map((c) => `${c.name} · ${c.phone}`).join('; ')}</p>)}
                    </div>
                  )}
                  {prefill && <p className="col-span-full text-xs text-slate-500">In the PDF: {f.newCustomer.name || '—'}{f.newCustomer.phone ? ` · ${f.newCustomer.phone}` : ''}{f.newCustomer.email ? ` · ${f.newCustomer.email}` : ''}</p>}
                </>
              ) : (
                <>
                  <Field id={id('nc-name')} required label="Customer name" error={errors['newCustomer.name']} info={info('customerName')} onShowPage={onShowPage}>
                    <input id={id('nc-name')} className={inputCls(errors['newCustomer.name'])} value={f.newCustomer.name} onChange={(e) => set('newCustomer', { ...f.newCustomer, name: e.target.value })} />
                  </Field>
                  <Field id={id('nc-phone')} required label="Mobile number" error={errors['newCustomer.phone']} info={info('customerMobile')} onShowPage={onShowPage}>
                    <input id={id('nc-phone')} inputMode="tel" placeholder={f.maskedMobile ? `Full number (PDF: ${f.maskedMobile})` : '10-digit mobile'} className={inputCls(errors['newCustomer.phone'])} value={f.newCustomer.phone} onChange={(e) => set('newCustomer', { ...f.newCustomer, phone: FIELD_FORMATS.mobileMasked.clean(e.target.value) })} />
                  </Field>
                  <Field id={id('nc-email')} label="Email (optional)" error={errors['newCustomer.email']} info={info('customerEmail')} onShowPage={onShowPage}>
                    <input id={id('nc-email')} type="email" placeholder={prefill?.fields.customerEmail?.status === 'MASKED' ? 'Masked in the PDF — enter it if you know it' : ''} className={inputCls(errors['newCustomer.email'])} value={f.newCustomer.email} onChange={(e) => set('newCustomer', { ...f.newCustomer, email: e.target.value })} />
                  </Field>
                  <Field id={id('nc-dob')} label="Date of birth" error={errors['newCustomer.dateOfBirth']} info={info('customerDateOfBirth')} onShowPage={onShowPage}>
                    <DatePicker id={id('nc-dob')} aria-label="Date of birth" max={todayISO()} className={dateCls(errors['newCustomer.dateOfBirth'])} value={f.newCustomer.dateOfBirth} onChange={(v) => set('newCustomer', { ...f.newCustomer, dateOfBirth: v })} />
                  </Field>
                  <Field id={id('nc-gender')} label="Gender" info={info('customerGender')} onShowPage={onShowPage}>
                    <Dropdown id={id('nc-gender')} className={inputCls()} value={f.newCustomer.gender} onChange={(e) => set('newCustomer', { ...f.newCustomer, gender: e.target.value })}>
                      <option value="">Choose…</option>
                      {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
                    </Dropdown>
                  </Field>
                  <Field id={id('nc-pan')} label="PAN (optional)" error={errors['newCustomer.pan']} info={info('customerPan')} onShowPage={onShowPage}>
                    <input id={id('nc-pan')} maxLength={10} autoCapitalize="characters" placeholder="ABCDE1234F" className={cn(inputCls(errors['newCustomer.pan']), 'uppercase tracking-wide')} value={f.newCustomer.pan} onChange={(e) => set('newCustomer', { ...f.newCustomer, pan: e.target.value.toUpperCase() })} />
                  </Field>
                  <Field id={id('nc-address')} label="Address" info={info('customerAddress')} onShowPage={onShowPage} className="col-span-full">
                    <input id={id('nc-address')} className={inputCls()} value={f.newCustomer.address} onChange={(e) => set('newCustomer', { ...f.newCustomer, address: e.target.value })} />
                  </Field>
                  {!editing && <p className="col-span-full text-xs text-slate-500">The customer is created when you save the policy.</p>}
                </>
              )}
              <Field id={id('d-policy_holder')} label="Policy holder" info={info('policy_holder')} onShowPage={onShowPage}>
                <input id={id('d-policy_holder')} className={inputCls()} placeholder="Same as the customer" value={f.details.policy_holder ?? ''} onChange={(e) => setDetail('policy_holder', e.target.value)} />
              </Field>
              {agentField}
              {!editing && canPickAgent && (extracted?.agent?.candidates ?? []).length > 0 && (
                <div className="col-span-full space-y-2">
                  {extracted?.agent && (extracted.agent.extracted.name || extracted.agent.extracted.code || extracted.agent.extracted.phone) && (
                    <p className="text-xs text-slate-600">Agent on the PDF: <span className="font-semibold">{[extracted.agent.extracted.name, extracted.agent.extracted.code, extracted.agent.extracted.phone].filter(Boolean).join(' · ')}</span></p>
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
            </Section>
          )}

          {/* Family group (new policies; optional) */}
          {canPickFamily && (
            <Section n={next()} title="Family group (optional)">
              <div className="col-span-full space-y-2" role="radiogroup" aria-label="Family group">
                {(extracted?.familyGroups ?? []).length > 0 ? (
                  <p className="text-xs text-slate-500">Possible families for this policy. Nothing is linked unless you choose one.</p>
                ) : (
                  <p className="text-xs text-slate-500">Add this policy to a family now, or later from the policy page.</p>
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

          {/* Policy PDF: only when there is one (a manual entry has "Fill it from a PDF" at the top) */}
          {(editing || extraction) && (
            <Section n={next()} title="Policy PDF">
              <div className="col-span-full text-sm">
                {editing ? (
                  <p className="text-xs text-slate-500 flex items-center gap-1"><FileText className="w-3.5 h-3.5" />{(editing.policy.documents ?? []).length} PDF(s) attached — shown on the policy page.</p>
                ) : (
                  <p className="flex items-center gap-2 text-slate-700"><FileText className="w-4 h-4 text-rose-600" />{extraction!.fileName}{extraction!.pages ? ` · ${extraction!.pages} pages` : ''} <span className="text-xs text-slate-500">— read by AI and attached when you save. Check every value: AI can make mistakes.</span></p>
                )}
              </div>
            </Section>
          )}

          {/* 4. Insurance information */}
          <Section n={next()} title="Insurance information">
            <Field id={id('insuranceCompanyId')} required label="Insurance company" error={errors.insuranceCompanyId} info={info('insurer')} onShowPage={onShowPage}>
              <Dropdown id={id('insuranceCompanyId')} className={inputCls(errors.insuranceCompanyId)} value={f.insuranceCompanyId || (f.newCompanyName ? NEW : '')} onChange={(e) => chooseCompany(e.target.value)}>
                <option value="">{insurers.length || pdfCompany ? 'Select the company' : 'No companies yet — add one below'}</option>
                {(pdfCompany || f.newCompanyName) && <option value={NEW}>{f.newCompanyName || pdfCompany} (new — added to your list on save)</option>}
                {insurers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Dropdown>
            </Field>
            <Field id={id('companyPlanId')} label="Plan name" error={errors.companyPlanId} info={info('planName')} onShowPage={onShowPage} required={req('companyPlanId')}>
              <Dropdown id={id('companyPlanId')} className={inputCls(errors.companyPlanId)} value={f.companyPlanId || (f.newPlanName ? NEW : '')} disabled={!company && !f.newCompanyName} onChange={(e) => (e.target.value === NEW ? setF((prev) => ({ ...prev, companyPlanId: '', newPlanName: pdfPlan })) : setF((prev) => ({ ...prev, companyPlanId: e.target.value, newPlanName: '' })))}>
                <option value="">{company || f.newCompanyName ? 'Select the plan' : 'Select the company first'}</option>
                {(f.newPlanName || pdfPlan) && (company || f.newCompanyName) && !company?.plans.some((p) => sameName(p.name, f.newPlanName || pdfPlan)) && <option value={NEW}>{f.newPlanName || pdfPlan} (new — added on save)</option>}
                {company?.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Dropdown>
            </Field>
            <div className="col-span-full space-y-2">
              {extracted?.insurer.catalog?.insurer && (
                <p className="text-xs text-slate-600 flex items-start gap-1"><CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />Legal insurer: <strong>{extracted.insurer.catalog.insurer.legalName}</strong>{extracted.insurer.catalog.insurer.group ? ` · ${extracted.insurer.catalog.insurer.group.name} group` : ''} · {extracted.insurer.catalog.insurer.category}</p>
              )}
              {extracted?.insurer.catalog && !extracted.insurer.catalog.insurer && extracted.insurer.catalog.candidates.length > 0 && !f.insuranceCompanyId && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs">
                  <p className="font-semibold text-amber-800">“{extracted.insurer.extractedName}” could be one of these insurers. Choose the right one:</p>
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
                <p className="text-xs text-sky-700 flex items-start gap-1"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />Added to your list when you save: {[f.newCompanyName && `company “${f.newCompanyName}”`, f.newPlanName && `plan “${f.newPlanName}”`].filter(Boolean).join(' and ')}.</p>
              )}
              {!addingNames ? (
                <button type="button" className="text-xs font-semibold text-primary-700 hover:underline" onClick={() => setAddingNames(true)}>Company or plan not in the list? Add it</button>
              ) : (
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="New insurance company name" placeholder="Company not in the list?" className={cn(inputCls(), 'sm:max-w-xs')} value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />
                <Button type="button" size="sm" variant="outline" disabled={newCompany.trim().length < 2} onClick={() => addCompany(newCompany)}><Plus className="w-3.5 h-3.5 mr-1" />Add company</Button>
                {(company || f.newCompanyName) && (
                  <>
                    <input aria-label="New plan name" placeholder="Plan not in the list?" className={cn(inputCls(), 'sm:max-w-xs')} value={newPlan} onChange={(e) => setNewPlan(e.target.value)} />
                    <Button type="button" size="sm" variant="outline" disabled={newPlan.trim().length < 1} onClick={() => (company ? addCompanyPlan(newPlan) : (set('newPlanName', newPlan.trim()), setNewPlan('')))}><Plus className="w-3.5 h-3.5 mr-1" />Add plan</Button>
                  </>
                )}
              </div>
              )}
            </div>
            {text('intermediaryCode', 'Agency code', { placeholder: 'As printed on the policy' })}
            {layout === 'Health' && subTypeSelect('health_cover_type', 'Insurance type')}
            {layout === 'Life' && masterType?.subTypeField === 'life_plan_category' && masterType.subTypes.length > 0 && subTypeSelect('life_plan_category', 'Plan category')}
            {layout === 'Motor' && subTypeSelect('vehicle_category', 'Vehicle type')}
            {layout === 'Motor' && MOTOR_FIELDS.slice(0, 3).map(extraInput)}
            {(layout === 'Life' || layout === 'Health') && select('premiumFrequency', 'Payment mode', PAYMENT_MODES)}
            {editing ? (
              <Field id={id('policyNumber')} label="Policy number">
                <input id={id('policyNumber')} className={cn(inputCls(), 'bg-slate-50')} value={f.policyNumber} disabled aria-describedby={id('policyNumber-why')} />
                <p id={id('policyNumber-why')} className="text-xs text-slate-500">Can’t be changed: follow-ups and commissions refer to it.</p>
              </Field>
            ) : (
              text('policyNumber', 'Policy number', { placeholder: 'As printed on the policy' })
            )}
            {layout === 'Motor' && MOTOR_FIELDS.slice(3, 5).map(extraInput)}
            {layout === 'Life' && text('premiumTermYears', 'Premium term (years)', { type: 'number', placeholder: 'e.g. 10' })}
            {layout === 'Life' && text('policyTermYears', 'Policy term (years)', { type: 'number', placeholder: 'e.g. 20' })}
            {text('loginDate', 'Policy login date', { type: 'date' })}
            {text('startDate', 'Policy start date', { type: 'date' })}
            {layout === 'Life' && (
              <div className="space-y-1">
                {text('premiumEndDate', 'Premium end date', { type: 'date' })}
                {f.startDate && f.premiumTermYears && <button type="button" className="text-xs text-primary-700 inline-flex items-center gap-1" onClick={() => calc('premiumEndDate')}><Calculator className="w-3.5 h-3.5" />Calculate from start + premium term</button>}
              </div>
            )}
            <div className="space-y-1">
              {text('endDate', layout === 'Life' ? 'Policy maturity date' : 'Policy end date', { type: 'date' })}
              {f.startDate && f.policyTermYears && <button type="button" className="text-xs text-primary-700 inline-flex items-center gap-1" onClick={() => calc('endDate')}><Calculator className="w-3.5 h-3.5" />Calculate from start + term</button>}
            </div>
            {layout === 'Health' && extraInput(HEALTH_FIELDS[0])}
            {layout === 'Life' && text('maturityAmount', 'Maturity amount (₹)', { type: 'number' })}
            {layout === 'Motor' && MOTOR_FIELDS.slice(5).map(extraInput)}
            {select('planType', 'Plan type', PLAN_TYPES.map((t) => ({ value: t, label: t === 'Port' ? 'Port (moved from another insurer)' : t })))}
            {text('sumInsured', layout === 'Motor' ? 'Vehicle value — IDV (₹)' : 'Sum assured (₹)', { type: 'number' })}
            {layout === 'Health' && HEALTH_FIELDS.slice(1).map(extraInput)}
            {layout === 'Motor' && text('odPremium', 'Own damage premium (₹)', { type: 'number' })}
            {layout === 'Motor' && text('tpPremium', 'Third-party premium (₹)', { type: 'number' })}
            {layout === 'Life' ? (
              <>
                {text('basePremium', 'Net premium (₹)', { type: 'number' })}
                {addonsBlock('Riders', 'Rider')}
                {text('netPremium', 'Total net premium (₹)', { type: 'number' })}
              </>
            ) : (
              text('netPremium', layout === 'Motor' ? 'Net premium — OD + TP (₹)' : 'Net premium (₹)', { type: 'number' })
            )}
            {text('gstAmount', autoGstFor(layout) ? 'GST amount — 18% (₹)' : 'GST amount (₹)', { type: 'number' })}
            {text('premium', 'Total premium (₹)', { type: 'number' })}
            <p className="col-span-full text-xs text-slate-500">Totals are calculated for you — change them if the policy shows a different amount.</p>
            {mismatch && <p className="col-span-full text-xs text-amber-700 flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{mismatch}</p>}
            {layout === 'Life' && select('customerPaymentMode', 'Customer payment mode', CUSTOMER_PAYMENT_MODES.map((m) => ({ value: m, label: m })))}
          </Section>

          {layout === 'Health' && (
            <Section n={next()} title="Insured members">
              {insuredPersonsBlock}
            </Section>
          )}

          {layout === 'Life' && (
            <Section n={next()} title="Nominee details">
              {nomineeBlock}
            </Section>
          )}

          {layout === 'Life' && (
            <Section n={next()} title="Bank details in the policy">
              {BANK_FIELDS.map(extraInput)}
            </Section>
          )}

          {layout === 'Motor' && (
            <Section n={next()} title="Vehicle documents validity">
              {VEHICLE_DOCUMENTS.flatMap((d) => [
                extraInput({ key: `${d.key}_start_date`, label: `${d.label} start date`, kind: 'date' }),
                extraInput({ key: `${d.key}_end_date`, label: `${d.label} end date`, kind: 'date' }),
              ])}
            </Section>
          )}

          {layout === 'Fire' && (
            <Section n={next()} title="Premises details">
              {FIRE_FIELDS.map(extraInput)}
            </Section>
          )}

          <Section n={next()} title="Note">
            <Field id={id('notes')} label="Note (optional)" className="col-span-full">
              <textarea id={id('notes')} rows={3} className={inputCls()} value={f.notes} placeholder="Anything your team should know about this policy" onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </Section>

          {/* More details: rarely needed; closed unless used */}
          <section className="rounded-2xl bg-white shadow-card">
            <button type="button" aria-expanded={showMore} onClick={() => setMoreOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
              <span>
                <span className="block text-sm font-semibold text-slate-900">More details <span className="font-normal text-slate-500">(optional)</span>{moreHasValue && !showMore && <Badge variant="info" className="ml-2">Some filled in</Badge>}</span>
                <span className="block text-xs text-slate-500">Issue date, broker / TPA, reference, commission %, stamp duty{layout !== 'Health' ? ', insured persons' : ''}{layout !== 'Life' ? ', add-ons, nominee' : ''} and other details read from a PDF.</span>
              </span>
              <ChevronDown className={cn('w-4 h-4 shrink-0 text-slate-500 transition-transform', showMore && 'rotate-180')} />
            </button>
            {showMore && (
              <div className={cn('grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5 border-t border-slate-900/[0.06] px-5 py-4', wide && 'lg:grid-cols-3 2xl:grid-cols-4')}>
                {text('issueDate', 'Policy issue date', { type: 'date' })}
                {layout !== 'Life' && text('policyTermYears', 'Policy term (years)', { type: 'number', placeholder: '1–100' })}
                {layout !== 'Life' && layout !== 'Health' && select('premiumFrequency', 'Payment mode', PAYMENT_MODES)}
                {layout !== 'Life' && select('customerPaymentMode', 'Customer payment mode', CUSTOMER_PAYMENT_MODES.map((m) => ({ value: m, label: m })))}
                {text('customerPaymentPrinted', 'Payment reference', { placeholder: 'e.g. NEFT, cheque no.' })}
                {text('intermediaryName', 'Broker / intermediary (as printed)')}
                {text('imdName', 'IMD name')}
                {text('intermediaryPhone', 'Agent number (as printed)')}
                {text('tpaName', 'TPA')}
                {text('referenceBy', 'Reference by', { placeholder: 'Who referred this customer' })}
                {text('commissionPercent', 'Commission %', { type: 'number', placeholder: '0–100' })}
                {text('gstPercent', 'GST %', { type: 'number' })}
                {text('stampDuty', 'Stamp duty (₹)', { type: 'number' })}
                {layout !== 'Life' && addonsBlock('Add-ons', 'Add-on')}
                {layout !== 'Life' && nomineeBlock}
                {layout !== 'Health' && (
                  <>
                    <p className="col-span-full text-[13px] font-semibold text-slate-600">Insured persons</p>
                    {insuredPersonsBlock}
                  </>
                )}
                {otherDetailFields.map(detailInput)}
                {otherExtraKeys.length > 0 && (
                  <div className="col-span-full space-y-2">
                    <p className="text-[13px] font-semibold text-slate-600">Other details from the PDF</p>
                    {otherExtraKeys.map((k) => (
                      <div key={k} className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 w-40 shrink-0">{k.replace(/_/g, ' ')}</span>
                        <input aria-label={k} className={inputCls()} value={f.details[k]} onChange={(e) => setDetail(k, e.target.value)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {!editing && (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={f.activate} onChange={(e) => set('activate', e.target.checked)} />
              <span>Activate now (otherwise saved as a draft; a policy that has already ended is saved as Expired)</span>
            </label>
          )}
        </>
      )}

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
          <Button type="button" isLoading={saving} disabled={saving || !confirmed || !f.type} onClick={submit}><CheckCircle2 className="w-4 h-4 mr-1.5" />{editing ? 'Save changes' : 'Save policy'}</Button>
        </div>
      </div>
      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove this member?"
        message={removing !== null ? <>{f.insuredPersons[removing]?.name || `Member ${removing + 1}`} will be removed from this policy when you save.</> : null}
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
    </WideContext.Provider>
  );
};
