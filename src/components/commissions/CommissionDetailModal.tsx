/**
 * One policy's commission: how it was worked out, what the agency has received, what its agent has
 * been paid, the payments behind those numbers and everything that happened to it. Approvers can
 * approve, hold or adjust it here. Agents see only their own share.
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PauseCircle, PlayCircle, Scale } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { HISTORY_LABEL, SETTLEMENT_TONE, newRequestKey, signedPaise } from '../../lib/commissions';
import { agentLabel, inr } from '../../lib/workflow';
import { formatDate } from '../../lib/utils';
import { field } from '../../lib/ui';
import { useAuth } from '../../context/AuthContext';
import { Commission } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge, StatusBadge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FieldLabel } from '../ui/FieldLabel';
import { LoadingBlock } from '../ui/States';
import { useToast } from '../ui/Toast';
import { CommissionStatusActions } from './CommissionStatusActions';

const Row = ({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3 py-1 text-[13px]">
    <dt className="text-slate-500">{label}</dt>
    <dd className={`tabular-nums text-right ${strong ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>{children}</dd>
  </div>
);
const Panel = ({ title, badge, children }: { title: string; badge?: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-xl border border-slate-900/[0.08] px-4 py-3">
    <div className="mb-1 flex items-center justify-between gap-2"><h3 className="text-[13.5px] font-semibold text-slate-900">{title}</h3>{badge}</div>
    <dl>{children}</dl>
  </section>
);

const rateText = (c: Commission) => (c.calculation === 'Percentage' ? `${(c.rateBp ?? 0) / 100}% of ${c.premiumBasis} premium` : c.calculation === 'Override' ? 'Custom override' : c.calculation === 'Manual' ? 'Manual amount' : 'Fixed amount');

export const CommissionDetailModal = ({ commissionId, onClose, onChanged, onEdit }: { commissionId: string; onClose: () => void; onChanged: () => void; onEdit?: (c: Commission) => void }) => {
  const { can, role } = useAuth();
  const toast = useToast();
  const isAgent = role === 'agent';
  const canSettle = can('commissions.approve');
  const [c, setC] = useState<Commission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [holding, setHolding] = useState(false);
  const [agency, setAgency] = useState('');
  const [agent, setAgent] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const adjustKey = useRef(newRequestKey());

  const load = useCallback(async () => {
    try {
      setC((await api.get(`/v1/app/commissions/${commissionId}`)).data.data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load this commission.'));
    }
  }, [commissionId]);
  useEffect(() => {
    void load();
  }, [load]);
  const changed = () => {
    void load();
    onChanged();
  };

  const saveAdjustment = async () => {
    const a = agency.trim() ? signedPaise(agency) : 0;
    const b = agent.trim() ? signedPaise(agent) : 0;
    if (a === null || b === null) {
      setFormError('Enter amounts like 500 or -500.');
      throw new Error('invalid');
    }
    if (!a && !b) {
      setFormError('Enter an adjustment amount.');
      throw new Error('invalid');
    }
    if (reason.trim().length < 3) {
      setFormError('Explain the adjustment.');
      throw new Error('invalid');
    }
    await api.post(`/v1/app/commissions/${commissionId}/adjust`, { ...(a ? { agencyAdjustmentPaise: a } : {}), ...(b ? { agentAdjustmentPaise: b } : {}), reason: reason.trim(), idempotencyKey: adjustKey.current });
    adjustKey.current = newRequestKey();
    toast.success('Adjustment saved.');
    changed();
  };
  const saveHold = async () => {
    await api.post(`/v1/app/commissions/${commissionId}/hold`, { onHold: !c?.onHold, ...(reason.trim() ? { reason: reason.trim() } : {}) });
    toast.success(c?.onHold ? 'Released from hold.' : 'Put on hold. No payment can be allocated to it.');
    changed();
  };

  const l = c?.ledger;
  const open = c && c.status !== 'Cancelled' && c.status !== 'Paid';

  return (
    <Modal isOpen onClose={onClose} size="2xl" title={c ? `Policy ${c.policyNumber}` : 'Commission'} description={c ? `${c.customer ?? '—'} · ${c.insurer} · ${c.product}` : undefined}
      footer={
        <>
          {c && canSettle && open && (
            <span className="mr-auto inline-flex flex-wrap gap-1">
              {c.status === 'Approved' && <Button size="sm" variant="ghost" onClick={() => { setAgency(''); setAgent(''); setReason(''); setFormError(null); setAdjusting(true); }}><Scale className="w-3.5 h-3.5 mr-1" />Adjust</Button>}
              <Button size="sm" variant="ghost" onClick={() => { setReason(''); setHolding(true); }}>{c.onHold ? <PlayCircle className="w-3.5 h-3.5 mr-1" /> : <PauseCircle className="w-3.5 h-3.5 mr-1" />}{c.onHold ? 'Release' : 'Hold'}</Button>
            </span>
          )}
          <Button variant="outline" onClick={onClose}>Close</Button>
          {c && c.status === 'Pending' && can('commissions.manage') && onEdit && <Button variant="outline" onClick={() => onEdit(c)}>Edit</Button>}
        </>
      }>
      {error ? (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>
      ) : !c || !l ? (
        <LoadingBlock lines={6} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/70 px-4 py-2.5 text-[13px]">
            <span className="flex flex-wrap items-center gap-2">Approval <StatusBadge status={c.status} />{c.onHold && <Badge variant="warning">On hold{c.holdReason ? `: ${c.holdReason}` : ''}</Badge>}</span>
            <CommissionStatusActions commission={c} onChanged={changed} />
          </div>
          {c.status === 'Pending' && !isAgent && <p className="text-[12.5px] text-slate-600">Approve this commission before allocating payments to it.</p>}
          {l.needsShare && !isAgent && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">The agent’s share isn’t set on this record, so no agent commission is payable yet. {c.status === 'Pending' ? 'Edit it to set the share.' : c.status === 'Approved' ? 'Send it back to Pending to set the share.' : ''}</p>}
          {c.status === 'Paid' && !isAgent && <p className="rounded-xl bg-slate-100 px-3 py-2 text-[12.5px] text-slate-700">Marked paid on {formatDate(c.paidAt ?? undefined)}{c.paymentReference ? ` (${c.paymentReference})` : ''} before payments were tracked. It isn’t counted as received or outstanding.</p>}

          <div className="grid gap-3 sm:grid-cols-2">
            <Panel title="Policy">
              <Row label="Policy"><Link href={`/policies/${c.policyId}`} className="font-mono font-semibold text-primary-700 hover:underline">{c.policyNumber}</Link></Row>
              <Row label="Customer">{c.customer ?? '—'}</Row>
              <Row label="Agent">{c.agent ? agentLabel(c.agent) : 'No agent'}</Row>
              <Row label={`Premium (${c.premiumBasis})`}>{inr(c.premiumPaise)}</Row>
            </Panel>
            {!isAgent && l.agency ? (
              <Panel title="Commission breakdown">
                <Row label="Calculation">{rateText(c)}</Row>
                <Row label="Commission from insurer" strong>{inr(c.commissionPaise)}</Row>
                {l.agent && <Row label="Agent’s share">− {inr(c.agentGrossPaise ?? 0)}</Row>}
                <Row label="Agency’s retained share" strong>{inr(l.retainedPaise ?? 0)}</Row>
                <Row label={`TDS on commission (${c.tdsBp / 100}%)`}>{inr(c.tdsPaise)}</Row>
                {!!c.agencyAdjustmentPaise && <Row label="Agency adjustments">{inr(c.agencyAdjustmentPaise)}</Row>}
              </Panel>
            ) : (
              <Panel title="Your commission">
                <Row label="Your commission" strong>{inr(c.commissionPaise)}</Row>
                <Row label={`TDS (${c.tdsBp / 100}%)`}>{inr(c.tdsPaise)}</Row>
              </Panel>
            )}
            {!isAgent && l.agency && (
              <Panel title="From insurer to agency" badge={<Badge variant={SETTLEMENT_TONE[l.agency.status]}>{l.agency.status}</Badge>}>
                <Row label="Expected (after TDS)">{inr(l.agency.expectedPaise)}</Row>
                <Row label="Received">{inr(l.agency.receivedPaise)}</Row>
                <Row label="Outstanding" strong>{inr(l.agency.outstandingPaise)}</Row>
              </Panel>
            )}
            {l.agent && (
              <Panel title={isAgent ? 'Paid to you' : 'From agency to agent'} badge={<Badge variant={SETTLEMENT_TONE[l.agent.status]}>{l.agent.status}</Badge>}>
                <Row label="Payable (after TDS)">{inr(l.agent.payablePaise)}</Row>
                <Row label="Paid">{inr(l.agent.paidPaise)}</Row>
                <Row label="Outstanding" strong>{inr(l.agent.outstandingPaise)}</Row>
                {!isAgent && !!c.agentAdjustmentPaise && <Row label="Includes adjustments">{inr(c.agentAdjustmentPaise)}</Row>}
              </Panel>
            )}
          </div>

          <section className="space-y-2" aria-label="Payment history">
            <h3 className="text-[14px] font-semibold text-slate-900">Payment history</h3>
            {(c.allocations ?? []).length === 0 ? (
              <p className="text-[13px] text-slate-500">No payment has been allocated yet.</p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06] rounded-xl border border-slate-900/[0.08] text-[13px]">
                {c.allocations!.map((a) => (
                  <li key={a._id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
                    <span className="font-semibold text-slate-900">{a.direction === 'incoming' ? 'Received' : 'Paid to agent'}</span>
                    <span className={`tabular-nums ${a.state === 'Reversed' ? 'text-slate-400 line-through' : ''}`}>{inr(a.amountPaise)}</span>
                    <span className="text-[12px] text-slate-500">{a.payment?.reference ?? ''}{a.payment?.paymentDate ? ` · ${formatDate(a.payment.paymentDate)}` : ''}</span>
                    {a.state === 'Reversed' && <span className="ml-auto text-[12px] text-rose-700" title={a.reversalReason ?? undefined}>Reversed</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(c.adjustments ?? []).length > 0 && (
            <section className="space-y-2" aria-label="Adjustments">
              <h3 className="text-[14px] font-semibold text-slate-900">Adjustments</h3>
              <ul className="space-y-1 text-[13px] text-slate-700">
                {c.adjustments!.map((a, i) => <li key={i}>{formatDate(a.at)} · {a.agencyPaise ? `Agency ${inr(a.agencyPaise)}` : ''}{a.agencyPaise && a.agentPaise ? ', ' : ''}{a.agentPaise ? `Agent ${inr(a.agentPaise)}` : ''} · {a.reason}{a.by?.name ? ` · ${a.by.name}` : ''}</li>)}
              </ul>
            </section>
          )}

          {(c.history ?? []).length > 0 && (
            <details className="text-[13px]">
              <summary className="cursor-pointer font-semibold text-slate-700">Audit history</summary>
              <ul className="mt-2 space-y-1 text-slate-600">
                {c.history!.map((h, i) => <li key={i}>{formatDate(h.at)} · {HISTORY_LABEL[h.action] ?? h.action}{h.action === 'status' ? `: ${h.from} → ${h.to}` : ''}{h.by?.name ? ` · ${h.by.name}` : ''}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      <ConfirmDialog isOpen={adjusting} title="Adjust commission" tone="primary" confirmLabel="Save adjustment" message="Add or subtract an amount, like 500 or -500. The original calculation is kept." onConfirm={saveAdjustment} onClose={() => setAdjusting(false)}>
        <div className="space-y-3">
          <div><FieldLabel htmlFor="ca-agency" className="mb-1.5">Agency commission (₹)</FieldLabel><input id="ca-agency" inputMode="decimal" value={agency} onChange={(e) => { setAgency(e.target.value); setFormError(null); }} className={field} /></div>
          {l?.agent && <div><FieldLabel htmlFor="ca-agent" className="mb-1.5">Agent commission (₹)</FieldLabel><input id="ca-agent" inputMode="decimal" value={agent} onChange={(e) => { setAgent(e.target.value); setFormError(null); }} className={field} /></div>}
          <div><FieldLabel htmlFor="ca-reason" required className="mb-1.5">Reason</FieldLabel><input id="ca-reason" value={reason} maxLength={500} onChange={(e) => { setReason(e.target.value); setFormError(null); }} className={field} /></div>
          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
        </div>
      </ConfirmDialog>
      <ConfirmDialog isOpen={holding} title={c?.onHold ? 'Release this commission?' : 'Put this commission on hold?'} tone="primary" confirmLabel={c?.onHold ? 'Release' : 'Hold'} message={c?.onHold ? 'Payments can be allocated to it again.' : 'No payment can be allocated to it until it is released.'} onConfirm={saveHold} onClose={() => setHolding(false)}>
        {!c?.onHold && <div><FieldLabel htmlFor="ch-reason" optional className="mb-1.5">Reason</FieldLabel><input id="ch-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={field} /></div>}
      </ConfirmDialog>
    </Modal>
  );
};
