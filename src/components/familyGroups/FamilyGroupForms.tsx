/**
 * Forms for family groups: GroupFields (name, primary contact, mobiles, email, address, description)
 * and MemberModal (add / edit one member: name, relationship to the member marked Self, gender,
 * date of birth, mobile, email, notes, and optionally the existing customer they are — found by
 * searching customers by name or mobile). A member does not have to be a customer. Client-side
 * checks mirror the backend's (familyGroup.validation.ts); the backend also refuses duplicates and
 * a second "Self".
 */
'use client';

import React, { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../../lib/api';
import { Customer, FamilyMember, MEMBER_RELATIONSHIPS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { field } from '../../lib/ui';
import { SearchSelect } from '../ui/SearchSelect';
import { Dropdown } from '../ui/Dropdown';
import { DatePicker } from '../ui/DatePicker';
import { todayISO } from '../../lib/dates';
import { FieldLabel } from '../ui/FieldLabel';

export interface GroupValues {
  name: string;
  primaryContactName: string;
  primaryContactMobile: string;
  secondaryMobile: string;
  email: string;
  address: string;
  description: string;
}
export const emptyGroup: GroupValues = { name: '', primaryContactName: '', primaryContactMobile: '', secondaryMobile: '', email: '', address: '', description: '' };

/** Full, or masked as printed on a policy PDF (XXXXXX5365); at least 4 digits shown. */
const MOBILE_RX = /^[0-9xX*+\-\s]{6,20}$/;
const MOBILE = { test: (v: string) => MOBILE_RX.test(v) && v.replace(/\D/g, '').length >= 4 };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const checkGroup = (g: GroupValues) => {
  const e: Partial<Record<keyof GroupValues, string>> = {};
  if (g.name.trim().length < 2) e.name = 'Enter the group name.';
  if (g.primaryContactMobile.trim() && !MOBILE.test(g.primaryContactMobile.trim())) e.primaryContactMobile = 'Enter a valid mobile number.';
  if (g.secondaryMobile.trim() && !MOBILE.test(g.secondaryMobile.trim())) e.secondaryMobile = 'Enter a valid mobile number.';
  if (g.email.trim() && !EMAIL.test(g.email.trim())) e.email = 'Enter a valid email.';
  return e;
};

const textarea = 'w-full rounded-xl border border-slate-900/[0.12] px-3.5 py-2 text-[13.5px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20';
const select = field;
const label = 'block text-[13px] font-semibold text-slate-600 mb-1.5';

export const GroupFields = ({ values, onChange, errors }: { values: GroupValues; onChange: (v: GroupValues) => void; errors: Partial<Record<keyof GroupValues, string>> }) => {
  const set = (k: keyof GroupValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...values, [k]: e.target.value });
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2"><Input label="Family group name *" value={values.name} onChange={set('name')} error={errors.name} maxLength={120} placeholder="e.g. Kapadia's Family, Sharma Family" helperText="Your own name for the household; it never changes by itself." /></div>
      <Input label="Primary contact name" value={values.primaryContactName} onChange={set('primaryContactName')} maxLength={120} />
      <Input label="Primary mobile" inputMode="tel" value={values.primaryContactMobile} onChange={set('primaryContactMobile')} error={errors.primaryContactMobile} maxLength={20} helperText={/[x*]/i.test(values.primaryContactMobile) ? 'Masked as printed on the PDF; replace it with the full number when you have it.' : undefined} />
      <Input label="Secondary mobile" optional inputMode="tel" value={values.secondaryMobile} onChange={set('secondaryMobile')} error={errors.secondaryMobile} maxLength={20} />
      <Input label="Email" optional type="email" value={values.email} onChange={set('email')} error={errors.email} maxLength={120} />
      <div className="sm:col-span-2"><label htmlFor="fg-address" className={label}>Address</label><textarea id="fg-address" rows={2} maxLength={300} value={values.address} onChange={set('address')} className={textarea} /></div>
      <div className="sm:col-span-2"><label htmlFor="fg-desc" className={label}>Description</label><textarea id="fg-desc" rows={2} maxLength={1000} value={values.description} onChange={set('description')} className={textarea} /></div>
    </div>
  );
};

/** The API body (empty strings for cleared optional fields). */
export const groupBody = (g: GroupValues) => ({
  name: g.name.trim(),
  primaryContactName: g.primaryContactName.trim(),
  primaryContactMobile: g.primaryContactMobile.trim(),
  secondaryMobile: g.secondaryMobile.trim(),
  email: g.email.trim(),
  address: g.address.trim(),
  description: g.description.trim(),
});

interface MemberValues { name: string; relationship: string; gender: string; dateOfBirth: string; mobile: string; email: string; customerId: string; notes: string }
const fromMember = (m?: Partial<FamilyMember> | null): MemberValues => ({ name: m?.name ?? '', relationship: m?.relationship ?? '', gender: m?.gender ?? '', dateOfBirth: m?.dateOfBirth ? m.dateOfBirth.slice(0, 10) : '', mobile: m?.mobile ?? '', email: m?.email ?? '', customerId: m?.customerId ?? '', notes: m?.notes ?? '' });

/** Customers found by name or mobile (customers.read), for linking a member. */
export const useCustomerSearch = (query: string, enabled: boolean) => {
  const [rows, setRows] = useState<Customer[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => {
      api.get('/v1/app/customers', { params: { limit: 20, ...(query.trim() ? { search: query.trim() } : {}) } }).then((r) => setRows(r.data.data), () => setRows([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, enabled]);
  return rows;
};

/** Relationships offered for a member (an older "Spouse" stays selectable on that member). */
export const relationshipOptions = (current?: string) => (current === 'Spouse' ? ['Spouse', ...MEMBER_RELATIONSHIPS] : [...MEMBER_RELATIONSHIPS]);

export const MemberModal = ({ groupId, member, initial, onClose, onSaved }: { groupId: string; member: FamilyMember | null; initial?: Partial<FamilyMember>; onClose: () => void; onSaved: (group: unknown) => void }) => {
  const { can } = useAuth();
  const [v, setV] = useState<MemberValues>(fromMember(member ?? initial));
  const [query, setQuery] = useState('');
  const [linked, setLinked] = useState<{ _id: string; name: string; phone?: string } | null>(member?.customer ?? null);
  const customers = useCustomerSearch(query, can('customers.read'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const chooseCustomer = (id: string) => {
    const c = customers.find((x) => x._id === id);
    setLinked(c ? { _id: c._id, name: c.name, phone: c.phone } : null);
    setV((prev) => ({ ...prev, customerId: id, ...(c ? { name: prev.name || c.name, mobile: prev.mobile || c.phone || '', email: prev.email || c.email || '', gender: prev.gender || c.gender || '', dateOfBirth: prev.dateOfBirth || (c.dateOfBirth ?? '').slice(0, 10) } : {}) }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!v.name.trim()) found.name = 'Enter the name.';
    if (!v.relationship) found.relationship = 'Choose the relationship.';
    if (v.dateOfBirth && v.dateOfBirth > todayISO()) found.dateOfBirth = 'Date of birth is in the future.';
    if (v.mobile.trim() && !MOBILE.test(v.mobile.trim())) found.mobile = 'Enter a valid mobile number.';
    if (v.email.trim() && !EMAIL.test(v.email.trim())) found.email = 'Enter a valid email.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setError(null);
    const body = { name: v.name.trim(), relationship: v.relationship, gender: v.gender || null, dateOfBirth: v.dateOfBirth || null, mobile: v.mobile.trim() || null, email: v.email.trim() || null, customerId: v.customerId || null, notes: v.notes.trim() || null };
    try {
      const res = member ? await api.put(`/v1/app/family-groups/${groupId}/members/${member._id}`, body) : await api.post(`/v1/app/family-groups/${groupId}/members`, body);
      onSaved(res.data.data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the member.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title={member ? 'Edit member' : 'Add member'} description="A family member of this household. This does not change who is insured on any policy, and they don’t need to be a customer."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="member-form" isLoading={saving}>{member ? 'Save member' : 'Add member'}</Button></>}>
      <form id="member-form" onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {can('customers.read') && (
          <div className="sm:col-span-2 space-y-2">
            <FieldLabel htmlFor="m-customer-search" optional>Existing customer</FieldLabel>
            <input id="m-customer-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search customers by name or mobile" className={select} />
            <SearchSelect
              id="m-customer"
              aria-label="Existing customer (optional)"
              className="w-full"
              value={v.customerId}
              onChange={chooseCustomer}
              clearable
              emptyText="No customer matches"
              options={[
                { value: '', label: 'Not a customer / not linked' },
                ...(linked && !customers.some((c) => c._id === linked._id) ? [{ value: linked._id, label: `${linked.name}${linked.phone ? ` (${linked.phone})` : ''}` }] : []),
                ...customers.map((c) => ({ value: c._id, label: `${c.name} (${c.phone})` })),
              ]}
            />
          </div>
        )}
        <Input label="Full name *" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errors.name} maxLength={120} />
        <div>
          <FieldLabel htmlFor="m-rel" required>Relationship</FieldLabel>
          <Dropdown id="m-rel" className={select} value={v.relationship} onChange={(e) => setV({ ...v, relationship: e.target.value })} aria-invalid={!!errors.relationship}>
            <option value="">Choose…</option>
            {relationshipOptions(member?.relationship).map((r) => <option key={r} value={r}>{r}</option>)}
          </Dropdown>
          {errors.relationship && <p className="mt-1 text-xs text-rose-600 font-medium">{errors.relationship}</p>}
        </div>
        <div>
          <label htmlFor="m-gender" className={label}>Gender</label>
          <Dropdown id="m-gender" className={select} value={v.gender} onChange={(e) => setV({ ...v, gender: e.target.value })}>
            <option value="">Choose…</option>
            {['Male', 'Female', 'Other'].map((g) => <option key={g} value={g}>{g}</option>)}
          </Dropdown>
        </div>
        <DatePicker label="Date of birth" max={todayISO()} value={v.dateOfBirth} onChange={(d) => setV({ ...v, dateOfBirth: d })} error={errors.dateOfBirth} />
        <Input label="Mobile" inputMode="tel" value={v.mobile} onChange={(e) => setV({ ...v, mobile: e.target.value })} error={errors.mobile} maxLength={20} />
        <Input label="Email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} error={errors.email} maxLength={120} />
        <div className="sm:col-span-2"><label htmlFor="m-notes" className={label}>Notes</label><textarea id="m-notes" rows={2} maxLength={500} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} className={textarea} /></div>
        {error && <p role="alert" className="sm:col-span-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
};
