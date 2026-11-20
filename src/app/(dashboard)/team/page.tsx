/**
 * Team page for the current workspace (/v1/app/team).
 *
 * Members: list with role; people with team.manage can change roles, adjust permission overrides
 * and remove members (not the owner, not themselves, not someone with a higher role).
 * Invitations: people with team.invite invite by email + role. Nobody is added until the invitee
 * accepts from the emailed link; no password is ever set or shown here, and the page never says
 * whether an email already has an Insuraa account. Pending invitations can be resent or revoked.
 * The backend enforces all of this; the buttons only follow the user's permissions.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { UserCog, UserPlus, RefreshCw, Trash2, Mail, ShieldCheck, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Invitation, Permission, TeamMember, TenantRole, ROLE_RANK } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Badge } from '../../../components/ui/Badge';
import { formatDate } from '../../../lib/utils';
import { controlSm } from '../../../lib/ui';
import { SortTh, useSort } from '../../../components/ui/Table';
import { Dropdown } from '../../../components/ui/Dropdown';
import { useConfirm } from '../../../components/ui/ConfirmDialog';

const ASSIGNABLE: TenantRole[] = ['admin', 'manager', 'staff', 'agent', 'viewer'];
const ALL_PERMISSIONS: Permission[] = [
  'customers.read', 'customers.create', 'customers.update', 'customers.delete',
  'policies.read', 'policies.create', 'policies.update', 'policies.delete', 'policies.assign', 'policies.team',
  'agents.read', 'agents.manage', 'followups.read', 'followups.manage', 'familyGroups.read', 'familyGroups.manage',
  'commissions.read', 'commissions.manage', 'commissions.approve',
  'staff.read', 'staff.update', 'team.read', 'team.invite', 'team.manage',
  'billing.read', 'billing.manage', 'settings.manage',
];

export default function TeamPage() {
  const { user, role, can, refreshSession } = useAuth();
  const confirm = useConfirm();
  const canInvite = can('team.invite');
  const canManage = can('team.manage');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const { sorted, sort, setSort } = useSort(members, {
    name: (m) => m.userId.name,
    role: (m) => ROLE_RANK[m.role],
    joined: (m) => (m.joinedAt ? new Date(m.joinedAt) : null),
  });
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ email: '', role: 'staff' as TenantRole });
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, i] = await Promise.all([api.get('/v1/app/team'), api.get('/v1/app/team/invitations')]);
      setMembers(m.data.data);
      setInvitations(i.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the team.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // An admin can only grant roles up to their own.
  const grantable = ASSIGNABLE.filter((r) => role && ROLE_RANK[r] <= ROLE_RANK[role]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/v1/app/team/invitations', form);
      setNotice(`Invitation sent to ${form.email}. They join once they accept it.`);
      setForm({ email: '', role: 'staff' });
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not send the invitation.'));
    } finally {
      setSaving(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await Promise.all([load(), refreshSession()]);
    } catch (err) {
      setError(getErrorMessage(err, 'That didn’t work. Please try again.'));
    }
  };

  const changeRole = (m: TeamMember, newRole: TenantRole) =>
    act(() => api.patch(`/v1/app/team/${m._id}/role`, { role: newRole }), `${m.userId.name} is now ${newRole}.`);
  const remove = async (m: TeamMember) => {
    if (!(await confirm({ title: `Remove ${m.userId.name}?`, message: 'They lose access to this workspace. Their account and their other workspaces are not affected.', confirmLabel: 'Remove' }))) return;
    act(() => api.delete(`/v1/app/team/${m._id}`), `${m.userId.name} was removed.`);
  };
  const revokeInvite = async (i: { id: string; email: string }) => {
    if (!(await confirm({ title: 'Revoke this invitation?', message: <>The link sent to <strong>{i.email}</strong> stops working. You can invite them again later.</>, confirmLabel: 'Revoke' }))) return;
    act(() => api.delete(`/v1/app/team/invitations/${i.id}`), 'Invitation revoked.');
  };

  const pending = invitations.filter((i) => i.status === 'PENDING' || i.status === 'EXPIRED');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <UserCog className="w-6 h-6 text-primary-600" />
            <span>Team</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">People who can sign in to this workspace, and their roles.</p>
        </div>
        <button onClick={() => load()} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500 self-start" title="Refresh">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}
      {notice && <div className="p-3 text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">{notice}</div>}

      {canInvite && (
        <Card className="p-5">
          <form onSubmit={invite} className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-3 items-end">
            <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="colleague@company.com" />
            <Select label="Role" required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as TenantRole })} options={grantable.map((r) => ({ label: r, value: r }))} />
            <Button type="submit" isLoading={saving} className="space-x-1.5">
              <UserPlus className="w-4 h-4" />
              <span>Send invitation</span>
            </Button>
          </form>
          <p className="text-[12px] text-slate-400 mt-2">The person receives an email link. They choose their own password (or sign in with their existing Insuraa account) and accept.</p>
        </Card>
      )}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead>
            <tr>
              <SortTh className="py-3 px-4" label="Member" sortKey="name" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Role" sortKey="role" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Joined" sortKey="joined" sort={sort} onSort={setSort} />
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="py-10 text-center text-slate-400">Loading team...</td></tr>
            ) : members.length === 0 ? (
              <tr><td colSpan={4} className="py-10 text-center text-slate-400">No members yet.</td></tr>
            ) : (
              sorted.map((m) => {
                const self = m.userId._id === user?._id;
                const manageable = canManage && !self && m.role !== 'owner' && role && ROLE_RANK[m.role] <= ROLE_RANK[role];
                return (
                  <tr key={m._id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{m.userId.name}{self && <span className="text-slate-400 font-normal"> (you)</span>}</p>
                      <p className="text-slate-500">{m.userId.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      {manageable ? (
                        <Dropdown value={m.role} onChange={(e) => changeRole(m, e.target.value as TenantRole)} className={controlSm}>
                          {grantable.map((r) => <option key={r} value={r}>{r}</option>)}
                        </Dropdown>
                      ) : (
                        <Badge variant={m.role === 'owner' ? 'info' : 'neutral'}>{m.role}</Badge>
                      )}
                      {(m.permissionGrants?.length > 0 || m.permissionDenials?.length > 0) && <span className="ml-2 text-[12px] text-amber-600">custom permissions</span>}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(m.joinedAt)}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {manageable && (
                        <>
                          <button onClick={() => setEditing(m)} className="text-slate-500 hover:text-primary-600" title="Permissions"><ShieldCheck className="w-4 h-4 inline" /></button>
                          <button onClick={() => remove(m)} className="text-rose-500 hover:text-rose-700" title="Remove"><Trash2 className="w-4 h-4 inline" /></button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </Card>

      {editing && (
        <PermissionEditor
          member={editing}
          ownPermissions={ALL_PERMISSIONS.filter((p) => can(p))}
          onClose={() => setEditing(null)}
          onSave={(grants, denials) => act(() => api.patch(`/v1/app/team/${editing._id}/permissions`, { grants, denials }), 'Permissions updated.').then(() => setEditing(null))}
        />
      )}

      <Card className="p-0 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-100 text-sm font-semibold text-slate-800 flex items-center space-x-2"><Mail className="w-4 h-4 text-slate-400" /><span>Invitations</span></div>
        <table className="ins-table w-full text-left text-[13px]">
          <tbody>
            {pending.length === 0 ? (
              <tr><td className="py-6 px-4 text-slate-400">No pending invitations.</td></tr>
            ) : (
              pending.map((i) => (
                <tr key={i.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{i.email}</td>
                  <td className="py-3 px-4"><Badge>{i.role}</Badge></td>
                  <td className="py-3 px-4">
                    <Badge variant={i.status === 'EXPIRED' ? 'danger' : 'info'}>{i.status}</Badge>
                    {i.emailStatus === 'FAILED' && <span className="ml-2 text-rose-600">email not delivered</span>}
                  </td>
                  <td className="py-3 px-4 text-slate-500">expires {formatDate(i.expiresAt)}</td>
                  <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                    {canInvite && (
                      <>
                        <button className="text-primary-600 hover:underline" onClick={() => act(() => api.post(`/v1/app/team/invitations/${i.id}/resend`), `Invitation sent again to ${i.email}.`)}>Resend</button>
                        {i.status === 'PENDING' && (
                          <button className="text-rose-600 hover:underline" onClick={() => revokeInvite(i)}>Revoke</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/** Grants/denials on top of the member's role, limited to permissions the editor holds. */
function PermissionEditor({ member, ownPermissions, onClose, onSave }: { member: TeamMember; ownPermissions: Permission[]; onClose: () => void; onSave: (grants: Permission[], denials: Permission[]) => void }) {
  const [grants, setGrants] = useState<Permission[]>(member.permissionGrants ?? []);
  const [denials, setDenials] = useState<Permission[]>(member.permissionDenials ?? []);
  const effective = new Set(member.permissions);
  const toggle = (p: Permission) => {
    const has = (effective.has(p) && !denials.includes(p)) || grants.includes(p);
    if (has) {
      setGrants(grants.filter((x) => x !== p));
      if (effective.has(p) && !member.permissionGrants?.includes(p)) setDenials([...denials, p]);
    } else {
      setDenials(denials.filter((x) => x !== p));
      if (!effective.has(p) || member.permissionDenials?.includes(p)) setGrants([...grants, p]);
    }
  };
  return (
    <Card className="p-5 space-y-3">
      <div className="flex justify-between items-center">
        <p className="text-sm font-semibold text-slate-900">Permissions for {member.userId.name} ({member.role}) in this workspace</p>
        <button onClick={onClose}><X className="w-4 h-4 text-slate-400" /></button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {ALL_PERMISSIONS.map((p) => {
          const on = (effective.has(p) && !denials.includes(p)) || grants.includes(p);
          const allowed = ownPermissions.includes(p) || on;
          return (
            <label key={p} className={`flex items-center space-x-2 text-xs ${allowed ? 'text-slate-700' : 'text-slate-400'}`}>
              <input type="checkbox" checked={on} disabled={!allowed} onChange={() => toggle(p)} />
              <span>{p}</span>
            </label>
          );
        })}
      </div>
      <div className="flex justify-end space-x-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onSave(grants, denials)}>Save permissions</Button>
      </div>
    </Card>
  );
}
