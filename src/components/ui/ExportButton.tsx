/**
 * The app's Export: one button and one behaviour on every page. A click calls the backend's export
 * for what is on screen (same filters and sort), shows that it is working, can't run twice at once,
 * downloads the file, and says clearly if the file was cut or the export failed.
 */
'use client';

import React, { useCallback, useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { getErrorMessage } from '../../lib/api';
import { downloadExport } from '../../lib/workflow';
import { cn } from '../../lib/utils';
import { useToast } from './Toast';

export type ExportRequest = { path: string; params?: Record<string, string | number | undefined>; fileName: string; label: string };

export const useExport = () => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(
    async ({ path, params = {}, fileName, label }: ExportRequest) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        const truncated = await downloadExport(path, params, fileName);
        if (truncated) toast.warning(`${label}: the file holds only the first rows. Narrow the filters to export the rest.`);
        else toast.success(`${label} exported.`);
      } catch (err) {
        toast.error(getErrorMessage(err, `Could not export ${label.toLowerCase()}.`));
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [toast]
  );
  return { busy, run };
};

export const ExportButton = ({ request, disabled, size = 'md', className }: { request: ExportRequest; disabled?: boolean; size?: 'sm' | 'md'; className?: string }) => {
  const { busy, run } = useExport();
  return (
    <button
      type="button"
      onClick={() => void run(request)}
      disabled={busy || disabled}
      title={disabled ? 'Nothing to export' : `Export ${request.label.toLowerCase()} to Excel`}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-900/[0.12] bg-white font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-9 px-3 text-[12.5px]' : 'h-10 px-4 text-[13.5px]',
        className
      )}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {busy ? 'Exporting…' : 'Export'}
    </button>
  );
};
