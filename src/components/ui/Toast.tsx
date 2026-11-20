/**
 * Toast notifications, the one way the app gives short feedback:
 *
 *   const toast = useToast();
 *   toast.success('Policy saved.');            // 4 s
 *   toast.info('Export started.');             // 5 s
 *   toast.warning('Your plan is running low.'); // 6 s
 *   toast.error('Could not save.');            // 7 s
 *   toast.apiError(err, 'Could not save the policy.'); // safe message for any error (lib/errors.ts)
 *
 * Bottom-right on desktop, full width at the bottom on phones; at most 4 at once; the same message
 * shown again while visible is not duplicated (its timer restarts and a count is shown). Hovering
 * pauses the timer; Escape or the X dismisses. Errors and warnings are announced assertively.
 * A message saved with lib/flash.ts before a redirect is shown when the provider mounts.
 * ToastProvider wraps every page (root layout); the same file is used by the Super Admin app.
 */
'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { friendlyMessage, logErrorForDevelopers } from '../../lib/errors';
import { takeFlash } from '../../lib/flash';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  count: number;
}

export interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
  /** Shows a safe, human message for any caught error; `fallback` when nothing specific is known. */
  apiError: (err: unknown, fallback?: string) => void;
}

const DURATION: Record<ToastKind, number> = { success: 4000, info: 5000, warning: 6000, error: 7000 };
const MAX_VISIBLE = 4;

const STYLE: Record<ToastKind, { box: string; icon: React.ComponentType<{ className?: string }>; iconColor: string }> = {
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CheckCircle2, iconColor: 'text-emerald-600' },
  info: { box: 'border-sky-200 bg-sky-50 text-sky-900', icon: Info, iconColor: 'text-sky-600' },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: AlertTriangle, iconColor: 'text-amber-600' },
  error: { box: 'border-rose-200 bg-rose-50 text-rose-900', icon: XCircle, iconColor: 'text-rose-600' },
};

const ToastContext = createContext<ToastApi | null>(null);

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, number>());

  // The visible list, read synchronously so a repeated message is merged instead of stacked.
  const current = useRef<ToastItem[]>([]);
  const commit = useCallback((list: ToastItem[]) => {
    current.current = list;
    setItems(list);
  }, []);

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    current.current = current.current.filter((t) => t.id !== id);
    setItems(current.current);
  }, []);

  const schedule = useCallback(
    (id: number, kind: ToastKind) => {
      window.clearTimeout(timers.current.get(id));
      timers.current.set(id, window.setTimeout(() => dismiss(id), DURATION[kind]));
    },
    [dismiss]
  );

  const push = useCallback(
    (kind: ToastKind, raw: string) => {
      const message = raw.trim();
      if (!message) return;
      const list = current.current;
      const same = list.find((t) => t.kind === kind && t.message === message);
      if (same) {
        schedule(same.id, kind);
        commit(list.map((t) => (t.id === same.id ? { ...t, count: t.count + 1 } : t)));
        return;
      }
      const id = next.current++;
      const kept = list.slice(-(MAX_VISIBLE - 1));
      for (const dropped of list.slice(0, list.length - kept.length)) {
        window.clearTimeout(timers.current.get(dropped.id));
        timers.current.delete(dropped.id);
      }
      schedule(id, kind);
      commit([...kept, { id, kind, message, count: 1 }]);
    },
    [schedule, commit]
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      warning: (m) => push('warning', m),
      info: (m) => push('info', m),
      apiError: (err, fallback) => {
        logErrorForDevelopers(err);
        push('error', friendlyMessage(err, fallback));
      },
    }),
    [push]
  );

  // A message left by a redirect or reload (session expired, organization changed, ...).
  useEffect(() => {
    const pending = takeFlash();
    if (pending) push(pending.kind, pending.message);
  }, [push]);

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => window.clearTimeout(t));
  }, []);

  const pause = (id: number) => window.clearTimeout(timers.current.get(id));

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed z-[80] bottom-4 left-4 right-4 sm:left-auto sm:w-[380px] flex flex-col gap-2" aria-live="polite" aria-relevant="additions">
        {items.map((t) => {
          const s = STYLE[t.kind];
          const Icon = s.icon;
          return (
            <div
              key={t.id}
              role={t.kind === 'error' || t.kind === 'warning' ? 'alert' : 'status'}
              onMouseEnter={() => pause(t.id)}
              onMouseLeave={() => schedule(t.id, t.kind)}
              onKeyDown={(e) => e.key === 'Escape' && dismiss(t.id)}
              className={cn('pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13.5px] font-medium leading-snug shadow-lift ins-fade-in', s.box)}
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', s.iconColor)} aria-hidden="true" />
              <span className="flex-1 min-w-0 break-words">
                {t.message}
                {t.count > 1 && <span className="ml-1.5 rounded-full bg-black/[0.06] px-1.5 py-px text-[11px] font-semibold tabular-nums">×{t.count}</span>}
              </span>
              <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="-mr-1 rounded-md p-0.5 opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-current">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
};
