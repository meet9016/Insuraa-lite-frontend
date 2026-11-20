/**
 * "Your devices": the user's signed-in sessions (GET /v1/auth/sessions). Any other device can be
 * signed out individually; "Sign out everywhere" ends every session including this one.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { DeviceSession } from '../../types';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { formatDate } from '../../lib/utils';
import { useConfirm } from '../ui/ConfirmDialog';

export const DevicesCard: React.FC = () => {
  const { logout } = useAuth();
  const confirm = useConfirm();
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions((await api.get('/v1/auth/sessions')).data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your devices.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (id: string) => {
    const ok = await confirm({ title: 'Sign out this device?', message: 'It will need to sign in again to use Insuraa.', confirmLabel: 'Sign out', action: () => api.delete(`/v1/auth/sessions/${id}`) });
    if (ok) await load();
  };

  const everywhere = async () => {
    if (!(await confirm({ title: 'Sign out everywhere?', message: 'Every device, including this one, is signed out. You’ll need to sign in again.', confirmLabel: 'Sign out everywhere' }))) return;
    try {
      await api.post('/v1/auth/logout-all');
    } finally {
      await logout();
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2 text-base"><MonitorSmartphone className="w-4 h-4 text-primary-600" /><span>Your devices</span></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {sessions.map((s) => (
          <div key={s.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
            <div className="min-w-0">
              <p className="font-medium text-slate-900 truncate">{s.userAgent || 'Unknown browser'}{s.current && <span className="ml-2 text-emerald-600">this device</span>}</p>
              <p className="text-slate-500">Signed in {formatDate(s.createdAt)} · last used {formatDate(s.lastUsedAt)}</p>
            </div>
            {!s.current && <Button variant="outline" size="sm" onClick={() => revoke(s.id)}>Sign out</Button>}
          </div>
        ))}
        <Button variant="danger" size="sm" onClick={everywhere}>Sign out everywhere</Button>
      </CardContent>
    </Card>
  );
};
