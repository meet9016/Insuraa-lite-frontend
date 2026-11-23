/**
 * Record a commission payment: money received from an insurer, or paid to an agent. It can be saved
 * as it is (it stays unallocated), or allocated to one or more policies now. A repeated click sends
 * the same request key, so one payment is recorded.
 */
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Paperclip } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { PAYMENT_MODES, attachToPayment, checkAllocation, createPayment, getEligible, newRequestKey } from '../../lib/commissions';
import { agentLabel, indiaToday, inr, rupeesToPaise } from '../../lib/workflow';
import { cn } from '../../lib/utils';
import { field } from '../../lib/ui';
import { blockNumberKeys } from '../../lib/validation';
import { CommissionPayment, EligibleCommission, InsuranceCompany } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { SearchSelect } from '../ui/SearchSelect';
import { Dropdown } from '../ui/Dropdown';
import { DatePicker } from '../ui/DatePicker';
import { FieldLabel } from '../ui/FieldLabel';
import { useToast } from '../ui/Toast';
import { AllocationTable } from './AllocationTable';

type Direction = 'incoming' | 'outgoing';

export const RecordPaymentModal = ({ insurers, agents, initialDirection = 'incoming', onClose, onSaved }: { insurers: InsuranceCompany[]; agents: { _id: string; name: string; agentCode: string | null }[]; initialDirection?: Direction; onClose: () => void; onSaved: (p: CommissionPayment) => void }) => {
  const toast = useToast();
  const requestKey = useRef(newRequestKey());
  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [party, setParty] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(indiaToday());
  const [mode, setMode] = useState<(typeof PAYMENT_MODES)[number]>('NEFT');
  const [reference, setReference] = useState('');
  const [bankRef, setBankRef] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [more, setMore] = useState(false);
  const [allocating, setAllocating] = useState(false);
  const [eligible, setEligible] = useState<EligibleCommission[] | null>(null);
  const [eligibleError, setEligibleError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amountPaise = rupeesToPaise(amount) ?? 0;
  const check = useMemo(() => checkAllocation(amountPaise, eligible ?? [], values), [amountPaise, eligible, values]);

  useEffect(() => {
    setEligible(null);
    setEligibleError(null);
    setValues({});
    if (!allocating || !party) return;
    let live = true;
    getEligible(direction === 'incoming' ? { direction, insuranceCompanyId: party } : { direction, agentId: party }).then(
      (rows) => live && setEligible(rows),
      (err) => live && setEligibleError(getErrorMessage(err, 'Could not load the policies.'))
    );
    return () => {
      live = false;
    };
  }, [allocating, direction, party]);

  const switchTo = (d: Direction) => {
    if (d === direction) return;
    setDirection(d);
    setParty('');
    setErrors({});
  };

  const save = async () => {
    const found: Record<string, string> = {};
    if (!party) found.party = direction === 'incoming' ? 'Choose the insurance company.' : 'Choose the agent.';
    const paise = rupeesToPaise(amount);
    if (paise === null || paise <= 0) found.amount = 'Enter the amount.';
    else if (Math.abs(Number(amount) * 100 - paise) > 1e-6) found.amount = 'At most 2 decimals.';
    if (!date) found.date = 'Choose the payment date.';
    else if (date > indiaToday()) found.date = 'The date can’t be in the future.';
    if (file && (file.size > 25 * 1024 * 1024 || !/\.pdf$/i.test(file.name))) found.file = 'Attach a PDF of up to 25 MB.';
    setErrors(found);
    if (Object.keys(found).length || (allocating && !check.valid)) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await createPayment({
        direction,
        ...(direction === 'incoming' ? { insuranceCompanyId: party } : { agentId: party }),
        amountPaise: paise,
        paymentDate: date,
        mode,
        ...(reference.trim() ? { transactionRef: reference.trim() } : {}),
        ...(bankRef.trim() ? { bankRef: bankRef.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(allocating && check.items.length ? { allocations: check.items } : {}),
        idempotencyKey: requestKey.current,
      });
      if (file) await attachToPayment(saved._id, file).catch((err) => toast.error(`Payment saved, but the attachment failed: ${getErrorMessage(err, 'add it from the payment.')}`));
      toast.success(saved.unallocatedPaise ? `${saved.reference} saved. ${inr(saved.unallocatedPaise)} is still unallocated.` : `${saved.reference} saved and fully allocated.`);
      onSaved(saved);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not record the payment.'));
    } finally {
      setSaving(false);
    }
  };

  const incoming = direction === 'incoming';
  const summary = amountPaise > 0 ? (allocating && check.allocatedPaise > 0 ? `${inr(check.allocatedPaise)} matched · ${inr(check.remainingPaise)} left to match` : `${inr(amountPaise)} saved, to match later`) : null;

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="2xl" title="Record payment" description="Record money that actually moved. You can match it to policies now or later."
      footer={<>{summary && <span className="mr-auto text-[12.5px] text-slate-600" aria-live="polite">{summary}</span>}<Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} isLoading={saving}>Record payment</Button></>}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Payment type" className="grid grid-cols-2 gap-2">
          {([['incoming', ArrowDownLeft, 'Received from insurer', 'Commission the agency received'], ['outgoing', ArrowUpRight, 'Paid to agent', 'Commission the agency paid out']] as const).map(([d, Icon, title, hint]) => (
            <button key={d} type="button" role="radio" aria-checked={direction === d} disabled={d === 'outgoing' && agents.length === 0} onClick={() => switchTo(d)} className={cn('flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50', direction === d ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-50')}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0"><span className="block text-[13px] font-semibold">{title}</span><span className="block truncate text-[11.5px] text-slate-500">{d === 'outgoing' && agents.length === 0 ? 'No agents yet' : hint}</span></span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel required className="mb-1.5">{incoming ? 'Insurance company' : 'Agent'}</FieldLabel>
            <SearchSelect aria-label={incoming ? 'Insurance company' : 'Agent'} className="w-full" value={party} onChange={(v) => { setParty(v); setErrors((e) => ({ ...e, party: '' })); }} searchable emptyText="No match" options={[{ value: '', label: incoming ? 'Choose the insurer…' : 'Choose the agent…' }, ...(incoming ? insurers.map((c) => ({ value: c.id, label: c.name })) : agents.map((a) => ({ value: a._id, label: agentLabel(a) })))]} />
            {errors.party && <p className="mt-1 text-xs font-medium text-rose-600">{errors.party}</p>}
          </div>
          <div>
            <FieldLabel htmlFor="rp-amount" required className="mb-1.5">{incoming ? 'Amount received (₹)' : 'Amount paid (₹)'}</FieldLabel>
            <input id="rp-amount" type="number" min={0} step="0.01" onKeyDown={blockNumberKeys} value={amount} onChange={(e) => { setAmount(e.target.value); setErrors((x) => ({ ...x, amount: '' })); }} className={cn(field, errors.amount && 'border-rose-500')} placeholder="0.00" />
            {errors.amount && <p className="mt-1 text-xs font-medium text-rose-600">{errors.amount}</p>}
          </div>
          <DatePicker id="rp-date" label="Payment date" required value={date} max={indiaToday()} onChange={setDate} error={errors.date} />
          <div>
            <FieldLabel htmlFor="rp-mode" className="mb-1.5">Payment mode</FieldLabel>
            <Dropdown id="rp-mode" className={field} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</Dropdown>
          </div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="rp-ref" optional className="mb-1.5">Transaction reference</FieldLabel>
            <input id="rp-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} className={field} placeholder="UTR / cheque number" />
          </div>
        </div>

        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-600 hover:text-slate-900"><ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />Bank reference, notes and attachment</button>
        {more && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><FieldLabel htmlFor="rp-bank" optional className="mb-1.5">Bank reference</FieldLabel><input id="rp-bank" value={bankRef} maxLength={120} onChange={(e) => setBankRef(e.target.value)} className={field} /></div>
            <div>
              <FieldLabel htmlFor="rp-file" optional className="mb-1.5">Attachment (PDF)</FieldLabel>
              <label htmlFor="rp-file" className={cn(field, 'flex cursor-pointer items-center gap-2 text-slate-600', errors.file && 'border-rose-500')}><Paperclip className="h-4 w-4 shrink-0" /><span className="truncate">{file?.name ?? 'Choose a file'}</span></label>
              <input id="rp-file" type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {errors.file && <p className="mt-1 text-xs font-medium text-rose-600">{errors.file}</p>}
            </div>
            <div className="sm:col-span-2"><FieldLabel htmlFor="rp-notes" optional className="mb-1.5">Notes</FieldLabel><textarea id="rp-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] bg-white px-3 py-2 text-[13.5px]" /></div>
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-900/[0.08] px-3 py-2.5">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600" checked={allocating} onChange={(e) => setAllocating(e.target.checked)} />
          <span>
            <span className="block text-[13.5px] font-semibold text-slate-800">Match this payment to policies now</span>
            <span className="block text-[12.5px] text-slate-500">{incoming ? 'Tell Insuraa which policies this money is for, so their balance goes down. Not sure yet? Leave this off and do it later.' : 'Tell Insuraa which of this agent’s policies this payout covers. Not sure yet? Leave this off and do it later.'}</span>
          </span>
        </label>
        {allocating && (party ? <AllocationTable rows={eligible} values={values} onChange={setValues} availablePaise={amountPaise} direction={direction} error={eligibleError} partyId={party} /> : <p className="text-[13px] text-slate-500">Choose the {incoming ? 'insurance company' : 'agent'} to see their policies.</p>)}
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </div>
    </Modal>
  );
};
