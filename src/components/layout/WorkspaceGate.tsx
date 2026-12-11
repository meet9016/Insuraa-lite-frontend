/**
 * Shown instead of a business page while this tab's workspace can't be used yet:
 * - being prepared (NOT_STARTED / PENDING / PROVISIONING): checks again every 5 seconds and opens
 *   the app as soon as the workspace is READY;
 * - waiting for capacity or failed: explains that the Insuraa team is on it.
 * The backend refuses business requests in these states anyway (503); this only avoids empty pages.
 * Billing, settings and the password page stay reachable.
 */
'use client';

import React, { useEffect } from 'react';
import { Loader2, Clock, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceStatus } from '../../types';
import { Card } from '../ui/Card';
import { DriveAccountAdvice } from '../settings/DriveSetupPrompt';

export const USABLE_WORKSPACE: WorkspaceStatus[] = ['READY', 'LEGACY_SHARED'];

export const WorkspaceGate: React.FC = () => {
  const { tenant, refreshSession, can } = useAuth();
  const status = tenant?.workspaceStatus;
  const preparing = status === 'NOT_STARTED' || status === 'PENDING' || status === 'PROVISIONING';

  useEffect(() => {
    if (!preparing && status !== 'WAITING_CAPACITY') return;
    const timer = setInterval(() => void refreshSession(), 5000);
    return () => clearInterval(timer);
  }, [preparing, status, refreshSession]);

  const icon = preparing ? <Loader2 className="w-8 h-8 text-primary-600 animate-spin" /> : status === 'WAITING_CAPACITY' ? <Clock className="w-8 h-8 text-amber-500" /> : <AlertTriangle className="w-8 h-8 text-rose-500" />;
  const title = preparing ? 'Preparing your workspace' : status === 'WAITING_CAPACITY' ? 'Your workspace is in the queue' : 'We could not prepare your workspace yet';
  const text = preparing
    ? `We are setting up a private, secure database for ${tenant?.name ?? 'your organization'}. This usually takes a few minutes; this page opens the app automatically when it is ready. Your free trial starts then.`
    : status === 'WAITING_CAPACITY'
      ? 'All available capacity is in use right now. Our team has been notified and your workspace will be prepared as soon as possible. Nothing is charged for the wait.'
      : 'Our team has been notified and will finish the setup. You can close this page; your data is safe.';

  return (
    <div className="flex flex-col items-center justify-center py-16" data-testid="workspace-gate">
      <Card className="max-w-lg w-full p-8 text-center space-y-4">
        <div className="flex justify-center">{icon}</div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600">{text}</p>
      </Card>
      {/* Just after "Create my company": which Google account to have ready for documents, and why. */}
      {preparing && can('storage.manage') && <DriveAccountAdvice />}
    </div>
  );
};
