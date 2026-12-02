/**
 * Update the stage of one renewal (POST /v1/app/renewals/policies/:id/stage): stage, remark, the
 * renewal premium, an optional next follow-up, the reason when it was lost, and the new policy when
 * it was renewed as one. Nothing on the policy itself changes. Only the stage is required.
 */
'use client';

import React, { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../../lib/api';
import { PolicyRenewal, RENEWAL_STAGES, RenewalRow, RenewalStage } from '../../lib/crm';
import { indiaToday, rupeesToPaise } from '../../lib/workflow';
import { cn, formatDate } from '../../lib/utils';
import { field } from '../../lib/ui';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { DatePicker } from '../ui/DatePicker';
import { FieldLabel } from '../ui/FieldLabel';
import { useToast } from '../ui/Toast';

const REASONS = ['Premium too high', 'Moved to another agent', 'Moved to another insurer', 'Asset sold', 'Not reachable', 'Not interested'];

export const StageModal = ({ row, onClose, onSaved }: { row: RenewalRow; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [detail, setDetail] = useState<PolicyRenewal | null>(null);
  const [v, setV] = useState({
    stage: (row.workStage ?? 'Contacted') as RenewalStage,
    premium: String(row.estimatedPremiumPaise / 100),
    remark: '',
    lostReason: row.lostReason ?? '',
    renewedPolicyId: '',
    date: '',
    time: '10:00',
  });
  const [errors, setErrors] = useState<{ premium?: string; date?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Only offers the possible new policies; the form works without it.
    api.get(`/v1/app/renewals/policies/${row.policyId}`).then(
      (r) => {
        const d = r.data.data as PolicyRenewal;
        setDetail(d);
        if (d.current?.renewedAs) setV((x) => ({ ...x, renewedPolicyId: d.current!.renewedAs!._id }));
      },
      () => setDetail(null)
    );
  }, [row.policyId]);

  const linked = detail?.current?.renewedAs;
  const choices = [...(detail?.candidates ?? []).map((c) => ({ value: c._id, label: `${c.policyNumber} · ${c.insurer} · from ${formatDate(c.startDate)}` }))];
  if (linked && !choices.some((c) => c.value === linked._id)) choices.push({ value: linked._id, label: linked.policyNumber });
  const closed = v.stage === 'Renewed' || v.stage === 'Lost';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const premiumPaise = v.premium.trim() ? rupeesToPaise(v.premium) : null;
    const found: typeof errors = {};
    if (v.premium.trim() && premiumPaise === null) found.premium = 'Enter an amount in rupees.';
    if (!closed && v.date && new Date(`${v.date}T${v.time || '10:00'}:00+05:30`).getTime() < Date.now()) found.date = 'Choose a date and time in the future.';
    setErrors(found);
    if (Object.keys(found).length) return;
    // An untouched premium is not recorded: the estimate keeps following the policy.
    const touched = v.premium !== String(row.estimatedPremiumPaise / 100) || v.stage === 'Renewed';
    setSaving(true);
    setError(null);
    try {
      await api.post(`/v1/app/renewals/policies/${row.policyId}/stage`, {
        cycleEnd: row.date.slice(0, 10),
        stage: v.stage,
        ...(v.stage !== 'Lost' && touched ? { renewalPremiumPaise: premiumPaise } : {}),
        ...(v.remark.trim() ? { remark: v.remark.trim() } : {}),
        ...(v.stage === 'Lost' && v.lostReason.trim() ? { lostReason: v.lostReason.trim() } : {}),
        ...(v.stage === 'Renewed' && v.renewedPolicyId ? { renewedPolicyId: v.renewedPolicyId } : {}),
        ...(!closed && v.date ? { followUpDate: v.date, followUpTime: v.time || '10:00' } : {}),
      });
      toast.success(`Renewal marked ${v.stage}.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The renewal could not be updated.'));
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title="Update renewal" description={<><span className="font-mono">{row.policyNumber}</span> · {row.customer?.name ?? ''} · due {formatDate(row.date)}</>}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="stage-form" isLoading={saving}>Save</Button></>}>
      <form id="stage-form" onSubmit={save} noValidate className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-slate-600">Stage</legend>
          <div className="flex flex-wrap gap-1.5">
            {RENEWAL_STAGES.map((s) => (
              <button key={s} type="button" aria-pressed={v.stage === s} onClick={() => setV({ ...v, stage: s })} className={cn('h-9 rounded-full border px-3 text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', v.stage === s ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-900/[0.12] text-slate-700 hover:bg-slate-100')}>{s}</button>
            ))}
          </div>
        </fieldset>
        {v.stage === 'Lost' ? (
          <div className="space-y-2">
            <Input label="Reason" id="stage-reason" optional maxLength={300} value={v.lostReason} onChange={(e) => setV({ ...v, lostReason: e.target.value })} />
            <div className="flex flex-wrap gap-1.5">{REASONS.map((r) => <button key={r} type="button" onClick={() => setV({ ...v, lostReason: r })} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12.5px] text-slate-700 hover:bg-slate-200">{r}</button>)}</div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={v.stage === 'Renewed' ? 'Renewed at premium (₹)' : 'Estimated renewal premium (₹)'} id="stage-premium" inputMode="decimal" value={v.premium} onChange={(e) => { setErrors({ ...errors, premium: undefined }); setV({ ...v, premium: e.target.value }); }} error={errors.premium} helperText="Including taxes" />
            {v.stage === 'Renewed' && choices.length > 0 && <Select label="Renewed as" id="stage-policy" value={v.renewedPolicyId} onChange={(e) => setV({ ...v, renewedPolicyId: e.target.value })} options={[{ value: '', label: 'Same policy, or not added yet' }, ...choices]} />}
          </div>
        )}
        {!closed && (
          <div className="grid gap-4 sm:grid-cols-2">
            <DatePicker label="Next follow-up" id="stage-date" min={indiaToday()} value={v.date} onChange={(d) => { setErrors({ ...errors, date: undefined }); setV({ ...v, date: d }); }} error={errors.date} helperText={row.nextFollowUp ? 'A follow-up is already scheduled; this adds another.' : 'Optional'} />
            {v.date && <div className="space-y-1.5"><FieldLabel htmlFor="stage-time">Time</FieldLabel><input id="stage-time" type="time" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} className={field} /></div>}
          </div>
        )}
        <Textarea label="Remark" id="stage-remark" optional rows={2} maxLength={1000} value={v.remark} onChange={(e) => setV({ ...v, remark: e.target.value })} />
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
      </form>
    </Modal>
  );
};
