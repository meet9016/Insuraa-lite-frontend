/**
 * Reset password (/reset-password?token=...), opened from the reset email. The user chooses a new
 * password; afterwards every device is signed out and they sign in again.
 */
'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Shield, CheckCircle2, AlertCircle } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { resetPasswordSchema, ResetPasswordFormData } from '../../../lib/validation';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';

function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ResetPasswordFormData>({ resolver: zodResolver(resetPasswordSchema) });

  const onSubmit = async (d: ResetPasswordFormData) => {
    setError(null);
    try {
      await api.post('/v1/auth/password/reset', { token, newPassword: d.newPassword });
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, 'This reset link is invalid or has expired.'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-xl bg-primary-600 text-white items-center justify-center mb-2"><Shield className="w-6 h-6" /></div>
          <h2 className="text-2xl font-bold text-slate-900">Choose a new password</h2>
        </div>
        {error && (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert"><AlertCircle className="w-4 h-4" /><span>{error}</span></div>
        )}
        {done ? (
          <div className="space-y-4">
            <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700"><CheckCircle2 className="w-4 h-4" /><span>Password updated. Please sign in.</span></div>
            <Link href="/login"><Button className="w-full">Sign in</Button></Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input label="New password" type="password" {...register('newPassword')} error={errors.newPassword?.message} />
            <Input label="Repeat new password" type="password" {...register('confirm')} error={errors.confirm?.message} />
            <Button type="submit" className="w-full" isLoading={isSubmitting} disabled={!token}>Update password</Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
