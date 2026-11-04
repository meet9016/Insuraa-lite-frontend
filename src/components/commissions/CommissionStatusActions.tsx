/**
 * Approve / Mark paid / Send back / Cancel buttons for one commission record (commissions.approve
 * only; nothing is shown otherwise). Each asks for confirmation; "Mark paid" also takes the payment
 * reference and date. Paid and Cancelled records are final (the backend refuses any change).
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

const ACTIONS: Record<CommissionStatus, { to: CommissionStatus; label: string; tone: 'primary' | 'danger' }[]> = {
  Pending: [{ to: 'Approved', label: 'Approve', tone: 'primary' }, { to: 'Cancelled', label: 'Cancel', tone: 'danger' }],
  Approved: [{ to: 'Paid', label: 'Mark paid', tone: 'primary' }, { to: 'Pending', label: 'Send back', tone: 'primary' }, { to: 'Cancelled', label: 'Cancel', tone: 'danger' }],
  Paid: [],
  Cancelled: [],
};

const field = 'w-full h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px]';

export const CommissionStatusActions = ({ commission, onChanged, size = 'sm' }: { commission: Commission; onChanged: () => void; size?: 'sm' | 'md' }) => {
  const { can } = useAuth();
  const toast = useToast();
  const [action, setAction] = useState<(typeof ACTIONS)[CommissionStatus][number] | null>(null);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(indiaToday());
  const [reason, setReason] = useState('');
  if (!can('commissions.approve') || ACTIONS[commission.status].length === 0) return null;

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
      {ACTIONS[commission.status].map((a) => (
        <Button key={a.to} size={size} variant={a.tone === 'danger' ? 'ghost' : 'outline'} className={a.tone === 'danger' ? 'text-rose-700' : undefined} onClick={() => { setReference(''); setReason(''); setPaidOn(indiaToday()); setAction(a); }}>
          {a.label}
        </Button>
      ))}
      <ConfirmDialog
        isOpen={!!action}
        title={action ? `${action.label}: ${commission.policyNumber}` : ''}
        message={<>Total payout <strong>{inr(commission.payoutPaise)}</strong>{commission.agent ? <> to {commission.agent.name}</> : null}.{action?.to === 'Cancelled' ? ' A cancelled commission cannot be reopened.' : action?.to === 'Paid' ? ' A paid commission is final.' : ''}</>}
        confirmLabel={action?.label ?? 'Confirm'}
        tone={action?.tone ?? 'primary'}
        onConfirm={run}
        onClose={() => setAction(null)}
      >
        {action?.to === 'Paid' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cm-paid-on" className="block text-[13px] font-semibold text-slate-600 mb-1.5">Paid on</label>
              <input id="cm-paid-on" type="date" max={indiaToday()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="cm-ref" className="block text-[13px] font-semibold text-slate-600 mb-1.5">Reference (optional)</label>
              <input id="cm-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} placeholder="UTR / cheque no." className={field} />
            </div>
          </div>
        )}
        {action?.to === 'Cancelled' && (
          <div>
            <label htmlFor="cm-reason" className="block text-[13px] font-semibold text-slate-600 mb-1.5">Reason (optional)</label>
            <input id="cm-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={field} />
          </div>
        )}
      </ConfirmDialog>
    </span>
  );
};
