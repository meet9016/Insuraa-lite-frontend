/**
 * Claim detail (GET /v1/app/claims/:id) with its customer, policy and history, and the status
 * changes the server allows. Moving to review or closing needs claims.update; approving, rejecting
 * and settling are decisions and need claims.decide (the server checks both). Approving asks for
 * the approved amount (at most the claimed amount); settling for the settled amount.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Claim, ClaimStatus } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Badge } from '../../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../../lib/utils';
import { fromPaise, toPaise } from '../../../../lib/validation';

const NEXT: Record<ClaimStatus, ClaimStatus[]> = {
  Submitted: ['UnderReview', 'Rejected', 'Closed'],
  UnderReview: ['Approved', 'Rejected', 'Closed'],
  Approved: ['Settled', 'Closed'],
  Rejected: ['Closed'],
  Settled: ['Closed'],
  Closed: [],
};
const DECISIONS: ClaimStatus[] = ['Approved', 'Rejected', 'Settled'];
const variant = (s: string) => (s === 'Approved' || s === 'Settled' ? 'success' : s === 'Rejected' ? 'danger' : s === 'Closed' ? 'neutral' : s === 'UnderReview' ? 'warning' : 'info');

export default function ClaimDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setClaim((await api.get(`/v1/app/claims/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Claim not found.'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const move = async (status: ClaimStatus) => {
    if (!claim) return;
    const body: Record<string, unknown> = { status };
    if (status === 'Approved' || status === 'Settled') {
      const suggested = fromPaise(status === 'Approved' ? claim.claimedAmountPaise : (claim.approvedAmountPaise ?? 0));
      const answer = prompt(`${status} amount in ₹`, String(suggested));
      if (answer === null) return;
      const amount = Number(answer);
      if (!Number.isFinite(amount) || amount < 0) return alert('Please enter a valid amount.');
      body[status === 'Approved' ? 'approvedAmountPaise' : 'settledAmountPaise'] = toPaise(amount);
    } else if (!confirm(`Change this claim to ${status}?`)) {
      return;
    }
    const note = DECISIONS.includes(status) ? prompt('Decision note (optional)') : null;
    if (note) body.note = note;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/v1/app/claims/${id}/status`, body);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change the status.'));
    } finally {
      setBusy(false);
    }
  };

  if (!claim) return <div className="text-sm text-slate-500">{error ?? 'Loading claim...'}</div>;

  const allowed = NEXT[claim.status].filter((s) => (DECISIONS.includes(s) ? can('claims.decide') : can('claims.update')));
  const row = (label: string, value: React.ReactNode) => (
    <div><p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p><p className="text-sm text-slate-900">{value}</p></div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link href="/claims" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Claims</Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><ClipboardList className="w-6 h-6 text-primary-600" /><span>{claim.claimNumber}</span><Badge variant={variant(claim.status)}>{claim.status}</Badge></h1>
        <div className="flex flex-wrap gap-2">
          {allowed.map((s) => (
            <Button key={s} size="sm" variant={s === 'Rejected' ? 'danger' : s === 'Approved' || s === 'Settled' ? 'primary' : 'outline'} disabled={busy} onClick={() => move(s)}>{s === 'UnderReview' ? 'Start review' : s}</Button>
          ))}
        </div>
      </div>
      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}

      <Card className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-5">
        {row('Customer', claim.customer?.name ?? '—')}
        {row('Policy', claim.policy ? <Link className="text-primary-700 hover:underline" href={`/policies/${claim.policy._id}`}>{claim.policy.policyNumber}</Link> : '—')}
        {row('Insurer', claim.policy?.insurer ?? '—')}
        {row('Incident date', formatDate(claim.incidentDate))}
        {row('Reported', formatDate(claim.reportedDate))}
        {row('Claimed', formatCurrency(fromPaise(claim.claimedAmountPaise)))}
        {row('Approved', claim.approvedAmountPaise != null ? formatCurrency(fromPaise(claim.approvedAmountPaise)) : '—')}
        {row('Settled', claim.settledAmountPaise != null ? formatCurrency(fromPaise(claim.settledAmountPaise)) : '—')}
        <div className="col-span-full">{row('Description', claim.description)}</div>
        {claim.decisionNote && <div className="col-span-full">{row('Decision note', claim.decisionNote)}</div>}
      </Card>

      <Card className="p-6">
        <p className="text-sm font-semibold text-slate-900 mb-3">History</p>
        <ul className="space-y-2 text-xs text-slate-600">
          {(claim.history ?? []).slice().reverse().map((h, i) => (
            <li key={i}>{formatDate(h.at)} — {h.action}{h.to ? `: ${h.from ? `${h.from} → ` : ''}${h.to}` : ''}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
