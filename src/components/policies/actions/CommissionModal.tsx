/**
 * Commission (policy action): add or edit the policy's commission and see its commission history.
 *
 * Fields: product (from the policy), premium type (Net / Gross / OD for Motor), premium amount (the
 * policy's premium for that type, can be corrected), calculation in (Percentage or Fixed amount),
 * percentage or amount, TDS %, and the results: payout, TDS and total payout. The preview uses the
 * same integer arithmetic as the backend, which calculates and stores the real figures.
 * Only a Pending record can be edited; Approved / Paid ones are shown read-only, with Approve /
 * Mark paid / Send back / Cancel for members with commissions.approve. Agents only view their own.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, IndianRupee } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { agentLabel, commissionPreview, inr, percentToBp, rupeesToPaise } from '../../../lib/workflow';
import { formatDate } from '../../../lib/utils';
import { Commission, Policy, PremiumBasis } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { StatusBadge } from '../../ui/Badge';
import { useToast } from '../../ui/Toast';
import { CommissionStatusActions } from '../../commissions/CommissionStatusActions';
import { field } from '../../../lib/ui';
import { Dropdown } from '../../ui/Dropdown';
import { LoadingBlock } from '../../ui/States';
import { FieldLabel } from '../../ui/FieldLabel';

const label = 'block text-[13px] font-semibold text-slate-600 mb-1.5';

const policyPremium = (p: Policy, basis: PremiumBasis): number | null => (basis === 'Gross' ? p.premiumPaise : basis === 'OD' ? (p.odPremiumPaise ?? null) : (p.netPremiumPaise ?? null));
const rupees = (paise: number | null | undefined) => (paise === null || paise === undefined ? '' : String(paise / 100));
const pct = (bp: number | null | undefined) => (bp === null || bp === undefined ? '' : String(bp / 100));

const Field = ({ id, text, children, error, required }: { id: string; text: string; children: React.ReactNode; error?: string; required?: boolean }) => (
  <div>
    <FieldLabel htmlFor={id} required={required} className="mb-1.5">{text}</FieldLabel>
    {children}
    {error && <p className="mt-1 text-xs text-rose-600 font-medium">{error}</p>}
  </div>
);

export const CommissionModal = ({ policy, onClose }: { policy: Policy; onClose: () => void }) => {
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can('commissions.manage');
  const [records, setRecords] = useState<Commission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [basis, setBasis] = useState<PremiumBasis>(policy.netPremiumPaise != null ? 'Net' : 'Gross');
  const [premium, setPremium] = useState(rupees(policyPremium(policy, policy.netPremiumPaise != null ? 'Net' : 'Gross')));
  const [calculation, setCalculation] = useState<'Percentage' | 'Fixed'>('Percentage');
  const [rate, setRate] = useState(policy.commissionPercent != null ? String(policy.commissionPercent) : '0');
  const [fixed, setFixed] = useState('');
  const [tds, setTds] = useState('0');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const open = records?.find((r) => r.status !== 'Cancelled') ?? null;
  const editable = canManage && (!open || open.status === 'Pending');

  const fill = (c: Commission | null) => {
    if (!c) return;
    setBasis(c.premiumBasis);
    setPremium(rupees(c.premiumPaise));
    setCalculation(c.calculation);
    setRate(pct(c.rateBp) || '0');
    setFixed(rupees(c.fixedPaise));
    setTds(pct(c.tdsBp) || '0');
    setNotes(c.notes ?? '');
  };

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/v1/app/commissions/policy/${policy._id}`);
      const rows: Commission[] = res.data.data;
      setRecords(rows);
      fill(rows.find((r) => r.status !== 'Cancelled') ?? null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load commission records.'));
      setRecords([]);
    }
  }, [policy._id]);
  useEffect(() => {
    load();
  }, [load]);

  const chooseBasis = (b: PremiumBasis) => {
    setBasis(b);
    setPremium(rupees(policyPremium(policy, b)));
  };

  const preview = useMemo(() => {
    const premiumPaise = rupeesToPaise(premium) ?? 0;
    return commissionPreview(premiumPaise, calculation, percentToBp(rate) ?? 0, rupeesToPaise(fixed) ?? 0, percentToBp(tds) ?? 0);
  }, [premium, calculation, rate, fixed, tds]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (rupeesToPaise(premium) === null) e.premium = 'Enter the premium amount (0 or more).';
    if (calculation === 'Percentage' && percentToBp(rate) === null) e.rate = 'From 0 to 100, at most 2 decimals.';
    if (calculation === 'Fixed' && rupeesToPaise(fixed) === null) e.fixed = 'Enter the commission amount.';
    if (percentToBp(tds) === null) e.tds = 'From 0 to 100, at most 2 decimals.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setError(null);
    const body = {
      premiumBasis: basis,
      premiumPaise: rupeesToPaise(premium)!,
      calculation,
      ...(calculation === 'Percentage' ? { ratePercent: Number(rate) } : { fixedPaise: rupeesToPaise(fixed)! }),
      tdsPercent: Number(tds),
      notes: notes.trim(),
    };
    try {
      if (open) await api.patch(`/v1/app/commissions/${open._id}`, body);
      else await api.post('/v1/app/commissions', { policyId: policy._id, ...body });
      toast.success(open ? 'Commission updated.' : 'Commission added.');
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the commission.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="xl" title={open ? 'Commission' : 'Add commission'}
      description={<>Policy <strong className="font-mono">{policy.policyNumber}</strong> · {policy.customer?.name ?? '—'} · Assigned agent: {agentLabel(policy.agent)}</>}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>{editable ? 'Cancel' : 'Close'}</Button>
          {editable && <Button isLoading={saving} onClick={save}><Calculator className="w-4 h-4 mr-1.5" />{open ? 'Save changes' : 'Add commission'}</Button>}
        </>
      }>
      {records === null ? (
        <LoadingBlock lines={4} />
      ) : (
        <div className="space-y-5">
          {open && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-4 py-3 text-[13px]">
              <span className="flex items-center gap-2">Status <StatusBadge status={open.status} />{open.paidAt ? <span className="text-slate-500">paid {formatDate(open.paidAt)}{open.paymentReference ? ` · ${open.paymentReference}` : ''}</span> : null}</span>
              <CommissionStatusActions commission={open} onChanged={load} />
            </div>
          )}
          {!editable && open && <p className="text-[13px] text-slate-600">{open.status === 'Pending' ? 'You can view this commission; your role cannot change it.' : open.status === 'Approved' ? 'This commission is approved, so it can’t be edited. An approver can send it back to Pending to change it.' : 'This commission is paid and final; it can’t be changed.'}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="cm-product" text="Product"><input id="cm-product" className={field} value={policy.type.toUpperCase()} disabled /></Field>
            <Field id="cm-basis" text="Premium type">
              <Dropdown id="cm-basis" className={field} value={basis} disabled={!editable} onChange={(e) => chooseBasis(e.target.value as PremiumBasis)}>
                <option value="Net">Net premium</option>
                <option value="Gross">Gross premium</option>
                {policy.type === 'Motor' && <option value="OD">OD premium</option>}
              </Dropdown>
            </Field>
            <Field id="cm-premium" text="Premium (₹)" error={errors.premium} required>
              <input id="cm-premium" type="number" min={0} step="0.01" className={field} value={premium} disabled={!editable} onChange={(e) => setPremium(e.target.value)} />
              {policyPremium(policy, basis) === null && editable && <p className="mt-1 text-xs text-amber-700">This policy has no {basis === 'OD' ? 'OD' : 'net'} premium recorded; enter it here.</p>}
            </Field>
            <Field id="cm-calc" text="Calculation in">
              <Dropdown id="cm-calc" className={field} value={calculation} disabled={!editable} onChange={(e) => setCalculation(e.target.value as 'Percentage' | 'Fixed')}>
                <option value="Percentage">Percentage</option>
                <option value="Fixed">Fixed amount</option>
              </Dropdown>
            </Field>
            {calculation === 'Percentage' ? (
              <Field id="cm-rate" text="Percentage (%)" error={errors.rate} required><input id="cm-rate" type="number" min={0} max={100} step="0.01" className={field} value={rate} disabled={!editable} onChange={(e) => setRate(e.target.value)} /></Field>
            ) : (
              <Field id="cm-fixed" text="Commission amount (₹)" error={errors.fixed} required><input id="cm-fixed" type="number" min={0} step="0.01" className={field} value={fixed} disabled={!editable} onChange={(e) => setFixed(e.target.value)} /></Field>
            )}
            <Field id="cm-tds" text="TDS (%)" error={errors.tds} required><input id="cm-tds" type="number" min={0} max={100} step="0.01" className={field} value={tds} disabled={!editable} onChange={(e) => setTds(e.target.value)} /></Field>
          </div>
          <dl className="grid grid-cols-3 gap-3 rounded-xl border border-slate-900/[0.08] px-4 py-3" aria-live="polite">
            <div><dt className="text-[12.5px] text-slate-500">Payout</dt><dd className="text-[15px] font-semibold tabular-nums text-slate-900">{inr(preview.commissionPaise)}</dd></div>
            <div><dt className="text-[12.5px] text-slate-500">TDS</dt><dd className="text-[15px] font-semibold tabular-nums text-slate-900">− {inr(preview.tdsPaise)}</dd></div>
            <div><dt className="text-[12.5px] text-slate-500">Total payout</dt><dd className="text-[17px] font-bold tabular-nums text-emerald-700 flex items-center gap-1"><IndianRupee className="w-4 h-4" />{inr(preview.payoutPaise).replace('₹', '')}</dd></div>
          </dl>
          {editable && (
            <div>
              <FieldLabel htmlFor="cm-notes" optional className="mb-1.5">Notes</FieldLabel>
              <textarea id="cm-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px]" />
            </div>
          )}
          {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
          {records.length > 0 && (
            <section aria-label="Commission history" className="space-y-2">
              <h3 className="text-[14px] font-semibold text-slate-900">Commission history</h3>
              <ul className="divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08] text-[13px]">
                {records.map((r) => (
                  <li key={r._id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span>{formatDate(r.createdAt)} · {r.premiumBasis} {inr(r.premiumPaise)} · {r.calculation === 'Percentage' ? `${(r.rateBp ?? 0) / 100}%` : 'fixed'} · TDS {r.tdsBp / 100}% → <strong>{inr(r.payoutPaise)}</strong></span>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
};
