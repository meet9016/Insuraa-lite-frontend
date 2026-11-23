/**
 * One payment: its details, what it was allocated to, and (commissions.approve) allocating the rest
 * or correcting it. Corrections are reversals with a reason: the history always stays.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileText, RotateCcw } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { HISTORY_LABEL, SETTLEMENT_TONE, allocatePayment, checkAllocation, getEligible, getPayment, newRequestKey, openPaymentAttachment, reverseAllocation, reversePayment } from '../../lib/commissions';
import { inr } from '../../lib/workflow';
import { formatDate } from '../../lib/utils';
import { field } from '../../lib/ui';
import { useAuth } from '../../context/AuthContext';
import { CommissionAllocationRow, CommissionPayment, EligibleCommission } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FieldLabel } from '../ui/FieldLabel';
import { LoadingBlock } from '../ui/States';
import { useToast } from '../ui/Toast';
import { AllocationTable } from './AllocationTable';

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div><dt className="text-[12px] text-slate-500">{label}</dt><dd className="text-[13.5px] font-semibold text-slate-900 break-words">{children}</dd></div>
);

export const PaymentDetailModal = ({ paymentId, startAllocating = false, onClose, onChanged }: { paymentId: string; startAllocating?: boolean; onClose: () => void; onChanged: () => void }) => {
  const { can } = useAuth();
  const toast = useToast();
  const canSettle = can('commissions.approve');
  const [payment, setPayment] = useState<CommissionPayment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allocating, setAllocating] = useState(startAllocating);
  const [eligible, setEligible] = useState<EligibleCommission[] | null>(null);
  const [eligibleError, setEligibleError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reversing, setReversing] = useState<{ allocation: CommissionAllocationRow | null } | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const requestKey = useRef(newRequestKey());

  const load = useCallback(async () => {
    try {
      setPayment(await getPayment(paymentId));
      setLoadError(null);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Could not load the payment.'));
    }
  }, [paymentId]);
  useEffect(() => {
    void load();
  }, [load]);

  const party = payment?.direction === 'incoming' ? payment.insuranceCompanyId : payment?.agentId;
  useEffect(() => {
    if (!allocating || !payment || !party) return;
    let live = true;
    setEligible(null);
    setEligibleError(null);
    getEligible(payment.direction === 'incoming' ? { direction: 'incoming', insuranceCompanyId: party } : { direction: 'outgoing', agentId: party }).then(
      (r) => live && setEligible(r),
      (err) => live && setEligibleError(getErrorMessage(err, 'Could not load the policies.'))
    );
    return () => {
      live = false;
    };
  }, [allocating, payment?.direction, party, payment?.allocatedPaise]);

  const available = payment?.unallocatedPaise ?? 0;
  const check = useMemo(() => checkAllocation(available, eligible ?? [], values), [available, eligible, values]);

  const allocate = async () => {
    if (!check.valid || !check.items.length) {
      setError(check.items.length ? 'Fix the amounts marked in red.' : 'Enter an amount for at least one policy.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await allocatePayment(paymentId, check.items, requestKey.current);
      requestKey.current = newRequestKey();
      setPayment(updated);
      setValues({});
      setAllocating(false);
      toast.success('Payment allocated.');
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not allocate the payment.'));
    } finally {
      setSaving(false);
    }
  };

  const runReversal = async () => {
    const why = reason.trim();
    if (why.length < 3) {
      setReasonError('Explain the correction.');
      throw new Error('reason');
    }
    const updated = reversing?.allocation ? await reverseAllocation(paymentId, reversing.allocation._id, why) : await reversePayment(paymentId, why);
    setPayment(updated);
    toast.success(reversing?.allocation ? 'Allocation reversed. The amount is unallocated again.' : 'Payment reversed.');
    onChanged();
  };

  const active = payment?.state === 'Active';
  const incoming = payment?.direction === 'incoming';

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="2xl" title={payment?.reference ?? 'Payment'} description={payment ? `${incoming ? 'Received from' : 'Paid to'} ${payment.party}` : undefined}
      footer={
        <>
          {canSettle && active && <Button variant="ghost" className="mr-auto text-rose-700" onClick={() => { setReason(''); setReasonError(undefined); setReversing({ allocation: null }); }}><RotateCcw className="w-4 h-4 mr-1.5" />Reverse payment</Button>}
          <Button variant="outline" onClick={onClose} disabled={saving}>Close</Button>
          {canSettle && active && available > 0 && (allocating ? <Button onClick={allocate} isLoading={saving}>Save allocation</Button> : <Button onClick={() => setAllocating(true)}>Allocate</Button>)}
        </>
      }>
      {loadError ? (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-[13px] text-rose-700">{loadError}</p>
      ) : !payment ? (
        <LoadingBlock lines={5} />
      ) : (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-100/70 px-4 py-3">
            <Fact label="Amount">{inr(payment.amountPaise)}</Fact>
            <Fact label="Allocated">{inr(payment.allocatedPaise)}</Fact>
            <Fact label="Unallocated">{inr(payment.unallocatedPaise)}</Fact>
            <Fact label="Status"><Badge variant={SETTLEMENT_TONE[payment.paymentStatus]}>{payment.paymentStatus}</Badge></Fact>
          </dl>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Fact label="Payment date">{formatDate(payment.paymentDate)}</Fact>
            <Fact label="Mode">{payment.mode}</Fact>
            <Fact label="Transaction ref.">{payment.transactionRef || '—'}</Fact>
            <Fact label="Bank ref.">{payment.bankRef || '—'}</Fact>
          </dl>
          {payment.notes && <p className="text-[13px] text-slate-700">{payment.notes}</p>}
          {payment.attachment && <button type="button" onClick={() => openPaymentAttachment(payment._id).catch((err) => toast.error(getErrorMessage(err, 'Could not open the attachment.')))} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary-700 hover:underline"><FileText className="w-4 h-4" />{payment.attachment.fileName}</button>}
          {payment.state === 'Reversed' && <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-800">Reversed on {formatDate(payment.reversedAt ?? undefined)}{payment.reversalReason ? `: ${payment.reversalReason}` : ''}</p>}

          {allocating && active && (
            <section className="space-y-2" aria-label="Allocate this payment">
              <h3 className="text-[14px] font-semibold text-slate-900">Allocate to policies</h3>
              <AllocationTable rows={eligible} values={values} onChange={setValues} availablePaise={available} direction={payment.direction} error={eligibleError} partyId={party} />
              {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
            </section>
          )}

          <section className="space-y-2" aria-label="Allocation history">
            <h3 className="text-[14px] font-semibold text-slate-900">Allocation history</h3>
            {(payment.allocations ?? []).length === 0 ? (
              <p className="text-[13px] text-slate-500">Not allocated to any policy yet.</p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08] text-[13px]">
                {payment.allocations!.map((a) => (
                  <li key={a._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="font-mono font-semibold text-slate-900">{a.policyNumber}</span>
                    <span className="tabular-nums">{inr(a.amountPaise)}</span>
                    <span className="text-[12px] text-slate-500">{formatDate(a.createdAt)}{a.createdBy?.name ? ` · ${a.createdBy.name}` : ''}</span>
                    {a.state === 'Reversed' ? <span className="ml-auto text-[12px] text-rose-700" title={a.reversalReason ?? undefined}>Reversed</span> : canSettle && active && <button type="button" onClick={() => { setReason(''); setReasonError(undefined); setReversing({ allocation: a }); }} className="ml-auto text-[12.5px] font-semibold text-rose-700 hover:underline">Reverse</button>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(payment.history ?? []).length > 0 && (
            <details className="text-[13px]">
              <summary className="cursor-pointer font-semibold text-slate-700">Activity</summary>
              <ul className="mt-2 space-y-1 text-slate-600">
                {payment.history!.map((h, i) => <li key={i}>{formatDate(h.at)} · {HISTORY_LABEL[h.action] ?? h.action}{h.by?.name ? ` · ${h.by.name}` : ''}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      <ConfirmDialog
        isOpen={!!reversing}
        title={reversing?.allocation ? `Reverse allocation to ${reversing.allocation.policyNumber}?` : 'Reverse this payment?'}
        message={reversing?.allocation ? <>{inr(reversing.allocation.amountPaise)} goes back to this payment’s unallocated amount, and the policy’s balance goes up. The record stays in the history.</> : 'All its allocations are reversed too. It stays on record, marked as reversed.'}
        confirmLabel="Reverse"
        onConfirm={runReversal}
        onClose={() => setReversing(null)}
      >
        <div>
          <FieldLabel htmlFor="pd-reason" required className="mb-1.5">Reason</FieldLabel>
          <input id="pd-reason" value={reason} maxLength={500} onChange={(e) => { setReason(e.target.value); setReasonError(undefined); }} className={field} />
          {reasonError && <p className="mt-1 text-xs font-medium text-rose-600">{reasonError}</p>}
        </div>
      </ConfirmDialog>
    </Modal>
  );
};
