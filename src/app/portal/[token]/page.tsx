/**
 * Customer portal (public, no login): /portal/<link token>.
 * The customer enters the PIN they were given (POST /v1/portal/session); the 30-minute session is
 * kept in this tab only (sessionStorage) and shows their own policies and PDFs (GET /v1/portal/me,
 * GET /v1/portal/policies/:id/documents/:docId). Nothing about other customers or companies is
 * reachable. Uses plain fetch, not the app's API client (no app login, no company header).
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { FileText, Lock, ShieldCheck } from 'lucide-react';
import { API_BASE_URL } from '../../../lib/api';
import { formatDate } from '../../../lib/utils';
import { inr } from '../../../lib/workflow';

interface PortalPolicy {
  _id: string;
  policyNumber: string;
  type: string;
  insurer: string;
  planName: string | null;
  sumInsuredPaise: number;
  premiumPaise: number;
  premiumFrequency: string;
  startDate: string;
  endDate: string;
  status: string;
  insuredPersons: { name: string; relationship: string | null }[];
  nominee: string | null;
  documents: { documentId: string; fileName: string }[];
}
interface PortalView {
  company: string;
  customer: { name: string; phone: string; email: string | null };
  policies: PortalPolicy[];
}

const KEY = 'insuraa.portal.session';

export default function PortalPage() {
  const { token } = useParams<{ token: string }>();
  const [session, setSession] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<PortalView | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { token: string; session: string } | null;
      if (saved?.token === token) setSession(saved.session);
    } catch {
      /* storage unavailable: ask for the PIN */
    }
  }, [token]);

  const load = useCallback(async (s: string) => {
    const res = await fetch(`${API_BASE_URL}/v1/portal/me`, { headers: { Authorization: `Bearer ${s}` } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSession(null);
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
      setError(body.message ?? 'Please enter your PIN again.');
      return;
    }
    setData(body.data);
  }, []);
  useEffect(() => {
    if (session) load(session);
  }, [session, load]);

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(pin)) return setError('Enter the PIN you were given (4–8 digits).');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/portal/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, pin }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.message ?? 'Could not open your portal.');
      setSession(body.data.sessionToken);
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ token, session: body.data.sessionToken }));
      } catch {
        /* ignore */
      }
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const download = async (p: PortalPolicy, d: { documentId: string; fileName: string }) => {
    const res = await fetch(`${API_BASE_URL}/v1/portal/policies/${p._id}/documents/${d.documentId}`, { headers: { Authorization: `Bearer ${session}` } });
    if (!res.ok) return setError('Could not open the document.');
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-600 text-white"><ShieldCheck className="w-5 h-5" /></span>
          <div>
            <h1 className="text-[22px] font-semibold text-slate-900">{data ? `Hello, ${data.customer.name.split(' ')[0]}` : 'Your policies'}</h1>
            <p className="text-[13px] text-slate-500">{data ? `Shared with you by ${data.company}` : 'A private page from your insurance advisor'}</p>
          </div>
        </header>

        {!session || !data ? (
          <form onSubmit={open} className="ins-card mx-auto max-w-sm space-y-4 p-6">
            <p className="flex items-center gap-2 text-[14px] font-semibold text-slate-900"><Lock className="w-4 h-4 text-primary-600" />Enter your PIN</p>
            <label htmlFor="portal-pin" className="sr-only">PIN</label>
            <input id="portal-pin" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="w-full h-12 rounded-xl border border-slate-900/[0.12] bg-white px-4 text-center font-mono text-[22px] tracking-[0.4em]" />
            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className="h-11 w-full rounded-xl bg-primary-600 text-[14px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">{busy ? 'Opening…' : 'Open my policies'}</button>
            <p className="text-[12px] text-slate-500">Your advisor gave you this PIN with the link. After 5 wrong tries the link is locked for 15 minutes.</p>
          </form>
        ) : (
          <>
            <div className="ins-card p-5 text-[13.5px] text-slate-700">
              <p><strong>{data.customer.name}</strong> · {data.customer.phone}{data.customer.email ? ` · ${data.customer.email}` : ''}</p>
              <p className="text-[12.5px] text-slate-500 mt-1">{data.policies.length} polic{data.policies.length === 1 ? 'y' : 'ies'}. Contact your advisor to change anything.</p>
            </div>
            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700">{error}</p>}
            {data.policies.map((p) => (
              <article key={p._id} className="ins-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-semibold text-slate-900">{p.insurer}{p.planName ? ` · ${p.planName}` : ''}</p>
                    <p className="text-[12.5px] text-slate-500">{p.type} · Policy <span className="font-mono">{p.policyNumber}</span></p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${p.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{p.status}</span>
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                  <div><dt className="text-slate-500">Cover</dt><dd className="font-semibold">{inr(p.sumInsuredPaise)}</dd></div>
                  <div><dt className="text-slate-500">Premium</dt><dd className="font-semibold">{inr(p.premiumPaise)}</dd></div>
                  <div><dt className="text-slate-500">From</dt><dd className="font-semibold">{formatDate(p.startDate)}</dd></div>
                  <div><dt className="text-slate-500">Until</dt><dd className="font-semibold">{formatDate(p.endDate)}</dd></div>
                </dl>
                {p.insuredPersons.length > 0 && <p className="text-[13px] text-slate-600">Insured: {p.insuredPersons.map((i) => `${i.name}${i.relationship ? ` (${i.relationship})` : ''}`).join(', ')}{p.nominee ? ` · Nominee: ${p.nominee}` : ''}</p>}
                {p.documents.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {p.documents.map((d) => <button key={d.documentId} type="button" onClick={() => download(p, d)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/[0.1] px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100"><FileText className="w-3.5 h-3.5" />{d.fileName}</button>)}
                  </div>
                )}
              </article>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
