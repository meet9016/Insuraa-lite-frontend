/**
 * Add / edit a customer (POST /v1/app/customers, PATCH /v1/app/customers/:id).
 *
 * - While the name, mobile or email are typed, possible existing customers are looked up
 *   (POST /customers/check-duplicates) and listed with the reasons; saving a new customer that has a
 *   High-confidence match asks to confirm first. Nothing is merged here.
 * - A masked mobile (as printed on a PDF, e.g. XXXXXX5365) is accepted; on edit, a masked number
 *   never replaces a full one (the backend keeps the full number).
 * - Editing changes the customer record only: insured persons and nominees on policies are not
 *   touched. An agent can't rename a company customer (canRename false: the backend refuses too).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { Customer, DuplicateCandidate } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import { field } from '../../lib/ui';
import { Dropdown } from '../ui/Dropdown';

interface Values {
  name: string;
  phone: string;
  email: string;
  pan: string;
  gender: string;
  dateOfBirth: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
  status: string;
  notes: string;
}
const fromCustomer = (c?: Customer | null): Values => ({
  name: c?.name ?? '',
  phone: c?.phone ?? '',
  email: c?.email ?? '',
  pan: c?.pan ?? '',
  gender: c?.gender ?? '',
  dateOfBirth: c?.dateOfBirth ? c.dateOfBirth.slice(0, 10) : '',
  street: c?.address?.street ?? '',
  city: c?.address?.city ?? '',
  state: c?.address?.state ?? '',
  zipCode: c?.address?.zipCode ?? '',
  status: c?.status ?? 'Active',
  notes: c?.notes ?? '',
});

const MOBILE = /^[0-9xX*+\-\s]{7,20}$/;
const select = field;

export const CustomerFormModal: React.FC<{ isOpen: boolean; customer?: Customer | null; canRename?: boolean; onClose: () => void; onSaved: (c: Customer) => void }> = ({ isOpen, customer, canRename = true, onClose, onSaved }) => {
  const editing = !!customer;
  const [v, setV] = useState<Values>(fromCustomer(customer));
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<DuplicateCandidate[]>([]);
  const [confirmDup, setConfirmDup] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setV(fromCustomer(customer));
    setErrors({});
    setError(null);
    setDups([]);
    setConfirmDup(false);
  }, [isOpen, customer]);

  // Possible existing customers for the details being typed (new customers only).
  useEffect(() => {
    if (!isOpen || editing || (v.name.trim().length < 3 && v.phone.replace(/\D/g, '').length < 4 && !v.email.includes('@'))) return setDups([]);
    const t = setTimeout(() => {
      api.post('/v1/app/customers/check-duplicates', { name: v.name.trim() || undefined, phone: v.phone.trim() || undefined, email: v.email.trim() || undefined, dateOfBirth: v.dateOfBirth || undefined }).then(
        (r) => setDups(r.data.data),
        () => setDups([])
      );
    }, 400);
    return () => clearTimeout(t);
  }, [isOpen, editing, v.name, v.phone, v.email, v.dateOfBirth]);

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: Partial<Record<keyof Values, string>> = {};
    if (v.name.trim().length < 2) found.name = 'Enter the name.';
    if (!MOBILE.test(v.phone.trim()) || v.phone.replace(/\D/g, '').length < 4) found.phone = 'Enter a mobile number (a masked one from a PDF is fine).';
    if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) found.email = 'Enter a valid email or leave it empty.';
    if (v.pan.trim() && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(v.pan.trim())) found.pan = 'Enter a valid PAN (e.g. ABCDE1234F) or leave it empty.';
    if (v.dateOfBirth && v.dateOfBirth > new Date().toISOString().slice(0, 10)) found.dateOfBirth = 'Date of birth is in the future.';
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!editing && dups.some((d) => d.confidence === 'High') && !confirmDup) {
      setConfirmDup(true);
      return;
    }
    setSaving(true);
    setError(null);
    const address = { street: v.street.trim(), city: v.city.trim(), state: v.state.trim(), zipCode: v.zipCode.trim() };
    const body: Record<string, unknown> = {
      ...(canRename || !editing ? { name: v.name.trim() } : {}),
      phone: v.phone.trim(),
      email: v.email.trim(),
      ...(v.pan.trim() ? { pan: v.pan.trim().toUpperCase() } : {}),
      ...(v.gender ? { gender: v.gender } : {}),
      ...(v.dateOfBirth ? { dateOfBirth: v.dateOfBirth } : {}),
      address,
      ...(canRename || !editing ? { status: v.status } : {}),
      notes: v.notes.trim(),
    };
    if (!editing && !v.email.trim()) delete body.email;
    try {
      const res = editing ? await api.patch(`/v1/app/customers/${customer!._id}`, body) : await api.post('/v1/app/customers', body);
      onSaved(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the customer.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="xl" title={editing ? `Edit ${customer!.name}` : 'Add customer'} description={editing ? 'Changes the customer record only; insured persons and nominees on policies stay as they are.' : 'A customer can hold any number of policies.'}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="customer-form" isLoading={saving}>{confirmDup ? 'Save anyway' : editing ? 'Save' : 'Add customer'}</Button></>}>
      <form id="customer-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <Input id="cf-name" label="Full name *" value={v.name} onChange={set('name')} error={errors.name} maxLength={120} disabled={editing && !canRename} helperText={editing && !canRename ? 'Only your company can rename this customer.' : editing ? 'Renaming changes the policyholder name shown on this customer’s policies.' : undefined} />
          </div>
          <Input id="cf-phone" label="Mobile *" inputMode="tel" value={v.phone} onChange={set('phone')} error={errors.phone} maxLength={20} placeholder="9876543210" />
          <Input id="cf-email" label="Email (optional)" type="email" value={v.email} onChange={set('email')} error={errors.email} maxLength={120} />
          <Input id="cf-pan" label="PAN (optional)" value={v.pan} onChange={(e) => setV((x) => ({ ...x, pan: e.target.value.toUpperCase() }))} error={errors.pan} maxLength={10} placeholder="ABCDE1234F" className="uppercase tracking-wide" />
          <div className="space-y-1.5">
            <label htmlFor="cf-gender" className="block text-[13px] font-semibold text-slate-600">Gender</label>
            <Dropdown id="cf-gender" className={select} value={v.gender} onChange={set('gender')}><option value="">—</option>{['Male', 'Female', 'Other'].map((g) => <option key={g}>{g}</option>)}</Dropdown>
          </div>
          <Input id="cf-dob" label="Date of birth" type="date" value={v.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} max={new Date().toISOString().slice(0, 10)} />
          <div className="sm:col-span-2"><Input id="cf-street" label="Address" value={v.street} onChange={set('street')} maxLength={200} /></div>
          <Input id="cf-city" label="City" value={v.city} onChange={set('city')} maxLength={80} />
          <Input id="cf-state" label="State" value={v.state} onChange={set('state')} maxLength={80} />
          <Input id="cf-zip" label="PIN code" inputMode="numeric" value={v.zipCode} onChange={set('zipCode')} maxLength={10} />
          <div className="space-y-1.5">
            <label htmlFor="cf-status" className="block text-[13px] font-semibold text-slate-600">Status</label>
            <Dropdown id="cf-status" className={select} value={v.status} onChange={set('status')} disabled={editing && !canRename}>{['Active', 'Lead', 'Inactive'].map((s) => <option key={s}>{s}</option>)}</Dropdown>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="cf-notes" className="block text-[13px] font-semibold text-slate-600">Notes</label>
            <textarea id="cf-notes" rows={2} maxLength={1000} value={v.notes} onChange={set('notes')} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 py-2 text-[13.5px] text-slate-900" />
          </div>
        </div>
        {dups.length > 0 && (
          <div className={`rounded-xl border p-3 text-[13px] ${confirmDup ? 'border-amber-300 bg-amber-50' : 'border-slate-900/[0.08] bg-slate-50'}`} role={confirmDup ? 'alert' : undefined}>
            <p className="flex items-center gap-2 font-semibold text-slate-900"><AlertTriangle className="w-4 h-4 text-amber-600" />{confirmDup ? 'This person may already be a customer. Save anyway?' : 'Possible existing customers'}</p>
            <ul className="mt-2 space-y-1.5">
              {dups.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/customers/${d.id}`} className="font-semibold text-primary-700 hover:underline" target="_blank">{d.name}</Link>
                  <span className="text-slate-500">{d.phone}{d.email ? ` · ${d.email}` : ''}</span>
                  <Badge variant={d.confidence === 'High' ? 'danger' : d.confidence === 'Medium' ? 'warning' : 'neutral'}>{d.confidence}</Badge>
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
