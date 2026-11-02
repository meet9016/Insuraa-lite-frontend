/**
 * The policy form (FRD 8.2), shared by "Add policy" and "Upload Policy" (prefilled from a PDF).
 *
 * Sections: 1 Customer details · 2 Insurance company & plan · 3 Policy details (with the insurance
 * type's own details) · 4 Insured persons & nominee · 5 Dates & terms · 6 Financial details (with
 * add-ons) · 7 Customer payment · 8 Agent & reference · 9 Documents & notes. Fields that don't apply to the insurance type are hidden (Premium term, Premium end date
 * and Maturity: Life only; OD and TP premium: Motor only).
 *
 * From a PDF (`prefill`): every field shows where its value came from (page), or why it needs a
 * look (masked, normalised, calculated, not matched). Nothing is chosen for the user except an exact
 * match with their own insurance company / plan list, shown as such; customers are only suggested.
 * An insurance company / plan read from the PDF that is not in the list is preselected as "new" and
 * added to the list when the policy is saved (the user can pick an existing one instead). Each
 * "page N" hint can show that page of the PDF beside the form (`onShowPage`).
 *
 * Saving (lib/policySave.ts): a new customer (if chosen) is created first through the customers API,
 * then the policy through the normal policy API (with the extraction id, which attaches the PDF). A
 * failed save keeps everything on screen for a retry; a created customer is reused on the retry.
 * Editing (`editing`): the saved policy's values; the customer fields update that customer's record.
 * A masked mobile kept as printed is accepted (it can be completed later).
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Check, CheckCircle2, EyeOff, FileText, Info, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { createPolicyFromForm, updatePolicyFromForm } from '../../lib/policySave';
import { addInsurer, addPlan, listInsurers } from '../../lib/insurers';
import { CUSTOMER_PAYMENT_MODES, GENDERS, PAYMENT_MODES, PLAN_TYPES, PersonRow, PolicyFormValues, addYearsMinusDay, emptyPerson, fromPolicy, appliesTo, detailFieldsFor, emptyPolicyForm, fromPrefill, premiumMismatch, validatePolicyForm } from '../../lib/policyForm';
import { Customer, FieldInfo, InsuranceCompany, Policy, POLICY_TYPES, PolicyPrefill } from '../../types';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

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

  const company = insurers.find((c) => c.id === f.insuranceCompanyId) ?? null;
  // Names read from the PDF that are not in the list (added on save if kept).
  const pdfCompany = typeof prefill?.prefill.newInsuranceCompany === 'string' ? prefill.prefill.newInsuranceCompany : '';
  const pdfPlan = typeof prefill?.prefill.newCompanyPlan === 'string' ? prefill.prefill.newCompanyPlan : '';
  const chooseCompany = (value: string) => {
    if (value === NEW) {
      setF((prev) => ({ ...prev, insuranceCompanyId: '', companyPlanId: '', newCompanyName: pdfCompany, newPlanName: pdfPlan }));
      return;
    }
    // An existing company: its plan with the PDF's plan name, if it has one; else the PDF plan as new.
    const chosen = insurers.find((c) => c.id === value);
    const plan = pdfPlan ? chosen?.plans.find((p) => sameName(p.name, pdfPlan)) : undefined;
    setF((prev) => ({ ...prev, insuranceCompanyId: value, companyPlanId: plan?.id ?? '', newCompanyName: '', newPlanName: value && !plan ? pdfPlan : '' }));
  };
  const mismatch = useMemo(() => premiumMismatch(f), [f]);
  const extracted = prefill?.matches;
  const suggestedCustomers = extracted?.customers ?? [];
  const detailFields = detailFieldsFor(f.type || 'Other');
  const extraDetails = Object.keys(f.details).filter((k) => !detailFields.some((d) => d.key === k));

  const addCompany = async (name: string) => {
    setServerError(null);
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
    try {
      const plan = await addPlan(company.id, name.trim());
      setInsurers((list) => list.map((c) => (c.id === company.id ? { ...c, plans: [...c.plans, plan] } : c)));
      setF((prev) => ({ ...prev, companyPlanId: plan.id, newPlanName: '' }));
      setNewPlan('');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not add the plan.'));
    }
  };

  const setPerson = (i: number, k: keyof PersonRow, v: string) => setF((prev) => ({ ...prev, insuredPersons: prev.insuredPersons.map((p, n) => (n === i ? { ...p, [k]: v } : p)) }));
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
      const saved = editing
        ? await updatePolicyFromForm(f, editing.policy._id, editing.customer)
        : await createPolicyFromForm(f, { extractionJobId: extraction?.jobId, createdCustomerId, onCustomerCreated: setCreatedCustomerId });
      onSaved(saved);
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
      <select id={id(k)} className={inputCls(errors[k])} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );

  return (
    <div className="space-y-5">
      {/* 1. Customer (not shown when editing without access to the customer) */}
      {(!editing || editing.customer) && (
      <Section n={1} title="Customer details">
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
                    <span className="text-slate-800">{c.name} <span className="text-xs text-slate-500">· {c.phone} · {c.email} · {c.reasons.join(', ')}</span></span>
                    <Button type="button" size="sm" variant={f.customerId === c.id ? 'primary' : 'outline'} onClick={() => set('customerId', c.id)}>{f.customerId === c.id ? 'Selected' : 'Use this customer'}</Button>
                  </div>
                ))}
              </div>
            )}
            <Field id={id('customerId')} label="Customer" error={errors.customerId} className="sm:col-span-2">
              <select id={id('customerId')} className={inputCls(errors.customerId)} value={f.customerId} onChange={(e) => set('customerId', e.target.value)}>
                <option value="">{customers.length ? 'Select a customer' : 'No customers yet — create a new one'}</option>
                {customers.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.phone}{c.email ? ` · ${c.email}` : ''})</option>)}
              </select>
            </Field>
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
            <Field id={id('nc-address')} label="Customer address" info={info('customerAddress')} onShowPage={onShowPage}>
              <input id={id('nc-address')} className={inputCls()} value={f.newCustomer.address} onChange={(e) => set('newCustomer', { ...f.newCustomer, address: e.target.value })} />
            </Field>
            <Field id={id('nc-dob')} label="Date of birth" error={errors['newCustomer.dateOfBirth']} info={info('customerDateOfBirth')} onShowPage={onShowPage}>
              <input id={id('nc-dob')} type="date" className={inputCls(errors['newCustomer.dateOfBirth'])} value={f.newCustomer.dateOfBirth} onChange={(e) => set('newCustomer', { ...f.newCustomer, dateOfBirth: e.target.value })} />
            </Field>
            <Field id={id('nc-gender')} label="Gender" info={info('customerGender')} onShowPage={onShowPage}>
              <select id={id('nc-gender')} className={inputCls()} value={f.newCustomer.gender} onChange={(e) => set('newCustomer', { ...f.newCustomer, gender: e.target.value })}>
                <option value="">Choose…</option>
                {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            {!editing && <p className="sm:col-span-2 text-xs text-slate-500">The customer is created when you save the policy.</p>}
          </>
        )}
      </Section>
      )}

      {/* 2. Insurance company & plan */}
      <Section n={2} title="Insurance company & plan">
        <Field id={id('insuranceCompanyId')} label="Insurance company" error={errors.insuranceCompanyId} info={info('insurer')} onShowPage={onShowPage}>
          <select id={id('insuranceCompanyId')} className={inputCls(errors.insuranceCompanyId)} value={f.insuranceCompanyId || (f.newCompanyName ? NEW : '')} onChange={(e) => chooseCompany(e.target.value)}>
            <option value="">{insurers.length || pdfCompany ? 'Select the company' : 'No companies yet — add one'}</option>
            {pdfCompany && <option value={NEW}>{pdfCompany} (new — added to your list on save)</option>}
            {insurers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field id={id('companyPlanId')} label="Company plan" info={info('planName')} onShowPage={onShowPage}>
          <select id={id('companyPlanId')} className={inputCls()} value={f.companyPlanId || (f.newPlanName ? NEW : '')} disabled={!company && !f.newCompanyName} onChange={(e) => (e.target.value === NEW ? setF((prev) => ({ ...prev, companyPlanId: '', newPlanName: pdfPlan })) : setF((prev) => ({ ...prev, companyPlanId: e.target.value, newPlanName: '' })))}>
            <option value="">{company || f.newCompanyName ? 'Select the plan' : 'Select the company first'}</option>
            {pdfPlan && (company || f.newCompanyName) && !company?.plans.some((p) => sameName(p.name, pdfPlan)) && <option value={NEW}>{pdfPlan} (new — added on save)</option>}
            {company?.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2 space-y-2">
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
            <p className="text-xs text-sky-700 flex items-start gap-1"><Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />Added to your list when you save: {[f.newCompanyName && `company “${f.newCompanyName}”`, f.newPlanName && `plan “${f.newPlanName}”`].filter(Boolean).join(' and ')}. Manage the list in Settings.</p>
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
      <Section n={3} title="Policy details">
        {select('type', 'Insurance type', POLICY_TYPES.map((t) => ({ value: t, label: t })))}
        {editing ? (
          <Field id={id('policyNumber')} label="Policy number"><input id={id('policyNumber')} className={cn(inputCls(), 'bg-slate-50')} value={f.policyNumber} disabled /></Field>
        ) : (
          text('policyNumber', 'Policy number')
        )}
        {select('premiumFrequency', 'Payment mode', PAYMENT_MODES)}
        {select('planType', 'Plan type', PLAN_TYPES.map((t) => ({ value: t, label: t })))}
        {text('policyTermYears', 'Policy term (years)', { type: 'number', placeholder: '1–100' })}
        {appliesTo('premiumTermYears', f.type) && text('premiumTermYears', 'Policy premium term (years)', { type: 'number', placeholder: '1–100' })}
        {detailFields.map((d) => (
          <Field key={d.key} id={id(`d-${d.key}`)} label={d.label}>
            {d.options ? (
              <select id={id(`d-${d.key}`)} className={inputCls()} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)}>
                <option value="">Choose…</option>
                {d.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input id={id(`d-${d.key}`)} type={d.kind === 'date' ? 'date' : d.kind === 'number' ? 'number' : 'text'} className={inputCls()} value={f.details[d.key] ?? ''} onChange={(e) => setDetail(d.key, e.target.value)} />
            )}
          </Field>
        ))}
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

      {/* 4. Insured persons & nominee */}
      <Section n={4} title="Insured persons & nominee">
        <div className="sm:col-span-2 space-y-2">
          <Hint info={info('insuredPersons')} onShowPage={onShowPage} />
          {f.insuredPersons.map((p, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Person {i + 1}</span>
                <button type="button" aria-label={`Remove person ${i + 1}`} className="text-slate-400 hover:text-rose-600" onClick={() => setF((prev) => ({ ...prev, insuredPersons: prev.insuredPersons.filter((_, n) => n !== i) }))}><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input aria-label={`Person ${i + 1} name`} placeholder="Name" className={cn(inputCls(errors[`insuredPersons.${i}`]), 'sm:col-span-2')} value={p.name} onChange={(e) => setPerson(i, 'name', e.target.value)} />
                <input aria-label={`Person ${i + 1} relationship`} placeholder="Relationship (e.g. Self, Spouse)" className={inputCls()} value={p.relationship} onChange={(e) => setPerson(i, 'relationship', e.target.value)} />
                <select aria-label={`Person ${i + 1} gender`} className={inputCls()} value={p.gender} onChange={(e) => setPerson(i, 'gender', e.target.value)}>
                  <option value="">Gender</option>
                  {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
                <input aria-label={`Person ${i + 1} date of birth`} type="date" className={inputCls()} value={p.dateOfBirth} onChange={(e) => setPerson(i, 'dateOfBirth', e.target.value)} />
                <input aria-label={`Person ${i + 1} age`} type="number" placeholder="Age" className={inputCls()} value={p.age} onChange={(e) => setPerson(i, 'age', e.target.value)} />
              </div>
              {errors[`insuredPersons.${i}`] && <p className="text-xs text-rose-600 font-medium">{errors[`insuredPersons.${i}`]}</p>}
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setF((prev) => ({ ...prev, insuredPersons: [...prev.insuredPersons, emptyPerson()] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add insured person</Button>
        </div>
        {text('nomineeName', 'Nominee name')}
        {text('nomineeRelationship', 'Nominee relationship')}
      </Section>

      {/* 5. Dates & terms */}
      <Section n={5} title="Dates & terms">
        {text('issueDate', 'Policy issue date', { type: 'date' })}
        {text('loginDate', 'Policy login date', { type: 'date' })}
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
      <Section n={6} title="Financial details">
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
      <Section n={7} title="Customer payment details">
        {select('customerPaymentMode', 'Customer payment mode', CUSTOMER_PAYMENT_MODES.map((m) => ({ value: m, label: m })))}
        {text('customerPaymentPrinted', 'As printed / reference', { placeholder: 'e.g. IPG, NEFT, cheque no.' })}
        <p className="sm:col-span-2 text-xs text-slate-500">How the customer paid (cash, online, cheque or ECS) — not the premium frequency.</p>
      </Section>

      {/* 8. Agent & reference */}
      <Section n={8} title="Agent & reference">
        {text('intermediaryName', 'Agent / broker name')}
        {text('intermediaryCode', 'Agent code')}
        {text('intermediaryPhone', 'Agent contact number')}
        {text('tpaName', 'TPA')}
        {text('referenceBy', 'Reference by', { placeholder: 'Who referred this customer' })}
        {text('commissionPercent', 'Commission %', { type: 'number', placeholder: '0–100' })}
      </Section>

      {/* 9. Documents & notes */}
      <Section n={9} title="Documents & notes">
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
          {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
          <Button type="button" isLoading={saving} disabled={saving || !confirmed} onClick={submit}><CheckCircle2 className="w-4 h-4 mr-1.5" />{editing ? 'Save changes' : 'Save policy'}</Button>
        </div>
      </div>
    </div>
  );
};
