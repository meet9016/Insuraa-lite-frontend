/**
 * Add / edit a customer (POST /v1/app/customers, PATCH /v1/app/customers/:id).
 *
 * Customer type first: Individual (first / middle / last name, personal details) or Corporate
 * (company name). Then contact, agent, family ("Group by"), source and the address: typing a 6-digit
 * pincode fills nationality, state and city (GET /v1/auth/register/pincode/:pin; still editable).
 * Required (red star): Individual — first name, last name, mobile, pincode; Corporate — company
 * name, mobile, pincode. Editing an older record only needs the name and mobile (it may have been
 * saved before these fields existed).
 * - Possible existing customers are looked up while the name, mobile or email are typed
 *   (POST /customers/check-duplicates); a High-confidence match asks to confirm before saving.
 * - A masked mobile (as printed on a PDF, e.g. XXXXXX5365) is accepted; on edit, a masked number
 *   never replaces a full one (the backend keeps the full number).
 * - Aadhaar: only the last 4 digits are stored (the full number is not kept, by law).
 * - "Group by": the new customer is added to the chosen family group as a member, with the
 *   relationship chosen here (POST /family-groups/:id/members) once the customer is saved.
 * - Documents and the customer app login (the customer chooses their own password) are on the
 *   customer's page after saving.
 * Editing changes the customer record only: insured persons and nominees on policies are not
 * touched. An agent can't rename a company customer (canRename false: the backend refuses too).
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Building2, Info, User } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { AgentOption, Customer, DuplicateCandidate, FamilyGroup, MEMBER_RELATIONSHIPS } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { FIELD_FORMATS, isEmail, isMobileOrMasked } from '../../lib/validation';
import { Select } from '../ui/Select';
import { Badge } from '../ui/Badge';
import { DatePicker } from '../ui/DatePicker';
import { todayISO } from '../../lib/dates';
import { ageFrom, agentLabel } from '../../lib/workflow';
import { cn } from '../../lib/utils';
import { useToast } from '../ui/Toast';

type CustomerType = 'Individual' | 'Corporate';
interface Values {
  customerType: CustomerType;
  firstName: string;
  middleName: string;
  lastName: string;
  companyName: string;
  phone: string;
  email: string;
  agentId: string;
  familyGroupId: string;
  relationship: string;
  source: string;
  dateOfBirth: string;
  gender: string;
  height: string;
  weightKg: string;
  maritalStatus: string;
  education: string;
  aadhaar: string;
  pan: string;
  zipCode: string;
  country: string;
  state: string;
  city: string;
  street: string;
  status: string;
  notes: string;
}

const SOURCES = ['Walk-in', 'Reference', 'Existing customer', 'Phone call', 'Social media', 'Website', 'Advertisement', 'Other'];
const EDUCATION = ['Below 10th', '10th', '12th', 'Diploma', 'Graduate', 'Post graduate', 'Doctorate', 'Other'];
const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'];
/** 4'0" to 7'0". */
const HEIGHTS = Array.from({ length: 37 }, (_, i) => `${Math.floor((48 + i) / 12)}'${(48 + i) % 12}"`);

/** "Harshit Kumar Kapadia" -> first / middle / last (for older records saved with one name). */
const splitFull = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (w.length <= 1) return { firstName: w[0] ?? '', middleName: '', lastName: '' };
  return { firstName: w[0], middleName: w.slice(1, -1).join(' '), lastName: w[w.length - 1] };
};

const fromCustomer = (c?: Customer | null): Values => {
  const corporate = c?.customerType === 'Corporate';
  const parts = c?.firstName || c?.lastName ? { firstName: c.firstName ?? '', middleName: c.middleName ?? '', lastName: c.lastName ?? '' } : splitFull(corporate ? '' : c?.name ?? '');
  return {
    customerType: corporate ? 'Corporate' : 'Individual',
    ...parts,
    companyName: corporate ? c?.companyName ?? c?.name ?? '' : '',
    phone: c?.phone ?? '',
    email: c?.email ?? '',
    agentId: c?.ownerAgentId ?? '',
    familyGroupId: '',
    relationship: '',
    source: c?.source ?? '',
    dateOfBirth: c?.dateOfBirth ? c.dateOfBirth.slice(0, 10) : '',
    gender: c?.gender ?? '',
    height: c?.height ?? '',
    weightKg: c?.weightKg != null ? String(c.weightKg) : '',
    maritalStatus: c?.maritalStatus ?? '',
    education: c?.education ?? '',
    aadhaar: '',
    pan: c?.pan ?? '',
    zipCode: c?.address?.zipCode ?? '',
    country: c?.address?.country ?? '',
    state: c?.address?.state ?? '',
    city: c?.address?.city ?? '',
    street: c?.address?.street ?? '',
    status: c?.status ?? 'Active',
    notes: c?.notes ?? '',
  };
};

type Errors = Partial<Record<keyof Values, string>>;

const SectionTitle = ({ children }: { children: React.ReactNode }) => <h3 className="sm:col-span-2 pt-1 text-[12.5px] font-semibold uppercase tracking-wider text-slate-500">{children}</h3>;

export const CustomerFormModal: React.FC<{ isOpen: boolean; customer?: Customer | null; canRename?: boolean; onClose: () => void; onSaved: (c: Customer) => void }> = ({ isOpen, customer, canRename = true, onClose, onSaved }) => {
  const editing = !!customer;
  const { can, role } = useAuth();
  const toast = useToast();
  const [v, setV] = useState<Values>(fromCustomer(customer));
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<DuplicateCandidate[]>([]);
  const [confirmDup, setConfirmDup] = useState(false);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [pinHint, setPinHint] = useState<string | null>(null);
  const corporate = v.customerType === 'Corporate';
  const canPickAgent = role !== 'agent' && can('agents.read');
  const canPickFamily = !editing && can('familyGroups.manage');

  useEffect(() => {
    if (!isOpen) return;
    setV(fromCustomer(customer));
    setErrors({});
    setError(null);
    setDups([]);
    setConfirmDup(false);
    setPinHint(null);
    if (canPickAgent) api.get('/v1/app/agents/options').then((r) => setAgents(r.data.data), () => setAgents([]));
    if (canPickFamily) api.get('/v1/app/family-groups/options').then((r) => setFamilies(r.data.data), () => setFamilies([]));
  }, [isOpen, customer, canPickAgent, canPickFamily]);

  const fullName = corporate ? v.companyName.trim() : [v.firstName, v.middleName, v.lastName].map((x) => x.trim()).filter(Boolean).join(' ');

  // Possible existing customers for the details being typed (new customers only).
  useEffect(() => {
    if (!isOpen || editing || (fullName.length < 3 && v.phone.replace(/\D/g, '').length < 4 && !v.email.includes('@'))) return setDups([]);
    const t = setTimeout(() => {
      api.post('/v1/app/customers/check-duplicates', { name: fullName || undefined, phone: v.phone.trim() || undefined, email: v.email.trim() || undefined, dateOfBirth: v.dateOfBirth || undefined }).then(
        (r) => setDups(r.data.data),
        () => setDups([])
      );
    }, 400);
    return () => clearTimeout(t);
  }, [isOpen, editing, fullName, v.phone, v.email, v.dateOfBirth]);

  // A complete pincode fills nationality, state and city (only empty ones, so nothing typed is lost).
  useEffect(() => {
    if (!isOpen || !/^[1-9]\d{5}$/.test(v.zipCode.trim())) return setPinHint(null);
    let gone = false;
    const t = setTimeout(() => {
      api.get(`/v1/auth/register/pincode/${v.zipCode.trim()}`).then(
        (r) => {
          if (gone) return;
          const info = r.data.data as { city: string; state: string; country: string };
          setV((p) => ({ ...p, city: p.city || info.city, state: p.state || info.state, country: p.country || info.country }));
          setPinHint(`${info.city}, ${info.state}`);
        },
        (err) => !gone && setPinHint(getErrorMessage(err, 'Pincode not found. Enter the state and city yourself.'))
      );
    }, 350);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [isOpen, v.zipCode]);

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const age = useMemo(() => (v.dateOfBirth ? ageFrom(v.dateOfBirth) : null), [v.dateOfBirth]);

  /** New customers need the full set; editing an older record only the name and mobile. */
  const required = (k: keyof Values) => {
    if (k === 'phone') return true;
    if (corporate) return k === 'companyName' || (!editing && k === 'zipCode');
    return k === 'firstName' || (!editing && (k === 'lastName' || k === 'zipCode'));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    const need = (k: keyof Values, msg: string) => required(k) && !v[k].trim() && (e[k] = msg);
    if (corporate) need('companyName', 'Company name is required.');
    else {
      need('firstName', 'First name is required.');
      need('lastName', 'Last name is required.');
    }
    if (!v.phone.trim()) e.phone = 'Mobile number is required.';
    else if (v.phone.trim() !== (customer?.phone ?? '') && !isMobileOrMasked(v.phone)) e.phone = 'Enter a valid 10-digit mobile number (a masked one from a PDF is fine).';
    if (v.email.trim() && !isEmail(v.email)) e.email = 'Enter a valid email, e.g. name@example.com.';
    if (!v.zipCode.trim()) need('zipCode', 'Pincode is required.');
    else if (!FIELD_FORMATS.pincode.valid(v.zipCode)) e.zipCode = FIELD_FORMATS.pincode.message;
    if (v.pan.trim() && !FIELD_FORMATS.pan.valid(v.pan)) e.pan = FIELD_FORMATS.pan.message;
    if (v.aadhaar.trim() && !FIELD_FORMATS.aadhaar.valid(v.aadhaar)) e.aadhaar = FIELD_FORMATS.aadhaar.message;
    if (v.dateOfBirth && v.dateOfBirth > todayISO()) e.dateOfBirth = 'The date is in the future.';
    if (v.weightKg.trim() && !(Number(v.weightKg) > 0 && Number(v.weightKg) <= 400)) e.weightKg = 'Enter the weight in kg.';
    if (v.familyGroupId && !v.relationship) e.relationship = 'Please select the relationship in the family.';
    return e;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!editing && dups.some((d) => d.confidence === 'High') && !confirmDup) {
      setConfirmDup(true);
      return;
    }
    setSaving(true);
    setError(null);
    const rename = canRename || !editing;
    const body: Record<string, unknown> = {
      ...(rename
        ? corporate
          ? { name: fullName, customerType: 'Corporate', companyName: v.companyName.trim(), firstName: '', middleName: '', lastName: '' }
          : { name: fullName, customerType: 'Individual', firstName: v.firstName.trim(), middleName: v.middleName.trim(), lastName: v.lastName.trim(), companyName: '' }
        : {}),
      // An older number that isn't changed is left alone.
      ...(editing && v.phone.trim() === customer!.phone ? {} : { phone: v.phone.trim() }),
      email: v.email.trim(),
      ...(v.pan.trim() ? { pan: v.pan.trim().toUpperCase() } : {}),
      ...(v.aadhaar.trim() ? { aadhaar: v.aadhaar.replace(/\s/g, '') } : {}),
      ...(!corporate && v.gender ? { gender: v.gender } : {}),
      ...(v.dateOfBirth ? { dateOfBirth: v.dateOfBirth } : {}),
      source: v.source,
      ...(!corporate ? { height: v.height, weightKg: v.weightKg.trim() ? Number(v.weightKg) : null, education: v.education, ...(v.maritalStatus ? { maritalStatus: v.maritalStatus } : {}) } : {}),
      // Only when changed: an owner who is now inactive is kept as is.
      ...(canPickAgent && (v.agentId || '') !== (customer?.ownerAgentId ?? '') ? { agentId: v.agentId || null } : {}),
      address: { street: v.street.trim(), city: v.city.trim(), state: v.state.trim(), zipCode: v.zipCode.trim(), country: v.country.trim() },
      ...(rename && editing ? { status: v.status } : {}),
      notes: v.notes.trim(),
    };
    if (!editing && !v.email.trim()) delete body.email;
    try {
      const res = editing ? await api.patch(`/v1/app/customers/${customer!._id}`, body) : await api.post('/v1/app/customers', body);
      const saved = res.data.data as Customer;
      // "Group by": add the new customer to the chosen family. The customer is saved either way.
      if (!editing && v.familyGroupId) {
        try {
          await api.post(`/v1/app/family-groups/${v.familyGroupId}/members`, { name: saved.name, relationship: v.relationship, customerId: saved._id, mobile: /[x*]/i.test(v.phone) ? null : v.phone.trim() || null, email: v.email.trim() || null, gender: !corporate && v.gender ? v.gender : null, dateOfBirth: v.dateOfBirth || null });
        } catch (err) {
          toast.error(`Customer saved, but not added to the family: ${getErrorMessage(err, 'add them from the family page.')}`);
        }
      }
      onSaved(saved);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the customer.'));
    } finally {
      setSaving(false);
    }
  };

  const nameLocked = editing && !canRename;

  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="2xl" title={editing ? `Edit ${customer!.name}` : 'Add customer'} description={editing ? 'Changes the customer record only; insured persons and nominees on policies stay as they are.' : 'Fields marked with a red star are required.'}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="customer-form" isLoading={saving}>{confirmDup ? 'Save anyway' : editing ? 'Save' : 'Add customer'}</Button></>}>
      <form id="customer-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
          <SectionTitle>Customer information</SectionTitle>
          <div className="sm:col-span-2 space-y-1.5">
            <p className="text-[13px] font-semibold text-slate-600">Customer type<span className="ml-0.5 text-rose-600" aria-hidden="true">*</span></p>
            <div role="radiogroup" aria-label="Customer type" className="grid grid-cols-2 gap-2 sm:max-w-sm">
              {([['Individual', User, 'A person'], ['Corporate', Building2, 'A company or firm']] as const).map(([t, Icon, hint]) => (
                <button key={t} type="button" role="radio" aria-checked={v.customerType === t} disabled={nameLocked} onClick={() => setV((p) => ({ ...p, customerType: t }))}
                  className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-60', v.customerType === t ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-50')}>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span><span className="block text-[13px] font-semibold">{t}</span><span className="block text-[11.5px] text-slate-500">{hint}</span></span>
                </button>
              ))}
            </div>
          </div>

          {corporate ? (
            <div className="sm:col-span-2">
              <Input id="cf-company" label={`Company name${required('companyName') ? ' *' : ''}`} value={v.companyName} onChange={set('companyName')} error={errors.companyName} maxLength={150} disabled={nameLocked} placeholder="e.g. Shah Traders Pvt Ltd" helperText={nameLocked ? 'Only your company can rename this customer.' : undefined} />
            </div>
          ) : (
            <>
              <Input id="cf-first" label="First name *" value={v.firstName} onChange={set('firstName')} error={errors.firstName} maxLength={80} disabled={nameLocked} placeholder="e.g. Rahul" />
              <Input id="cf-middle" label="Middle name" value={v.middleName} onChange={set('middleName')} maxLength={80} disabled={nameLocked} />
              <Input id="cf-last" label={`Last name${required('lastName') ? ' *' : ''}`} value={v.lastName} onChange={set('lastName')} error={errors.lastName} maxLength={80} disabled={nameLocked} placeholder="e.g. Sharma" />
            </>
          )}
          <Input id="cf-phone" label="Mobile number *" format="mobileMasked" value={v.phone} onChange={set('phone')} error={errors.phone} placeholder="9876543210" />
          <Input id="cf-email" label="Email" type="email" value={v.email} onChange={set('email')} error={errors.email} maxLength={120} placeholder="name@example.com" />
          {canPickAgent && (
            <Select label="Agent" value={v.agentId} onChange={set('agentId')} placeholder="Not assigned (your company)" options={[
              ...(v.agentId && !agents.some((a) => a._id === v.agentId) ? [{ value: v.agentId, label: 'Current agent (inactive)' }] : []),
              ...agents.map((a) => ({ value: a._id, label: `${agentLabel(a)}${a.parentName ? ` — under ${a.parentName}` : ''}` })),
            ]} />
          )}
          {canPickFamily && (
            <Select label="Group by (family)" value={v.familyGroupId} onChange={set('familyGroupId')} placeholder="No family" options={families.map((g) => ({ value: g._id, label: g.name }))} />
          )}
          {canPickFamily && v.familyGroupId && (
            <Select label="Relationship in the family" required value={v.relationship} onChange={set('relationship')} error={errors.relationship} placeholder="Choose…" options={MEMBER_RELATIONSHIPS.map((r) => ({ value: r, label: r }))} />
          )}
          <Select label="Source of customer" value={v.source} onChange={set('source')} placeholder="How they came to you" options={SOURCES.map((s) => ({ value: s, label: s }))} />
          <DatePicker id="cf-dob" label={corporate ? 'Date of incorporation' : 'Date of birth'} value={v.dateOfBirth} onChange={(d) => setV((x) => ({ ...x, dateOfBirth: d }))} error={errors.dateOfBirth} max={todayISO()} />
          {!corporate && <Input id="cf-age" label="Age (years)" value={age !== null ? String(age) : ''} readOnly disabled placeholder="From the date of birth" />}

          {!corporate && (
            <>
              <Select label="Gender" value={v.gender} onChange={set('gender')} placeholder="Choose…" options={['Male', 'Female', 'Other'].map((g) => ({ value: g, label: g }))} />
              <Select label="Height" value={v.height} onChange={set('height')} placeholder="Choose…" options={HEIGHTS.map((h) => ({ value: h, label: h }))} />
              <Input id="cf-weight" label="Weight (kg)" type="number" inputMode="decimal" min={1} max={400} value={v.weightKg} onChange={set('weightKg')} error={errors.weightKg} placeholder="e.g. 68" />
              <Select label="Marital status" value={v.maritalStatus} onChange={set('maritalStatus')} placeholder="Choose…" options={MARITAL.map((m) => ({ value: m, label: m }))} />
              <Select label="Education" value={v.education} onChange={set('education')} placeholder="Choose…" options={EDUCATION.map((m) => ({ value: m, label: m }))} />
              <Input id="cf-aadhaar" label="Aadhaar number" format="aadhaar" value={v.aadhaar} onChange={set('aadhaar')} error={errors.aadhaar} placeholder={customer?.aadhaarLast4 ? `On file: XXXX XXXX ${customer.aadhaarLast4}` : '12 digits'} helperText="Only the last 4 digits are kept." />
            </>
          )}
          <Input id="cf-pan" label="PAN number" format="pan" value={v.pan} onChange={set('pan')} error={errors.pan} placeholder="ABCDE1234F" className="uppercase tracking-wide" />

          <SectionTitle>Address information</SectionTitle>
          <Input id="cf-zip" label={`Pincode${required('zipCode') ? ' *' : ''}`} format="pincode" value={v.zipCode} onChange={set('zipCode')} error={errors.zipCode} placeholder="e.g. 380001" helperText={pinHint ?? 'Fills nationality, state and city.'} />
          <Input id="cf-country" label="Nationality" value={v.country} onChange={set('country')} maxLength={60} placeholder="Filled from the pincode" />
          <Input id="cf-state" label="State" value={v.state} onChange={set('state')} maxLength={80} placeholder="Filled from the pincode" />
          <Input id="cf-city" label="City" value={v.city} onChange={set('city')} maxLength={80} placeholder="Filled from the pincode" />
          <div className="sm:col-span-2">
            <Textarea id="cf-street" label={corporate ? 'Office address' : 'Home address'} rows={2} value={v.street} onChange={set('street')} maxLength={200} placeholder="House / building, street, area" />
          </div>

          {editing && (
            <Select label="Status" value={v.status} onChange={set('status')} disabled={nameLocked} options={['Active', 'Lead', 'Inactive'].map((s) => ({ value: s, label: s }))} />
          )}
          <div className="sm:col-span-2">
            <Textarea id="cf-notes" label="Notes" rows={2} maxLength={1000} value={v.notes} onChange={set('notes')} />
          </div>
        </div>

        {!editing && (
          <p className="flex items-start gap-2 rounded-xl bg-slate-100/70 px-3 py-2.5 text-[12.5px] text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            After saving, open the customer to add documents and give them access to the Insuraa customer app (they choose their own password).
          </p>
        )}

        {dups.length > 0 && (
          <div className={`rounded-xl border p-3 text-[13px] ${confirmDup ? 'border-amber-300 bg-amber-50' : 'border-slate-900/[0.08] bg-slate-50'}`} role={confirmDup ? 'alert' : undefined}>
            <p className="flex items-center gap-2 font-semibold text-slate-900"><AlertTriangle className="w-4 h-4 text-amber-600" />{confirmDup ? 'This person may already be a customer. Save anyway?' : 'Possible existing customers'}</p>
            <ul className="mt-2 space-y-1.5">
              {dups.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/customers/${d.id}`} className="font-semibold text-primary-700 hover:underline" target="_blank">{d.name}</Link>
                  <span className="text-slate-500">{d.phone}{d.email ? ` · ${d.email}` : ''}</span>
                  <Badge variant={d.confidence === 'High' ? 'danger' : d.confidence === 'Medium' ? 'warning' : 'neutral'}>{d.confidence}</Badge>
                  <span className="w-full text-[12.5px] text-slate-600">{[d.code, d.group && `Group ${d.group.code ?? d.group.name}`, d.agent && `Agent ${d.agent}`, d.policies.length ? d.policies.slice(0, 2).join(', ') : 'No policies'].filter(Boolean).join(' · ')}</span>
                  <span className="w-full text-[12.5px] text-slate-600">{d.reasons.join(' ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};
