/**
 * Policy detail (GET /v1/app/policies/:id): details, customer, claims count, history, and the
 * status changes the server allows (Draft -> Active/Cancelled, Active -> Lapsed/Cancelled/Expired,
 * Lapsed -> Active/Cancelled). Draft policies without claims can be deleted (policies.delete).
 * "Raise claim" opens the claim form for this policy.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Policy, PolicyStatus } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { StatusBadge } from '../../../../components/ui/Badge';
import { formatCurrency, formatDate } from '../../../../lib/utils';
import { fromPaise } from '../../../../lib/validation';

const NEXT: Record<PolicyStatus, PolicyStatus[]> = {
  Draft: ['Active', 'Cancelled'],
  Active: ['Lapsed', 'Cancelled'],
  Lapsed: ['Active', 'Cancelled'],
  Cancelled: [],
  Expired: [],
};

export default function PolicyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPolicy((await api.get(`/v1/app/policies/${id}`)).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Policy not found.'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (status: PolicyStatus) => {
    if (!confirm(`Change this policy to ${status}?`)) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/v1/app/policies/${id}/status`, { status });
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change the status.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm('Delete this draft policy? This cannot be undone.')) return;
    try {
      await api.delete(`/v1/app/policies/${id}`);
      router.push('/policies');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete the policy.'));
    }
  };

  if (!policy) return <div className="text-sm text-slate-500">{error ?? 'Loading policy...'}</div>;

  const row = (label: string, value: React.ReactNode) => (
    <div><p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p><p className="text-sm text-slate-900">{value}</p></div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link href="/policies" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policies</Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><FileText className="w-6 h-6 text-primary-600" /><span>{policy.policyNumber}</span><StatusBadge status={policy.effectiveStatus} /></h1>
        <div className="flex flex-wrap gap-2">
          {can('policies.update') && NEXT[policy.effectiveStatus].map((s) => (
            <Button key={s} variant={s === 'Cancelled' ? 'danger' : 'outline'} size="sm" disabled={busy} onClick={() => changeStatus(s)}>Mark {s}</Button>
          ))}
          {can('claims.create') && policy.effectiveStatus === 'Active' && (
            <Link href={`/claims/new?policyId=${policy._id}`}><Button size="sm">Raise claim</Button></Link>
          )}
          {can('policies.delete') && policy.status === 'Draft' && <Button variant="danger" size="sm" onClick={remove}>Delete</Button>}
        </div>
      </div>
      {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}

      <Card className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-5">
        {row('Customer', policy.customer ? `${policy.customer.name}` : '—')}
        {row('Type', policy.type)}
        {row('Insurer', policy.insurer)}
        {row('Plan', policy.planName || '—')}
        {row('Sum insured', formatCurrency(fromPaise(policy.sumInsuredPaise)))}
        {row('Premium', `${formatCurrency(fromPaise(policy.premiumPaise))} / ${policy.premiumFrequency}`)}
        {row('Start', formatDate(policy.startDate))}
        {row('End', formatDate(policy.endDate))}
        {row('Claims', <Link className="text-primary-700 hover:underline" href={`/claims?policyId=${policy._id}`}>{policy.claimCount ?? 0}</Link>)}
        {policy.notes && <div className="col-span-full">{row('Notes', policy.notes)}</div>}
      </Card>

      <Card className="p-6">
        <p className="text-sm font-semibold text-slate-900 mb-3">History</p>
        <ul className="space-y-2 text-xs text-slate-600">
          {(policy.history ?? []).slice().reverse().map((h, i) => (
            <li key={i}>{formatDate(h.at)} — {h.action}{h.to ? `: ${h.from ? `${h.from} → ` : ''}${h.to}` : ''}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
