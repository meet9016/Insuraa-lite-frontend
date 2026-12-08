/**
 * Company registration (7-day free trial), in three steps:
 *   1. Details: name, email, password, company, mobile, optional GST, address with pincode. The
 *      pincode fills city/state (GET /v1/auth/register/pincode/:pin; still editable).
 *      POST /v1/auth/register/start sends a confirmation link by email.
 *   2. Verify: open the email link (in any tab or device), or resend it.
 *      This page checks the email status every few seconds.
 *   3. Create: POST /v1/auth/register/complete creates the company and its Admin and signs in; the
 *      dashboard then shows "workspace being prepared" until provisioning finishes and the trial starts.
 * The registration token is kept in this browser's localStorage, so any tab continues the same
 * registration (the email link usually opens a NEW tab; with per-tab sessionStorage that tab showed
 * an empty form, the account was never created, and the user's login then failed). The server
 * expires it after 24 hours; it is removed when finished, expired or started again.
 * The backend checks everything again; this page decides nothing about access or limits.
 */
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Mail, CheckCircle2, RefreshCw, Building2, FileText, Lock, MapPin, Phone, User } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import api, { getErrorMessage } from '../../../lib/api';
import { registerSchema, RegisterFormData } from '../../../lib/validation';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';
import { AuthBrand } from '../../../components/layout/AuthShell';

const REGISTRATION_KEY = 'insuraa_registration';

interface Pending {
  registrationToken: string;
  email: string;
  phone: string;
  expiresAt: string;
}

export default function RegisterPage() {
  const { completeRegistration } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  // "Create my company" was clicked: the status checks stop (the finished registration would
  // answer "not found" and the page used to fall back to the empty form for a few seconds while
  // the dashboard opened), and this page shows "Creating your company…" until it leaves.
  const [finishing, setFinishing] = useState(false);
  const finishingRef = useRef(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinHint, setPinHint] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', companyName: '', phone: '', gstNumber: '', address: { line1: '', line2: '', pincode: '', city: '', state: '' } },
  });

  // Continue step 2 after a reload of this tab.
  useEffect(() => {
    const saved = window.localStorage.getItem(REGISTRATION_KEY);
    if (saved) setPending(JSON.parse(saved));
  }, []);

  const refreshStatus = useCallback(async () => {
    if (!pending || finishingRef.current) return;
    try {
      const res = await api.post('/v1/auth/register/status', { registrationToken: pending.registrationToken });
      if (finishingRef.current) return;
      setEmailVerified(Boolean(res.data.data.emailVerified));
    } catch (err) {
      if (finishingRef.current) return; // this tab is creating the company right now
      // Finished in another tab (the email link page's "Create my company" removes the saved
      // registration): this browser is signed in, so continue to the dashboard.
      if (!window.localStorage.getItem(REGISTRATION_KEY)) {
        window.location.assign('/dashboard');
        return;
      }
      // Expired or finished: start again.
      window.localStorage.removeItem(REGISTRATION_KEY);
      setPending(null);
      setServerError(getErrorMessage(err, 'This registration has expired. Please start again.'));
    }
  }, [pending]);

  useEffect(() => {
    if (!pending || finishing) return;
    refreshStatus();
    const t = setInterval(refreshStatus, 4000);
    return () => clearInterval(t);
  }, [pending, finishing, refreshStatus]);

  // Load the dashboard ahead of time once the company can be created, so it opens at once.
  useEffect(() => {
    if (emailVerified) router.prefetch('/dashboard');
  }, [emailVerified, router]);

  // Pincode -> city/state suggestions (the user can still edit them).
  const pincode = watch('address.pincode');
  useEffect(() => {
    if (!/^[1-9][0-9]{5}$/.test(pincode ?? '')) {
      setPinHint(null);
      return;
    }
    let cancelled = false;
    api
      .get(`/v1/auth/register/pincode/${pincode}`)
      .then((res) => {
        if (cancelled) return;
        const info = res.data.data as { city: string; state: string; places: { name: string }[] };
        setValue('address.city', info.city, { shouldValidate: true });
        setValue('address.state', info.state, { shouldValidate: true });
        setPinHint(`${info.places.slice(0, 3).map((p) => p.name).join(', ')}${info.places.length > 3 ? '…' : ''}`);
      })
      .catch((err) => {
        if (!cancelled) setPinHint(err?.response?.status === 404 ? 'This pincode was not found.' : 'Pincode lookup unavailable: enter the city and state.');
      });
    return () => {
      cancelled = true;
    };
  }, [pincode, setValue]);

  const onStart = async (data: RegisterFormData) => {
    try {
      setServerError(null);
      const res = await api.post('/v1/auth/register/start', { ...data, gstNumber: data.gstNumber || undefined, address: { ...data.address, line2: data.address.line2 || undefined } });
      const next: Pending = res.data.data;
      window.localStorage.setItem(REGISTRATION_KEY, JSON.stringify(next));
      setPending(next);
      setNotice(`We emailed a confirmation link to ${next.email}.`);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Registration failed. Please check the details.'));
    }
  };

  const resendEmail = async () => {
    if (!pending) return;
    setServerError(null);
    try {
      await api.post('/v1/auth/register/resend', { registrationToken: pending.registrationToken, channel: 'email' });
      setNotice('A new confirmation link was emailed. Earlier links no longer work.');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Could not send it again.'));
    }
  };

  const complete = async () => {
    if (!pending || finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    setBusy(true);
    setServerError(null);
    try {
      // Signs in and opens the dashboard; this page keeps showing "Creating your company…" meanwhile.
      await completeRegistration(pending.registrationToken);
      window.localStorage.removeItem(REGISTRATION_KEY);
    } catch (err) {
      finishingRef.current = false;
      setFinishing(false);
      setServerError(getErrorMessage(err, 'Could not create your company.'));
      setBusy(false);
    }
  };

  const startOver = () => {
    window.localStorage.removeItem(REGISTRATION_KEY);
    setPending(null);
    setEmailVerified(false);
    setNotice(null);
  };

  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-lg space-y-6 ins-auth-card">
        <div className="text-center space-y-2">
          <AuthBrand />
          <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">Start your free trial</h2>
          <p className="text-xs text-slate-500">7 days free · 50 policies · 50 AI credits. Your company gets its own private database.</p>
          <p className="text-[12px] font-semibold text-primary-700" data-testid="register-step">
            Step {pending ? (emailVerified ? 3 : 2) : 1} of 3: {finishing ? 'Creating your company' : pending ? (emailVerified ? 'Create your company' : 'Verify your email') : 'Your details'}
          </p>
        </div>

        {serverError && (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}
        {notice && pending && !finishing && <div className="p-3 text-xs rounded-lg bg-primary-50 border border-primary-200 text-primary-800">{notice}</div>}

        {finishing ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" data-testid="register-finishing" role="status" aria-live="polite">
            <RefreshCw className="w-6 h-6 text-primary-600 animate-spin" />
            <p className="text-sm font-semibold text-slate-900">Creating your company…</p>
            <p className="text-xs text-slate-500">This takes a few seconds. Your dashboard opens automatically.</p>
          </div>
        ) : !pending ? (
          <form onSubmit={handleSubmit(onStart)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Full Name *" icon={User} placeholder="Asha Shah" error={errors.fullName?.message} {...register('fullName')} />
              <Input label="Company Name *" icon={Building2} placeholder="Shah Insurance Brokers" error={errors.companyName?.message} {...register('companyName')} />
              <Input label="Email *" icon={Mail} type="email" placeholder="you@company.in" error={errors.email?.message} {...register('email')} />
              <Input label="Mobile Number *" icon={Phone} type="tel" format="mobile" placeholder="9876543210" error={errors.phone?.message} {...register('phone')} />
              <Input label="Password *" icon={Lock} type="password" placeholder="At least 8 characters" error={errors.password?.message} {...register('password')} />
              <p className="text-[12px] text-slate-500 -mt-2">Already have an Insuraa account with this email? Your existing password stays the same; confirm the email to add the company to your account.</p>
              <Input label="GST Number" optional icon={FileText} placeholder="27ABCDE1234F1Z5" error={errors.gstNumber?.message} {...register('gstNumber')} />
            </div>
            <Input label="Company Address *" icon={MapPin} placeholder="Building, street" error={errors.address?.line1?.message} {...register('address.line1')} />
            <Input label="Address Line 2" optional placeholder="Area, landmark" error={errors.address?.line2?.message} {...register('address.line2')} />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input label="Pincode *" icon={MapPin} format="pincode" placeholder="400001" error={errors.address?.pincode?.message} helperText={pinHint ?? undefined} {...register('address.pincode')} />
              <Input label="City *" error={errors.address?.city?.message} {...register('address.city')} />
              <Input label="State *" error={errors.address?.state?.message} {...register('address.state')} />
            </div>
            <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} className="w-full">
              Continue
            </Button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-200">
              <Mail className="w-5 h-5 text-primary-600 mt-0.5" />
              <div className="flex-1 text-xs">
                <p className="font-semibold text-slate-900">Email {pending.email}</p>
                {emailVerified ? (
                  <p className="text-emerald-700 flex items-center gap-1 mt-1"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</p>
                ) : (
                  <p className="text-slate-500 mt-1">
                    Open the link we emailed you (any device). This page updates by itself. <button type="button" className="text-primary-600 underline" onClick={resendEmail}>Send again</button>
                  </p>
                )}
              </div>
            </div>

            {emailVerified && (
              <p className="text-[12px] text-amber-700">One last step: your account is created only when you click &quot;Create my company&quot;.</p>
            )}
            <Button variant="primary" size="md" className="w-full" disabled={!emailVerified} isLoading={busy} onClick={complete}>
              {emailVerified ? 'Create my company' : 'Verify email to continue'}
            </Button>
            <div className="flex justify-between text-[12px] text-slate-400">
              <span className="flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Expires {new Date(pending.expiresAt).toLocaleString('en-IN')}</span>
              <button type="button" className="underline" onClick={startOver}>Start again</button>
            </div>
          </div>
        )}

        <div className="text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-primary-600 hover:text-primary-700">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
