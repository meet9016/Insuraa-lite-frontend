/**
 * Confirmation for destructive or important actions (delete, remove, cancel, approve, pay).
 * The confirm button shows a spinner while onConfirm runs (no double submit); the dialog closes
 * only when it succeeds, otherwise the error is shown inside it.
 */
'use client';

import React, { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { getErrorMessage } from '../../lib/api';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ isOpen, title, message, confirmLabel = 'Confirm', tone = 'danger', onConfirm, onClose, children }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      close();
    } catch (err) {
      setError(getErrorMessage(err, 'Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={title}
      size="sm"
      busy={busy}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} isLoading={busy} onClick={run}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="space-y-3 text-[13.5px] text-slate-700">
        <div>{message}</div>
        {children}
        {error && <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[13px]">{error}</p>}
      </div>
    </Modal>
  );
};
