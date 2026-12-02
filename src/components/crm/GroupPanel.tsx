/**
 * The customer's group on Customer 360: its code and type, every member (with their policies and
 * renewals), the combined portfolio, and the actions to create, join, change, rename or leave it
 * (familyGroups.manage). Nobody is ever grouped by surname: only the customer asked for moves.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Pencil, Plus, Shuffle, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Customer, FamilyGroup, MEMBER_RELATIONSHIPS } from '../../types';
import { GROUP_TYPES, GroupRef, GroupType, inr, RenewalRow } from '../../lib/crm';
import { cn, formatDate } from '../../lib/utils';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { SearchInput } from '../ui/SearchInput';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { StatusBadge } from '../ui/Badge';
import { useToast } from '../ui/Toast';
import { useCustomerSearch } from '../familyGroups/FamilyGroupForms';
import { CodeChip, Figures, Section, StageBadge } from './parts';

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => (
  <label className="flex items-start gap-2.5 text-[13.5px] text-slate-700">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary-600" />
    <span>{children}</span>
  </label>
);

const pill = (on: boolean) => cn('h-9 rounded-full border px-3 text-[13px] font-semibold', on ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-100');

/** Put a customer in an existing group (found by code, name or member) or a new one. */
export const AssignGroupModal = ({ customer, current, start = 'existing', onClose, onSaved }: { customer: { _id: string; name: string }; current?: GroupRef | null; start?: 'existing' | 'new'; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const { role } = useAuth();
  const [mode, setMode] = useState(start);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<FamilyGroup[] | null>(null);
  const [chosen, setChosen] = useState<FamilyGroup | null>(null);
  const [v, setV] = useState({ name: '', groupType: 'Family' as GroupType, code: '', relationship: start === 'new' ? 'Self' : 'Other', movePolicies: true });
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode !== 'existing') return;
    const t = setTimeout(() => {
      api.get('/v1/app/family-groups', { params: { limit: 20, ...(query.trim() ? { search: query.trim() } : {}) } }).then(
        (r) => setRows((r.data.data as FamilyGroup[]).filter((g) => g._id !== current?._id)),
        (err) => {
          setRows([]);
          setError(getErrorMessage(err, 'The groups could not be loaded.'));
        }
      );
    }, 250);
    return () => clearTimeout(t);
  }, [mode, query, current?._id]);

  const choose = (m: 'existing' | 'new') => {
    setMode(m);
    setError(null);
    setV((x) => ({ ...x, relationship: m === 'new' ? 'Self' : 'Other' }));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'existing' && !chosen) return setError('Choose a group from the list.');
    if (mode === 'new' && v.name.trim().length < 2) return setNameError('Enter the group name.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/v1/app/customers/${customer._id}/group`, {
        ...(mode === 'existing' ? { groupId: chosen!._id } : { newGroup: { name: v.name.trim(), groupType: v.groupType, ...(v.code.trim() ? { code: v.code.trim().toUpperCase() } : {}) } }),
        relationship: v.relationship,
        movePolicies: v.movePolicies,
      });
      toast.success(`${customer.name} is now in ${res.data.data.code ?? res.data.data.name}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The group could not be saved.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title={current ? 'Change group' : 'Add to a group'} description={current ? `${customer.name} leaves ${current.code ?? current.name}.` : customer.name}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="group-form" isLoading={saving}>{mode === 'new' ? 'Create group' : 'Add to group'}</Button></>}>
      <form id="group-form" onSubmit={save} noValidate className="space-y-4">
        <div className="flex gap-1.5" role="group" aria-label="Which group">
          <button type="button" aria-pressed={mode === 'existing'} className={pill(mode === 'existing')} onClick={() => choose('existing')}>Existing group</button>
          <button type="button" aria-pressed={mode === 'new'} className={pill(mode === 'new')} onClick={() => choose('new')}>New group</button>
        </div>
        {mode === 'existing' ? (
          <div className="space-y-2">
            <SearchInput aria-label="Search groups" value={query} onChange={setQuery} placeholder="Group code, name, member or mobile" />
            {rows === null ? <LoadingBlock lines={3} /> : rows.length === 0 ? <EmptyState icon={Users} title={query.trim() ? 'No group matches' : 'No other groups yet'} className="py-5" /> : (
              <ul role="listbox" aria-label="Groups" className="max-h-60 divide-y divide-slate-900/[0.06] overflow-y-auto rounded-xl border border-slate-900/[0.08]">
                {rows.map((g) => (
                  <li key={g._id} role="option" aria-selected={chosen?._id === g._id}>
                    <button type="button" onClick={() => { setChosen(g); setError(null); }} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px]', chosen?._id === g._id ? 'bg-primary-50' : 'hover:bg-slate-50')}>
                      <CodeChip code={g.code} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{g.name}</span><span className="block truncate text-slate-500">{g.members.map((m) => m.name).join(', ') || 'No members'}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Input label="Group name *" id="group-name" maxLength={120} value={v.name} onChange={(e) => { setNameError(undefined); setV({ ...v, name: e.target.value }); }} error={nameError} placeholder="e.g. Patel family, Patel Traders" /></div>
            <Select label="Type" id="group-type" value={v.groupType} onChange={(e) => setV({ ...v, groupType: e.target.value as GroupType })} options={GROUP_TYPES.map((t) => ({ value: t, label: t }))} />
            {role !== 'agent' && <Input label="Group code" id="group-code" optional maxLength={20} value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} helperText="Left empty, the next GRP number is used." />}
          </div>
        )}
        <Select label="Relationship in this group" id="group-relationship" value={v.relationship} onChange={(e) => setV({ ...v, relationship: e.target.value })} options={MEMBER_RELATIONSHIPS.map((r) => ({ value: r, label: r }))} />
        <Check checked={v.movePolicies} onChange={(movePolicies) => setV({ ...v, movePolicies })}>Also link this customer’s policies to the group</Check>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </form>
    </Modal>
  );
};

/** Find an existing customer (with what tells same names apart) and add them to this group. */
const AddMemberModal = ({ group, onClose, onSaved }: { group: FamilyGroup; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const rows = useCustomerSearch(query, true).filter((c) => !group.members.some((m) => m.customerId === c._id));
  const [chosen, setChosen] = useState<Customer | null>(null);
  const [relationship, setRelationship] = useState('Other');
  const [movePolicies, setMove] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!chosen) return setError('Choose a customer from the list.');
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/app/customers/${chosen._id}/group`, { groupId: group._id, relationship, movePolicies });
      toast.success(`${chosen.name} was added to ${group.code ?? group.name}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The customer could not be added.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title="Add existing customer" description={`${group.code ?? ''} ${group.name}. A customer who is in another group moves to this one.`}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button isLoading={saving} onClick={save}>Add to group</Button></>}>
      <div className="space-y-4">
        <SearchInput aria-label="Search customers" autoFocus value={query} onChange={setQuery} placeholder="Name, mobile, email or customer ID" />
        <ul role="listbox" aria-label="Customers" className="max-h-60 divide-y divide-slate-900/[0.06] overflow-y-auto rounded-xl border border-slate-900/[0.08]">
          {rows.length === 0 && <li className="p-4 text-center text-[13px] text-slate-500">No customer matches.</li>}
          {rows.map((c) => (
            <li key={c._id} role="option" aria-selected={chosen?._id === c._id}>
              <button type="button" onClick={() => { setChosen(c); setError(null); }} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px]', chosen?._id === c._id ? 'bg-primary-50' : 'hover:bg-slate-50')}>
                <CodeChip code={c.code} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{c.name}</span><span className="block truncate text-slate-500">{[c.phone, c.email].filter(Boolean).join(' · ')}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <Select label="Relationship in this group" id="member-relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)} options={MEMBER_RELATIONSHIPS.map((r) => ({ value: r, label: r }))} />
        <Check checked={movePolicies} onChange={setMove}>Also link this customer’s policies to the group</Check>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </div>
    </Modal>
  );
};

/** Name, type and (staff) code of a group. */
export const EditGroupModal = ({ group, onClose, onSaved }: { group: FamilyGroup; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const { role } = useAuth();
  const [v, setV] = useState({ name: group.name, groupType: group.groupType ?? 'Family', code: group.code ?? '' });
  const [errors, setErrors] = useState<{ name?: string; code?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = { ...(v.name.trim().length < 2 ? { name: 'Enter the group name.' } : {}), ...(/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(v.code) ? {} : { code: 'Use 2 to 20 letters, digits or dashes.' }) };
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await api.patch(`/v1/app/family-groups/${group._id}`, { name: v.name.trim(), groupType: v.groupType, ...(role !== 'agent' && v.code !== group.code ? { code: v.code } : {}) });
      toast.success('Group saved.');
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The group could not be saved.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} title="Edit group" footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="edit-group" isLoading={saving}>Save group</Button></>}>
      <form id="edit-group" onSubmit={save} noValidate className="space-y-4">
        <Input label="Group name *" id="edit-group-name" maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errors.name} />
        <Select label="Type" id="edit-group-type" value={v.groupType} onChange={(e) => setV({ ...v, groupType: e.target.value as GroupType })} options={GROUP_TYPES.map((t) => ({ value: t, label: t }))} />
        {role !== 'agent' && <Input label="Group code *" id="edit-group-code" maxLength={20} value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} error={errors.code} />}
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </form>
    </Modal>
  );
};

export const GroupPanel = ({ customer, group: ref, refresh = 0, onChanged }: { customer: { _id: string; name: string }; group: GroupRef | null; refresh?: number; onChanged: () => void }) => {
  const { can } = useAuth();
  const toast = useToast();
  const manage = can('familyGroups.manage');
  const [group, setGroup] = useState<FamilyGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'join' | 'create' | 'member' | 'edit' | 'leave' | null>(null);
  const [unlink, setUnlink] = useState(true);
  const id = ref?._id;
  const load = useCallback(async () => {
    setError(null);
    if (!id) return setGroup(null);
    try {
      setGroup((await api.get(`/v1/app/family-groups/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'The group could not be loaded.'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load, refresh]);

  const dialogs = (
    <>
      {(dialog === 'join' || dialog === 'create') && <AssignGroupModal customer={customer} current={ref} start={dialog === 'create' ? 'new' : 'existing'} onClose={() => setDialog(null)} onSaved={onChanged} />}
      {dialog === 'member' && group && <AddMemberModal group={group} onClose={() => setDialog(null)} onSaved={onChanged} />}
      {dialog === 'edit' && group && <EditGroupModal group={group} onClose={() => setDialog(null)} onSaved={onChanged} />}
      <ConfirmDialog isOpen={dialog === 'leave'} title={`Remove ${customer.name} from this group?`} message="The customer and their policies are kept." confirmLabel="Remove from group" onClose={() => setDialog(null)}
        onConfirm={async () => { await api.delete(`/v1/app/customers/${customer._id}/group/${id}`, { params: { movePolicies: unlink } }); toast.success(`${customer.name} was removed from the group.`); onChanged(); }}>
        <Check checked={unlink} onChange={setUnlink}>Also unlink this customer’s policies from the group</Check>
      </ConfirmDialog>
    </>
  );

  if (!ref) {
    return (
      <Section title="Group" icon={Users}>
        <EmptyState icon={Users} title="Not in a group" description="Group customers who belong together, such as a family or a business, under one group code." action={manage ? <div className="flex flex-wrap justify-center gap-2"><Button size="sm" onClick={() => setDialog('create')}><Plus className="mr-1 h-3.5 w-3.5" />Create group</Button><Button size="sm" variant="outline" onClick={() => setDialog('join')}>Add to existing group</Button></div> : undefined} />
        {dialogs}
      </Section>
    );
  }
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!group) return <LoadingBlock lines={6} />;
  const c = group.combined;
  const renewals = (c?.renewals ?? []).slice(0, 8) as RenewalRow[];
  return (
    <>
      <Section
        title={<><span>{group.name}</span><CodeChip code={group.code} title="Group code" /><span className="text-[13px] font-normal text-slate-500">{group.groupType ?? 'Family'}</span></>}
        icon={Users}
        action={
          <div className="flex flex-wrap gap-2">
            {can('familyGroups.read') && <Link href={`/family-groups/${group._id}`} className="inline-flex h-8 items-center rounded-xl border border-slate-900/[0.12] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">Open group</Link>}
            {manage && <Button size="sm" variant="outline" onClick={() => setDialog('member')}><UserPlus className="mr-1 h-3.5 w-3.5" />Add customer</Button>}
            {manage && <Button size="sm" variant="outline" onClick={() => setDialog('edit')}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button>}
            {manage && <Button size="sm" variant="outline" onClick={() => setDialog('join')}><Shuffle className="mr-1 h-3.5 w-3.5" />Change group</Button>}
            {manage && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setDialog('leave')}>Remove from group</Button>}
          </div>
        }
        flush
      >
        <div className="overflow-x-auto">
          <table className="ins-table w-full whitespace-nowrap text-left text-[13px]">
            <thead><tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Relationship</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3 text-right">Policies</th><th className="px-4 py-3 text-right">Active premium</th><th className="px-4 py-3 text-right">Renewals in 90 days</th><th className="px-4 py-3">Next renewal</th></tr></thead>
            <tbody>
              {group.members.map((m) => (
                <tr key={m._id} className={m.customerId === customer._id ? 'bg-primary-50/50' : undefined}>
                  <td className="px-4 py-3">
                    {m.customer ? <Link href={`/customers/${m.customer._id}`} className="font-semibold text-slate-900 hover:underline">{m.name}</Link> : <span className="font-semibold text-slate-900">{m.name}</span>}
                    <span className="block text-[12px] text-slate-500">{m.customer?.code ?? 'No customer record'}{m.customerId === customer._id ? ' · this customer' : ''}</span>
                  </td>
                  <td className="px-4 py-3">{m.relationship}</td>
                  <td className="px-4 py-3">{m.customer?.phone ?? m.mobile ?? '—'}<span className="block text-[12px] text-slate-500">{m.customer?.email ?? m.email ?? ''}</span></td>
                  <td className="px-4 py-3 text-right">{m.stats ? m.stats.policies : '—'}</td>
                  <td className="px-4 py-3 text-right">{m.stats ? inr(m.stats.activePremiumPaise) : '—'}</td>
                  <td className="px-4 py-3 text-right">{m.stats ? m.stats.upcomingRenewals : '—'}</td>
                  <td className="px-4 py-3">{m.stats?.nextRenewal ? formatDate(m.stats.nextRenewal.date) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      {c && <Figures items={[{ label: 'Members', value: group.members.length }, { label: 'Group policies', value: c.policies, note: `${c.active} active` }, { label: 'Active premium', value: inr(c.activePremiumPaise) }, { label: 'Renewals in 90 days', value: c.upcomingRenewals, tone: c.upcomingRenewals ? 'warning' : undefined }, { label: 'Next renewal', value: c.nextRenewal ? formatDate(c.nextRenewal.date) : '—', note: c.nextRenewal?.policyNumber }]} />}
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Group renewals" flush>
          {renewals.length === 0 ? <p className="px-5 pb-4 text-[13px] text-slate-500">No upcoming renewals in this group.</p> : (
            <ul className="divide-y divide-slate-900/[0.06]">
              {renewals.map((r) => <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]"><span className="min-w-0"><Link href={`/policies/${r.policyId}?tab=renewals`} className="font-mono font-semibold text-primary-700 hover:underline">{r.policyNumber}</Link><span className="block truncate text-slate-500">{r.customer?.name} · {r.insurer}</span></span><span className="flex items-center gap-2">{formatDate(r.date)}<StageBadge stage={r.stage} /></span></li>)}
            </ul>
          )}
        </Section>
        <Section title="Policies linked to the group" flush>
          {!group.policies?.length ? <p className="px-5 pb-4 text-[13px] text-slate-500">No policy is linked to this group.</p> : (
            <ul className="max-h-[420px] divide-y divide-slate-900/[0.06] overflow-y-auto">
              {group.policies.map((p) => <li key={p._id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[13px]"><span className="min-w-0"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link><span className="block truncate text-slate-500">{p.customer?.name} · {p.type} · {p.insurer}</span></span><StatusBadge status={p.effectiveStatus} /></li>)}
            </ul>
          )}
        </Section>
      </div>
      {dialogs}
    </>
  );
};
