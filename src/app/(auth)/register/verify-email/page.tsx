/**
 * Email confirmation for registration (/register/verify-email?token=...), opened from the email.
 * Posts the token once (POST /v1/auth/register/verify-email). It can be opened on any device: the
 * registration tab notices the confirmation by itself and continues there.
 */
'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { AuthBrand } from '../../../../components/layout/AuthShell';

function VerifyEmail() {
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<{ done: boolean; phoneVerified?: boolean; error?: string } | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    api
      .post('/v1/auth/register/verify-email', { token })
      .then((res) => setState({ done: true, phoneVerified: res.data.data.phoneVerified }))
      .catch((err) => setState({ done: false, error: getErrorMessage(err, 'This confirmation link is invalid or has expired.') }));
  }, [token]);

  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-md space-y-5 ins-auth-card text-center">
        <AuthBrand />
        {!state ? (
          <p className="text-xs text-slate-500 flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Confirming your email…</p>
        ) : state.done ? (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 flex items-center justify-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /> Email confirmed</h2>
            <p className="text-xs text-slate-600">
              {state.phoneVerified ? 'Your mobile number is verified too. ' : 'Now enter the SMS code. '}
              Go back to the registration page to finish; it has already noticed this confirmation.
            </p>
            <Link href="/register" className="inline-block text-xs font-semibold text-primary-600 underline">Back to registration</Link>
          </>
        ) : (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 flex items-center justify-center gap-2"><AlertCircle className="w-5 h-5 text-rose-600" /> Link not valid</h2>
            <p className="text-xs text-slate-600">{state.error} You can ask for a new link on the registration page.</p>
            <Link href="/register" className="inline-block text-xs font-semibold text-primary-600 underline">Back to registration</Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmail />
    </Suspense>
  );
}
