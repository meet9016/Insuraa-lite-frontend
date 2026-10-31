/**
 * Shown when the backend says the whole company is blocked (402 TRIAL_EXPIRED, 403
 * ACCOUNT_SUSPENDED or ACCOUNT_CLOSED). lib/api.ts stores the backend's message, clears this tab's
 * session and comes here. Every user of the company sees this; the backend refuses all their
 * requests, so nothing here can be bypassed. Online renewal comes in a later phase.
 * People who also work for another company stay signed in on this device: "Open another company"
 * takes them there (the backend offers only the companies they may enter).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, PauseCircle } from 'lucide-react';
import { BLOCKED_MESSAGE_KEY } from '../../../lib/api';

const TITLES: Record<string, string> = {
  TRIAL_EXPIRED: 'Your free trial has ended',
  ACCOUNT_SUSPENDED: 'Your company account is suspended',
  ACCOUNT_CLOSED: 'This company account has been closed',
};

export default function AccountPausedPage() {
  const [info, setInfo] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(BLOCKED_MESSAGE_KEY);
      setInfo(saved ? JSON.parse(saved) : { code: 'TRIAL_EXPIRED', message: '' });
    } catch {
      setInfo({ code: 'TRIAL_EXPIRED', message: '' });
    }
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-5 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center" data-testid="account-paused">
        <div className="inline-flex w-12 h-12 rounded-xl bg-primary-600 text-white items-center justify-center"><Shield className="w-6 h-6" /></div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center justify-center gap-2">
          <PauseCircle className="w-5 h-5 text-amber-600" /> {TITLES[info?.code ?? ''] ?? 'Access is paused'}
        </h2>
        <p className="text-sm text-slate-600">{info?.message || 'Access to Insuraa is paused for everyone in your company. Contact Insuraa support to continue.'}</p>
        <p className="text-xs text-slate-400">This applies to every user of your company. Your data is not deleted.</p>
        <Link href="/login" className="inline-block text-xs font-semibold text-primary-600 underline">Open another company or sign in</Link>
      </div>
    </div>
  );
}
