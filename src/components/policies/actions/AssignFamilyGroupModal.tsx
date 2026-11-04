/**
 * Assign Family Group (policy action): recommended families for this policy first (POST
 * /v1/app/family-groups/suggestions with its policyholder, insured persons, nominee and contact
 * details; each with its confidence and reasons), then every family (GET /v1/app/family-groups).
 * Assign links the policy with POST /v1/app/family-groups/:id/policies (moving it from its current
 * group, if any); "Remove from group" unlinks it. "Create a new family" opens the wizard with this
 * policy's customer and the policy already chosen. A family never changes the policy's insured
 * persons, policyholder or nominee.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { Home, Search } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { FamilyGroup, FamilySuggestion, Policy } from '../../../types';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { Badge } from '../../ui/Badge';
import { useToast } from '../../ui/Toast';
import { cn } from '../../../lib/utils';
import { CreateFamilyWizard, WizardSeed } from '../../familyGroups/CreateFamilyWizard';

export const AssignFamilyGroupModal = ({ policy, onClose, onSaved }: { policy: Policy; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [groups, setGroups] = useState<FamilyGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(policy.familyGroupId ?? null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [recommended, setRecommended] = useState<FamilySuggestion[]>([]);
  const [wizard, setWizard] = useState<WizardSeed | null>(null);

  useEffect(() => {
    const people = [
      { name: policy.customer?.name ?? null, role: 'policyholder' as const },
      ...(policy.insuredPersons ?? []).map((p) => ({ name: p.name, relationship: p.relationship ?? null, role: 'insured' as const })),
      ...(policy.nominee?.name ? [{ name: policy.nominee.name, relationship: policy.nominee.relationship ?? null, role: 'nominee' as const }] : []),
    ];
    api.post('/v1/app/family-groups/suggestions', { people, mobile: policy.customer?.phone ?? null, customerIds: policy.customerId ? [policy.customerId] : [], policyId: policy._id }).then(
      (r) => setRecommended((r.data.data as FamilySuggestion[]).filter((s) => s.groupId !== policy.familyGroupId)),
      () => setRecommended([])
    );
  }, [policy]);

  const newFamily = () =>
    setWizard({
      name: '',
      mobile: policy.customer?.phone ?? '',
      members: policy.customer ? [{ key: 'policyholder', name: policy.customer.name, relationship: '', gender: null, dateOfBirth: null, mobile: policy.customer.phone ?? null, email: null, customerId: policy.customerId, source: 'Policyholder' }] : [],
      policies: [{ id: policy._id, label: `${policy.policyNumber} · ${policy.type}` }],
    });

  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/v1/app/family-groups', { params: { limit: 100, ...(search.trim() ? { search: search.trim() } : {}) } }).then(
        (r) => setGroups(r.data.data),
        (err) => setError(getErrorMessage(err, 'Could not load family groups.'))
      );
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const save = async () => {
    if (!chosen) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/app/family-groups/${chosen}/policies`, { policyId: policy._id });
      toast.success(`Policy ${policy.policyNumber} added to ${groups?.find((g) => g._id === chosen)?.name ?? 'the family group'}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not assign the family group.'));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!policy.familyGroupId) return;
    setSaving(true);
    setError(null);
    try {
      await api.delete(`/v1/app/family-groups/${policy.familyGroupId}/policies/${policy._id}`);
      toast.success(`Policy ${policy.policyNumber} removed from ${policy.familyGroup?.name ?? 'its family group'}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not remove the policy from the group.'));
    } finally {
      setSaving(false);
    }
  };

  const none = groups !== null && groups.length === 0 && !search.trim();
  return (
    <Modal
      isOpen
      onClose={onClose}
      busy={saving}
      title="Assign family group"
      description={<>Policy <strong className="font-mono">{policy.policyNumber}</strong> · {policy.customer?.name ?? '—'}</>}
      footer={
        none ? (
          <Button variant="outline" onClick={onClose}>Close</Button>
        ) : (
          <>
            {policy.familyGroupId && <Button variant="outline" className="mr-auto text-rose-700" disabled={saving} onClick={remove}>Remove from group</Button>}
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button isLoading={saving} disabled={!chosen || chosen === policy.familyGroupId} onClick={save}>{policy.familyGroupId ? 'Move to group' : 'Assign'}</Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {policy.familyGroup && (
          <div className="rounded-xl bg-slate-100/70 px-4 py-3 text-[13.5px]"><span className="text-slate-500">Current group: </span><span className="font-semibold text-slate-900">{policy.familyGroup.name}</span></div>
        )}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
        {groups === null && !error ? (
          <p className="text-[13px] text-slate-500 py-6 text-center">Loading family groups...</p>
        ) : none ? (
          <div className="text-center py-6 space-y-3">
            <span className="mx-auto w-11 h-11 rounded-xl bg-tile-2 flex items-center justify-center"><Home className="w-5 h-5 text-slate-800" /></span>
            <p className="text-[14px] font-semibold text-slate-900">No family groups yet</p>
            <p className="text-[13px] text-slate-500">Create a family group (a household and its members), then come back to add this policy to it.</p>
            <Button onClick={newFamily}>Create a family for this policy</Button>
          </div>
        ) : (
          <>
            {recommended.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-semibold text-slate-600">Recommended for this policy</p>
                {recommended.map((s) => (
                  <button key={s.groupId} type="button" role="radio" aria-checked={chosen === s.groupId} onClick={() => setChosen(s.groupId)} className={cn('w-full rounded-xl border px-3.5 py-2.5 text-left text-[13.5px]', chosen === s.groupId ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20' : 'border-primary-200 bg-primary-50/30 hover:bg-primary-50/60')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{s.name}</span>
                      <Badge variant={s.confidence === 'High' ? 'success' : s.confidence === 'Medium' ? 'warning' : 'neutral'}>{s.confidence} confidence</Badge>
                    </span>
                    <span className="mt-1 block text-[12.5px] text-slate-600">{s.reasons.map((r) => r.text).join(' ')}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input aria-label="Search family groups" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by group, contact or member" className="w-full h-10 rounded-xl border border-slate-900/[0.12] pl-9 pr-3 text-[13.5px]" />
            </div>
            <div role="radiogroup" aria-label="Family groups" className="max-h-72 overflow-y-auto space-y-1.5">
              {(groups ?? []).map((g) => (
                <button key={g._id} type="button" role="radio" aria-checked={chosen === g._id} onClick={() => setChosen(g._id)} className={cn('w-full rounded-xl border px-3.5 py-2.5 text-left text-[13.5px]', chosen === g._id ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20' : 'border-slate-900/[0.1] hover:bg-slate-100/70')}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{g.name}</span>
                    <span className="text-[12.5px] text-slate-500">{g.memberCount ?? g.members.length} members · {g.policyCount ?? 0} policies</span>
                  </span>
                  {g.primaryContactName && <span className="block text-[12.5px] text-slate-500 mt-0.5">{g.primaryContactName}{g.primaryContactMobile ? ` · ${g.primaryContactMobile}` : ''}</span>}
                </button>
              ))}
              {groups && groups.length === 0 && <p className="text-[13px] text-slate-500 text-center py-4">No group matches “{search}”.</p>}
            </div>
            <button type="button" onClick={newFamily} className="inline-block text-[13px] font-semibold text-primary-700 hover:underline">Create a new family for this policy</button>
          </>
        )}
      </div>
      <CreateFamilyWizard isOpen={!!wizard} seed={wizard} onClose={() => setWizard(null)} onCreated={(g) => { setWizard(null); toast.success(`Family “${g.name}” created with policy ${policy.policyNumber}.`); onSaved(); onClose(); }} />
    </Modal>
  );
};
