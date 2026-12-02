/**
 * Follow-Up (policy action): schedule a follow-up for this policy (date and time in India time,
 * type, priority, optional notes) and see its follow-up history, newest first, with complete / reschedule / cancel
 * on the pending ones. Every follow-up is kept: scheduling never overwrites an earlier one, and
 * rescheduling closes the old one as Rescheduled. The backend checks the policy is one the member
 * can see (agents: only their own) and refuses times in the past.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Check, Clock, RotateCcw, X } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { agentLabel, indiaDateTime, indiaNowTime, indiaParts, indiaToday } from '../../../lib/workflow';
import { formatDate } from '../../../lib/utils';
import { FOLLOW_UP_PRIORITIES, FOLLOW_UP_TYPES, FollowUp, FollowUpPriority, FollowUpType, Policy } from '../../../types';
import { useAuth } from '../../../context/AuthContext';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { StatusBadge } from '../../ui/Badge';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { useToast } from '../../ui/Toast';
import { field } from '../../../lib/ui';
import { Dropdown } from '../../ui/Dropdown';
import { DatePicker } from '../../ui/DatePicker';
import { LoadingBlock } from '../../ui/States';
import { FieldLabel } from '../../ui/FieldLabel';

const label = 'block text-[13px] font-semibold text-slate-600 mb-1.5';

/** Date + time inputs shared by "schedule" and "reschedule". */
export const WhenFields = ({ idPrefix, date, time, onDate, onTime, error }: { idPrefix: string; date: string; time: string; onDate: (v: string) => void; onTime: (v: string) => void; error?: string | null }) => (
  <div className="grid grid-cols-2 gap-3">
    <DatePicker id={`${idPrefix}-date`} label="Follow-up date" required min={indiaToday()} value={date} onChange={onDate} error={error ? ' ' : undefined} />
    <div>
      <FieldLabel htmlFor={`${idPrefix}-time`} required className="mb-1.5">Time</FieldLabel>
      <input id={`${idPrefix}-time`} type="time" aria-required="true" value={time} onChange={(e) => onTime(e.target.value)} className={field} aria-invalid={!!error} />
    </div>
    {error && <p className="col-span-2 text-xs text-rose-600 font-medium">{error}</p>}
  </div>
);

/** Client-side check (the backend checks again): both set and not in the past. */
export const checkWhen = (date: string, time: string): string | null => {
  if (!date || !time) return 'Choose the date and the time.';
  if (date < indiaToday() || (date === indiaToday() && time < indiaNowTime())) return 'Choose a date and time in the future.';
  return null;
};

type Subject = { policy: Policy; customer?: undefined } | { policy?: undefined; customer: { _id: string; name: string; phone?: string } };

/** `policy`, or `customer` for a follow-up that is not about one of their policies. */
export const FollowUpModal = ({ policy, customer, onClose, onChanged }: Subject & { onClose: () => void; onChanged?: () => void }) => {
  const about = policy ? { policyId: policy._id } : { customerId: customer!._id };
  const subjectId = policy?._id ?? customer!._id;
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can('followups.manage');
  const [history, setHistory] = useState<FollowUp[] | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [type, setType] = useState<FollowUpType>(() => (policy && new Date(policy.endDate).getTime() - Date.now() < 60 * 86_400_000 ? 'Renewal' : 'General'));
  const [priority, setPriority] = useState<FollowUpPriority>('Normal');
  const [whenError, setWhenError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState<FollowUp | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const [moveTime, setMoveTime] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [closing, setClosing] = useState<{ f: FollowUp; to: 'complete' | 'cancel' } | null>(null);
  const [outcome, setOutcome] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/v1/app/follow-ups', { params: { ...about, view: 'all', limit: 100 } });
      setHistory(res.data.data.followUps);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the follow-up history.'));
      setHistory([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);
  useEffect(() => {
    load();
  }, [load]);

  const schedule = async () => {
    const problem = checkWhen(date, time);
    setWhenError(problem);
    if (problem) return;
    setSaving(true);
    setError(null);
    try {
      await api.post('/v1/app/follow-ups', { ...about, date, time, type, priority, ...(notes.trim() ? { notes: notes.trim() } : {}) });
      toast.success(`Follow-up scheduled for ${formatDate(date)} at ${time}.`);
      setDate('');
      setNotes('');
      await load();
      onChanged?.();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not schedule the follow-up.'));
    } finally {
      setSaving(false);
    }
  };

  const reschedule = async () => {
    if (!moving) return;
    const problem = checkWhen(moveDate, moveTime);
    setMoveError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await api.post(`/v1/app/follow-ups/${moving._id}/reschedule`, { date: moveDate, time: moveTime });
      toast.success('Follow-up rescheduled.');
      setMoving(null);
      await load();
      onChanged?.();
    } catch (err) {
      setMoveError(getErrorMessage(err, 'Could not reschedule the follow-up.'));
    } finally {
      setSaving(false);
    }
  };

  const close = async () => {
    if (!closing) return;
    await api.post(`/v1/app/follow-ups/${closing.f._id}/${closing.to}`, outcome.trim() ? { outcome: outcome.trim() } : {});
    toast.success(closing.to === 'complete' ? 'Follow-up marked as completed.' : 'Follow-up cancelled.');
    await load();
    onChanged?.();
  };

  return (
    <>
      <Modal isOpen onClose={onClose} busy={saving} size="xl" title="Follow-up" description={<>Schedule and track follow-ups for this {policy ? 'policy' : 'customer'}.</>}
        footer={<Button variant="outline" onClick={onClose} disabled={saving}>Close</Button>}>
        <div className="space-y-5">
          {policy ? (
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-100/70 px-4 py-3 text-[13px]">
            <div><dt className="text-slate-500">Policy</dt><dd className="font-mono font-semibold text-slate-900">{policy.policyNumber}</dd></div>
            <div><dt className="text-slate-500">Insured</dt><dd className="font-semibold text-slate-900 truncate">{policy.customer?.name ?? '—'}</dd></div>
            <div><dt className="text-slate-500">Product</dt><dd className="font-semibold text-slate-900">{policy.type} · {policy.insurer}</dd></div>
            <div><dt className="text-slate-500">Ends</dt><dd className="font-semibold text-slate-900">{formatDate(policy.endDate)}</dd></div>
            <div className="col-span-2 sm:col-span-4"><dt className="inline text-slate-500">Agent: </dt><dd className="inline font-semibold text-slate-900">{agentLabel(policy.agent)}</dd></div>
          </dl>
          ) : (
            <p className="rounded-xl bg-slate-100/70 px-4 py-3 text-[13px]"><span className="text-slate-500">Customer </span><span className="font-semibold text-slate-900">{customer!.name}</span>{customer!.phone && <span className="text-slate-500"> · {customer!.phone}</span>}</p>
          )}

          {canManage && (
            <section className="space-y-3" aria-label="Schedule a follow-up">
              <h3 className="text-[14px] font-semibold text-slate-900">Schedule follow-up</h3>
              <WhenFields idPrefix="fu-new" date={date} time={time} onDate={setDate} onTime={setTime} error={whenError} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fu-type" className={label}>Type</label>
                  <Dropdown id="fu-type" value={type} onChange={(e) => setType(e.target.value as FollowUpType)} className={field}>{FOLLOW_UP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</Dropdown>
                </div>
                <div>
                  <label htmlFor="fu-priority" className={label}>Priority</label>
                  <Dropdown id="fu-priority" value={priority} onChange={(e) => setPriority(e.target.value as FollowUpPriority)} className={field}>{FOLLOW_UP_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</Dropdown>
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="fu-notes" optional className="mb-1.5">Notes</FieldLabel>
                <textarea id="fu-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Call about renewal, collect KYC documents" className="w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px] focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
              </div>
              {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
              <div className="flex justify-end">
                <Button isLoading={saving && !moving} onClick={schedule}><CalendarPlus className="w-4 h-4 mr-1.5" />Schedule follow-up</Button>
              </div>
            </section>
          )}

          <section className="space-y-2" aria-label="Follow-up history">
            <h3 className="text-[14px] font-semibold text-slate-900">Follow-up history</h3>
            {history === null ? (
              <LoadingBlock lines={3} />
            ) : history.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-4">No follow-ups here yet.</p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08]">
                {history.map((f) => (
                  <li key={f._id} className="px-4 py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900"><Clock className="w-4 h-4 text-slate-500" />{indiaDateTime(f.dueAt)}<span className="font-normal text-slate-500">· {f.type ?? 'General'}{f.priority && f.priority !== 'Normal' ? ` · ${f.priority} priority` : ''}</span></span>
                      <StatusBadge status={f.effectiveStatus} />
                    </div>
                    {f.notes && <p className="text-[13px] text-slate-700 whitespace-pre-line">{f.notes}</p>}
                    {f.outcome && <p className="text-[13px] text-slate-600"><span className="font-semibold">{f.status === 'Completed' ? 'Outcome' : 'Reason'}:</span> {f.outcome}</p>}
                    <p className="text-[12.5px] text-slate-500">Created by {f.createdBy?.name ?? '—'} on {formatDate(f.createdAt)} · Assigned agent: {agentLabel(f.policy?.agent)}{f.closedBy ? ` · ${f.status.toLowerCase()} by ${f.closedBy.name}${f.closedAt ? ` on ${indiaDateTime(f.closedAt)}` : ''}` : ''}{f.rescheduledFromId ? ' · moved from an earlier date' : ''}</p>
                    {canManage && f.status === 'Pending' && (
                      moving?._id === f._id ? (
                        <div className="rounded-lg bg-slate-100/70 p-3 space-y-2">
                          <WhenFields idPrefix={`fu-move-${f._id}`} date={moveDate} time={moveTime} onDate={setMoveDate} onTime={setMoveTime} error={moveError} />
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" onClick={() => setMoving(null)} disabled={saving}>Cancel</Button>
                            <Button size="sm" isLoading={saving} onClick={reschedule}>Save new time</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button size="sm" variant="outline" onClick={() => { setOutcome(''); setClosing({ f, to: 'complete' }); }}><Check className="w-3.5 h-3.5 mr-1" />Mark completed</Button>
                          <Button size="sm" variant="outline" onClick={() => { const p = indiaParts(f.dueAt); setMoveDate(p.date < indiaToday() ? indiaToday() : p.date); setMoveTime(p.time); setMoveError(null); setMoving(f); }}><RotateCcw className="w-3.5 h-3.5 mr-1" />Reschedule</Button>
                          <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => { setOutcome(''); setClosing({ f, to: 'cancel' }); }}><X className="w-3.5 h-3.5 mr-1" />Cancel</Button>
                        </div>
                      )
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Modal>
      <ConfirmDialog
        isOpen={!!closing}
        title={closing?.to === 'complete' ? 'Mark follow-up as completed?' : 'Cancel this follow-up?'}
        message={closing ? <>Follow-up on <strong>{indiaDateTime(closing.f.dueAt)}</strong>.</> : null}
        confirmLabel={closing?.to === 'complete' ? 'Mark completed' : 'Cancel follow-up'}
        tone={closing?.to === 'complete' ? 'primary' : 'danger'}
        onConfirm={close}
        onClose={() => setClosing(null)}
      >
        <FieldLabel htmlFor="fu-outcome" optional className="mb-1.5">{closing?.to === 'complete' ? 'Outcome' : 'Reason'}</FieldLabel>
        <textarea id="fu-outcome" rows={2} maxLength={1000} value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-full rounded-xl border border-slate-900/[0.12] px-3 py-2 text-[13.5px]" />
      </ConfirmDialog>
    </>
  );
};
