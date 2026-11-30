/**
 * "Customer app" panel on the customer page: whether this customer uses the Insuraa Customer app,
 * their invitations, and (customers.appInvite) invite / resend / revoke invitation / revoke access.
 * Inviting never creates a customer record: the invitation is for THIS record, to its own email.
 * Rules in src/lib/appAccess.ts; the backend enforces permissions and agent scope.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Smartphone, Send, RotateCw } from 'lucide-react';
import api, { getErrorCode, getErrorMessage } from '../../lib/api';
import { formatDate } from '../../lib/utils';
import { AppAccess, INVITATION_LANGUAGES, INVITATION_STATUS_LABELS, InvitationLanguage, STATE_LABELS, appAccessErrorMessage, appAccessView, languageLabel } from '../../lib/appAccess';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';

export function AppAccessPanel({ customerId, customerName }: { customerId: string; customerName: string }) {
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<AppAccess | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [language, setLanguage] = useState<InvitationLanguage>('en');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'invitation' | 'access' | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setData((await api.get(`/v1/app/customers/${customerId}/app-access`)).data.data);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'App access could not be loaded.'));
    }
  }, [customerId]);
  useEffect(() => {
    load();
  }, [load]);

  const firstName = customerName.split(' ')[0];
  const header = (
    <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
      <Smartphone className="w-4 h-4 text-primary-600" />
      Customer app
    </h2>
  );

  if (loadError) {
    return (
      <Card className="p-5 space-y-3">
        {header}
        <p className="text-[13px] text-rose-700">{loadError}</p>
        <Button size="sm" variant="outline" onClick={load}><RotateCw className="w-3.5 h-3.5 mr-1" />Try again</Button>
      </Card>
    );
  }
  if (!data) {
    return (
      <Card className="p-5 space-y-3">
        {header}
        <p className="text-[13px] text-slate-500">Loading app access...</p>
      </Card>
    );
  }

  const view = appAccessView(data, can('customers.appInvite'));
  const state = STATE_LABELS[view.state];
  const openInvite = () => {
    setLanguage(view.pending?.language ?? 'en');
    setSendError(null);
    setInviteOpen(true);
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setSendError(null);
    try {
      await api.post(`/v1/app/customers/${customerId}/app-invitations`, { channel: 'email', language });
      setInviteOpen(false);
      toast.success(view.pending ? 'A new invitation was sent. The earlier one no longer works.' : `Invitation sent to ${data.destinationHint}.`);
      await load();
    } catch (err) {
      setSendError(appAccessErrorMessage(getErrorCode(err), getErrorMessage(err, 'The invitation could not be sent.')));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        {header}
        <Badge variant={state.variant}>{state.label}</Badge>
      </div>

      <div className="text-[13px] space-y-1.5">
        {view.state === 'linked' && data.link && (
          <p className="text-slate-600">
            {firstName} signed up on {formatDate(data.link.linkedAt)}
            {data.link.lastUsedAt ? ` · last used ${formatDate(data.link.lastUsedAt)}` : ''}. They see their own policies and claims from this agency.
          </p>
        )}
        {view.state === 'pending' && view.pending && (
          <p className="text-slate-600">
            Invitation sent to <span className="font-mono">{view.pending.destinationHint}</span> in {languageLabel(view.pending.language)} on {formatDate(view.pending.createdAt)}; valid until {formatDate(view.pending.expiresAt)}.
          </p>
        )}
        {view.state === 'not_invited' && (
          <p className="text-slate-600">
            Invite {firstName} to see their policies, renewals and claims in the Insuraa Customer app. The invitation goes to <span className="font-mono">{data.destinationHint}</span>; they confirm it with a one-time code.
          </p>
        )}
        {view.hint && <p className={view.state === 'needs_email' ? 'text-rose-700' : 'text-amber-700'}>{view.hint}</p>}
      </div>

      {(view.actions.invite || view.actions.resend || view.actions.revokeInvitation || view.actions.revokeAccess) && (
        <div className="flex flex-wrap gap-2">
          {view.actions.invite && <Button size="sm" onClick={openInvite}><Send className="w-3.5 h-3.5 mr-1.5" />Invite to app</Button>}
          {view.actions.resend && <Button size="sm" variant="outline" onClick={openInvite}><RotateCw className="w-3.5 h-3.5 mr-1.5" />Resend invitation</Button>}
          {view.actions.revokeInvitation && <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => setConfirm('invitation')}>Revoke invitation</Button>}
          {view.actions.revokeAccess && <Button size="sm" variant="ghost" className="text-rose-700 -ml-2" onClick={() => setConfirm('access')}>Revoke app access</Button>}
        </div>
      )}

      {data.invitations.length > 0 && (
        <details className="text-[12.5px]">
          <summary className="cursor-pointer text-slate-500">Invitation history ({data.invitations.length})</summary>
          <ul className="mt-2 divide-y divide-slate-900/[0.06]">
            {data.invitations.map((i) => (
              <li key={i.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-600">{formatDate(i.createdAt)} · {languageLabel(i.language)}{i.deliveryStatus === 'FAILED' ? ' · email not delivered' : i.deliveryStatus === 'QUEUED' ? ' · email sending…' : ''}</span>
                <Badge variant={INVITATION_STATUS_LABELS[i.status].variant}>{INVITATION_STATUS_LABELS[i.status].label}</Badge>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        busy={sending}
        title={view.pending ? 'Resend app invitation' : 'Invite to the customer app'}
        description={view.pending ? 'A new invitation replaces the current one; the earlier link and code stop working.' : `${customerName} gets an email with a link and an invitation code. Nothing else changes in their record.`}
        footer={<><Button variant="outline" onClick={() => setInviteOpen(false)} disabled={sending}>Cancel</Button><Button type="submit" form="app-invite-form" isLoading={sending}>{view.pending ? 'Resend' : 'Send invitation'}</Button></>}
      >
        <form id="app-invite-form" onSubmit={send} className="space-y-3">
          <p className="text-[13px] text-slate-600">Sent to <span className="font-mono">{data.destinationHint}</span> (the email on this customer record).</p>
          <Select label="Invitation language" value={language} onChange={(e) => setLanguage(e.target.value as InvitationLanguage)} options={INVITATION_LANGUAGES} />
          <p className="text-[12.5px] text-slate-500">The invitation is valid for 3 days. The customer confirms it with a code sent to the same address.</p>
          {sendError && <p className="text-[13px] text-rose-700">{sendError}</p>}
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={confirm === 'invitation'}
        title="Revoke the invitation?"
        message="The invitation link and code stop working at once. You can send a new invitation later."
        confirmLabel="Revoke invitation"
        tone="danger"
        onConfirm={async () => {
          await api.post(`/v1/app/customers/${customerId}/app-invitations/${view.pending!.id}/revoke`);
          toast.success('Invitation revoked.');
          await load();
        }}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        isOpen={confirm === 'access'}
        title={`Revoke ${firstName}’s app access?`}
        message={`${customerName} can no longer see this agency’s policies in the Insuraa Customer app. Their app account and other agencies are not affected, and nothing is deleted from this record. You can invite them again later.`}
        confirmLabel="Revoke access"
        tone="danger"
        onConfirm={async () => {
          await api.post(`/v1/app/customers/${customerId}/app-access/revoke`, {});
          toast.success('App access revoked.');
          await load();
        }}
        onClose={() => setConfirm(null)}
      />
    </Card>
  );
}
