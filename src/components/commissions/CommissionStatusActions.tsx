/**
 * Approve / Send back / Cancel buttons for one commission record (commissions.approve only). Each
 * asks for confirmation. Approval is separate from settlement: money is recorded as a payment. "Mark
 * paid" remains only for older records with no agent share set; a record with payments allocated
 * can't be sent back or cancelled until they are reversed (the backend refuses it too).
 */
'use client';

import React, { useState } from 'react';
import api from '../../lib/api';
import { inr, indiaToday } from '../../lib/workflow';
import { Commission, CommissionStatus } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { field } from '../../lib/ui';
import { DatePicker } from '../ui/DatePicker';
import { FieldLabel } from '../ui/FieldLabel';

const ACTIONS: Record<CommissionStatus, { to: CommissionStatus; label: string; tone: 'primary' | 'danger' }[]> = {
  Pending: [{ to: 'Approved', label: 'Approve', tone: 'primary' }, { to: 'Cancelled', label: 'Cancel', tone: 'danger' }],
  Approved: [{ to: 'Paid', label: 'Mark paid', tone: 'primary' }, { to: 'Pending', label: 'Send back', tone: 'primary' }, { to: 'Cancelled', label: 'Cancel', tone: 'danger' }],
  Paid: [],
  Cancelled: [],
};


export const CommissionStatusActions = ({ commission, onChanged, size = 'sm', only }: { commission: Commission; onChanged: () => void; size?: 'sm' | 'md'; only?: CommissionStatus[] }) => {
  const { can } = useAuth();
  const toast = useToast();
  const [action, setAction] = useState<(typeof ACTIONS)[CommissionStatus][number] | null>(null);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(indiaToday());
  const [reason, setReason] = useState('');
  const settledSomething = (commission.ledger?.agency?.receivedPaise ?? 0) > 0 || (commission.ledger?.agent?.paidPaise ?? 0) > 0;
  const actions = ACTIONS[commission.status].filter((a) => (!only || only.includes(a.to)) && (a.to === 'Paid' ? commission.ledger?.distribution === 'unset' && !settledSomething : a.to === 'Approved' || !settledSomething));
  if (!can('commissions.approve') || actions.length === 0) return null;

  const run = async () => {
    if (!action) return;
    await api.post(`/v1/app/commissions/${commission._id}/status`, {
      status: action.to,
      ...(action.to === 'Paid' ? { paidOn, ...(reference.trim() ? { paymentReference: reference.trim() } : {}) } : {}),
      ...(action.to === 'Cancelled' && reason.trim() ? { reason: reason.trim() } : {}),
    });
    toast.success(action.to === 'Paid' ? 'Commission marked as paid.' : action.to === 'Approved' ? 'Commission approved.' : action.to === 'Pending' ? 'Commission sent back to Pending.' : 'Commission cancelled.');
    onChanged();
  };

  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {actions.map((a) => (
        <Button key={a.to} size={size} variant={a.tone === 'danger' ? 'ghost' : 'outline'} className={a.tone === 'danger' ? 'text-rose-700' : undefined} onClick={() => { setReference(''); setReason(''); setPaidOn(indiaToday()); setAction(a); }}>
          {a.label}
        </Button>
      ))}
      <ConfirmDialog
        isOpen={!!action}
        title={action ? `${action.label}: ${commission.policyNumber}` : ''}
        message={<>Commission after TDS <strong>{inr(commission.payoutPaise)}</strong>{commission.agent ? <> · agent {commission.agent.name}</> : null}.{action?.to === 'Cancelled' ? ' A cancelled commission cannot be reopened.' : action?.to === 'Paid' ? ' A paid commission is final.' : ''}</>}
        confirmLabel={action?.label ?? 'Confirm'}
        tone={action?.tone ?? 'primary'}
        onConfirm={run}
        onClose={() => setAction(null)}
      >
        {action?.to === 'Paid' && (
          <div className="grid grid-cols-2 gap-3">
            <DatePicker id="cm-paid-on" label="Paid on" max={indiaToday()} value={paidOn} onChange={setPaidOn} />
            <div>
              <FieldLabel htmlFor="cm-ref" optional className="mb-1.5">Reference</FieldLabel>
              <input id="cm-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} placeholder="UTR / cheque no." className={field} />
            </div>
          </div>
        )}
        {action?.to === 'Cancelled' && (
          <div>
            <FieldLabel htmlFor="cm-reason" optional className="mb-1.5">Reason</FieldLabel>
            <input id="cm-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={field} />
          </div>
        )}
      </ConfirmDialog>
    </span>
  );
};
