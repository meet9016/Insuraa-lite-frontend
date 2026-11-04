/**
 * Edit policy: the same policy form (FRD 8.2) with the saved values, e.g. to complete a policy saved
 * automatically from a PDF (a masked mobile number, a missing detail). The customer's contact details
 * are edited here too (they update the customer's record). Saved with PATCH; the policy number and
 * the customer it belongs to don't change. Cancelled policies can't be edited. Agents reach only
 * their own policies (others are "not found"). A saved change shows a notification.
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import api, { getErrorMessage } from '../../../../../lib/api';
import { useAuth } from '../../../../../context/AuthContext';
import { Customer, Policy } from '../../../../../types';
import { PolicyForm } from '../../../../../components/policies/PolicyForm';
import { useToast } from '../../../../../components/ui/Toast';

export default function EditPolicyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<{ policy: Policy; customer: Customer | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const policy: Policy = (await api.get(`/v1/app/policies/${id}`)).data.data;
        const customer: Customer | null = can('customers.read') ? await api.get(`/v1/app/customers/${policy.customerId}`).then((r) => r.data.data, () => null) : null;
        setData({ policy, customer });
      } catch (err) {
        setError(getErrorMessage(err, 'Policy not found.'));
      }
    })();
  }, [id, can]);

  if (!can('policies.update')) return <p className="text-sm text-slate-600">Your role can’t edit policies.</p>;
  if (!data) return <div className="text-sm text-slate-500">{error ?? 'Loading policy...'}</div>;
  if (data.policy.status === 'Cancelled') return <p className="text-sm text-slate-600">Cancelled policies can’t be edited.</p>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link href={`/policies/${id}`} className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policy {data.policy.policyNumber}</Link>
      <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><FileText className="w-6 h-6 text-primary-600" /><span>Edit policy {data.policy.policyNumber}</span></h1>
      {!data.customer && <p className="text-xs text-slate-500">Customer: {data.policy.customer?.name ?? '—'} (their contact details can’t be edited with your role).</p>}
      <PolicyForm idPrefix="edit" editing={data} onSaved={() => { toast.success(`Policy ${data.policy.policyNumber} saved.`); router.push(`/policies/${id}`); }} onCancel={() => router.push(`/policies/${id}`)} />
    </div>
  );
}
