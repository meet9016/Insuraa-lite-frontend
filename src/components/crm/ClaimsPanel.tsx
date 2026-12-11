/**
 * Claims of one customer or one policy, on Customer 360 and Policy 360 (existing claims API,
 * GET/POST/PATCH /v1/app/claims and POST /v1/app/claims/:id/status).
 *
 * - List: claim number, policy, incident date, amounts, status; click a row for the details.
 * - Add claim (claims.create): only on an Active policy, incident date within the policy period and
 *   not in the future, amount up to the sum insured (the server checks all of this again).
 * - Details: description, amounts, decision note and the history of status changes.
 *   Edit (claims.update) while the claim is open (Submitted / Under review).
 *   Change status (claims.update), following the server's allowed transitions; Approve, Reject and
 *   Settle also need claims.decide. Agents never hold claims permissions, so they never see this.
 * Nothing here decides on its own: every rule is enforced by the backend, the UI only hides what
 * would be refused.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FileWarning, Pencil, Plus } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { inr, rupeesToPaise } from '../../lib/workflow';
import { todayISO } from '../../lib/dates';
import { formatDate } from '../../lib/utils';
import { CLAIM_LABEL, ClaimStatus, claimFormErrors, EDITABLE_STATUSES, statusChoices } from '../../lib/claims';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { DatePicker } from '../ui/DatePicker';
import { EmptyState, ErrorState, LoadingBlock } from '../ui/States';
import { useToast } from '../ui/Toast';
import { Detail, Muted, Section } from './parts';

export { CLAIM_LABEL, isOpenClaim } from '../../lib/claims';
export type { ClaimStatus } from '../../lib/claims';
const VARIANT: Record<ClaimStatus, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = { Submitted: 'info', UnderReview: 'warning', Approved: 'success', Rejected: 'danger', Settled: 'success', Closed: 'neutral' };

export const ClaimStatusBadge = ({ status }: { status: ClaimStatus }) => <Badge variant={VARIANT[status]}>{CLAIM_LABEL[status] ?? status}</Badge>;

export interface ClaimRow {
  _id: string;
  claimNumber: string;
  policyId: string;
  customerId: string;
  incidentDate: string;
  reportedDate: string;
  description: string;
  claimedAmountPaise: number;
  approvedAmountPaise?: number | null;
  settledAmountPaise?: number | null;
  status: ClaimStatus;
  decisionNote?: string | null;
  createdAt: string;
  customer?: { _id: string; name: string } | null;
  policy?: { _id: string; policyNumber: string } | null;
}
interface ClaimDetail extends ClaimRow {
  history?: { at: string; action: string; from: string | null; to: string | null }[];
  createdBy?: { name: string } | null;
}

/** A policy a claim can be raised on (Customer 360 passes the customer's policies). */
export interface ClaimPolicy {
  _id: string;
  policyNumber: string;
  typeName?: string;
  status: string;
  startDate: string;
  endDate: string;
  sumInsuredPaise?: number | null;
}

const dateOnly = (d: string) => d.slice(0, 10);
const errorBox = (error: string | null) => (error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700 sm:col-span-2">{error}</p> : null);

/** Add a claim, or edit an open one (amount, incident date, description). */
export const ClaimFormModal = ({ policies, claim, presetPolicyId, onClose, onSaved }: { policies: ClaimPolicy[]; claim?: ClaimRow; presetPolicyId?: string; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const usable = policies.filter((p) => p.status === 'Active');
  const [v, setV] = useState({
    policyId: claim?.policyId ?? presetPolicyId ?? usable[0]?._id ?? '',
    incidentDate: claim ? dateOnly(claim.incidentDate) : '',
    amount: claim ? String(claim.claimedAmountPaise / 100) : '',
    description: claim?.description ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const policy = policies.find((p) => p._id === v.policyId);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = rupeesToPaise(v.amount);
    const next = claimFormErrors({ policyId: v.policyId, incidentDate: v.incidentDate, amountPaise: amount, description: v.description }, policy, todayISO(), inr, !!claim);
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    setError(null);
    try {
      if (claim) await api.patch(`/v1/app/claims/${claim._id}`, { incidentDate: v.incidentDate, claimedAmountPaise: amount, description: v.description.trim() });
      else await api.post('/v1/app/claims', { policyId: v.policyId, incidentDate: v.incidentDate, claimedAmountPaise: amount, description: v.description.trim() });
      toast.success(claim ? 'Claim saved.' : 'Claim added.');
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'The claim could not be saved.'));
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title={claim ? `Edit claim ${claim.claimNumber}` : 'Add claim'} description={claim ? undefined : 'Record a claim the customer raised with the insurance company.'}
      footer={<><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" form="claim-form" isLoading={saving} disabled={!claim && usable.length === 0}>{claim ? 'Save claim' : 'Add claim'}</Button></>}>
      {!claim && usable.length === 0 ? (
        <p className="text-[13px] text-slate-600">Claims can only be added on an active policy, and there is none here.</p>
      ) : (
        <form id="claim-form" onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
          {!claim && !presetPolicyId && (
            <div className="sm:col-span-2">
              <Select label="Policy *" id="claim-policy" value={v.policyId} error={errors.policyId} onChange={(e) => { setErrors({ ...errors, policyId: undefined }); setV({ ...v, policyId: e.target.value }); }} options={usable.map((p) => ({ value: p._id, label: `${p.policyNumber}${p.typeName ? ` · ${p.typeName}` : ''}` }))} />
            </div>
          )}
          <DatePicker label="Incident date *" id="claim-date" min={policy ? dateOnly(policy.startDate) : undefined} max={[todayISO(), policy ? dateOnly(policy.endDate) : todayISO()].sort()[0]} value={v.incidentDate} onChange={(d) => { setErrors({ ...errors, incidentDate: undefined }); setV({ ...v, incidentDate: d }); }} error={errors.incidentDate} />
          <Input label="Claimed amount (₹) *" id="claim-amount" type="number" inputMode="decimal" min={1} step="0.01" value={v.amount} error={errors.amount} helperText={policy?.sumInsuredPaise ? `Sum insured ${inr(policy.sumInsuredPaise)}` : undefined} onChange={(e) => { setErrors({ ...errors, amount: undefined }); setV({ ...v, amount: e.target.value }); }} />
          <div className="sm:col-span-2">
            <Textarea label="What happened *" id="claim-description" rows={4} maxLength={4000} value={v.description} error={errors.description} onChange={(e) => { setErrors({ ...errors, description: undefined }); setV({ ...v, description: e.target.value }); }} placeholder="e.g. Hospitalised for 3 days after a road accident; cashless claim filed with the TPA" />
          </div>
          {errorBox(error)}
        </form>
      )}
    </Modal>
  );
};

/** Details of one claim, with its history; edit and status changes by permission. */
const ClaimDetailModal = ({ id, policies, onClose, onChanged }: { id: string; policies: ClaimPolicy[]; onClose: () => void; onChanged: () => void }) => {
  const { can } = useAuth();
  const toast = useToast();
  const [claim, setClaim] = useState<ClaimDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [next, setNext] = useState<ClaimStatus | ''>('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setClaim((await api.get(`/v1/app/claims/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'The claim could not be loaded.'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const choices = claim ? statusChoices(claim.status, can) : [];
  const needsAmount = next === 'Approved' || next === 'Settled';

  const changeStatus = async () => {
    if (!claim || !next) return;
    const paise = amount.trim() ? rupeesToPaise(amount) : undefined;
    if (amount.trim() && !paise && paise !== 0) return setStatusError('Enter a valid amount.');
    setSaving(true);
    setStatusError(null);
    try {
      await api.post(`/v1/app/claims/${claim._id}/status`, { status: next, ...(note.trim() ? { note: note.trim() } : {}), ...(next === 'Approved' && paise !== undefined ? { approvedAmountPaise: paise } : {}), ...(next === 'Settled' && paise !== undefined ? { settledAmountPaise: paise } : {}) });
      toast.success(`Claim marked ${CLAIM_LABEL[next].toLowerCase()}.`);
      setNext('');
      setAmount('');
      setNote('');
      onChanged();
      load();
    } catch (err) {
      setStatusError(getErrorMessage(err, 'The status could not be changed.'));
    } finally {
      setSaving(false);
    }
  };

  if (editing && claim) return <ClaimFormModal policies={policies} claim={claim} onClose={() => setEditing(false)} onSaved={() => { onChanged(); load(); }} />;
  return (
    <Modal isOpen onClose={onClose} busy={saving} size="lg" title={claim ? `Claim ${claim.claimNumber}` : 'Claim'} description={claim?.policy ? `Policy ${claim.policy.policyNumber}` : undefined}
      footer={<Button variant="outline" onClick={onClose} disabled={saving}>Close</Button>}>
      {error ? <ErrorState compact message={error} onRetry={load} /> : !claim ? <LoadingBlock lines={4} /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ClaimStatusBadge status={claim.status} />
            {can('claims.update') && EDITABLE_STATUSES.includes(claim.status) && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit claim</Button>}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Detail label="Incident date">{formatDate(claim.incidentDate)}</Detail>
            <Detail label="Reported">{formatDate(claim.reportedDate)}</Detail>
            <Detail label="Added by">{claim.createdBy?.name}</Detail>
            <Detail label="Claimed">{inr(claim.claimedAmountPaise)}</Detail>
            <Detail label="Approved">{claim.approvedAmountPaise !== null && claim.approvedAmountPaise !== undefined ? inr(claim.approvedAmountPaise) : null}</Detail>
            <Detail label="Settled">{claim.settledAmountPaise !== null && claim.settledAmountPaise !== undefined ? inr(claim.settledAmountPaise) : null}</Detail>
            <Detail label="What happened" className="col-span-full"><span className="whitespace-pre-line">{claim.description}</span></Detail>
            {claim.decisionNote && <Detail label="Decision note" className="col-span-full"><span className="whitespace-pre-line">{claim.decisionNote}</span></Detail>}
          </dl>

          {choices.length > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-900/[0.08] bg-slate-50/60 p-4">
              <p className="text-[13px] font-semibold text-slate-900">Update status</p>
              <div className="flex flex-wrap gap-2">
                {choices.map((s) => <Button key={s} size="sm" variant={next === s ? 'primary' : 'outline'} onClick={() => { setNext(s); setStatusError(null); setAmount(''); }}>{CLAIM_LABEL[s]}</Button>)}
              </div>
              {next && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {needsAmount && <Input label={next === 'Approved' ? 'Approved amount (₹)' : 'Settled amount (₹)'} id="claim-status-amount" type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} helperText={next === 'Approved' ? `Empty: the claimed ${inr(claim.claimedAmountPaise)}` : `Empty: the approved ${inr(claim.approvedAmountPaise ?? 0)}`} />}
                  <div className={needsAmount ? '' : 'sm:col-span-2'}><Textarea label="Note" id="claim-status-note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. the insurer's reference" /></div>
                  {errorBox(statusError)}
                  <div className="sm:col-span-2"><Button size="sm" isLoading={saving} onClick={changeStatus}>Mark as {CLAIM_LABEL[next].toLowerCase()}</Button></div>
                </div>
              )}
            </div>
          )}

          <div>
            <p className="mb-1 text-[13px] font-semibold text-slate-900">History</p>
            {(claim.history ?? []).length === 0 ? <Muted>No changes yet.</Muted> : (
              <ol className="space-y-1.5 text-[13px] text-slate-700">
                {claim.history!.slice().reverse().map((h, i) => (
                  <li key={i}><span className="text-slate-500">{formatDate(h.at)}</span> · {h.action === 'created' ? 'Claim added' : h.action === 'status' ? <>Status {h.from ? `${CLAIM_LABEL[h.from as ClaimStatus] ?? h.from} → ` : ''}<strong>{CLAIM_LABEL[h.to as ClaimStatus] ?? h.to}</strong></> : 'Details edited'}</li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

/**
 * The claims section. customerId: every claim of the customer (policy column shown);
 * policyId: the claims of that policy only.
 */
export const ClaimsPanel = ({ customerId, policyId, policies, refresh = 0, onChanged, limit, onShowAll }: { customerId?: string; policyId?: string; policies: ClaimPolicy[]; refresh?: number; onChanged?: () => void; limit?: number; onShowAll?: () => void }) => {
  const { can } = useAuth();
  const [rows, setRows] = useState<ClaimRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows((await api.get('/v1/app/claims', { params: { limit: 100, ...(policyId ? { policyId } : { customerId }) } })).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'The claims could not be loaded.'));
    }
  }, [customerId, policyId]);
  useEffect(() => {
    load();
  }, [load, refresh]);
  const changed = () => {
    load();
    onChanged?.();
  };

  const shown = useMemo(() => (limit ? (rows ?? []).slice(0, limit) : rows ?? []), [rows, limit]);
  if (!can('claims.read')) return null;
  const canAdd = can('claims.create') && policies.some((p) => p.status === 'Active');
  const action = limit && onShowAll ? (rows && rows.length > 0 ? <button type="button" onClick={onShowAll} className="text-[13px] font-semibold text-primary-700 hover:underline">All claims</button> : null) : canAdd ? <Button size="sm" onClick={() => setAdding(true)}><Plus className="mr-1.5 h-3.5 w-3.5" />Add claim</Button> : null;
  const th = 'px-4 py-3';

  return (
    <Section title={<>Claims {rows && rows.length > 0 && <span className="font-normal text-slate-500">{rows.length}</span>}</>} icon={FileWarning} action={action} flush>
      {error ? <div className="px-5 pb-4"><ErrorState compact message={error} onRetry={load} /></div> : rows === null ? <div className="px-5 pb-4"><LoadingBlock lines={3} /></div> : rows.length === 0 ? (
        limit ? <div className="px-5 pb-3"><Muted>No claims.</Muted></div> : <EmptyState icon={FileWarning} title="No claims" description={canAdd ? 'Record a claim when the customer raises one with the insurance company.' : 'Claims recorded for this customer appear here.'} className="py-6" />
      ) : (
        <div className="overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px]">
            <thead><tr><th className={th}>Claim</th>{!policyId && <th className={th}>Policy</th>}<th className={th}>Incident</th><th className={`${th} text-right`}>Claimed</th><th className={`${th} text-right`}>Approved / settled</th><th className={th}>Status</th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenId(c._id)}>
                  <td className="px-4 py-2.5"><button type="button" className="whitespace-nowrap font-mono font-semibold text-primary-700 hover:underline" onClick={(e) => { e.stopPropagation(); setOpenId(c._id); }}>{c.claimNumber}</button><span className="block max-w-[260px] truncate text-[12px] text-slate-500" title={c.description}>{c.description}</span></td>
                  {!policyId && <td className="whitespace-nowrap px-4 py-2.5">{c.policy ? <Link href={`/policies/${c.policy._id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-primary-700 hover:underline">{c.policy.policyNumber}</Link> : '—'}</td>}
                  <td className="whitespace-nowrap px-4 py-2.5">{formatDate(c.incidentDate)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{inr(c.claimedAmountPaise)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{c.settledAmountPaise != null ? inr(c.settledAmountPaise) : c.approvedAmountPaise != null ? inr(c.approvedAmountPaise) : '—'}</td>
                  <td className="px-4 py-2.5"><ClaimStatusBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <ClaimFormModal policies={policies} presetPolicyId={policyId} onClose={() => setAdding(false)} onSaved={changed} />}
      {openId && <ClaimDetailModal id={openId} policies={policies} onClose={() => setOpenId(null)} onChanged={changed} />}
    </Section>
  );
};
