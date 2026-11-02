/**
 * New customer page: validated form (contact details, gender, date of birth, address, status, notes)
 * that creates a customer in the current workspace (POST /v1/app/customers) and returns to the list.
 * Shows the backend's message when the plan's customer limit is reached.
 */
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Users, ArrowLeft, AlertCircle } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { customerSchema, CustomerFormData } from '../../../../lib/validation';
import { Card, CardHeader, CardTitle, CardContent } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Button } from '../../../../components/ui/Button';

export default function NewCustomerPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      gender: 'Male',
      dateOfBirth: '',
      city: '',
      state: '',
      status: 'Active',
      notes: '',
    },
  });

  const onSubmit = async (data: CustomerFormData) => {
    try {
      setServerError(null);
      const payload = {
        name: data.name,
        ...(data.email.trim() ? { email: data.email.trim() } : {}),
        phone: data.phone,
        gender: data.gender,
        dateOfBirth: data.dateOfBirth || undefined,
        address: {
          city: data.city,
          state: data.state,
        },
        status: data.status,
        notes: data.notes,
      };

      const res = await api.post('/v1/app/customers', payload);
      if (res.data.success) {
        router.push('/customers');
      }
    } catch (err: unknown) {
      setServerError(getErrorMessage(err, 'Failed to create customer profile. Please check inputs.'));
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/customers"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Customers</span>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl flex items-center space-x-2">
            <Users className="w-5 h-5 text-primary-600" />
            <span>Add New Customer</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {serverError && (
            <div className="mb-6 flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Full Name"
              placeholder="e.g. Ramesh Chandra"
              error={errors.name?.message}
              {...register('name')}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Email Address (optional)"
                type="email"
                placeholder="ramesh@example.com"
                error={errors.email?.message}
                {...register('email')}
              />

              <Input
                label="Phone Number"
                type="tel"
                placeholder="9876543210"
                error={errors.phone?.message}
                {...register('phone')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Gender"
                options={[
                  { label: 'Male', value: 'Male' },
                  { label: 'Female', value: 'Female' },
                  { label: 'Other', value: 'Other' },
                ]}
                error={errors.gender?.message}
                {...register('gender')}
              />

              <Input
                label="Date of Birth (Optional)"
                type="date"
                error={errors.dateOfBirth?.message}
                {...register('dateOfBirth')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="City (Optional)"
                placeholder="e.g. Ahmedabad"
                error={errors.city?.message}
                {...register('city')}
              />

              <Input
                label="State (Optional)"
                placeholder="e.g. Gujarat"
                error={errors.state?.message}
                {...register('state')}
              />
            </div>

            <Select
              label="Customer Status"
              options={[
                { label: 'Active Client', value: 'Active' },
                { label: 'Prospective Lead', value: 'Lead' },
                { label: 'Inactive Client', value: 'Inactive' },
              ]}
              error={errors.status?.message}
              {...register('status')}
            />

            <Input
              label="Notes (Optional)"
              placeholder="e.g. Looking for family health floater cover"
              error={errors.notes?.message}
              {...register('notes')}
            />

            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
              <Link href="/customers">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                Save Customer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

