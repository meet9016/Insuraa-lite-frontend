/**
 * Profile (/customer/profile):
 *   - the agency's record of the customer (read-only; changes go through a request)
 *   - the Insuraa account (name, email / mobile, language) and agencies linked to it (+ join another)
 *   - change password, notification settings, signed-in devices (sign out one / everywhere)
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LogOut, Monitor, Plus } from 'lucide-react';
import { useCustomerAuth } from '../../../../context/CustomerAuthContext';
import { capi, customerSession, unwrap } from '../../../../lib/customerApi';
import { CustomerProfile, DeviceSession, fmtDate, fmtDateTime, NotificationPrefs } from '../../../../lib/customerTypes';
import { Async, Facts, PageTitle, Panel, Status, useCustomerData } from '../../../../components/customer/kit';
import { passwordProblem } from '../../../../components/customer/passwordRules';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { ErrorState } from '../../../../components/ui/States';
import { useToast } from '../../../../components/ui/Toast';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../../../lib/api';

const LANGS = [{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी (Hindi)' }, { value: 'gu', label: 'ગુજરાતી (Gujarati)' }];
const PREFS: [keyof NotificationPrefs, string][] = [['renewals', 'Renewals and expiry'], ['documents', 'Documents and requests for documents'], ['requests', 'Replies to my requests'], ['claims', 'Claim help updates']];

const ChangePassword = () => {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = !current ? 'Enter your current password.' : passwordProblem(next) ?? (next !== confirm ? 'The two new passwords don’t match.' : next === current ? 'Choose a password different from the current one.' : null);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      // Other sessions are signed out; this one continues with the new access token.
      const r = await unwrap<{ tokens: { accessToken: string } }>(capi.post('/auth/change-password', { currentPassword: current, newPassword: next }));
      customerSession.save({ accessToken: r.tokens.accessToken });
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Password changed. Other devices were signed out.');
    } catch (err) {
      setError(getErrorMessage(err, 'The password could not be changed.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      {error && <ErrorState message={error} compact />}
      <Input label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Input label="New password" type="password" autoComplete="new-password" helperText="At least 8 characters, with a letter and a number" value={next} onChange={(e) => setNext(e.target.value)} />
      <Input label="Repeat new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <div className="flex justify-end"><Button type="submit" isLoading={busy}>Change password</Button></div>
    </form>
  );
};

export default function CustomerProfilePage() {
  const { account, links, activeLinkId, reload, signOut } = useCustomerAuth();
  const toast = useToast();
  const confirmDlg = useConfirm();
  const profile = useCustomerData(() => unwrap<CustomerProfile>(capi.get('/profile')));
  const prefs = useCustomerData(() => unwrap<NotificationPrefs>(capi.get('/me/notification-preferences')));
  const sessions = useCustomerData(() => unwrap<DeviceSession[]>(capi.get('/auth/sessions')));

  const setLanguage = async (preferredLanguage: string) => {
    try {
      await capi.patch('/me', { preferredLanguage });
      await reload();
      toast.success('Language saved. Emails from your agency will use it.');
    } catch (e) {
      toast.apiError(e);
    }
  };

  const togglePref = async (k: keyof NotificationPrefs, v: boolean) => {
    try {
      prefs.set(await unwrap<NotificationPrefs>(capi.patch('/me/notification-preferences', { [k]: v })));
    } catch (e) {
      toast.apiError(e);
    }
  };

  const revoke = (s: DeviceSession) =>
    confirmDlg({ title: 'Sign out this device?', confirmLabel: 'Sign out', action: async () => { await capi.delete(`/auth/sessions/${s.id}`); sessions.reload(); } });

  return (
    <>
      <PageTitle title="Profile" subtitle="Your details, account and security." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Your details with the agency" action={<Link href="/customer/requests?new=profile_update" className="text-[13px] font-semibold text-primary-600">Request a change</Link>}>
          <Async q={profile} lines={4}>
            {(p) => (
              <Facts
                rows={[
                  ['Name', p.name],
                  ['Email', p.email],
                  ['Mobile', p.phone],
                  ['Date of birth', p.dateOfBirth ? fmtDate(p.dateOfBirth) : null],
                  ['Gender', p.gender],
                  ['Address', p.address ? [p.address.street, p.address.city, p.address.state, p.address.zipCode].filter(Boolean).join(', ') : null],
                ]}
              />
            )}
          </Async>
        </Panel>

        <Panel title="Your Insuraa account">
          <div className="space-y-4">
            <Facts rows={[['Name', account?.name], ['Email', account?.email ? `${account.email}${account.emailVerified ? ' (verified)' : ''}` : null], ['Mobile', account?.mobile]]} />
            <Select label="Language for messages" value={account?.preferredLanguage ?? 'en'} onChange={(e) => setLanguage(e.target.value)} options={LANGS} />
            <div>
              <p className="mb-2 text-[12.5px] font-medium text-slate-500">Agencies</p>
              <ul className="space-y-1.5">
                {links.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="font-semibold text-slate-900">{l.agencyName}{l.id === activeLinkId ? <span className="font-normal text-slate-500"> · open now</span> : null}</span>
                    <Status s={l.availability} />
                  </li>
                ))}
              </ul>
              <Link href="/customer/invite" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary-600"><Plus className="h-4 w-4" />Join another agency with an invitation code</Link>
            </div>
          </div>
        </Panel>

        <Panel title="Change password"><ChangePassword /></Panel>

        <Panel title="Notification settings">
          <Async q={prefs} lines={4}>
            {(p) => (
              <div className="space-y-3">
                <p className="text-[13px] text-slate-500">Choose what we notify you about. Everything also stays in your notification list.</p>
                {PREFS.map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between gap-3 text-[13.5px] text-slate-800">
                    {label}
                    <input type="checkbox" checked={!!p[k]} onChange={(e) => togglePref(k, e.target.checked)} className="h-4 w-4" />
                  </label>
                ))}
              </div>
            )}
          </Async>
        </Panel>

        <Panel title="Signed-in devices" className="lg:col-span-2" action={<Button size="sm" variant="ghost" onClick={() => confirmDlg({ title: 'Sign out everywhere?', message: 'You will be signed out on this browser and all your phones.', confirmLabel: 'Sign out everywhere', action: () => signOut(true) })}><LogOut className="mr-1.5 h-3.5 w-3.5" />Sign out everywhere</Button>} flush>
          <Async q={sessions} lines={3}>
            {(rows) => (
              <ul className="divide-y divide-slate-900/[0.06]">
                {rows.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <Monitor className="h-5 w-5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1 text-[13.5px]">
                      <p className="truncate font-semibold text-slate-900">{s.device || 'Unknown device'}{s.current ? <span className="font-normal text-emerald-600"> · this browser</span> : null}</p>
                      <p className="text-[12px] text-slate-500">Signed in {fmtDateTime(s.createdAt)} · last used {fmtDateTime(s.lastUsedAt)}</p>
                    </div>
                    {!s.current && <Button size="sm" variant="ghost" onClick={() => revoke(s)}>Sign out</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Async>
        </Panel>
      </div>
    </>
  );
}
