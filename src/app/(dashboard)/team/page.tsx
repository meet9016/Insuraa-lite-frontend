/**
 * Staff and Team: everyone who works in this workspace, in one place (/v1/app/team).
 *
 * - Roles: Admin, Staff or Agent (lib/access.ts). Older manager / viewer members show as Staff and
 *   keep the access they have.
 * - Invite (team.invite): email + role and, for Staff, what they may do. Nobody is added until the
 *   invitee accepts from the emailed link; no password is ever set or shown here. Pending
 *   invitations can be resent or revoked.
 * - Edit a member: role and Staff permissions (team.manage; not the owner, not yourself, not someone
 *   with a higher role) and their organization profile (staff.update).
 * The backend enforces all of this; the buttons only follow the user's permissions.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Mail, Pencil, RefreshCw, Trash2, UserPlus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Invitation, Permission, PermissionCatalog, ROLE_RANK, StaffProfile, TeamMember } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Badge } from '../../../components/ui/Badge';
import { Modal } from '../../../components/ui/Modal';
import { DatePicker } from '../../../components/ui/DatePicker';
import { SortTh, useSort } from '../../../components/ui/Table';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { PermissionMatrix } from '../../../components/team/PermissionMatrix';
import { formatDate } from '../../../lib/utils';
import { todayISO } from '../../../lib/dates';
import { ROLE_LABELS, RoleGroup, roleGroup, roleLabel } from '../../../lib/access';
import { FIELD_FORMATS, isEmail } from '../../../lib/validation';

const EMPLOYMENT = ['Active', 'OnLeave', 'Resigned', 'Terminated'];
const ROLE_HELP: Record<RoleGroup, string> = {
  admin: 'Full access to this company, including staff, agents and settings.',
  staff: 'Only the modules and actions you choose below.',
  agent: 'Their own policies, customers, families and commissions.',
};

type ProfileForm = { designation: string; employeeCode: string; branch: string; department: string; joiningDate: string; employmentStatus: StaffProfile['employmentStatus']; workPhone: string };
const toProfile = (p?: StaffProfile | null): ProfileForm => ({
  designation: p?.designation ?? '',
  employeeCode: p?.employeeCode ?? '',
  branch: p?.branch ?? '',
  department: p?.department ?? '',
  joiningDate: p?.joiningDate ? p.joiningDate.slice(0, 10) : '',
  employmentStatus: p?.employmentStatus ?? 'Active',
  workPhone: p?.workPhone ?? '',
});

export default function StaffAndTeamPage() {
  const { user, role, can, refreshSession } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const canInvite = can('team.invite');
  const canManage = can('team.manage');
  const canEditProfile = can('staff.update');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const { sorted, sort, setSort } = useSort(members, {
    name: (m) => m.userId.name,
    role: (m) => ROLE_RANK[m.role],
    designation: (m) => m.profile?.designation,
    branch: (m) => m.profile?.branch,
    joined: (m) => { const d = m.profile?.joiningDate ?? m.joinedAt; return d ? new Date(d) : null; },
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, i, c] = await Promise.all([api.get('/v1/app/team'), api.get('/v1/app/team/invitations'), api.get('/v1/app/team/permission-catalog')]);
      setMembers(m.data.data);
      setInvitations(i.data.data);
      setCatalog(c.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load staff and team.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // Nobody can give a role above their own.
  const grantable = (catalog?.roles ?? []).filter((r) => role && ROLE_RANK[r] <= ROLE_RANK[role]);
  const isSelf = (m: TeamMember) => m.userId._id === user?._id;
  const manageable = (m: TeamMember) => canManage && !isSelf(m) && m.role !== 'owner' && !!role && ROLE_RANK[m.role] <= ROLE_RANK[role];

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      toast.success(done);
      await Promise.all([load(), refreshSession()]);
    } catch (err) {
      toast.error(getErrorMessage(err, 'That didn’t work. Please try again.'));
    }
  };
  const remove = async (m: TeamMember) => {
    if (!(await confirm({ title: `Remove ${m.userId.name}?`, message: 'They lose access to this workspace. Their account and their other workspaces are not affected.', confirmLabel: 'Remove' }))) return;
    act(() => api.delete(`/v1/app/team/${m._id}`), `${m.userId.name} was removed.`);
  };
  const revokeInvite = async (i: Invitation) => {
    if (!(await confirm({ title: 'Revoke this invitation?', message: <>The link sent to <strong>{i.email}</strong> stops working. You can invite them again later.</>, confirmLabel: 'Revoke' }))) return;
    act(() => api.delete(`/v1/app/team/invitations/${i.id}`), 'Invitation revoked.');
  };

  const pending = invitations.filter((i) => i.status === 'PENDING' || i.status === 'EXPIRED');

  if (!can('team.read')) return <p className="text-[13.5px] text-slate-600">You don’t have access to staff and team.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Users className="w-6 h-6 text-primary-600" />Staff and team</h1>
          <p className="text-[13px] text-slate-500 mt-1">Everyone who can sign in to this company, their role and what they can do.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} aria-label="Refresh"><RefreshCw className="w-4 h-4" /></Button>
          {canInvite && <Button onClick={() => setInviting(true)} disabled={!catalog}><UserPlus className="w-4 h-4 mr-1.5" />Invite member</Button>}
        </div>
      </div>

      {error && <div className="p-3 text-[13px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead>
            <tr>
              <SortTh className="py-3 px-4" label="Member" sortKey="name" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Role" sortKey="role" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Designation" sortKey="designation" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Branch" sortKey="branch" sort={sort} onSort={setSort} />
              <th className="py-3 px-4">Status</th>
              <SortTh className="py-3 px-4" label="Joined" sortKey="joined" sort={sort} onSort={setSort} />
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && members.length === 0 ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-500">Loading staff and team...</td></tr>
            ) : members.length === 0 ? (
              <tr><td colSpan={7} className="py-10 text-center text-slate-500">No members yet.</td></tr>
            ) : (
              sorted.map((m) => (
                <tr key={m._id}>
                  <td className="py-3 px-4"><p className="font-semibold text-slate-900">{m.userId.name}{isSelf(m) && <span className="text-slate-500 font-normal"> (you)</span>}</p><p className="text-slate-500">{m.userId.email}</p></td>
                  <td className="py-3 px-4">
                    <Badge variant={roleGroup(m.role) === 'admin' ? 'info' : 'neutral'}>{roleLabel(m.role)}</Badge>
                    {(m.permissionGrants?.length > 0 || m.permissionDenials?.length > 0) && <span className="ml-2 text-[12px] text-amber-700">custom access</span>}
                  </td>
                  <td className="py-3 px-4">{m.profile?.designation || '—'}</td>
                  <td className="py-3 px-4">{m.profile?.branch || '—'}</td>
                  <td className="py-3 px-4"><Badge variant={!m.profile || m.profile.employmentStatus === 'Active' ? 'success' : 'warning'}>{m.profile?.employmentStatus ?? 'Active'}</Badge></td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(m.profile?.joiningDate ?? m.joinedAt)}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {(manageable(m) || canEditProfile) && <Button size="sm" variant="ghost" onClick={() => setEditing(m)} aria-label={`Edit ${m.userId.name}`} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>}
                    {manageable(m) && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => remove(m)} aria-label={`Remove ${m.userId.name}`} title="Remove"><Trash2 className="w-3.5 h-3.5" /></Button>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-900/[0.06] text-[14px] font-semibold text-slate-800 flex items-center gap-2"><Mail className="w-4 h-4 text-slate-400" />Invitations</div>
        <table className="ins-table w-full text-left text-[13px]">
          <tbody>
            {pending.length === 0 ? (
              <tr><td className="py-6 px-4 text-slate-500">No pending invitations.</td></tr>
            ) : (
              pending.map((i) => (
                <tr key={i.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{i.email}</td>
                  <td className="py-3 px-4"><Badge>{roleLabel(i.role)}</Badge></td>
                  <td className="py-3 px-4">
                    <Badge variant={i.status === 'EXPIRED' ? 'danger' : 'info'}>{i.status === 'EXPIRED' ? 'Expired' : 'Pending'}</Badge>
                    {i.emailStatus === 'FAILED' && <span className="ml-2 text-rose-600">email not delivered</span>}
                    {i.emailStatus === 'QUEUED' && <span className="ml-2 text-slate-500">email sending…</span>}
                  </td>
                  <td className="py-3 px-4 text-slate-500">expires {formatDate(i.expiresAt)}</td>
                  <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                    {canInvite && (
                      <>
                        <button type="button" className="font-semibold text-primary-700 hover:underline" onClick={() => act(() => api.post(`/v1/app/team/invitations/${i.id}/resend`), `Invitation sent again to ${i.email}.`)}>Resend</button>
                        {i.status === 'PENDING' && <button type="button" className="font-semibold text-rose-700 hover:underline" onClick={() => revokeInvite(i)}>Revoke</button>}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {inviting && catalog && <InviteModal catalog={catalog} roles={grantable} canGrant={can} onClose={() => setInviting(false)} onSent={(email) => { setInviting(false); toast.success(`Invitation sent to ${email}. They join once they accept it.`); load(); }} />}
      {editing && catalog && <EditMemberModal member={editing} catalog={catalog} roles={grantable} canAccess={manageable(editing)} canProfile={canEditProfile} canGrant={can} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); toast.success('Saved.'); await Promise.all([load(), refreshSession()]); }} />}
    </div>
  );
}

const roleOptions = (roles: RoleGroup[]) => roles.map((r) => ({ label: ROLE_LABELS[r], value: r }));

function InviteModal({ catalog, roles, canGrant, onClose, onSent }: { catalog: PermissionCatalog; roles: RoleGroup[]; canGrant: (p: Permission) => boolean; onClose: () => void; onSent: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<RoleGroup>(roles.includes('staff') ? 'staff' : roles[0]);
  const [permissions, setPermissions] = useState<Permission[]>(catalog.staffDefaults.filter(canGrant));
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    const problem = !address ? 'Email is required.' : !isEmail(address) ? 'Enter a valid email address, e.g. name@example.com.' : undefined;
    setEmailError(problem);
    if (problem) return;
    setSaving(true);
    setError(null);
    try {
      await api.post('/v1/app/team/invitations', { email: address, role: newRole, ...(newRole === 'staff' ? { permissions } : {}) });
      onSent(address);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not send the invitation.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="2xl" title="Invite member" description="They get an email link, choose their own password (or sign in) and accept."
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="invite-form" isLoading={saving}>Send invitation</Button></>}>
      <form id="invite-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Email *" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setEmailError(undefined); }} error={emailError} maxLength={120} placeholder="colleague@company.com" />
          <div className="space-y-1"><Select label="Role" required value={newRole} onChange={(e) => setNewRole(e.target.value as RoleGroup)} options={roleOptions(roles)} /><p className="text-xs text-slate-500">{ROLE_HELP[newRole]}</p></div>
        </div>
        {newRole === 'staff' && <PermissionMatrix modules={catalog.modules} value={permissions} onChange={setPermissions} canGrant={canGrant} />}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
}

function EditMemberModal({ member, catalog, roles, canAccess, canProfile, canGrant, onClose, onSaved }: { member: TeamMember; catalog: PermissionCatalog; roles: RoleGroup[]; canAccess: boolean; canProfile: boolean; canGrant: (p: Permission) => boolean; onClose: () => void; onSaved: () => void }) {
  const startGroup = roleGroup(member.role);
  const [group, setGroup] = useState<RoleGroup>(startGroup);
  const [permissions, setPermissions] = useState<Permission[]>(member.permissions);
  const [profile, setProfile] = useState(toProfile(member.profile));
  const [phoneError, setPhoneError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const setP = (k: keyof ProfileForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setProfile((x) => ({ ...x, [k]: e.target.value }));

  const chooseRole = (next: RoleGroup) => {
    setGroup(next);
    // Back to the role they had: their own access. Newly Staff: the Staff defaults they can give.
    if (next === 'staff') setPermissions(startGroup === 'staff' ? member.permissions : catalog.staffDefaults.filter(canGrant));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = profile.workPhone.trim();
    const badPhone = phone && phone !== (member.profile?.workPhone ?? '') && !FIELD_FORMATS.mobile.valid(phone);
    setPhoneError(badPhone ? FIELD_FORMATS.mobile.message : undefined);
    if (badPhone) return;
    setSaving(true);
    setError(null);
    try {
      if (canAccess && group !== startGroup) await api.patch(`/v1/app/team/${member._id}/role`, { role: group });
      const changed = [...permissions].sort().join() !== [...member.permissions].sort().join();
      if (canAccess && group === 'staff' && (changed || group !== startGroup)) await api.patch(`/v1/app/team/${member._id}/permissions`, { permissions });
      if (canProfile) {
        const { employeeCode, joiningDate, workPhone, ...rest } = profile;
        await api.put(`/v1/app/staff/${member.userId._id}/profile`, {
          ...rest,
          ...(employeeCode.trim() ? { employeeCode: employeeCode.trim() } : {}),
          ...(joiningDate ? { joiningDate } : {}),
          ...(workPhone.trim() !== (member.profile?.workPhone ?? '') ? { workPhone: workPhone.trim() } : {}),
        });
      }
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="2xl" title={`Edit ${member.userId.name}`} description={member.userId.email}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="member-edit" isLoading={saving}>Save</Button></>}>
      <form id="member-edit" onSubmit={save} noValidate className="space-y-5">
        {canAccess && (
          <section className="space-y-3">
            <h3 className="text-[14px] font-semibold text-slate-900">Role and access</h3>
            <div className="sm:max-w-xs space-y-1"><Select label="Role" required value={group} onChange={(e) => chooseRole(e.target.value as RoleGroup)} options={roleOptions(roles)} /><p className="text-xs text-slate-500">{ROLE_HELP[group]}</p></div>
            {group === 'staff' && <PermissionMatrix modules={catalog.modules} value={permissions} onChange={setPermissions} canGrant={canGrant} />}
          </section>
        )}
        {canProfile && (
          <section className="space-y-3">
            <h3 className="text-[14px] font-semibold text-slate-900">Company profile</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Designation" value={profile.designation} onChange={setP('designation')} maxLength={100} />
              <Input label="Employee code" value={profile.employeeCode} onChange={setP('employeeCode')} maxLength={40} />
              <Input label="Branch" value={profile.branch} onChange={setP('branch')} maxLength={100} />
              <Input label="Department" value={profile.department} onChange={setP('department')} maxLength={100} />
              <DatePicker label="Joining date" value={profile.joiningDate} onChange={(v) => setProfile((x) => ({ ...x, joiningDate: v }))} max={todayISO()} />
              <Select label="Employment status" value={profile.employmentStatus} onChange={setP('employmentStatus')} options={EMPLOYMENT.map((s) => ({ label: s === 'OnLeave' ? 'On leave' : s, value: s }))} />
              <Input label="Work phone" format="mobile" value={profile.workPhone} onChange={(e) => { setPhoneError(undefined); setP('workPhone')(e); }} error={phoneError} placeholder="9876543210" />
            </div>
          </section>
        )}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </form>
    </Modal>
  );
}

