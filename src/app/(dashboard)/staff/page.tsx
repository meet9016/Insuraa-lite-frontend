/**
 * Staff directory for the current workspace (/v1/app/staff): every active member with their
 * organization profile (designation, employee code, branch, department, joining date, status).
 * The profile belongs to THIS organization only; the same person can have a different profile in
 * another workspace. People with staff.update can edit profiles. Login details are never edited here.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { IdCard, RefreshCw, Pencil } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { StaffMember, StaffProfile } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Badge } from '../../../components/ui/Badge';
import { formatDate } from '../../../lib/utils';
import { SortTh, useSort } from '../../../components/ui/Table';
import { DatePicker } from '../../../components/ui/DatePicker';
import { todayISO } from '../../../lib/dates';

const EMPLOYMENT = ['Active', 'OnLeave', 'Resigned', 'Terminated'];
type ProfileForm = { designation: string; employeeCode: string; branch: string; department: string; joiningDate: string; employmentStatus: StaffProfile['employmentStatus']; workPhone: string };

const toForm = (p: StaffProfile | null): ProfileForm => ({
  designation: p?.designation ?? '',
  employeeCode: p?.employeeCode ?? '',
  branch: p?.branch ?? '',
  department: p?.department ?? '',
  joiningDate: p?.joiningDate ? p.joiningDate.slice(0, 10) : '',
  employmentStatus: p?.employmentStatus ?? 'Active',
  workPhone: p?.workPhone ?? '',
});

export default function StaffPage() {
  const { can } = useAuth();
  const canEdit = can('staff.update');
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const { sorted, sort, setSort } = useSort(staff, {
    name: (s) => s.name,
    role: (s) => s.role,
    designation: (s) => s.profile?.designation,
    code: (s) => s.profile?.employeeCode,
    branch: (s) => s.profile?.branch,
    status: (s) => s.profile?.employmentStatus,
    joined: (s) => { const d = s.profile?.joiningDate ?? s.joinedAt; return d ? new Date(d) : null; },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<ProfileForm>(toForm(null));
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStaff((await api.get('/v1/app/staff')).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load staff.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      // Empty optional fields are left out instead of being sent as "".
      const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
      await api.put(`/v1/app/staff/${editing.userId}/profile`, body);
      setEditing(null);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5">
            <IdCard className="w-6 h-6 text-primary-600" />
            <span>Staff</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Your organization&apos;s staff records. To add someone, invite them from the Team page.</p>
        </div>
        <button onClick={() => load()} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
      </div>

      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}

      {editing && (
        <Card className="p-5">
          <form onSubmit={save} className="space-y-4">
            <p className="text-sm font-semibold text-slate-900">Profile of {editing.name}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              <Input label="Employee code" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
              <Input label="Branch" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} />
              <Input label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              <DatePicker label="Joining date" value={form.joiningDate} onChange={(v) => setForm({ ...form, joiningDate: v })} max={todayISO()} />
              <Select label="Employment status" value={form.employmentStatus} onChange={(e) => setForm({ ...form, employmentStatus: e.target.value as ProfileForm['employmentStatus'] })} options={EMPLOYMENT.map((s) => ({ label: s, value: s }))} />
              <Input label="Work phone" value={form.workPhone} onChange={(e) => setForm({ ...form, workPhone: e.target.value })} />
            </div>
            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Save profile</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-0 overflow-x-auto">
        <table className="ins-table w-full text-left text-[13px]">
          <thead>
            <tr>
              <SortTh className="py-3 px-4" label="Name" sortKey="name" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Role" sortKey="role" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Designation" sortKey="designation" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Employee code" sortKey="code" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Branch" sortKey="branch" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Status" sortKey="status" sort={sort} onSort={setSort} />
              <SortTh className="py-3 px-4" label="Joined" sortKey="joined" sort={sort} onSort={setSort} />
              <th className="py-3 px-4" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="py-10 text-center text-slate-400">Loading staff...</td></tr>
            ) : staff.length === 0 ? (
              <tr><td colSpan={8} className="py-10 text-center text-slate-400">No staff yet.</td></tr>
            ) : (
              sorted.map((s) => (
                <tr key={s.userId}>
                  <td className="py-3 px-4"><p className="font-semibold text-slate-900">{s.name}</p><p className="text-slate-500">{s.email}</p></td>
                  <td className="py-3 px-4"><Badge>{s.role}</Badge></td>
                  <td className="py-3 px-4">{s.profile?.designation || '—'}</td>
                  <td className="py-3 px-4">{s.profile?.employeeCode || '—'}</td>
                  <td className="py-3 px-4">{s.profile?.branch || '—'}</td>
                  <td className="py-3 px-4">{s.profile ? <Badge variant={s.profile.employmentStatus === 'Active' ? 'success' : 'warning'}>{s.profile.employmentStatus}</Badge> : <span className="text-slate-400">no profile</span>}</td>
                  <td className="py-3 px-4 text-slate-500">{formatDate(s.profile?.joiningDate ?? s.joinedAt ?? undefined)}</td>
                  <td className="py-3 px-4 text-right">
                    {canEdit && (
                      <button className="text-slate-500 hover:text-primary-600" title="Edit profile" onClick={() => { setEditing(s); setForm(toForm(s.profile)); }}>
                        <Pencil className="w-4 h-4 inline" />
                      </button>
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
