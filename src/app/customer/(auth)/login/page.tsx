/**
 * Customer sign-in (/customer/login): email or mobile + password, the same account as the
 * Insuraa Customer mobile app. New customers join through the invitation their agency sends
 * (link -> /app-invite/<token>, or the code -> /customer/invite).
 */
'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Lock, User } from 'lucide-react';
import { Input } from '../../../../components/ui/Input';
import { Button } from '../../../../components/ui/Button';
import { AuthBrand } from '../../../../components/layout/AuthShell';
import { getErrorMessage } from '../../../../lib/api';
import { capi, safeNext, unwrap, WEB_DEVICE } from '../../../../lib/customerApi';
import { SignInResult } from '../../../../lib/customerTypes';
import { useCustomerAuth } from '../../../../context/CustomerAuthContext';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { account, loading, signIn } = useCustomerAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));

  useEffect(() => {
    if (!loading && account) router.replace(next);
  }, [loading, account, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return setError('Enter your email or mobile number and your password.');
    setBusy(true);
    setError(null);
    try {
      const r = await unwrap<SignInResult>(capi.post('/auth/login', { identifier: identifier.trim(), password, device: WEB_DEVICE }));
      signIn(r);
      router.replace(next);
    } catch (err) {
      setError(getErrorMessage(err, 'Wrong email / mobile or password. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-md space-y-7 ins-auth-card">
      <div className="space-y-2 text-center">
        <AuthBrand />
        <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">Customer sign in</h2>
        <p className="text-[13px] text-slate-500">See your policies, renewals, family and documents</p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email or mobile number *" icon={User} autoComplete="username" placeholder="you@example.com or 98765 43210" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
        <Input label="Password *" icon={Lock} type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="flex justify-end text-xs">
          <Link href="/customer/forgot-password" className="font-semibold text-primary-600 hover:text-primary-700">Forgot password?</Link>
        </div>
        <Button type="submit" className="w-full" isLoading={busy}>Sign in</Button>
        <p className="text-center text-xs text-slate-400">The same account works in the Insuraa Customer app.</p>
      </form>

      <div className="space-y-2 border-t border-slate-900/[0.08] pt-5 text-center text-xs text-slate-500">
        <p>
          Got an invitation from your agency?{' '}
          <Link href="/customer/invite" className="font-semibold text-primary-600 hover:text-primary-700">Enter your invitation code</Link>
        </p>
        <p>
          Agent or agency staff?{' '}
          <Link href="/login" className="font-semibold text-primary-600 hover:text-primary-700">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}

export default function CustomerLoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
