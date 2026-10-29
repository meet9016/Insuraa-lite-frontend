'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react';
import api from '../../../../lib/api';
import { Customer } from '../../../../types';
import { policySchema, PolicyFormData } from '../../../../lib/validation';
import { Card, CardHeader, CardTitle, CardContent } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Button } from '../../../../components/ui/Button';

export default function NewPolicyPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PolicyFormData>({
    resolver: zodResolver(policySchema),
    defaultValues: {
      policyNumber: '',
      customerId: '',
      policyType: 'Health',
      insurerName: '',
      planName: '',
      premiumAmount: 0,
      coverageAmount: 0,
      paymentFrequency: 'Yearly',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1))
        .toISOString()
        .split('T')[0],
      status: 'Active',
      notes: '',
    },
  });

  useEffect(() => {
    const loadCustomers = async () => {
      try {
        const res = await api.get('/v1/customers?limit=100');
        if (res.data.success) {
          setCustomers(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load customers:', err);
      }
    };
    loadCustomers();
  }, []);

  const onSubmit = async (data: PolicyFormData) => {
    try {
      setServerError(null);
      const res = await api.post('/v1/policies', data);
      if (res.data.success) {
        router.push('/policies');
      }
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      setServerError(
        error.response?.data?.message || 'Failed to create policy. Please verify fields.'
      );
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/policies"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Policies</span>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-primary-600" />
            <span>Create New Insurance Policy</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {serverError && (
            <div className="mb-6 flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Policy Number"
                placeholder="e.g. POL-HLT-2026-001"
                error={errors.policyNumber?.message}
                {...register('policyNumber')}
              />

              <Select
                label="Customer / Client"
                placeholder="Select a customer"
                options={customers.map((c) => ({ label: `${c.name} (${c.email})`, value: c._id }))}
                error={errors.customerId?.message}
                {...register('customerId')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Policy Type"
                options={[
                  { label: 'Health Insurance', value: 'Health' },
                  { label: 'Motor Insurance', value: 'Motor' },
                  { label: 'Life Insurance', value: 'Life' },
                  { label: 'Term Life Insurance', value: 'Term Life' },
                  { label: 'Travel Insurance', value: 'Travel' },
                  { label: 'Home Insurance', value: 'Home' },
                  { label: 'Commercial Insurance', value: 'Commercial' },
                ]}
                error={errors.policyType?.message}
                {...register('policyType')}
              />

              <Select
                label="Payment Frequency"
                options={[
                  { label: 'Yearly', value: 'Yearly' },
                  { label: 'Half-Yearly', value: 'Half-Yearly' },
                  { label: 'Quarterly', value: 'Quarterly' },
                  { label: 'Monthly', value: 'Monthly' },
                  { label: 'One-Time', value: 'One-Time' },
                ]}
                error={errors.paymentFrequency?.message}
                {...register('paymentFrequency')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Insurer / Provider Name"
                placeholder="e.g. Star Health, HDFC ERGO"
                error={errors.insurerName?.message}
                {...register('insurerName')}
              />

              <Input
                label="Plan / Scheme Name"
                placeholder="e.g. Family Health Optima"
                error={errors.planName?.message}
                {...register('planName')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Premium Amount (₹)"
                type="number"
                placeholder="25000"
                error={errors.premiumAmount?.message}
                {...register('premiumAmount')}
              />

              <Input
                label="Coverage / Sum Insured (₹)"
                type="number"
                placeholder="1000000"
                error={errors.coverageAmount?.message}
                {...register('coverageAmount')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Start Date"
                type="date"
                error={errors.startDate?.message}
                {...register('startDate')}
              />

              <Input
                label="End / Expiry Date"
                type="date"
                error={errors.endDate?.message}
                {...register('endDate')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Policy Status"
                options={[
                  { label: 'Active', value: 'Active' },
                  { label: 'Expiring Soon', value: 'Expiring Soon' },
                  { label: 'Expired', value: 'Expired' },
                  { label: 'Pending', value: 'Pending' },
                  { label: 'Cancelled', value: 'Cancelled' },
                ]}
                error={errors.status?.message}
                {...register('status')}
              />

              <Input
                label="Notes / Remarks (Optional)"
                placeholder="e.g. Cashless card delivered"
                error={errors.notes?.message}
                {...register('notes')}
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
              <Link href="/policies">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                Save Policy
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

