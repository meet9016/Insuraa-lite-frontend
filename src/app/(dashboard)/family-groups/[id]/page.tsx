/**
 * One family group (GET /v1/app/family-groups/:id): its details, members (the primary contact
 * marked) and every linked policy with its policyholder, insured persons, insurer, product,
 * premium and responsible agent. Different policyholders, insurers and mobile numbers can all be
 * in one household.
 * Suggested for this family (GET /:id/suggestions): people on its policies or sharing its mobile
 * numbers / emails who are not members yet, and policies of its members not linked yet. Each one
 * is added only when the user clicks it.
 * familyGroups.manage: edit the details (PATCH), add / edit / remove members, make a member the
 * primary contact, link / remove policies, and delete the group (its policies are kept, only
 * unlinked).
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Home, Pencil, Plus, Sparkles, Star, Trash2, UserPlus } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { FamilyGroup, FamilyMember, GroupSuggestions } from '../../../../types';
import { ageFrom, agentLabel, inr } from '../../../../lib/workflow';
import { formatDate } from '../../../../lib/utils';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Badge, StatusBadge } from '../../../../components/ui/Badge';
import { Modal } from '../../../../components/ui/Modal';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import { EditGroupModal } from '../../../../components/crm/GroupPanel';
import { GroupFields, GroupValues, MemberModal, checkGroup, groupBody } from '../../../../components/familyGroups/FamilyGroupForms';

export default function FamilyGroupPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can('familyGroups.manage');
  const [editingCode, setEditingCode] = useState(false);
  const [group, setGroup] = useState<FamilyGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<GroupValues | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof GroupValues, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [member, setMember] = useState<FamilyMember | null | 'new'>(null);
  const [initial, setInitial] = useState<Partial<FamilyMember> | undefined>(undefined);
  const [suggest, setSuggest] = useState<GroupSuggestions | null>(null);
  const [removeMember, setRemoveMember] = useState<FamilyMember | null>(null);
  const [removePolicy, setRemovePolicy] = useState<{ _id: string; policyNumber: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSuggestions = useCallback(() => {
    api.get(`/v1/app/family-groups/${id}/suggestions`).then((r) => setSuggest(r.data.data), () => setSuggest(null));
  }, [id]);
  const load = useCallback(async () => {
    try {
      setGroup((await api.get(`/v1/app/family-groups/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Family group not found.'));
    }
  }, [id]);
  useEffect(() => {
    load();
    loadSuggestions();
  }, [load, loadSuggestions]);
  const changed = (g: FamilyGroup) => {
    setGroup(g);
    loadSuggestions();
  };
  const linkPolicy = async (policyId: string, policyNumber: string) => {
    try {
      changed((await api.post(`/v1/app/family-groups/${id}/policies`, { policyId })).data.data);
      toast.success(`Policy ${policyNumber} linked to the family.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not link the policy.'));
    }
  };
  const makePrimary = async (m: FamilyMember) => {
    try {
      changed((await api.post(`/v1/app/family-groups/${id}/primary-member`, { memberId: m._id })).data.data);
      toast.success(`${m.name} is now the primary contact.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not change the primary contact.'));
    }
  };

  const startEdit = () => {
    if (!group) return;
    setValues({ name: group.name, primaryContactName: group.primaryContactName ?? '', primaryContactMobile: group.primaryContactMobile ?? '', secondaryMobile: group.secondaryMobile ?? '', email: group.email ?? '', address: group.address ?? '', description: group.description ?? '' });
    setErrors({});
    setSaveError(null);
    setEditing(true);
  };
  const saveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values) return;
    const found = checkGroup(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setSaveError(null);
    try {
      changed((await api.patch(`/v1/app/family-groups/${id}`, groupBody(values))).data.data);
      toast.success('Family group saved.');
      setEditing(false);
    } catch (err) {
      setSaveError(getErrorMessage(err, 'Could not save the family group.'));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <div className="space-y-3"><Link href="/family-groups" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Family groups</Link><p className="text-[13.5px] text-rose-700">{error}</p></div>;
  if (!group) return <p className="text-[13.5px] text-slate-500">Loading family group...</p>;

  return (
    <div className="space-y-6">
      <Link href="/family-groups" className="inline-flex items-center text-[13px] text-slate-600 hover:text-slate-900"><ArrowLeft className="w-4 h-4 mr-1" />Family groups</Link>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Home className="w-6 h-6 text-primary-600" />{group.name}<span title="Group code" className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[14px] font-semibold text-slate-700">{group.code}</span>{canManage && <button type="button" onClick={() => setEditingCode(true)} className="rounded-md text-[13px] font-semibold text-primary-700 hover:underline">Edit code and type</button>}</h1>
          <p className="text-[13px] text-slate-500 mt-1">{group.members.length} member{group.members.length === 1 ? '' : 's'} · {(group.policies ?? []).length} polic{(group.policies ?? []).length === 1 ? 'y' : 'ies'} · created {formatDate(group.createdAt)}</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={startEdit}><Pencil className="w-4 h-4 mr-1.5" />Edit details</Button>
            <Button variant="danger" onClick={() => setDeleting(true)}><Trash2 className="w-4 h-4 mr-1.5" />Delete group</Button>
          </div>
        )}
      </div>

      <Card className="p-5">
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13.5px]">
          <div><dt className="text-[12.5px] text-slate-500">Primary contact</dt><dd className="font-semibold text-slate-900">{group.primaryContactName || '—'}</dd></div>
          <div><dt className="text-[12.5px] text-slate-500">Mobile</dt><dd className="font-semibold text-slate-900">{group.primaryContactMobile || '—'}{group.secondaryMobile ? <span className="block font-normal text-slate-600">{group.secondaryMobile} (secondary)</span> : null}</dd></div>
          <div><dt className="text-[12.5px] text-slate-500">Email</dt><dd className="font-semibold text-slate-900 break-all">{group.email || '—'}</dd></div>
          <div><dt className="text-[12.5px] text-slate-500">Address</dt><dd className="font-semibold text-slate-900">{group.address || '—'}</dd></div>
          {group.description && <div className="sm:col-span-2 lg:col-span-4"><dt className="text-[12.5px] text-slate-500">Description</dt><dd className="text-slate-800 whitespace-pre-line">{group.description}</dd></div>}
        </dl>
      </Card>

      {canManage && suggest && (suggest.people.length > 0 || suggest.policies.length > 0) && (
        <Card className="p-5 space-y-3 border-primary-200">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Sparkles className="w-4 h-4 text-primary-600" />Suggested for this family</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {suggest.people.map((p) => (
              <li key={(p.customerId ?? '') + p.name} className="flex items-start justify-between gap-2 rounded-xl border border-slate-900/[0.08] p-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-slate-900">{p.name} <Badge variant={p.confidence === 'High' ? 'success' : p.confidence === 'Medium' ? 'warning' : 'neutral'}>{p.confidence}</Badge></p>
                  <ul className="mt-1 list-disc pl-4 text-[12.5px] text-slate-600">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
                <Button size="sm" variant="outline" onClick={() => { setInitial({ name: p.name, relationship: p.relationship === 'Other' || p.relationship === 'Spouse' ? undefined : p.relationship, gender: p.gender, dateOfBirth: p.dateOfBirth, mobile: p.mobile, email: p.email, customerId: p.customerId }); setMember('new'); }}><UserPlus className="w-4 h-4 mr-1" />Add</Button>
              </li>
            ))}
            {suggest.policies.map((p) => (
              <li key={p._id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-900/[0.08] p-3">
                <p className="text-[13px] text-slate-700"><span className="font-mono font-semibold text-slate-900">{p.policyNumber}</span> · {p.type} · {p.insurer}{p.customerName ? ` · ${p.customerName}` : ''}<span className="block text-[12.5px] text-slate-500">{p.reason}</span></p>
                <Button size="sm" variant="outline" onClick={() => linkPolicy(p._id, p.policyNumber)}><Plus className="w-4 h-4 mr-1" />Link</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-0 overflow-x-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">Members</h2>
            <p className="text-[12.5px] text-slate-500">Relationships are to the member marked Self. Who is insured is recorded on each policy.</p>
          </div>
          {canManage && <Button size="sm" onClick={() => { setInitial(undefined); setMember('new'); }}><UserPlus className="w-4 h-4 mr-1.5" />Add member</Button>}
        </div>
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead>
            <tr><th className="py-3 px-4">Name</th><th className="py-3 px-4">Relationship</th><th className="py-3 px-4">Gender</th><th className="py-3 px-4">Date of birth</th><th className="py-3 px-4">Mobile</th><th className="py-3 px-4">Email</th><th className="py-3 px-4">Customer</th>{canManage && <th className="py-3 px-4" />}</tr>
          </thead>
          <tbody>
            {group.members.length === 0 ? (
              <tr><td colSpan={8} className="py-8 text-center text-slate-500">No members yet.{canManage && <> <button className="text-primary-700 font-semibold hover:underline" onClick={() => { setInitial(undefined); setMember('new'); }}>Add the first member</button>.</>}</td></tr>
            ) : (
              group.members.map((m) => (
                <tr key={m._id}>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">{m.name}{group.primaryMemberId === m._id && <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800"><Star className="w-3 h-3" />Primary</span>}</span>
                    {m.notes && <span className="block max-w-xs truncate text-[12px] text-slate-500" title={m.notes}>{m.notes}</span>}
                  </td>
                  <td className="py-3 px-4">{m.relationship}</td>
                  <td className="py-3 px-4">{m.gender ?? '—'}</td>
                  <td className="py-3 px-4">{m.dateOfBirth ? `${formatDate(m.dateOfBirth)} (${ageFrom(m.dateOfBirth.slice(0, 10)) ?? '—'} yrs)` : '—'}</td>
                  <td className="py-3 px-4">{m.mobile || '—'}</td>
                  <td className="py-3 px-4">{m.email || '—'}</td>
                  <td className="py-3 px-4">{m.customer ? <Link href={`/customers/${m.customer._id}`} className="font-semibold text-primary-700 hover:underline">{m.customer.name}<span className="block font-mono text-[12px] font-normal text-slate-500">{m.customer.code}</span></Link> : '—'}</td>
                  {canManage && (
                    <td className="py-3 px-4">
                      <span className="inline-flex gap-1.5">
                        {group.primaryMemberId !== m._id && <Button size="sm" variant="ghost" onClick={() => makePrimary(m)}>Make primary</Button>}
                        <Button size="sm" variant="outline" onClick={() => setMember(m)}>Edit</Button>
                        <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setRemoveMember(m)}>Remove</Button>
                      </span>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">Policies</h2>
            <p className="text-[12.5px] text-slate-500">Policies of any policyholder or insurer can be in one family; linking never changes the policy itself.</p>
          </div>
          <Link href="/policies"><Button size="sm" variant="outline"><Plus className="w-4 h-4 mr-1.5" />Add from policies</Button></Link>
        </div>
        <table className="ins-table w-full text-left text-[13px] whitespace-nowrap">
          <thead>
            <tr><th className="py-3 px-4">Policy no.</th><th className="py-3 px-4">Policyholder</th><th className="py-3 px-4">Insured persons</th><th className="py-3 px-4">Product</th><th className="py-3 px-4">Insurer</th><th className="py-3 px-4 text-right">Premium</th><th className="py-3 px-4">Agent</th><th className="py-3 px-4">End date</th><th className="py-3 px-4">Status</th>{canManage && <th className="py-3 px-4" />}</tr>
          </thead>
          <tbody>
            {(group.policies ?? []).length === 0 ? (
              <tr><td colSpan={10} className="py-8 text-center text-slate-500">No policies in this family yet.</td></tr>
            ) : (
              group.policies!.map((p) => (
                <tr key={p._id}>
                  <td className="py-3 px-4"><Link href={`/policies/${p._id}`} className="font-mono font-semibold text-primary-700 hover:underline">{p.policyNumber}</Link></td>
                  <td className="py-3 px-4">{p.customer?.name ?? '—'}</td>
                  <td className="py-3 px-4 whitespace-normal min-w-[180px]">{(p.insuredPersons ?? []).length ? p.insuredPersons.map((ip) => `${ip.name}${ip.relationship ? ` (${ip.relationship})` : ''}`).join(', ') : '—'}</td>
                  <td className="py-3 px-4">{p.type}</td>
                  <td className="py-3 px-4">{p.insurer}{p.planName ? <span className="block text-[12px] text-slate-500">{p.planName}</span> : null}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{inr(p.premiumPaise)}</td>
                  <td className="py-3 px-4">{p.agent ? agentLabel(p.agent) : '—'}</td>
                  <td className="py-3 px-4">{formatDate(p.endDate)}</td>
                  <td className="py-3 px-4"><StatusBadge status={p.effectiveStatus} /></td>
                  {canManage && <td className="py-3 px-4"><Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setRemovePolicy(p)}>Remove</Button></td>}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {editingCode && <EditGroupModal group={group} onClose={() => setEditingCode(false)} onSaved={load} />}
      {member && <MemberModal groupId={group._id} member={member === 'new' ? null : member} initial={member === 'new' ? initial : undefined} onClose={() => setMember(null)} onSaved={(g) => { changed(g as FamilyGroup); toast.success(member === 'new' ? 'Member added.' : 'Member saved.'); }} />}

      <Modal isOpen={editing} onClose={() => setEditing(false)} busy={saving} size="lg" title="Edit family group"
        footer={<><Button variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button><Button type="submit" form="edit-group" isLoading={saving}>Save</Button></>}>
        {values && (
          <form id="edit-group" onSubmit={saveGroup} className="space-y-4">
            <GroupFields values={values} onChange={setValues} errors={errors} />
            {saveError && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{saveError}</p>}
          </form>
        )}
      </Modal>

      <ConfirmDialog isOpen={!!removeMember} title="Remove this member?" message={removeMember ? <><strong>{removeMember.name}</strong> ({removeMember.relationship}) will be removed from the group. Their policies and customer record are not changed.</> : null} confirmLabel="Remove member"
        onConfirm={async () => { changed((await api.delete(`/v1/app/family-groups/${id}/members/${removeMember!._id}`)).data.data); toast.success('Member removed.'); }} onClose={() => setRemoveMember(null)} />
      <ConfirmDialog isOpen={!!removePolicy} title="Remove this policy from the group?" message={removePolicy ? <>Policy <strong className="font-mono">{removePolicy.policyNumber}</strong> stays as it is; it just no longer belongs to this group.</> : null} confirmLabel="Remove policy"
        onConfirm={async () => { changed((await api.delete(`/v1/app/family-groups/${id}/policies/${removePolicy!._id}`)).data.data); toast.success('Policy removed from the group.'); }} onClose={() => setRemovePolicy(null)} />
      <ConfirmDialog isOpen={deleting} title={`Delete ${group.name}?`} message={<>The group and its member list are deleted. Its {(group.policies ?? []).length} polic{(group.policies ?? []).length === 1 ? 'y is' : 'ies are'} kept and only unlinked from the group. This cannot be undone.</>} confirmLabel="Delete group"
        onConfirm={async () => { await api.delete(`/v1/app/family-groups/${id}`); toast.success('Family group deleted.'); router.push('/family-groups'); }} onClose={() => setDeleting(false)} />
    </div>
  );
}
