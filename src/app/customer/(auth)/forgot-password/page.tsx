/**
 * Customer password reset (/customer/forgot-password), the same flow as the mobile app:
 *   1. email or mobile -> POST /auth/password/forgot (always "sent", so accounts can't be guessed)
 *   2. the 6-digit code -> POST /auth/password/verify -> resetToken
 *   3. new password -> POST /auth/password/reset, then sign in.
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, KeyRound, Lock, User } from 'lucide-react';
import { Input } from '../../../../components/ui/Input';
import { Button } from '../../../../components/ui/Button';
import { AuthBrand } from '../../../../components/layout/AuthShell';
import { getErrorMessage } from '../../../../lib/api';
import { capi, unwrap } from '../../../../lib/customerApi';
import { passwordProblem } from '../../../../components/customer/passwordRules';

type Step = 'identify' | 'code' | 'password' | 'done';

export default function CustomerForgotPasswordPage() {
  const [step, setStep] = useState<Step>('identify');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(getErrorMessage(e, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'identify') {
      if (identifier.trim().length < 3) return setError('Enter your email or mobile number.');
      run(async () => {
        await capi.post('/auth/password/forgot', { identifier: identifier.trim() });
        setStep('code');
      });
    } else if (step === 'code') {
      if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code.');
      run(async () => {
        const r = await unwrap<{ resetToken: string }>(capi.post('/auth/password/verify', { identifier: identifier.trim(), otp }));
        setResetToken(r.resetToken);
        setStep('password');
      });
    } else if (step === 'password') {
      const problem = passwordProblem(password) ?? (password !== confirm ? 'The two passwords don’t match.' : null);
      if (problem) return setError(problem);
      run(async () => {
        await capi.post('/auth/password/reset', { resetToken, newPassword: password });
        setStep('done');
      });
    }
  };

  const titles: Record<Step, [string, string]> = {
    identify: ['Reset your password', 'We’ll send a code to the email on your account'],
    code: ['Enter the code', `If an account matches ${identifier.trim()}, a 6-digit code is on its way.`],
    password: ['Choose a new password', 'At least 8 characters, with a letter and a number'],
    done: ['Password changed', 'You can now sign in with your new password.'],
  };

  return (
    <div className="w-full max-w-md space-y-7 ins-auth-card">
      <div className="space-y-2 text-center">
        <AuthBrand />
        <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">{titles[step][0]}</h2>
        <p className="text-[13px] text-slate-500">{titles[step][1]}</p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === 'done' ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <Link href="/customer/login" className="block">
            <Button className="w-full">Go to sign in</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {step === 'identify' && <Input label="Email or mobile number *" icon={User} autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />}
          {step === 'code' && <Input label="6-digit code *" icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />}
          {step === 'password' && (
            <>
              <Input label="New password *" icon={Lock} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Input label="Repeat new password *" icon={Lock} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </>
          )}
          <Button type="submit" className="w-full" isLoading={busy}>{step === 'identify' ? 'Send code' : step === 'code' ? 'Verify code' : 'Save password'}</Button>
          {step === 'code' && (
            <button type="button" className="w-full text-xs font-semibold text-primary-600 hover:text-primary-700" onClick={() => { setOtp(''); setStep('identify'); }}>
              Use a different email or mobile
            </button>
          )}
        </form>
      )}

      <p className="text-center text-xs text-slate-500">
        Remembered it? <Link href="/customer/login" className="font-semibold text-primary-600 hover:text-primary-700">Back to sign in</Link>
      </p>
    </div>
  );
}
