/**
 * Joining an agency from its invitation (the same steps as the mobile app):
 *   code     (only without a link) type the invitation code -> POST /auth/invitations/preview
 *   preview  agency name, where the code goes, expiry
 *   new account:      send code -> 6-digit code + name + password -> POST /auth/invitations/accept -> signed in
 *   existing account: sign in first, then send code -> 6-digit code -> POST /auth/invitations/link
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Building2, KeyRound, Lock, Ticket, User } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { AuthBrand } from '../layout/AuthShell';
import { getErrorMessage } from '../../lib/api';
import { capi, unwrap, WEB_DEVICE } from '../../lib/customerApi';
import { fmtDate, InvitationPreview, OtpSent, SignInResult } from '../../lib/customerTypes';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { passwordProblem } from './passwordRules';

type Ref = { token: string } | { code: string };
type Step = 'code' | 'preview' | 'verify';

export const InvitationFlow = ({ token }: { token?: string }) => {
  const router = useRouter();
  const { account, loading, signIn, reload, switchAgency } = useCustomerAuth();
  const [ref, setRef] = useState<Ref | null>(token ? { token } : null);
  const [step, setStep] = useState<Step>(token ? 'preview' : 'code');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(getErrorMessage(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const loadPreview = (r: Ref) =>
    run(async () => {
      const p = await unwrap<InvitationPreview>(capi.post('/auth/invitations/preview', r));
      setRef(r);
      setPreview(p);
      setStep('preview');
    }, 'This invitation could not be opened. It may have expired or been used already.');

  useEffect(() => {
    if (token) loadPreview({ token });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = () =>
    ref &&
    run(async () => {
      const s = await unwrap<OtpSent>(capi.post('/auth/invitations/otp', ref));
      setSent(s);
      setCooldown(s.resendAfterSec ?? 60);
      setStep('verify');
    }, 'The code could not be sent. Please try again.');

  const finish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ref || !preview) return;
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code.');
    if (preview.accountExists) {
      run(async () => {
        const r = await unwrap<{ link: { id: string } | null }>(capi.post('/auth/invitations/link', { ...ref, otp }));
        await reload();
        if (r.link?.id) await switchAgency(r.link.id);
        router.replace('/customer');
      }, 'The agency could not be added. Please check the code.');
      return;
    }
    if (name.trim().length < 2) return setError('Enter your name.');
    const problem = passwordProblem(password) ?? (password !== confirm ? 'The two passwords don’t match.' : null);
    if (problem) return setError(problem);
    run(async () => {
      const r = await unwrap<SignInResult>(capi.post('/auth/invitations/accept', { ...ref, otp, name: name.trim(), password, language: preview.language || 'en', device: WEB_DEVICE }));
      signIn(r);
      router.replace('/customer');
    }, 'Your account could not be created. Please check the code.');
  };

  const here = token ? `/app-invite/${token}` : '/customer/invite';
  const needsSignIn = preview?.accountExists && !loading && !account;

  return (
    <div className="w-full max-w-md space-y-7 ins-auth-card">
      <div className="space-y-2 text-center">
        <AuthBrand />
        <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">
          {step === 'code' ? 'Join your agency' : preview ? `Join ${preview.agencyName}` : 'Opening your invitation…'}
        </h2>
        <p className="text-[13px] text-slate-500">
          {step === 'code' ? 'Enter the invitation code your insurance agency sent you' : preview?.accountExists ? 'You already have an Insuraa account. This adds the agency to it.' : 'Create your account to see your policies online'}
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === 'code' && (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const c = code.trim().toUpperCase();
            if (c.length < 10) return setError('Enter the full invitation code, e.g. K7Q-4MZ-9TP.');
            loadPreview({ code: c });
          }}
        >
          <Input label="Invitation code *" icon={Ticket} placeholder="K7Q-4MZ-9TP" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} />
          <Button type="submit" className="w-full" isLoading={busy}>Continue</Button>
        </form>
      )}

      {step !== 'code' && preview && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-900/[0.08] bg-slate-50 p-3.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600"><Building2 className="h-5 w-5" /></span>
          <div className="text-[13px]">
            <p className="font-semibold text-slate-900">{preview.agencyName}</p>
            <p className="text-slate-500">Code goes to {preview.destinationHint} · valid until {fmtDate(preview.expiresAt)}</p>
          </div>
        </div>
      )}

      {step === 'preview' && preview && (
        needsSignIn ? (
          <div className="space-y-3">
            <Link href={`/customer/login?next=${encodeURIComponent(here)}`} className="block"><Button className="w-full">Sign in to continue</Button></Link>
            <p className="text-center text-xs text-slate-500">Sign in with your existing account; you’ll come back here to add the agency.</p>
          </div>
        ) : (
          <Button className="w-full" isLoading={busy || loading} onClick={sendCode}>Send me a code</Button>
        )
      )}

      {step === 'verify' && preview && (
        <form onSubmit={finish} className="space-y-4" noValidate>
          <p className="text-[13px] text-slate-600">We sent a 6-digit code to <span className="font-semibold">{sent?.sentTo ?? preview.destinationHint}</span>.</p>
          <Input label="6-digit code *" icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          {!preview.accountExists && (
            <>
              <Input label="Your name *" icon={User} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
              <Input label="Password *" icon={Lock} type="password" autoComplete="new-password" helperText="At least 8 characters, with a letter and a number" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Input label="Repeat password *" icon={Lock} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </>
          )}
          <Button type="submit" className="w-full" isLoading={busy}>{preview.accountExists ? 'Add agency' : 'Create account'}</Button>
          <button type="button" disabled={cooldown > 0 || busy} onClick={sendCode} className="w-full text-xs font-semibold text-primary-600 hover:text-primary-700 disabled:text-slate-400">
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
          </button>
        </form>
      )}

      <p className="text-center text-xs text-slate-500">
        Already have an account? <Link href="/customer/login" className="font-semibold text-primary-600 hover:text-primary-700">Sign in</Link>
      </p>
    </div>
  );
};
