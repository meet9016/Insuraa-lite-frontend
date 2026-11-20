/**
 * Confirmation for destructive or important actions (delete, remove, cancel, approve, pay), in two
 * forms that look the same:
 *
 *   <ConfirmDialog isOpen title message onConfirm onClose />   controlled by the page
 *
 *   const confirm = useConfirm();                               one call, no extra state
 *   if (!(await confirm({ title: 'Delete this draft?', message: '...', confirmLabel: 'Delete' }))) return;
 *   // or let the dialog run the action (spinner, error shown inside, closes when it succeeds):
 *   await confirm({ title, message, confirmLabel: 'Remove', action: () => api.delete(url) });
 *
 * The confirm button shows a spinner while the action runs (no double submit); the dialog closes
 * only when it succeeds, otherwise the (safe) error is shown inside it. Replaces window.confirm().
 * ConfirmProvider wraps every page (root layout). The same file is used by the Super Admin app.
 */
'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { getErrorMessage } from '../../lib/api';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<unknown> | unknown;
  onClose: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ isOpen, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'danger', onConfirm, onClose, children }) => {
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
          <Button variant="outline" onClick={close} disabled={busy}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} isLoading={busy} onClick={run} autoFocus>{confirmLabel}</Button>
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

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger (default): red confirm button for destructive actions; primary for the rest. */
  tone?: 'danger' | 'primary';
  /** Runs inside the dialog; an error keeps it open with the message shown. */
  action?: () => Promise<unknown> | unknown;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export const ConfirmProvider = ({ children }: { children: React.ReactNode }) => {
  const [open, setOpen] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    resolver.current?.(false); // a previous dialog still open counts as cancelled
    setOpen(options);
    return new Promise<boolean>((resolve) => (resolver.current = resolve));
  }, []);

  const settle = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        isOpen={!!open}
        title={open?.title ?? ''}
        message={open?.message ?? null}
        confirmLabel={open?.confirmLabel}
        cancelLabel={open?.cancelLabel}
        tone={open?.tone}
        onConfirm={async () => {
          if (open?.action) await open.action();
          resolver.current?.(true);
          resolver.current = null;
        }}
        onClose={() => settle(false)}
      />
    </ConfirmContext.Provider>
  );
};

/** `await confirm({ title, message })` resolves true when confirmed (and its action succeeded). */
export const useConfirm = (): ConfirmFn => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
};
