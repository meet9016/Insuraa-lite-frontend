/**
 * Requests to the agency (/customer/requests): profile changes and family changes. Nothing changes
 * until the agency approves (GET/POST /requests, POST /requests/:id/cancel).
 *
 * ?new=profile_update | family_add | family_remove | relationship_correction [&group=&member=] opens
 * the form directly (used by the Family and Profile pages).
 */
'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Inbox, Plus } from 'lucide-react';
import { capi, unwrap } from '../../../../lib/customerApi';
import { CustomerProfile, CustomerRequestItem, FamilyGroup, fmtDate, fmtDateTime, RELATIONSHIPS, REQUEST_TYPE_LABEL } from '../../../../lib/customerTypes';
import { Async, List, PageTitle, Panel, Status, useCustomerData } from '../../../../components/customer/kit';
import { Button } from '../../../../components/ui/Button';
import { Input, Textarea } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Modal } from '../../../../components/ui/Modal';
import { EmptyState, ErrorState } from '../../../../components/ui/States';
import { useToast } from '../../../../components/ui/Toast';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../../../lib/api';

type ReqType = CustomerRequestItem['type'];
const TYPES = Object.keys(REQUEST_TYPE_LABEL) as ReqType[];
const GENDERS = ['Male', 'Female', 'Other'];
const today = () => new Date().toISOString().slice(0, 10);

/** What a request asks for, in one line. */
const summary = (r: CustomerRequestItem, groups: FamilyGroup[]) => {
  const p = r.payload ?? {};
  const memberName = groups.flatMap((g) => g.members).find((m) => m.id === r.memberId)?.name ?? 'a member';
  if (r.type === 'family_add') return `${p.name} (${p.relationship})`;
  if (r.type === 'family_remove') return memberName;
  if (r.type === 'relationship_correction') return `${memberName} → ${p.relationship}`;
  const changed = Object.keys(p).map((k) => (k === 'dateOfBirth' ? 'date of birth' : k === 'address' ? 'address' : k));
  return `Change ${changed.join(', ')}`;
};

const RequestForm = ({ initial, groups, onClose, onSent }: { initial: { type: ReqType; group?: string; member?: string }; groups: FamilyGroup[]; onClose: () => void; onSent: () => void }) => {
  const toast = useToast();
  const [type, setType] = useState<ReqType>(initial.type);
  const [group, setGroup] = useState(initial.group || groups[0]?.id || '');
  const [member, setMember] = useState(initial.member ?? '');
  const [f, setF] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    if (type === 'profile_update' && !profile) unwrap<CustomerProfile>(capi.get('/profile')).then(setProfile).catch(() => undefined);
  }, [type, profile]);

  const members = groups.find((g) => g.id === group)?.members.filter((m) => !m.isMe) ?? [];

  const body = (): Record<string, unknown> | string => {
    const n = note.trim() ? { note: note.trim() } : {};
    if (type === 'profile_update') {
      const payload: Record<string, unknown> = {};
      const changed = (k: string, cur?: string | null) => f[k]?.trim() && f[k].trim() !== (cur ?? '');
      if (changed('name', profile?.name)) payload.name = f.name.trim();
      if (changed('email', profile?.email)) payload.email = f.email.trim();
      if (changed('phone', profile?.phone)) payload.phone = f.phone.trim();
      if (f.dateOfBirth && f.dateOfBirth !== profile?.dateOfBirth) payload.dateOfBirth = f.dateOfBirth;
      if (f.gender && f.gender !== profile?.gender) payload.gender = f.gender;
      const address = Object.fromEntries((['street', 'city', 'state', 'zipCode'] as const).filter((k) => f[k]?.trim()).map((k) => [k, f[k].trim()]));
      if (Object.keys(address).length) payload.address = address;
      if (!Object.keys(payload).length) return 'Change at least one detail.';
      return { type, payload, ...n };
    }
    if (type === 'family_add') {
      if ((f.name ?? '').trim().length < 2 || !f.relationship) return 'Enter the name and the relationship.';
      return { type, ...(group ? { familyGroupId: group } : {}), payload: { name: f.name.trim(), relationship: f.relationship, ...(f.gender ? { gender: f.gender } : {}), ...(f.dateOfBirth ? { dateOfBirth: f.dateOfBirth } : {}) }, ...n };
    }
    if (!group || !member) return 'Choose the family member.';
    if (type === 'family_remove') return { type, familyGroupId: group, memberId: member, ...n };
    if (!f.relationship) return 'Choose the correct relationship.';
    return { type, familyGroupId: group, memberId: member, payload: { relationship: f.relationship }, ...n };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = body();
    if (typeof b === 'string') return setError(b);
    setBusy(true);
    setError(null);
    try {
      await capi.post('/requests', b);
      toast.success('Request sent. Your agency will review it.');
      onSent();
    } catch (err) {
      setError(getErrorMessage(err, 'Your request could not be sent.'));
      setBusy(false);
    }
  };

  const groupSelect = groups.length > 1 && <Select label="Family group" value={group} onChange={(e) => { setGroup(e.target.value); setMember(''); }} options={groups.map((g) => ({ value: g.id, label: g.name }))} />;

  return (
    <Modal isOpen onClose={onClose} busy={busy} size="lg" title="New request" description="Nothing changes until your agency approves.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorState message={error} compact />}
        <Select label="What would you like to change?" value={type} onChange={(e) => { setType(e.target.value as ReqType); setF({}); setError(null); }} options={TYPES.filter((t) => t === 'profile_update' || groups.length || t === 'family_add').map((t) => ({ value: t, label: REQUEST_TYPE_LABEL[t] }))} />

        {type === 'profile_update' && (
          <>
            <p className="text-[12.5px] text-slate-500">Fill in only what should change.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Name" placeholder={profile?.name ?? ''} value={f.name ?? ''} onChange={set('name')} maxLength={120} />
              <Input label="Email" type="email" placeholder={profile?.email ?? ''} value={f.email ?? ''} onChange={set('email')} />
              <Input label="Mobile" inputMode="tel" placeholder={profile?.phone ?? ''} value={f.phone ?? ''} onChange={set('phone')} />
              <Input label="Date of birth" type="date" max={today()} value={f.dateOfBirth ?? ''} onChange={set('dateOfBirth')} />
              <Select label="Gender" placeholder="No change" value={f.gender ?? ''} onChange={set('gender')} options={GENDERS.map((g) => ({ value: g, label: g }))} />
              <Input label="Street" placeholder={profile?.address?.street ?? ''} value={f.street ?? ''} onChange={set('street')} maxLength={200} />
              <Input label="City" placeholder={profile?.address?.city ?? ''} value={f.city ?? ''} onChange={set('city')} maxLength={80} />
              <Input label="State" placeholder={profile?.address?.state ?? ''} value={f.state ?? ''} onChange={set('state')} maxLength={80} />
              <Input label="PIN code" inputMode="numeric" maxLength={6} placeholder={profile?.address?.zipCode ?? ''} value={f.zipCode ?? ''} onChange={set('zipCode')} />
            </div>
          </>
        )}

        {type === 'family_add' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {groupSelect}
            <Input label="Name *" value={f.name ?? ''} onChange={set('name')} maxLength={120} />
            <Select label="Relationship to you" required placeholder="Choose" value={f.relationship ?? ''} onChange={set('relationship')} options={RELATIONSHIPS.map((r) => ({ value: r, label: r }))} />
            <Select label="Gender" placeholder="Choose" value={f.gender ?? ''} onChange={set('gender')} options={GENDERS.map((g) => ({ value: g, label: g }))} />
            <Input label="Date of birth" type="date" max={today()} value={f.dateOfBirth ?? ''} onChange={set('dateOfBirth')} />
          </div>
        )}

        {(type === 'family_remove' || type === 'relationship_correction') && (
          <div className="grid gap-3 sm:grid-cols-2">
            {groupSelect}
            <Select label="Family member" required placeholder="Choose" value={member} onChange={(e) => setMember(e.target.value)} options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.relationship})` }))} />
            {type === 'relationship_correction' && <Select label="Correct relationship" required placeholder="Choose" value={f.relationship ?? ''} onChange={set('relationship')} options={RELATIONSHIPS.map((r) => ({ value: r, label: r }))} />}
          </div>
        )}

        <Textarea label="Message to your agency" optional rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" isLoading={busy}>Send request</Button>
        </div>
      </form>
    </Modal>
  );
};

function Requests() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const confirm = useConfirm();
  const q = useCustomerData(() => unwrap<CustomerRequestItem[]>(capi.get('/requests')));
  const fam = useCustomerData(() => unwrap<FamilyGroup[]>(capi.get('/family')));
  const asked = params.get('new') as ReqType | null;
  const [form, setForm] = useState<{ type: ReqType; group?: string; member?: string } | null>(null);

  useEffect(() => {
    if (asked && TYPES.includes(asked)) setForm({ type: asked, group: params.get('group') ?? undefined, member: params.get('member') ?? undefined });
  }, [asked, params]);

  const close = () => {
    setForm(null);
    if (asked) router.replace(pathname);
  };

  const cancel = (r: CustomerRequestItem) =>
    confirm({ title: 'Cancel this request?', confirmLabel: 'Cancel request', cancelLabel: 'Keep it', action: async () => { await capi.post(`/requests/${r.id}/cancel`); toast.success('Request cancelled.'); q.reload(); } });

  return (
    <>
      <PageTitle title="My requests" subtitle="Changes you asked your agency to make." action={<Button onClick={() => setForm({ type: 'profile_update' })}><Plus className="mr-2 h-4 w-4" />New request</Button>} />
      <Async q={q}>
        {(rows) => (
          <Panel flush>
            <List empty={<EmptyState icon={Inbox} title="No requests yet" description="Need to update your details or family? Send a request and your agency will review it." />}>
              {rows.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-slate-900">{REQUEST_TYPE_LABEL[r.type] ?? 'Request'}</p>
                    <p className="truncate text-[12.5px] text-slate-500">{summary(r, fam.data ?? [])} · Sent {fmtDate(r.createdAt)}</p>
                    {r.decision?.reason && <p className="mt-1 text-[12.5px] text-slate-600">Agency’s reply: {r.decision.reason}</p>}
                    {r.decision && !r.decision.reason && <p className="mt-1 text-[12px] text-slate-500">Decided by {r.decision.by} · {fmtDateTime(r.decision.at)}</p>}
                  </div>
                  <Status s={r.status} label={r.status === 'Rejected' ? 'Not approved' : undefined} />
                  {r.status === 'Pending' && <Button size="sm" variant="ghost" onClick={() => cancel(r)}>Cancel</Button>}
                </div>
              ))}
            </List>
          </Panel>
        )}
      </Async>
      {form && fam.data && <RequestForm initial={form} groups={fam.data} onClose={close} onSent={() => { close(); q.reload(); }} />}
    </>
  );
}

export default function CustomerRequestsPage() {
  return (
    <Suspense>
      <Requests />
    </Suspense>
  );
}
