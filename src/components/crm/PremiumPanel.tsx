/**
 * Premium of one policy (GET /v1/app/premium-receipts/policies/:id): what was received for each due
 * date, what is outstanding, recording a receipt and voiding a wrong one (policies.update), and whether
 * a non-life policy is paid in instalments (never assumed; the user says so).
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { History, IndianRupee, Plus, Wallet } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { hasRole, Policy } from '../../types';
import { DueStatus, inr, newRequestId, PolicyPremium, PremiumReceipt, RECEIPT_MODES } from '../../lib/crm';
import { indiaToday, rupeesToPaise } from '../../lib/workflow';
import { cn, formatDate } from '../../lib/utils';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge, BadgeProps } from '../ui/Badge';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { DatePicker } from '../ui/DatePicker';
import { ErrorState, LoadingBlock } from '../ui/States';
import { useToast } from '../ui/Toast';
import { LinkButton, Muted, Section } from './parts';

const VARIANT: Record<DueStatus, NonNullable<BadgeProps['variant']>> = { Paid: 'success', 'Part paid': 'warning', Due: 'info', Overdue: 'danger', 'Not recorded': 'neutral' };
export const PaymentBadge = ({ status }: { status: DueStatus }) => <Badge variant={VARIANT[status]}>{status}</Badge>;

const ReceiptModal = ({ policyId, dues, due, onClose, onSaved }: { policyId: string; dues: PolicyPremium['dues']; due: string; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const left = (d: string) => {
    const x = dues.find((y) => y.date === d);
    return x ? Math.max(0, x.amountPaise - x.paidPaise) : 0;
  };
  // One id per opened form: sending it twice records one receipt.
  const [requestId] = useState(newRequestId);
  const [v, setV] = useState({ dueDate: due, amount: left(due) ? String(left(due) / 100) : '', paidOn: indiaToday(), mode: 'UPI', reference: '', note: '' });
  const [errors, setErrors] = useState<{ amount?: string; paidOn?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const paise = v.amount.trim() ? rupeesToPaise(v.amount) : null;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = { ...(paise ? {} : { amount: 'Enter the amount received, in rupees.' }), ...(v.paidOn ? {} : { paidOn: 'Choose the payment date.' }) };
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/app/premium-receipts/policies/${policyId}`, { dueDate: v.dueDate.slice(0, 10), amountPaise: paise, paidOn: v.paidOn, mode: v.mode, requestId, ...(v.reference.trim() ? { reference: v.reference.trim() } : {}), ...(v.note.trim() ? { note: v.note.trim() } : {}) });
      toast.success('Receipt recorded.');
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The receipt could not be recorded.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title="Record premium receipt" footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="receipt-form" isLoading={saving}>Record receipt</Button></>}>
      <form id="receipt-form" onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
        <Select label="For the premium due on" id="receipt-due" value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value, amount: left(e.target.value) ? String(left(e.target.value) / 100) : '' })} options={dues.map((d) => ({ value: d.date, label: `${formatDate(d.date)} (${d.status})` }))} />
        <Input label="Amount received (₹) *" id="receipt-amount" inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} error={errors.amount} helperText={paise && paise > left(v.dueDate) ? 'More than is still due for this date.' : undefined} />
        <DatePicker label="Paid on" id="receipt-date" required max={indiaToday()} value={v.paidOn} onChange={(paidOn) => setV({ ...v, paidOn })} error={errors.paidOn} />
        <Select label="Payment mode" id="receipt-mode" value={v.mode} onChange={(e) => setV({ ...v, mode: e.target.value })} options={RECEIPT_MODES.map((m) => ({ value: m, label: m }))} />
        <Input label="Reference" id="receipt-ref" optional maxLength={80} value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} placeholder="Cheque or transaction number" />
        <Input label="Note" id="receipt-note" optional maxLength={500} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  );
};

const VoidModal = ({ policyId, receipt, onClose, onSaved }: { policyId: string; receipt: PremiumReceipt; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setError('Give a reason.');
    setSaving(true);
    try {
      await api.post(`/v1/app/premium-receipts/policies/${policyId}/${receipt._id}/void`, { reason: reason.trim() });
      toast.success('Receipt voided.');
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The receipt could not be voided.'));
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} busy={saving} title="Void this receipt?" description={`${inr(receipt.amountPaise)} paid on ${formatDate(receipt.paidOn)}. It stays in the history but is no longer counted.`} footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button variant="danger" type="submit" form="void-form" isLoading={saving}>Void receipt</Button></>}>
      <form id="void-form" onSubmit={save} noValidate><Input label="Reason *" id="void-reason" maxLength={300} autoFocus value={reason} onChange={(e) => { setError(null); setReason(e.target.value); }} error={error ?? undefined} placeholder="e.g. Cheque bounced, entered twice" /></form>
    </Modal>
  );
};

/** Receipts as a list; policyNumber is shown when they are of several policies. */
export const ReceiptList = ({ receipts, onVoid }: { receipts: (PremiumReceipt & { policyNumber?: string })[]; onVoid?: (r: PremiumReceipt) => void }) => (
  <ul className="divide-y divide-slate-900/[0.06]">
    {receipts.map((r) => (
      <li key={r._id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-2.5 text-[13px]">
        <div className="min-w-0">
          <p className={cn('font-semibold text-slate-900', r.voidedAt && 'line-through opacity-60')}>{inr(r.amountPaise)} <span className="font-normal text-slate-600">{r.mode}{r.reference ? ` · ${r.reference}` : ''}</span></p>
          <p className="text-slate-500">Paid {formatDate(r.paidOn)} for {formatDate(r.dueDate)}{r.policyNumber ? ` · ${r.policyNumber}` : ''} · {r.createdBy?.name ?? 'Former member'}</p>
          {r.note && <p className="text-slate-700">{r.note}</p>}
          {r.voidedAt && <p className="text-rose-700">Voided by {r.voidedBy?.name ?? 'a former member'}: {r.voidReason}</p>}
        </div>
        {!r.voidedAt && onVoid && <LinkButton className="text-rose-700" onClick={() => onVoid(r)}>Void</LinkButton>}
      </li>
    ))}
  </ul>
);

export const PremiumPanel = ({ policy, refresh, onChanged }: { policy: Policy; refresh: number; onChanged: () => void }) => {
  const { can, role, user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<PolicyPremium | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<PremiumReceipt | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData((await api.get(`/v1/app/premium-receipts/policies/${policy._id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'The premium could not be loaded.'));
    }
  }, [policy._id]);
  useEffect(() => {
    load();
  }, [load, refresh]);
  const edit = can('policies.update') && policy.status !== 'Cancelled';
  const mayInstalments = edit && role !== 'agent' && policy.type !== 'Life' && policy.premiumFrequency !== 'Single';
  const toggleInstalments = async () => {
    setSaving(true);
    try {
      await api.patch(`/v1/app/policies/${policy._id}`, { payInInstalments: !policy.payInInstalments });
      toast.success(policy.payInInstalments ? 'Marked as paid in one amount.' : 'Marked as paid in instalments.');
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, 'The payment terms could not be changed.'));
    } finally {
      setSaving(false);
    }
  };
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingBlock lines={4} />;
  // Soonest unpaid first; a long life policy shows the dates around today.
  const now = data.dues.findIndex((d) => d.date.slice(0, 10) >= indiaToday());
  const from = Math.max(0, (now < 0 ? data.dues.length : now) - 8);
  const shown = data.dues.slice(from);
  const next = data.dues.find((d) => d.status === 'Overdue' || d.status === 'Part paid') ?? data.dues.find((d) => d.status === 'Due') ?? data.dues.at(-1);
  return (
    <>
      <Section
        title="Premium schedule"
        icon={Wallet}
        action={<div className="flex flex-wrap items-center gap-2">{mayInstalments && <Button size="sm" variant="outline" isLoading={saving} onClick={toggleInstalments}>{policy.payInInstalments ? 'Paid in one amount' : 'Paid in instalments'}</Button>}{edit && next && <Button size="sm" onClick={() => setRecording(next.date)}><Plus className="mr-1 h-3.5 w-3.5" />Record receipt</Button>}</div>}
        flush
      >
        <p className="px-5 pb-3 text-[13px] text-slate-600">
          {data.tracked ? <>Received <strong className="text-slate-900">{inr(data.receivedPaise)}</strong>. Outstanding <strong className={data.outstandingPaise ? 'text-rose-700' : 'text-emerald-700'}>{inr(data.outstandingPaise)}</strong>.</> : 'No receipt recorded yet. Outstanding amounts are shown from the first premium you record.'}
        </p>
        {shown.length === 0 ? <div className="px-5 pb-3"><Muted>No premium dates.</Muted></div> : (
          <div className="relative overflow-x-auto">
            <table className="ins-table w-full whitespace-nowrap text-left text-[13px]">
              <thead><tr><th className="px-4 py-3">Due</th><th className="px-4 py-3 text-right">Premium</th><th className="px-4 py-3 text-right">Received</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map((d) => <tr key={d.date}><td className="px-4 py-2.5">{formatDate(d.date)}</td><td className="px-4 py-2.5 text-right">{inr(d.amountPaise)}</td><td className="px-4 py-2.5 text-right">{d.paidPaise ? inr(d.paidPaise) : '—'}</td><td className="px-4 py-2.5"><PaymentBadge status={d.status} /></td><td className="px-4 py-2.5 text-right">{edit && d.status !== 'Paid' && <LinkButton onClick={() => setRecording(d.date)}>Record</LinkButton>}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
        {from > 0 && <p className="px-5 py-2 text-[12.5px] text-slate-500">{from} earlier premium date{from === 1 ? ' is' : 's are'} not shown.</p>}
      </Section>
      <Section title="Receipts" icon={data.receipts.length ? History : IndianRupee} flush>
        {data.receipts.length === 0 ? <div className="px-5 pb-3"><Muted>No receipts recorded.</Muted></div> : <ReceiptList receipts={data.receipts} onVoid={edit ? (r) => (hasRole(role, 'admin') || r.createdBy?._id === user?._id ? setVoiding(r) : toast.info('Only the person who recorded a receipt, or an admin, can void it.')) : undefined} />}
      </Section>
      {recording && <ReceiptModal policyId={policy._id} dues={data.dues} due={recording} onClose={() => setRecording(null)} onSaved={onChanged} />}
      {voiding && <VoidModal policyId={policy._id} receipt={voiding} onClose={() => setVoiding(null)} onSaved={onChanged} />}
    </>
  );
};
