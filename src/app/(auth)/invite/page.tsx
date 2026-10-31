/**
 * Invitation page (/invite?token=...), opened from the invitation email.
 * Shows which organization invited the person and with which role, then either:
 * - sign in with the existing Insuraa account (same login used for other organizations), or
 * - create an account with their own name and password.
 * Accepting creates the membership and opens that workspace. Declining ends the invitation.
 * The token only travels to the backend; it is never stored by the app.
 */
'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Shield, AlertCircle, CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';

interface Preview {
  organizationName: string;
  role: string;
  email: string;
  invitedBy: string;
  expiresAt: string;
  next: 'sign_in' | 'create_account';
}

function InviteContent() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const { acceptInvitation } = useAuth();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return setError('This invitation link is incomplete.');
    api
      .post('/v1/auth/invitations/preview', { token })
      .then((r) => setPreview(r.data.data))
      .catch((err) => setError(getErrorMessage(err, 'This invitation link is invalid or has expired.')));
  }, [token]);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      if (preview.next === 'sign_in') await acceptInvitation({ mode: 'existing', token, email: preview.email, password });
      else await acceptInvitation({ mode: 'new', token, name, password });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not accept the invitation.'));
      setBusy(false);
    }
  };

  const decline = async () => {
    if (!confirm('Decline this invitation?')) return;
    try {
      await api.post('/v1/auth/invitations/decline', { token });
      setDeclined(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not decline the invitation.'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
        <div className="text-center space-y-2">
          <div className="inline-flex w-12 h-12 rounded-xl bg-primary-600 text-white items-center justify-center mb-2">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">{preview ? `Join ${preview.organizationName}` : 'Invitation'}</h2>
          {preview && (
            <p className="text-xs text-slate-500">
              {preview.invitedBy} invited <strong>{preview.email}</strong> as <strong>{preview.role}</strong>.
            </p>
          )}
        </div>

        {error && (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {declined ? (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
            <CheckCircle2 className="w-4 h-4" />
            <span>You declined the invitation.</span>
          </div>
        ) : (
          preview && (
            <form onSubmit={accept} className="space-y-4">
              {preview.next === 'sign_in' ? (
                <p className="text-xs text-slate-600">You already have an Insuraa account. Enter your password to add this organization to it.</p>
              ) : (
                <>
                  <p className="text-xs text-slate-600">Create your Insuraa account. You will use it for every organization you work with.</p>
                  <Input label="Your name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
                </>
              )}
              <Input label="Email" value={preview.email} disabled />
              <Input
                label={preview.next === 'sign_in' ? 'Password' : 'Choose a password (8+ characters)'}
                type="password"
                required
                minLength={preview.next === 'sign_in' ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="submit" className="w-full" isLoading={busy}>Accept and open {preview.organizationName}</Button>
              <button type="button" onClick={decline} className="w-full text-xs text-slate-500 hover:text-rose-600">Decline invitation</button>
              {preview.next === 'sign_in' && (
                <p className="text-center text-xs">
                  <Link href="/forgot-password" className="text-primary-600 hover:underline">Forgot your password?</Link>
                </p>
              )}
            </form>
          )
        )}
      </div>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={null}>
      <InviteContent />
    </Suspense>
  );
}
