/**
 * "Your policy readings": every PDF this user uploaded, loaded from the backend, so nothing depends
 * on staying on this page. Tabs: Processing, Ready for review, Failed, Saved policies. The list
 * refreshes every few seconds only while something is running and the tab is visible.
 */
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, FileText, Info, Loader2, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { getErrorMessage } from '../../../lib/api';
import { cancelExtraction, deleteExtraction, formatBytes, listExtractions, retryExtraction } from '../../../lib/extractions';
import { BACKGROUND_NOTICE, JOB_TABS, tabOf, JobTab, LIFECYCLE_LABEL, actionsFor, asCancelled, asRetrying, groupJobs, nextPoll } from '../../../lib/extractionJobs';
import { ExtractionJob } from '../../../types';
import { cn, formatDate } from '../../../lib/utils';
import { useConfirm } from '../../ui/ConfirmDialog';
import { useToast } from '../../ui/Toast';

const STAGE_TEXT: Partial<Record<ExtractionJob['stage'], string>> = {
  QUEUED: 'Waiting to start',
  CHECKING_PDF: 'Validating the document',
  LIMITING_PAGES: 'Preparing the pages',
  READING_TEXT: 'Reading the text',
  AI_READING: 'Extracting policy information',
  VALIDATING: 'Checking the result',
  SAVING_DRAFT: 'Saving extracted information',
};

const detail = (job: ExtractionJob) => {
  if (job.lifecycle === 'queued' || job.lifecycle === 'processing') return job.cancelRequested ? 'Stopping…' : STAGE_TEXT[job.stage] ?? 'Processing';
  if (job.lifecycle === 'review_in_progress') return 'Your corrections are saved';
  if (job.lifecycle === 'review_ready') return `${job.insuranceType ?? 'Unknown'} insurance · nothing is saved as a policy until you confirm`;
  if (job.lifecycle === 'completed') return `${job.insuranceType ?? ''} insurance · saved as a policy`;
  return job.error?.message ?? 'Could not be read.';
};

export const ExtractionJobs: React.FC<{
  /** Readings already shown in the current upload list above. */
  hiddenIds: string[];
  /** Changes when the page knows something happened (an upload, a save, ...). */
  refreshKey: number;
  onOpen: (id: string) => Promise<void> | void;
  onChanged?: () => void;
}> = ({ hiddenIds, refreshKey, onOpen, onChanged }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [jobs, setJobs] = useState<ExtractionJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<JobTab | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  // An answer that started before the user's latest action is out of date and is ignored.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const run = ++latest.current;
    try {
      const { jobs: fresh } = await listExtractions();
      if (run !== latest.current) return;
      setJobs(fresh);
      setError(null);
    } catch (err) {
      if (run === latest.current) setError(getErrorMessage(err, 'Could not load your policy readings.'));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    const delay = nextPoll(jobs ?? [], typeof document === 'undefined' || !document.hidden);
    if (delay === null) return;
    const t = setTimeout(() => void load(), delay);
    return () => clearTimeout(t);
  }, [jobs, load]);
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const groups = useMemo(() => groupJobs(jobs ?? [], hiddenIds), [jobs, hiddenIds]);
  // Opens on the tab that needs attention, until the user picks one.
  const current: JobTab = tab ?? (groups.review.length ? 'review' : groups.active.length ? 'active' : groups.failed.length ? 'failed' : 'saved');
  const rows = groups[current];

  /** The row changes on the click; if the server refuses, the list is reloaded and says why. */
  const act = async (job: ExtractionJob, shown: (list: ExtractionJob[]) => ExtractionJob[], fn: () => Promise<unknown>, done: string) => {
    latest.current++;
    setJobs((list) => (list ? shown(list) : list));
    setBusy(job.id);
    try {
      await fn();
      toast.success(done);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'That didn’t work. Please try again.'));
      await load();
    } finally {
      setBusy(null);
    }
  };
  const remove = async (job: ExtractionJob) => {
    const settled = job.credit.settled;
    if (!(await confirm({ title: 'Delete this reading?', message: settled ? 'The extracted information and its PDF are deleted. The credit used to read it is not returned.' : 'This failed reading is removed from your list.', confirmLabel: 'Delete' }))) return;
    await act(job, (list) => list.filter((j) => j.id !== job.id), () => deleteExtraction(job.id, tabOf(job) === 'review'), 'Deleted.');
  };

  const open = async (id: string) => {
    setOpening(id);
    try {
      await onOpen(id);
    } finally {
      setOpening(null);
    }
  };

  if (jobs === null && !error) {
    return <div className="ins-card p-5 space-y-3" aria-busy="true" aria-label="Loading your policy readings"><div className="h-5 w-48 rounded bg-slate-100 animate-pulse" /><div className="h-14 rounded-xl bg-slate-100 animate-pulse" /><div className="h-14 rounded-xl bg-slate-100 animate-pulse" /></div>;
  }

  return (
    <section id="policy-readings" className="ins-card overflow-hidden scroll-mt-24" aria-label="Your policy readings">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-4">
        <h2 className="text-[15px] font-semibold text-slate-900">Your policy readings</h2>
        <button type="button" onClick={() => void load()} aria-label="Refresh readings" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><RefreshCw className="w-4 h-4" /></button>
      </div>

      <div role="tablist" aria-label="Policy readings" className="flex gap-1 overflow-x-auto px-3 sm:px-4 pt-2 border-b border-slate-900/[0.06]">
        {JOB_TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={current === t.key} onClick={() => setTab(t.key)} className={cn('shrink-0 -mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-[13px] font-semibold', current === t.key ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>
            {t.label}
            <span className={cn('min-w-5 rounded-full px-1.5 text-center text-[11.5px] tabular-nums', current === t.key ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-600')}>{groups[t.key].length}</span>
          </button>
        ))}
      </div>

      {error && <p role="alert" className="flex items-center gap-2 mx-4 sm:mx-5 mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700"><AlertCircle className="w-4 h-4 shrink-0" /><span className="flex-1">{error}</span><button type="button" className="font-semibold underline" onClick={() => void load()}>Retry</button></p>}
      {current === 'active' && rows.length > 0 && <p className="flex items-start gap-2 mx-4 sm:mx-5 mt-3 rounded-xl bg-primary-50 px-3 py-2.5 text-[13px] text-primary-800"><Info className="w-4 h-4 mt-0.5 shrink-0" />{BACKGROUND_NOTICE}</p>}

      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13px] text-slate-500">{JOB_TABS.find((t) => t.key === current)!.empty}</p>
      ) : (
        <ul className="divide-y divide-slate-900/[0.06]">
          {rows.map((job) => {
            const actions = actionsFor(job);
            const pill = LIFECYCLE_LABEL[job.lifecycle];
            const failed = job.lifecycle === 'failed';
            return (
              <li key={job.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-3.5">
                <span className={cn('hidden sm:flex w-10 h-10 rounded-xl items-center justify-center shrink-0', failed ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600')}>
                  {current === 'active' ? <Loader2 className="w-5 h-5 animate-spin text-primary-600" /> : <FileText className="w-5 h-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-slate-900" title={job.file.name}>{job.file.name}</p>
                    <span className={cn('ins-pill shrink-0', pill.tone)}>{pill.label}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-500">{formatDate(job.createdAt)} · {formatBytes(job.file.sizeBytes)}</p>
                  <p className={cn('mt-0.5 text-[12.5px]', failed ? 'text-rose-700' : 'text-slate-600')}>{detail(job)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {actions.includes('status') && <button type="button" disabled={opening === job.id} onClick={() => void open(job.id)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.12] px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60">{opening === job.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}View status</button>}
                  {actions.includes('cancel') && <button type="button" disabled={busy === job.id} onClick={() => { setTab('failed'); void act(job, (list) => list.map((j) => (j.id === job.id ? asCancelled(j) : j)), () => cancelExtraction(job.id), 'Cancelled. Your credit is returned.'); }} className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Cancel</button>}
                  {actions.includes('review') && <button type="button" disabled={opening === job.id} onClick={() => void open(job.id)} className="inline-flex items-center gap-1.5 rounded-full bg-primary-600 px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-primary-700 disabled:opacity-70">{opening === job.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{opening === job.id ? 'Opening…' : job.lifecycle === 'review_in_progress' ? 'Resume review' : 'Review & save'}</button>}
                  {actions.includes('retry') && <button type="button" disabled={busy === job.id} onClick={() => { setTab('active'); void act(job, (list) => list.map((j) => (j.id === job.id ? asRetrying(j) : j)), () => retryExtraction(job.id), 'Reading it again.'); }} className="inline-flex items-center gap-1.5 rounded-full bg-primary-600 px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-primary-700 disabled:opacity-50"><RotateCcw className="w-3.5 h-3.5" />Retry · 1 credit</button>}
                  {actions.includes('viewPolicy') && <Link href={`/policies/${job.savedPolicyId}`} className="rounded-full border border-slate-900/[0.12] px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100">View policy</Link>}
                  {actions.includes('delete') && <button type="button" disabled={busy === job.id} onClick={() => void remove(job)} aria-label={`Delete ${job.file.name}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"><Trash2 className="w-4 h-4" /></button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
