/**
 * Forgot password: sends a one-time reset link by email (POST /v1/auth/password/forgot).
 * Always shows the same message, so the page can't be used to find out which emails have accounts.
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Shield, CheckCircle2 } from 'lucide-react';
import api from '../../../lib/api';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/v1/auth/password/forgot', { email });
    } catch {
      // Same answer either way.
    } finally {
      setSent(true);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-xl bg-primary-600 text-white items-center justify-center mb-2"><Shield className="w-6 h-6" /></div>
          <h2 className="text-2xl font-bold text-slate-900">Reset your password</h2>
        </div>
        {sent ? (
          <div className="flex items-start space-x-2 p-3 text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>If an account exists for {email}, a reset link is on its way. It works once and expires in 1 hour.</span>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Input label="Email address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" className="w-full" isLoading={busy}>Send reset link</Button>
          </form>
        )}
        <p className="text-center text-xs"><Link href="/login" className="text-primary-600 hover:underline">Back to sign in</Link></p>
      </div>
    </div>
  );
}
