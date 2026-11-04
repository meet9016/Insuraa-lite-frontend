/**
 * Create Family, in three steps:
 *   1. Family: the household's own name ("Kapadia's Family") and contact details.
 *   2. Members: search customers by name or mobile and add them; the app then suggests people
 *      linked to them (insured persons on their policies, customers sharing their mobile or email:
 *      POST /v1/app/family-groups/people-suggestions) and their policies not in a family yet.
 *      People who are not customers can be added by name.
 *   3. Review: each member's relationship (to the member marked Self), the primary contact, and the
 *      policies to link. Create sends one POST /v1/app/family-groups (members, primary member,
 *      policyIds); nothing is saved before that.
 * `proposal` (an auto-detected household) or `seed` (a policy being reviewed) pre-fills it.
 * Suggestions are never added on their own: the user adds each one.
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search, Sparkles, Trash2, UserPlus } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { FamilyGroup, GroupSuggestions, HouseholdProposal, MEMBER_RELATIONSHIPS, Relationship } from '../../types';
import { cn } from '../../lib/utils';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { GroupFields, GroupValues, checkGroup, emptyGroup, groupBody, useCustomerSearch } from './FamilyGroupForms';

export interface DraftMember {
  key: string;
  name: string;
  relationship: Relationship | '';
  gender: string | null;
  dateOfBirth: string | null;
  mobile: string | null;
  email: string | null;
  customerId: string | null;
  source: string;
}
export interface WizardSeed {
  name?: string;
  members?: DraftMember[];
  policies?: { id: string; label: string }[];
  mobile?: string;
}

const control = 'w-full h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-900';
const confidenceTone = { High: 'success', Medium: 'warning', Low: 'neutral' } as const;
let seq = 0;
const nextKey = () => `m${++seq}`;
/** A suggested relationship the user still has to choose ("Spouse": Husband or Wife; "Other": unknown). */
const offered = (r?: Relationship | null): Relationship | '' => (r && r !== 'Spouse' && r !== 'Other' ? r : '');

export const fromProposal = (p: HouseholdProposal): WizardSeed => ({
  name: p.suggestedName,
  members: [
    ...p.customers.map((c) => ({ key: nextKey(), name: c.name, relationship: '' as const, gender: null, dateOfBirth: null, mobile: c.phone, email: c.email, customerId: c.id, source: 'Customer' })),
    ...p.people.map((x) => ({ key: nextKey(), name: x.name, relationship: offered(x.relationship), gender: x.gender, dateOfBirth: x.dateOfBirth, mobile: null, email: null, customerId: null, source: x.source })),
  ],
  policies: p.policies.map((x) => ({ id: x.id, label: `${x.policyNumber} · ${x.type}${x.customerName ? ` · ${x.customerName}` : ''}` })),
});

export const CreateFamilyWizard: React.FC<{ isOpen: boolean; seed?: WizardSeed | null; onClose: () => void; onCreated: (g: FamilyGroup) => void }> = ({ isOpen, seed, onClose, onCreated }) => {
  const { can } = useAuth();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<GroupValues>(emptyGroup);
  const [errors, setErrors] = useState<Partial<Record<keyof GroupValues, string>>>({});
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [primary, setPrimary] = useState<string | null>(null);
  const [policies, setPolicies] = useState<{ id: string; label: string; checked: boolean }[]>([]);
  const [query, setQuery] = useState('');
  const [extraName, setExtraName] = useState('');
  const [suggest, setSuggest] = useState<GroupSuggestions | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const customers = useCustomerSearch(query, isOpen && step === 2 && can('customers.read'));

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setValues({ ...emptyGroup, name: seed?.name ?? '', primaryContactMobile: seed?.mobile ?? '' });
    setErrors({});
    setMembers(seed?.members ?? []);
    setPrimary(null);
    setPolicies((seed?.policies ?? []).map((p) => ({ ...p, checked: true })));
    setQuery('');
    setExtraName('');
    setSuggest(null);
    setError(null);
  }, [isOpen, seed]);

  // Suggestions for the customers chosen so far.
  const customerIds = useMemo(() => members.map((m) => m.customerId).filter((c): c is string => !!c), [members]);
  const idsKey = customerIds.join(',');
  useEffect(() => {
    if (!isOpen || !customerIds.length) return setSuggest(null);
    api.post('/v1/app/family-groups/people-suggestions', { customerIds }).then((r) => setSuggest(r.data.data), () => setSuggest(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, idsKey]);

  const sameName = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');
  const already = (name: string, customerId?: string | null) => members.some((m) => (customerId && m.customerId === customerId) || sameName(m.name, name));
  const add = (m: Omit<DraftMember, 'key'>) => {
    if (already(m.name, m.customerId)) return;
    setMembers((list) => [...list, { ...m, key: nextKey() }]);
  };
  const remove = (key: string) => {
    setMembers((list) => list.filter((m) => m.key !== key));
    if (primary === key) setPrimary(null);
  };
  const setRel = (key: string, relationship: Relationship | '') => setMembers((list) => list.map((m) => (m.key === key ? { ...m, relationship } : m)));
  const addPolicy = (id: string, label: string) => setPolicies((list) => (list.some((p) => p.id === id) ? list : [...list, { id, label, checked: true }]));

  const peopleShown = (suggest?.people ?? []).filter((p) => !already(p.name, p.customerId));
  const policiesShown = (suggest?.policies ?? []).filter((p) => !policies.some((x) => x.id === p._id));

  const goMembers = () => {
    const found = checkGroup(values);
    setErrors(found);
    if (!Object.keys(found).length) setStep(2);
  };
  const missingRel = members.some((m) => !m.relationship);
  const selfCount = members.filter((m) => m.relationship === 'Self').length;

  const create = async () => {
    if (missingRel) return setError('Choose the relationship of every member.');
    if (selfCount > 1) return setError('Only one member can be marked Self.');
    setSaving(true);
    setError(null);
    const primaryIndex = primary ? members.findIndex((m) => m.key === primary) : -1;
    try {
      const res = await api.post('/v1/app/family-groups', {
        ...groupBody(values),
        members: members.map((m) => ({ name: m.name, relationship: m.relationship, gender: m.gender || null, dateOfBirth: m.dateOfBirth || null, mobile: m.mobile || null, email: m.email || null, customerId: m.customerId })),
        ...(primaryIndex >= 0 ? { primaryMemberIndex: primaryIndex } : {}),
        policyIds: policies.filter((p) => p.checked).map((p) => p.id),
      });
      onCreated(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create the family.'));
    } finally {
      setSaving(false);
    }
  };

  const steps = ['Family', 'Members', 'Review'];
  const footer = (
    <>
      {step > 1 && <Button variant="outline" className="mr-auto" onClick={() => setStep(step - 1)} disabled={saving}>Back</Button>}
      <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
      {step === 1 && <Button onClick={goMembers}>Next: members</Button>}
      {step === 2 && <Button onClick={() => { setError(null); setStep(3); }}>Next: review{members.length ? ` (${members.length})` : ''}</Button>}
      {step === 3 && <Button isLoading={saving} onClick={create}><Check className="w-4 h-4 mr-1.5" />Create family</Button>}
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} busy={saving} size="2xl" title="Create family" description="A household can hold policies with different policyholders, insurers and mobile numbers." footer={footer}>
      <ol className="mb-5 flex items-center gap-2 text-[12.5px] font-semibold" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-2', i + 1 === step ? 'text-primary-700' : i + 1 < step ? 'text-slate-700' : 'text-slate-400')} aria-current={i + 1 === step ? 'step' : undefined}>
            <span className={cn('grid h-6 w-6 place-items-center rounded-full text-[12px]', i + 1 === step ? 'bg-primary-600 text-white' : i + 1 < step ? 'bg-slate-200 text-slate-700' : 'bg-slate-100 text-slate-400')}>{i + 1}</span>
            {s}
            {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-slate-200" />}
          </li>
        ))}
      </ol>

      {step === 1 && <GroupFields values={values} onChange={setValues} errors={errors} />}

      {step === 2 && (
        <div className="space-y-5">
          <section className="space-y-2">
            <h3 className="text-[13.5px] font-semibold text-slate-900">Selected members ({members.length})</h3>
            {members.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-900/[0.15] p-4 text-center text-[13px] text-slate-500">Search a customer below to start. Suggestions appear once a customer is added.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {members.map((m) => (
                  <li key={m.key} className="inline-flex items-center gap-2 rounded-full border border-slate-900/[0.1] bg-white py-1 pl-3 pr-1 text-[13px]">
                    <span className="font-semibold text-slate-900">{m.name}</span>
                    {m.relationship && <span className="text-slate-500">{m.relationship}</span>}
                    <button type="button" aria-label={`Remove ${m.name}`} onClick={() => remove(m.key)} className="grid h-6 w-6 place-items-center rounded-full text-slate-500 hover:bg-slate-100"><Trash2 className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(peopleShown.length > 0 || policiesShown.length > 0) && (
            <section className="space-y-2 rounded-xl border border-primary-200 bg-primary-50/50 p-4">
              <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900"><Sparkles className="w-4 h-4 text-primary-600" />Suggested for this family</h3>
              <ul className="space-y-2">
                {peopleShown.map((p) => (
                  <li key={(p.customerId ?? '') + p.name} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-white p-3">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-slate-900">{p.name} <Badge variant={confidenceTone[p.confidence]}>{p.confidence} confidence</Badge></p>
                      <ul className="mt-1 list-disc pl-4 text-[12.5px] text-slate-600">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => add({ name: p.name, relationship: offered(p.relationship), gender: p.gender, dateOfBirth: p.dateOfBirth, mobile: p.mobile, email: p.email, customerId: p.customerId, source: p.reasons[0] ?? 'Suggested' })}><UserPlus className="w-4 h-4 mr-1" />Add</Button>
                  </li>
                ))}
                {policiesShown.map((p) => (
                  <li key={p._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3">
                    <p className="text-[13px] text-slate-700"><span className="font-mono font-semibold text-slate-900">{p.policyNumber}</span> · {p.type} · {p.insurer}{p.customerName ? ` · ${p.customerName}` : ''}<span className="block text-[12.5px] text-slate-500">{p.reason}</span></p>
                    <Button size="sm" variant="outline" onClick={() => addPolicy(p._id, `${p.policyNumber} · ${p.type}${p.customerName ? ` · ${p.customerName}` : ''}`)}><Plus className="w-4 h-4 mr-1" />Link policy</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {can('customers.read') && (
            <section className="space-y-2">
              <h3 className="text-[13.5px] font-semibold text-slate-900">Add a customer</h3>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input aria-label="Search customers" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search customer by name or mobile" className={cn(control, 'pl-9')} />
              </div>
              <ul className="max-h-52 overflow-y-auto divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08]">
                {customers.length === 0 && <li className="p-3 text-center text-[13px] text-slate-500">No customers found.</li>}
                {customers.map((c) => {
                  const added = already(c.name, c._id);
                  return (
                    <li key={c._id} className="flex items-center justify-between gap-2 px-3 py-2 text-[13.5px]">
                      <span className="min-w-0 truncate"><span className="font-semibold text-slate-900">{c.name}</span> <span className="text-slate-500">· {c.phone}{c.email ? ` · ${c.email}` : ''}</span></span>
                      <Button size="sm" variant="outline" disabled={added} onClick={() => add({ name: c.name, relationship: '', gender: c.gender ?? null, dateOfBirth: c.dateOfBirth ? c.dateOfBirth.slice(0, 10) : null, mobile: c.phone, email: c.email ?? null, customerId: c._id, source: 'Customer' })}>{added ? 'Added' : 'Add'}</Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-[13.5px] font-semibold text-slate-900">Add someone who isn’t a customer</h3>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (extraName.trim().length >= 2) { add({ name: extraName.trim(), relationship: '', gender: null, dateOfBirth: null, mobile: null, email: null, customerId: null, source: 'Added by hand' }); setExtraName(''); } }}>
              <input aria-label="Name" value={extraName} onChange={(e) => setExtraName(e.target.value)} placeholder="Full name, e.g. Rajesh Kapadia" maxLength={120} className={control} />
              <Button type="submit" variant="outline" disabled={extraName.trim().length < 2}><Plus className="w-4 h-4 mr-1" />Add</Button>
            </form>
          </section>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <div className="rounded-xl bg-slate-100/70 p-3 text-[13.5px]"><span className="text-slate-500">Family: </span><span className="font-semibold text-slate-900">{values.name}</span>{values.primaryContactMobile && <span className="text-slate-500"> · {values.primaryContactMobile}</span>}</div>
          {members.length === 0 ? (
            <p className="text-[13px] text-slate-600">No members yet. You can create the family now and add members later.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-900/[0.08]">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-slate-100/70 text-slate-500 font-semibold">
                  <tr><th className="py-2 px-3">Member</th><th className="py-2 px-3">Relationship (to Self) *</th><th className="py-2 px-3">Primary contact</th><th className="py-2 px-3" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.06]">
                  {members.map((m) => (
                    <tr key={m.key}>
                      <td className="py-2 px-3"><span className="font-semibold text-slate-900">{m.name}</span><span className="block text-[12px] text-slate-500">{m.customerId ? 'Customer' : 'Not a customer'}{m.mobile ? ` · ${m.mobile}` : ''}</span></td>
                      <td className="py-2 px-3">
                        <select aria-label={`Relationship of ${m.name}`} value={m.relationship} onChange={(e) => setRel(m.key, e.target.value as Relationship)} className={cn(control, 'h-9', !m.relationship && 'border-amber-400')}>
                          <option value="">Choose…</option>
                          {MEMBER_RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </td>
                      <td className="py-2 px-3"><input type="radio" name="primary-member" aria-label={`${m.name} is the primary contact`} checked={primary === m.key} onChange={() => setPrimary(m.key)} /></td>
                      <td className="py-2 px-3 text-right"><button type="button" onClick={() => remove(m.key)} className="text-[12.5px] font-semibold text-rose-700 hover:underline">Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selfCount > 1 && <p className="text-[12.5px] font-semibold text-rose-700">Only one member can be Self: relationships are counted from that person.</p>}
          {policies.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13.5px] font-semibold text-slate-900">Policies to link</h3>
              <ul className="space-y-1.5">
                {policies.map((p) => (
                  <li key={p.id}><label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={p.checked} onChange={(e) => setPolicies((list) => list.map((x) => (x.id === p.id ? { ...x, checked: e.target.checked } : x)))} />{p.label}</label></li>
                ))}
              </ul>
              <p className="text-[12.5px] text-slate-500">Linking a policy doesn’t change its policyholder, insured persons or nominee.</p>
            </section>
          )}
          {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        </div>
      )}
    </Modal>
  );
};
