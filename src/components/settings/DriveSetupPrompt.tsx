/**
 * Asks an owner or admin (storage.manage) to connect the agency's Google Drive once the workspace
 * is ready and no Google account is connected yet: why, which account to use, and the steps with
 * pictures. "Remind me later" hides it for 3 days in this browser (per agency). Nothing is shown
 * when Google Drive storage is not available on this server (off, or waiting for Google's approval).
 * DriveAccountAdvice: the same reasons, shown while a newly created workspace is being prepared.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Cloud } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/api';
import { getDriveStatus, startDriveConnect } from '../../lib/driveStorage';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { useToast } from '../ui/Toast';
import { DriveAccountReasons, DriveSetupSteps } from './DriveSetupGuide';

const SNOOZE_DAYS = 3;
export const drivePromptKey = (tenantId: string) => `insuraa_drive_prompt_until_${tenantId}`;
export const drivePromptSnoozed = (tenantId: string, now = Date.now()) => {
  const until = Number(window.localStorage.getItem(drivePromptKey(tenantId)) ?? 0);
  return Number.isFinite(until) && until > now;
};

export const DriveSetupPrompt = () => {
  const { tenant, can } = useAuth();
  const pathname = usePathname();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);
  const [busy, setBusy] = useState(false);
  const allowed = can('storage.manage');
  const tenantId = tenant?.id ?? null;

  useEffect(() => {
    if (!allowed || !tenantId || pathname.startsWith('/settings') || drivePromptSnoozed(tenantId)) return;
    let cancelled = false;
    getDriveStatus()
      .then((s) => {
        if (!cancelled && s.available && !s.account) setOpen(true);
      })
      .catch(() => undefined); // the prompt is optional: never an error for it
    return () => {
      cancelled = true;
    };
    // Checked once per agency and page load, not on every navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, tenantId]);

  const later = () => {
    if (tenantId) window.localStorage.setItem(drivePromptKey(tenantId), String(Date.now() + SNOOZE_DAYS * 86_400_000));
    setOpen(false);
  };
  const connect = async () => {
    setBusy(true);
    try {
      window.location.assign(await startDriveConnect());
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not start the connection to Google.'));
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={later}
      size="2xl"
      title="Connect your agency's Google Drive"
      description="Your setup is done. One more step: choose where your agency's documents are stored."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={later}>Remind me later</Button>
          <Button onClick={connect} isLoading={busy}>
            <Cloud className="mr-1.5 h-4 w-4" />Connect Google Drive
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid="drive-setup-prompt">
        <DriveAccountReasons />
        {steps ? (
          <DriveSetupSteps />
        ) : (
          <button type="button" className="text-[13px] font-semibold text-primary-700 underline" onClick={() => setSteps(true)}>
            Show me how, step by step (with pictures)
          </button>
        )}
        <p className="text-[12.5px] text-slate-500">Until it is connected, documents are stored safely on the Insuraa server and moved to Drive once you connect.</p>
      </div>
    </Modal>
  );
};

/** While a new workspace is being prepared: which Google account to have ready, and why. */
export const DriveAccountAdvice = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getDriveStatus()
      .then((s) => !cancelled && setShow(s.available && !s.account))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  if (!show) return null;
  return (
    <Card className="mx-auto mt-4 max-w-lg space-y-3 p-6 text-left" data-testid="drive-account-advice">
      <p className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
        <Cloud className="h-4 w-4 text-primary-600" />
        While you wait: choose a Google account for your documents
      </p>
      <DriveAccountReasons />
      <p className="text-[12.5px] text-slate-500">When your workspace is ready, Insuraa asks you to connect it, with step-by-step pictures.</p>
    </Card>
  );
};
