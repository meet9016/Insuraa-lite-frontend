/**
 * New claim form (POST /v1/app/claims). Only Active policies of THIS workspace are offered; the
 * server also checks the policy belongs to this organization, is Active, that the incident date is
 * inside the policy period and that the amount does not exceed the sum insured.
 */
'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { Policy } from '../../../../types';
import { claimSchema, ClaimFormData, toPaise, fromPaise } from '../../../../lib/validation';
import { formatCurrency } from '../../../../lib/utils';
import { Card } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Button } from '../../../../components/ui/Button';

function NewClaimForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ClaimFormData>({
    resolver: zodResolver(claimSchema),
    defaultValues: { policyId: params.get('policyId') ?? '' },
  });

  useEffect(() => {
    api.get('/v1/app/policies', { params: { status: 'Active', limit: 100 } }).then((r) => setPolicies(r.data.data)).catch(() => setPolicies([]));
  }, []);

  const onSubmit = async (d: ClaimFormData) => {
    setServerError(null);
    try {
      const res = await api.post('/v1/app/claims', { policyId: d.policyId, incidentDate: d.incidentDate, description: d.description, claimedAmountPaise: toPaise(d.claimedAmount) });
      router.push(`/claims/${res.data.data._id}`);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not submit the claim.'));
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Link href="/claims" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Claims</Link>
      <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><ClipboardList className="w-6 h-6 text-primary-600" /><span>New claim</span></h1>
      {serverError && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{serverError}</div>}
      <Card className="p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Select
            label="Policy"
            {...register('policyId')}
            error={errors.policyId?.message}
            placeholder={policies.length ? 'Select an active policy' : 'No active policies'}
            options={policies.map((p) => ({ label: `${p.policyNumber} — ${p.customer?.name ?? ''} (cover ${formatCurrency(fromPaise(p.sumInsuredPaise))})`, value: p._id }))}
          />
          <Input label="Incident date" type="date" {...register('incidentDate')} error={errors.incidentDate?.message} />
          <Input label="Claimed amount (₹)" type="number" step="1" {...register('claimedAmount')} error={errors.claimedAmount?.message} />
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Description</label>
            <textarea {...register('description')} rows={4} className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            {errors.description && <p className="text-xs text-rose-600 mt-1">{errors.description.message}</p>}
          </div>
          <div className="flex justify-end space-x-2">
            <Link href="/claims"><Button type="button" variant="outline">Cancel</Button></Link>
            <Button type="submit" isLoading={isSubmitting}>Submit claim</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function NewClaimPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
      <NewClaimForm />
    </Suspense>
  );
}
