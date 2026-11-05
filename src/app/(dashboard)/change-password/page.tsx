/**
 * Required password change. Users whose account is flagged "must change password" are sent here
 * (the backend refuses other business requests until it is done). Other devices are signed out.
 */
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import api, { getErrorMessage } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Button } from '../../../components/ui/Button';

export default function ChangePasswordPage() {
  const { applyTokens, refreshSession, mustChangePassword } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setError('The new password must be at least 8 characters.');
    if (next !== confirm) return setError('The two new passwords do not match.');
    if (next === current) return setError('Choose a password different from the current one.');
    setBusy(true);
    setError(null);
    try {
      const res = await api.post('/v1/auth/change-password', { currentPassword: current, newPassword: next });
      applyTokens(res.data.data.tokens);
      await refreshSession();
      router.push('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change the password.'));
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10">
      <Card className="p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 flex items-center space-x-2"><Lock className="w-5 h-5 text-primary-600" /><span>Change your password</span></h1>
        {mustChangePassword && <p className="text-xs text-amber-700">Please choose a new password before you continue.</p>}
        {error && <div className="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <Input label="Current password" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Input label="New password" type="password" required value={next} onChange={(e) => setNext(e.target.value)} />
          <Input label="Confirm new password" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Button type="submit" className="w-full" isLoading={busy}>Change password</Button>
        </form>
      </Card>
    </div>
  );
}
