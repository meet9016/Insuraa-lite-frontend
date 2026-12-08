/**
 * Email confirmation for registration (/register/verify-email?token=...), opened from the email.
 * Posts the token once (POST /v1/auth/register/verify-email). Email is the ONLY verification step
 * (no mobile/SMS verification). Then:
 *   - same browser that started the registration (its token is in localStorage): the user finishes
 *     right here with "Create my company" (POST /v1/auth/register/complete), signed in to the dashboard;
 *   - another browser or device (no token here): the user is told to go back to the tab where they
 *     started, which notices the confirmation by itself and shows "Create my company".
 */
'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { Button } from '../../../../components/ui/Button';
import { AuthBrand } from '../../../../components/layout/AuthShell';

/** Same key as the registration page. */
const REGISTRATION_KEY = 'insuraa_registration';

type State =
  | { kind: 'checking' }
  | { kind: 'error'; message: string }
  // registrationToken set = this browser holds the confirmed registration and can finish it here.
  | { kind: 'confirmed'; registrationToken: string | null };

const savedToken = (): string | null => {
  try {
    const saved = window.localStorage.getItem(REGISTRATION_KEY);
    return saved ? ((JSON.parse(saved) as { registrationToken?: string }).registrationToken ?? null) : null;
  } catch {
    return null;
  }
};

function VerifyEmail() {
  const token = useSearchParams().get('token') ?? '';
  const { completeRegistration } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'checking' });
  const [busy, setBusy] = useState(false);
  /** "Create my company" was clicked: show "Creating your company…" until the dashboard opens. */
  const [finishing, setFinishing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    (async () => {
      try {
        await api.post('/v1/auth/register/verify-email', { token });
      } catch (err) {
        setState({ kind: 'error', message: getErrorMessage(err, 'This confirmation link is invalid or has expired.') });
        return;
      }
      // Is the registration this browser holds the one just confirmed (and still open)?
      const registrationToken = savedToken();
      if (registrationToken) {
        try {
          const res = await api.post('/v1/auth/register/status', { registrationToken });
          if (res.data.data.emailVerified) {
            router.prefetch('/dashboard'); // opens at once after "Create my company"
            setState({ kind: 'confirmed', registrationToken });
            return;
          }
        } catch {
          // Expired or finished: this browser can't finish it; fall through.
        }
      }
      setState({ kind: 'confirmed', registrationToken: null });
    })();
  }, [token, router]);

  const create = async (registrationToken: string) => {
    if (busy) return;
    setBusy(true);
    setFinishing(true);
    setCreateError(null);
    try {
      await completeRegistration(registrationToken); // signs in and opens the dashboard
      window.localStorage.removeItem(REGISTRATION_KEY);
    } catch (err) {
      setCreateError(getErrorMessage(err, 'Could not create your company.'));
      setFinishing(false);
      setBusy(false);
    }
  };

  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-md space-y-5 ins-auth-card text-center">
        <AuthBrand />
        {finishing ? (
          <div className="flex flex-col items-center gap-3 py-8" data-testid="register-finishing" role="status" aria-live="polite">
            <RefreshCw className="w-6 h-6 text-primary-600 animate-spin" />
            <p className="text-sm font-semibold text-slate-900">Creating your company…</p>
            <p className="text-xs text-slate-500">This takes a few seconds. Your dashboard opens automatically.</p>
          </div>
        ) : state.kind === 'checking' ? (
          <p className="text-xs text-slate-500 flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Confirming your email…</p>
        ) : state.kind === 'confirmed' ? (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 flex items-center justify-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /> Email verified</h2>
            <p className="text-[12px] font-semibold text-primary-700" data-testid="register-step">Step 3 of 3: Create your company</p>
            {createError && (
              <div className="flex items-center gap-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-left" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            {state.registrationToken ? (
              <>
                <p className="text-xs text-slate-600">Your email is verified. Click <strong>Create my company</strong> to create your account and start your free trial.</p>
                <Button variant="primary" size="md" className="w-full" isLoading={busy} onClick={() => create(state.registrationToken!)} data-testid="verify-email-create">
                  Create my company
                </Button>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  Your email is verified. Go back to the tab or device where you started the registration and click <strong>Create my company</strong> there (that page updates by itself). You can sign in after that.
                </p>
                <Link href="/register" className="inline-block text-xs font-semibold text-primary-600 underline">Open registration</Link>
              </>
            )}
          </>
        ) : (
          <>
            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 flex items-center justify-center gap-2"><AlertCircle className="w-5 h-5 text-rose-600" /> Link not valid</h2>
            <p className="text-xs text-slate-600">{state.message} You can ask for a new link on the registration page.</p>
            <p className="text-xs text-slate-500">Already created your company with this link? <Link href="/login" className="font-semibold text-primary-600 underline">Sign in</Link></p>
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
