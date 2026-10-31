/**
 * New policy form (POST /v1/app/policies). The customer is picked from THIS workspace's customers.
 * Amounts are entered in rupees and sent as paise. "Activate now" only asks; the server decides
 * whether the policy can be Active (dates, required fields) and otherwise refuses with a reason.
 */
'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, FileText } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { Customer, POLICY_TYPES, PREMIUM_FREQUENCIES } from '../../../../types';
import { policySchema, PolicyFormData, toPaise } from '../../../../lib/validation';
import { Card } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Button } from '../../../../components/ui/Button';

function NewPolicyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<PolicyFormData>({
    resolver: zodResolver(policySchema),
    defaultValues: { type: 'Health', premiumFrequency: 'Yearly', activate: true, customerId: params.get('customerId') ?? '' },
  });

  useEffect(() => {
    api.get('/v1/app/customers', { params: { limit: 100 } }).then((r) => setCustomers(r.data.data)).catch(() => setCustomers([]));
  }, []);

  const onSubmit = async (d: PolicyFormData) => {
    setServerError(null);
    try {
      const res = await api.post('/v1/app/policies', {
        policyNumber: d.policyNumber,
        customerId: d.customerId,
        type: d.type,
        insurer: d.insurer,
        planName: d.planName || undefined,
        sumInsuredPaise: toPaise(d.sumInsured),
        premiumPaise: toPaise(d.premium),
        premiumFrequency: d.premiumFrequency,
        startDate: d.startDate,
        endDate: d.endDate,
        activate: d.activate,
        notes: d.notes || undefined,
      });
      router.push(`/policies/${res.data.data._id}`);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not create the policy.'));
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link href="/policies" className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" /> Policies</Link>
      <h1 className="text-2xl font-bold text-slate-900 flex items-center space-x-2"><FileText className="w-6 h-6 text-primary-600" /><span>New policy</span></h1>
      {serverError && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{serverError}</div>}
      <Card className="p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Policy number" {...register('policyNumber')} error={errors.policyNumber?.message} />
          <Select label="Customer" {...register('customerId')} error={errors.customerId?.message} placeholder={customers.length ? 'Select a customer' : 'Add a customer first'} options={customers.map((c) => ({ label: `${c.name} (${c.email})`, value: c._id }))} />
          <Select label="Type" {...register('type')} options={POLICY_TYPES.map((t) => ({ label: t, value: t }))} />
          <Input label="Insurer" {...register('insurer')} error={errors.insurer?.message} />
          <Input label="Plan name" {...register('planName')} />
          <Select label="Premium frequency" {...register('premiumFrequency')} options={PREMIUM_FREQUENCIES.map((f) => ({ label: f, value: f }))} />
          <Input label="Sum insured (₹)" type="number" step="1" {...register('sumInsured')} error={errors.sumInsured?.message} />
          <Input label="Premium (₹)" type="number" step="1" {...register('premium')} error={errors.premium?.message} />
          <Input label="Start date" type="date" {...register('startDate')} error={errors.startDate?.message} />
          <Input label="End date" type="date" {...register('endDate')} error={errors.endDate?.message} />
          <label className="sm:col-span-2 flex items-center space-x-2 text-xs text-slate-700">
            <input type="checkbox" {...register('activate')} />
            <span>Activate now (otherwise saved as a draft)</span>
          </label>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Notes</label>
            <textarea {...register('notes')} rows={3} className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2 flex justify-end space-x-2">
            <Link href="/policies"><Button type="button" variant="outline">Cancel</Button></Link>
            <Button type="submit" isLoading={isSubmitting}>Create policy</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function NewPolicyPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
      <NewPolicyForm />
    </Suspense>
  );
}
