/**
 * My Policies → Upload Policy: one or several policy PDFs → AI reading → the policy form, prefilled →
 * the user checks, completes and saves → a real policy, with its PDF attached.
 *
 * The page, top to bottom:
 *   - the steps (Choose PDFs → AI reads them → Review & save) and the member's policy credits
 *     (config.credits: the company's pool, or an agent's own allocation). With no credit left the
 *     upload area is switched off and says why; the backend refuses it anyway.
 *   - the drop area, with what is accepted (PDF only, size limit, first 12 pages read, 1 credit each);
 *   - each selected PDF as a row: ready / uploading (progress) / reading (live stages from the
 *     backend) / saved / needs review / failed (with the reason; a failure on our side is refunded);
 *   - one button to read every selected PDF (warns when more are selected than credits are left);
 *   - the prefilled policy form of the opened PDF, with the PDF beside it.
 *
 * 1. Each PDF is a separate reading (its own credit, its own Idempotency-Key, so a retried upload
 *    is never charged twice), processed independently; nothing is mixed between PDFs.
 * 2. The insurance type is detected from the document. Only the first 12 pages are read.
 * 3. "Save automatically" (off unless the user turns it on, remembered in this browser). Each PDF is saved
 *    as soon as it is read, in ONE backend request (POST /policy-extractions/:id/save): the customer
 *    found by PAN / mobile / email or created from the PDF (name, mobile, PAN, address), the policy,
 *    the family tree (policyholder + insured persons, linked to the policy) and the agent. Each row
 *    then says what was done ("New customer · Kapadia Family, 3 members"). Only a PDF missing
 *    something the policy needs waits for "Review & save".
 * The backend owns every reading: "Your policy readings" (ExtractionJobs) lists them from the API, so
 * leaving the page, refreshing or closing the browser loses nothing. Opening one loads its stored
 * draft; corrections are kept on the backend as the user types. No AI reading runs again.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, BadgeCheck, CheckCircle2, Home as HomeIcon, UserRound, ChevronRight, Clock3, Coins, FileText, Loader2, ScanText, ShieldCheck, Sparkles, UploadCloud, X, XCircle } from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { getErrorCode, getErrorMessage } from '../../../../lib/api';
import { cancelExtraction, formatBytes, getExtraction, getExtractionConfig, looksLikePdf, newIdempotencyKey, notifyExtractionsChanged, retryExtraction, saveExtractionDraft, startExtraction } from '../../../../lib/extractions';
import { BACKGROUND_NOTICE, asCancelled, asRetrying } from '../../../../lib/extractionJobs';
import { ExtractionJobs } from '../../../../components/policies/upload/ExtractionJobs';
import { useToast } from '../../../../components/ui/Toast';
import type { PolicyFormValues } from '../../../../lib/policyForm';
import { ExtractionConfig, ExtractionJob, SetupSummary } from '../../../../types';
import { ExtractionProgress, PageNotice } from '../../../../components/policies/upload/ExtractionProgress';
import { PolicyForm } from '../../../../components/policies/PolicyForm';
import { autoFormFromPrefill, policyOnlyErrors, saveFromPdf } from '../../../../lib/policySave';
import { validatePolicyForm } from '../../../../lib/policyForm';
import { PdfPreview } from '../../../../components/policies/upload/PdfPreview';
import { CreditSummary } from '../../../../components/credits/CreditSummary';
import { blockedReason, num, usableCredits } from '../../../../lib/credits';
import { cn } from '../../../../lib/utils';

const ACTIVE = ['QUEUED', 'PROCESSING'];
const POLL_MS = 2000;
const MAX_FILES = 10;

/** One selected PDF: waiting, uploading, or a job on the server. */
interface Item {
  key: string;
  file?: File;
  fileName: string;
  progress: number;
  uploading: boolean;
  jobId?: string;
  job?: ExtractionJob;
  error?: string;
  /** Automatic save: running, or what is missing / why it failed (then "Review & save"). */
  autoSaving?: boolean;
  issues?: string[];
  /** What the zero-touch save did: customer, family, agent. */
  setup?: SetupSummary | null;
}

type Phase = 'ready' | 'uploading' | 'reading' | 'saving' | 'saved' | 'review' | 'failed';

const phaseOf = (i: Item): Phase => {
  if (i.error && !i.job) return 'failed';
  if (i.uploading) return 'uploading';
  if (!i.job) return 'ready';
  if (ACTIVE.includes(i.job.status)) return 'reading';
  if (i.job.status !== 'COMPLETED') return 'failed';
  if (i.job.savedPolicyId) return 'saved';
  if (i.autoSaving) return 'saving';
  return 'review';
};

const PHASE: Record<Phase, { label: string; tone: string }> = {
  ready: { label: 'Ready', tone: 'bg-slate-100 text-slate-700' },
  uploading: { label: 'Uploading', tone: 'bg-primary-50 text-primary-700' },
  reading: { label: 'Reading', tone: 'bg-primary-50 text-primary-700' },
  saving: { label: 'Saving', tone: 'bg-primary-50 text-primary-700' },
  saved: { label: 'Saved', tone: 'bg-emerald-50 text-emerald-700' },
  review: { label: 'Review', tone: 'bg-amber-50 text-amber-800' },
  failed: { label: 'Failed', tone: 'bg-rose-50 text-rose-700' },
};

const AUTO_KEY = 'insuraa.upload.autoSave';

const Steps = ({ current }: { current: 1 | 2 | 3 }) => (
  <ol className="flex items-center gap-2 sm:gap-3 text-[12.5px] font-semibold" aria-label="Steps">
    {(['Choose PDFs', 'AI reads them', 'Review & save'] as const).map((label, n) => {
      const step = (n + 1) as 1 | 2 | 3;
      const done = step < current;
      const on = step === current;
      return (
        <li key={label} className="flex items-center gap-2 min-w-0">
          {n > 0 && <span aria-hidden="true" className={cn('h-px w-4 sm:w-8', done || on ? 'bg-primary-300' : 'bg-slate-200')} />}
          <span className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[12px]', done ? 'bg-primary-600 text-white' : on ? 'bg-primary-50 text-primary-700 ring-2 ring-primary-500' : 'bg-slate-100 text-slate-500')} aria-current={on ? 'step' : undefined}>
            {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : step}
          </span>
          <span className={cn('truncate', on ? 'text-slate-900' : 'text-slate-500', !on && 'hidden sm:inline')}>{label}</span>
        </li>
      );
    })}
  </ol>
);

/** What the zero-touch save did, as small links: customer, family, agent (and any warning). */
const SetupChips = ({ setup }: { setup: SetupSummary }) => (
  <div className="flex flex-wrap items-center gap-2 pl-[52px] text-[12.5px]">
    <Link href={`/customers/${setup.customer.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200">
      <UserRound className="w-3.5 h-3.5 text-primary-600" />
      {setup.customer.action === 'created' ? 'New customer' : 'Existing customer'}: {setup.customer.name}
      {setup.customer.matchedBy && <span className="font-medium text-slate-500">(same {setup.customer.matchedBy})</span>}
    </Link>
    {setup.customer.filled.length > 0 && <span className="text-slate-500">added {setup.customer.filled.join(', ')}</span>}
    {setup.family && (
      <Link href={`/family-groups/${setup.family.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200">
        <HomeIcon className="w-3.5 h-3.5 text-primary-600" />
        {setup.family.action === 'created' ? `New family: ${setup.family.name}` : setup.family.name}
        {setup.family.membersAdded.length > 0 && <span className="font-medium text-slate-500">{setup.family.action === 'created' ? `(${setup.family.membersAdded.length} ${setup.family.membersAdded.length === 1 ? 'member' : 'members'})` : `(+${setup.family.membersAdded.join(', ')})`}</span>}
      </Link>
    )}
    {setup.agent && (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
        <BadgeCheck className="w-3.5 h-3.5 text-primary-600" />Agent: {setup.agent.name}
      </span>
    )}
    {setup.warnings.map((w) => <span key={w} className="w-full text-amber-800">{w}</span>)}
  </div>
);

function UploadPolicy() {
  const router = useRouter();
  const params = useSearchParams();
  const { can, role } = useAuth();
  const [config, setConfig] = useState<ExtractionConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [showPdf, setShowPdf] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const attempted = useRef(new Set<string>());
  const toast = useToast();
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshJobs = useCallback(() => {
    setRefreshKey((n) => n + 1);
    notifyExtractionsChanged();
  }, []);
  const [draftState, setDraftState] = useState<'saving' | 'saved' | 'failed' | null>(null);
  const [autoSave, setAutoSave] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(AUTO_KEY) === 'on') setAutoSave(true);
    } catch {
      /* storage unavailable: keep the default */
    }
  }, []);
  const toggleAuto = (on: boolean) => {
    setAutoSave(on);
    try {
      localStorage.setItem(AUTO_KEY, on ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  };

  const loadConfig = useCallback(() => {
    getExtractionConfig().then(
      (c) => {
        setConfig(c);
        setConfigError(null);
      },
      (err) => setConfigError(getErrorMessage(err, 'Could not load the upload settings.'))
    );
  }, []);
  useEffect(loadConfig, [loadConfig]);

  const patch = useCallback((key: string, p: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i))), []);

  // Restore the readings in the URL after a refresh.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const ids = (params.get('jobs') ?? '').split(',').filter(Boolean).slice(0, 20);
    if (ids.length) setItems(ids.map((id) => ({ key: id, jobId: id, fileName: 'Policy PDF', progress: 100, uploading: false })));
  }, [params]);

  // Keep the URL in step with the readings on the server.
  const jobIds = items.map((i) => i.jobId).filter(Boolean).join(',');
  useEffect(() => {
    if (!restored.current) return;
    router.replace(jobIds ? `/policies/upload?jobs=${jobIds}` : '/policies/upload');
  }, [jobIds, router]);

  // Poll every reading that is still running.
  const pollKey = items.filter((i) => i.jobId && (!i.job || ACTIVE.includes(i.job.status))).map((i) => i.jobId).join(',');
  useEffect(() => {
    if (!pollKey) return;
    let stop = false;
    const timer = setTimeout(async () => {
      for (const id of pollKey.split(',')) {
        try {
          const job = await getExtraction(id);
          if (!stop) setItems((list) => list.map((i) => (i.jobId === id ? { ...i, job, fileName: job.file.name } : i)));
        } catch (err) {
          if (!stop) setItems((list) => list.map((i) => (i.jobId === id ? { ...i, error: getErrorCode(err) === 'RESULT_EXPIRED' ? 'This result has expired (kept for 2 hours). Upload the PDF again.' : getErrorMessage(err, 'Could not load this reading.'), job: i.job ?? undefined, jobId: getErrorCode(err) === 'RESULT_EXPIRED' ? undefined : i.jobId } : i)));
        }
      }
    }, items.some((i) => i.jobId && !i.job) ? 0 : POLL_MS);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [pollKey, items]);

  // Credits change when a reading is charged or refunded: refresh them when readings finish.
  const finishedKey = items.filter((i) => i.job && !ACTIVE.includes(i.job.status)).map((i) => i.job!.id).join(',');
  useEffect(() => {
    if (finishedKey) {
      loadConfig();
      refreshJobs();
    }
  }, [finishedKey, loadConfig, refreshJobs]);

  /** Opens a stored reading: its status, or its draft for review. */
  const openJob = useCallback(async (id: string) => {
    try {
      const job = await getExtraction(id);
      attempted.current.add(id); // opened to review by hand: never saved automatically
      const existing = items.find((i) => i.jobId === id);
      const key = existing?.key ?? id;
      setItems((list) => (list.some((i) => i.jobId === id) ? list.map((i) => (i.jobId === id ? { ...i, job, fileName: job.file.name } : i)) : [{ key, jobId: id, job, fileName: job.file.name, progress: 100, uploading: false }, ...list]));
      if (job.form) {
        setDraftState(null);
        setPdfPage(1);
        setOpen(key);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not open this reading.'));
      refreshJobs();
    }
  }, [items, refreshJobs, toast]);

  const keepDraft = useCallback(async (id: string, values: PolicyFormValues) => {
    setDraftState('saving');
    try {
      const saved = await saveExtractionDraft(id, values);
      setItems((list) => list.map((i) => (i.jobId === id && i.job ? { ...i, job: { ...i.job, review: saved.review, lifecycle: saved.lifecycle } } : i)));
      setDraftState('saved');
    } catch (err) {
      // Saved in the meantime, or deleted elsewhere: nothing to keep.
      if (['INVALID_EXTRACTION_TRANSITION', 'DRAFT_NOT_FOUND'].includes(getErrorCode(err) ?? '')) setDraftState(null);
      else setDraftState('failed');
    }
  }, []);

  // Cancel and retry change the row on the click; a refusal puts it back and says why.
  const cancelItem = async (item: Item) => {
    const before = item.job!;
    patch(item.key, { job: asCancelled(before) });
    try {
      patch(item.key, { job: await cancelExtraction(before.id) });
      toast.success('Cancelled. Your credit is returned.');
      loadConfig();
      refreshJobs();
    } catch (err) {
      patch(item.key, { job: before });
      toast.error(getErrorMessage(err, 'Could not cancel it.'));
    }
  };

  const retryItem = async (item: Item) => {
    const before = item.job!;
    patch(item.key, { job: asRetrying(before), error: undefined, issues: undefined });
    try {
      const job = await retryExtraction(before.id);
      attempted.current.delete(job.id);
      patch(item.key, { jobId: job.id, job, error: undefined, issues: undefined });
      loadConfig();
      refreshJobs();
    } catch (err) {
      patch(item.key, { job: before });
      toast.error(getErrorMessage(err, 'Could not read it again.'));
    }
  };

  // The opened form is further down the page: bring it into view.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => document.getElementById('policy-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    return () => clearTimeout(t);
  }, [open]);

  const credits = config?.credits ?? null;
  const blocked = credits ? blockedReason(credits) : null;
  const usable = credits ? usableCredits(credits) : null;
  const canPick = !!config?.available && !blocked;

  const choose = async (files: FileList | null) => {
    setPickError(null);
    if (!files || !config || !canPick) return;
    const next: Item[] = [];
    const problems: string[] = [];
    const room = MAX_FILES - items.filter((i) => i.file && !i.jobId).length;
    const list = Array.from(files);
    if (list.length > room) problems.push(`Up to ${MAX_FILES} PDFs at a time; the first ${Math.max(0, room)} were added.`);
    for (const f of list.slice(0, Math.max(0, room))) {
      if (f.size === 0) problems.push(`${f.name} is empty.`);
      else if (f.size > config.maxFileSizeMb * 1024 * 1024) problems.push(`${f.name} is ${formatBytes(f.size)}; the limit is ${config.maxFileSizeMb} MB.`);
      else if (!(await looksLikePdf(f))) problems.push(`${f.name} is not a PDF.`);
      else next.push({ key: newIdempotencyKey(), file: f, fileName: f.name, progress: 0, uploading: false });
    }
    if (problems.length) setPickError(problems.join(' '));
    setItems((list) => [...list, ...next]);
  };

  // All selected PDFs are uploaded together (each its own reading and credit).
  const uploadAll = async () => {
    await Promise.all(
      items
        .filter((i) => i.file && !i.jobId && !i.uploading)
        .map(async (item) => {
          patch(item.key, { uploading: true, error: undefined });
          try {
            const job = await startExtraction({ file: item.file!, idempotencyKey: item.key, onProgress: (p) => patch(item.key, { progress: p }) });
            patch(item.key, { uploading: false, jobId: job.id, job, file: undefined, error: undefined });
            refreshJobs();
          } catch (err) {
            patch(item.key, { uploading: false, error: getErrorMessage(err, 'The upload did not work. Try again.') });
          }
        })
    );
    loadConfig();
  };

  /** Saves a read PDF as a policy without the form; what's missing is listed for "Review & save". */
  const saveDirect = useCallback(
    async (item: Item) => {
      const job = item.job;
      if (!job?.form || job.savedPolicyId) return;
      attempted.current.add(job.id);
      const values = autoFormFromPrefill(job.form);
      // The customer is found or created by the backend: only the policy's own fields must be complete.
      const missing = policyOnlyErrors(validatePolicyForm(values));
      if (missing.length) {
        patch(item.key, { issues: missing });
        return;
      }
      patch(item.key, { autoSaving: true, issues: undefined });
      try {
        const { policy, setup } = await saveFromPdf(values, job.id);
        patch(item.key, { autoSaving: false, setup, job: { ...job, savedPolicyId: policy._id, lifecycle: 'completed', form: null } });
        refreshJobs();
      } catch (err) {
        patch(item.key, { autoSaving: false, issues: [getErrorMessage(err, 'Could not save the policy.')] });
      }
    },
    [patch, refreshJobs]
  );

  // Automatic save: each PDF once, as soon as it has been read (not while its form is open).
  useEffect(() => {
    if (!autoSave) return;
    for (const i of items) {
      if (i.job?.status === 'COMPLETED' && i.job.form && !i.job.savedPolicyId && !attempted.current.has(i.job.id) && open !== i.key) void saveDirect(i);
    }
  }, [items, autoSave, open, saveDirect]);

  const remove = (key: string) => {
    setItems((list) => list.filter((i) => i.key !== key));
    if (open === key) setOpen(null);
  };

  if (!can('policies.create')) return <p className="text-sm text-slate-600">Your role in this company can’t add policies. Ask an owner or admin for access.</p>;
  const waiting = items.filter((i) => i.file && !i.jobId && !i.uploading);
  const uploading = items.some((i) => i.uploading);
  const opened = items.find((i) => i.key === open && i.job?.form);
  const phases = items.map(phaseOf);
  const count = (p: Phase) => phases.filter((x) => x === p).length;
  const step: 1 | 2 | 3 = items.length === 0 || (waiting.length > 0 && !items.some((i) => i.job)) ? 1 : phases.some((p) => p === 'uploading' || p === 'reading') ? 2 : 3;
  const overCredit = usable !== null && waiting.length > usable;
  const allDone = items.length > 0 && phases.every((p) => p === 'saved' || p === 'failed' || p === 'review');

  const tips = [
    { icon: FileText, title: 'Clear, text PDFs read best', text: 'Insurer-issued PDFs work best. Scans are read too, more slowly.' },
    { icon: ShieldCheck, title: 'No password-protected files', text: 'Remove the password first, or the PDF can’t be opened.' },
    { icon: ScanText, title: `Only the first ${config?.maxPages ?? 12} pages`, text: 'The policy schedule is almost always there; terms pages are skipped.' },
    { icon: Coins, title: '1 credit per PDF', text: 'Reserved when reading starts, and returned if no usable result is produced.' },
  ];

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link href="/policies" className="inline-flex items-center text-[13px] font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft className="w-4 h-4 mr-1" />{role === 'agent' ? 'My policies' : 'Policies'}</Link>
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-tight text-slate-900 flex items-center gap-2.5"><Sparkles className="w-7 h-7 text-primary-600" />Upload policy</h1>
            <p className="text-[14px] text-slate-500 mt-1.5 max-w-2xl">Add policy PDFs. The AI detects the insurance type and fills in the policy for you to check and save.</p>
          </div>
          <div className="ins-card px-4 py-3 shrink-0"><Steps current={step} /></div>
        </div>
      </header>

      {configError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-[13px]" role="alert">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="flex-1">{configError}</span>
          <button type="button" onClick={loadConfig} className="font-semibold underline">Retry</button>
        </div>
      )}
      {config && !config.available && <p className="text-[13px] rounded-xl bg-amber-50 text-amber-800 px-4 py-3">{config.unavailableReason}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] items-start">
        {/* Work area */}
        <div className="space-y-5 min-w-0">
          {/* Phones / tablets: the credits as a strip above the drop area (the side panel is below xl). */}
          <div className="xl:hidden">{credits ? <CreditSummary credits={credits} compact /> : !configError && <div className="h-[68px] rounded-2xl bg-slate-100 animate-pulse" aria-hidden="true" />}</div>

          {/* Step 1: choose PDFs */}
          <div
            role="button"
            tabIndex={canPick ? 0 : -1}
            aria-disabled={!canPick}
            aria-label="Choose policy PDFs to upload"
            onClick={() => canPick && input.current?.click()}
            onKeyDown={(e) => canPick && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
            onDragOver={(e) => {
              e.preventDefault();
              if (canPick) setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void choose(e.dataTransfer.files);
            }}
            className={cn(
              'group relative overflow-hidden flex flex-col items-center justify-center text-center gap-4 rounded-[24px] border-2 border-dashed px-6 transition-all duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20',
              items.length ? 'py-9' : 'py-12 sm:py-16 min-h-[340px]',
              !canPick ? 'cursor-not-allowed border-slate-200 bg-slate-50' : over ? 'cursor-copy border-primary-500 bg-primary-50' : 'cursor-pointer border-primary-200 bg-white hover:border-primary-400 hover:bg-primary-50/40'
            )}
          >
            <span aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full bg-primary-100/40 blur-3xl" />
            <span className={cn('relative w-[72px] h-[72px] rounded-[22px] flex items-center justify-center transition-transform duration-200', canPick ? 'bg-primary-600 text-white shadow-lift group-hover:-translate-y-1' : 'bg-slate-200 text-slate-500', over && 'scale-110')}>
              <UploadCloud className="w-9 h-9" />
            </span>
            <div className="relative">
              <p className="text-[18px] sm:text-[20px] font-semibold tracking-tight text-slate-900">{over ? 'Drop the PDFs to add them' : canPick ? 'Drag & drop policy PDFs here' : blocked ? 'Uploading is paused' : 'Upload is not available right now'}</p>
              <p className="text-[14px] text-slate-500 mt-1.5">{canPick ? <>or click to browse your files · up to {MAX_FILES} at a time</> : blocked ?? 'Please try again later.'}</p>
            </div>
            {canPick && (
              <span className="relative inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary-600 text-white text-[14px] font-semibold shadow-card group-hover:bg-primary-700 transition-colors">
                <UploadCloud className="w-4 h-4" />Choose PDFs
              </span>
            )}
            <ul className="relative flex flex-wrap justify-center gap-2 text-[12px] font-semibold text-slate-600">
              <li className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5"><FileText className="w-3.5 h-3.5" />PDF only</li>
              <li className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5"><ShieldCheck className="w-3.5 h-3.5" />Up to {config?.maxFileSizeMb ?? 25} MB each</li>
              <li className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5"><ScanText className="w-3.5 h-3.5" />First {config?.maxPages ?? 12} pages read</li>
            </ul>
            <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => { void choose(e.target.files); e.target.value = ''; }} />
          </div>
          {count('reading') > 0 && <p className="flex items-start gap-2 rounded-xl bg-primary-50 px-4 py-3 text-[13px] text-primary-800" role="status"><Clock3 className="w-4 h-4 mt-0.5 shrink-0" />{BACKGROUND_NOTICE}</p>}
          {pickError && <div className="flex items-start gap-2 rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-[13px]" role="alert"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{pickError}</div>}

        {/* Step 2: the PDFs and their readings */}
        {items.length > 0 && (
          <section className="ins-card overflow-hidden" aria-label="Selected PDFs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-900/[0.06]">
              <p className="text-[13.5px] font-semibold text-slate-900">{items.length} {items.length === 1 ? 'PDF' : 'PDFs'}</p>
              <p className="text-[12.5px] text-slate-500">
                {[count('saved') && `${count('saved')} saved`, count('review') && `${count('review')} to review`, (count('reading') + count('uploading') + count('saving')) && `${count('reading') + count('uploading') + count('saving')} in progress`, count('failed') && `${count('failed')} failed`].filter(Boolean).join(' · ') || 'Ready to read'}
              </p>
            </div>
            <ul className="divide-y divide-slate-900/[0.06]">
              {items.map((i, n) => {
                const job = i.job;
                const phase = phases[n]!;
                const active = phase === 'reading';
                return (
                  <li key={i.key} className="px-4 sm:px-5 py-4 space-y-3">
                    <div className="flex items-start sm:items-center gap-3">
                      <span className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', phase === 'saved' ? 'bg-emerald-50 text-emerald-600' : phase === 'failed' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600')}>
                        {phase === 'saved' ? <CheckCircle2 className="w-5 h-5" /> : phase === 'failed' ? <XCircle className="w-5 h-5" /> : phase === 'uploading' || phase === 'reading' || phase === 'saving' ? <Loader2 className="w-5 h-5 animate-spin text-primary-600" /> : <FileText className="w-5 h-5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-[13.5px] font-semibold text-slate-900 truncate" title={i.fileName}>{i.fileName}</p>
                          <span className={cn('ins-pill shrink-0', PHASE[phase].tone)}>{PHASE[phase].label}</span>
                        </div>
                        <p className="text-[12.5px] text-slate-500 mt-0.5">
                          {phase === 'ready' && (i.error ? <span className="text-rose-700">{i.error}</span> : `${i.file ? formatBytes(i.file.size) : ''} · ready to read`)}
                          {phase === 'uploading' && `Uploading… ${i.progress}%`}
                          {phase === 'reading' && (job?.insuranceType ? `${job.insuranceType} insurance · reading the details` : 'Detecting the insurance type')}
                          {phase === 'saving' && 'Saving as a policy…'}
                          {phase === 'saved' && `${job?.insuranceType ?? ''} insurance · saved as a policy`}
                          {phase === 'review' && (i.issues ? 'Needs your input before saving' : `${job?.insuranceType ?? 'Unknown'} insurance · ready to review`)}
                          {phase === 'failed' && <span className="text-rose-700">{i.error ?? job?.error?.message ?? 'Could not be read.'}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {phase === 'saved' && job?.savedPolicyId && (
                          <>
                            <Link href={`/policies/${job.savedPolicyId}`} className="text-[12.5px] font-semibold text-emerald-700 hover:underline">View</Link>
                            <Link href={`/policies/${job.savedPolicyId}/edit`} className="text-[12.5px] font-semibold text-primary-700 hover:underline">Edit</Link>
                          </>
                        )}
                        {phase === 'failed' && job?.canRetry && <button type="button" onClick={() => void retryItem(i)} className="rounded-full bg-primary-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-primary-700">Retry · 1 credit</button>}
                        {phase === 'review' && job?.form && (
                          <button type="button" onClick={() => { setDraftState(null); setOpen(open === i.key ? null : i.key); setPdfPage(1); }} className="inline-flex items-center gap-1 rounded-full bg-primary-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-primary-700">
                            {open === i.key ? 'Close' : job.lifecycle === 'review_in_progress' ? 'Resume review' : 'Review & save'}<ChevronRight className={cn('w-4 h-4 transition-transform', open === i.key && 'rotate-90')} />
                          </button>
                        )}
                        {active && <button type="button" className="text-[12.5px] font-semibold text-rose-600 hover:underline" onClick={() => void cancelItem(i)}>Cancel</button>}
                        {(phase === 'ready' || phase === 'failed' || phase === 'review') && (
                          <button type="button" aria-label={`Remove ${i.fileName}`} className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100" onClick={() => remove(i.key)}><X className="w-4 h-4" /></button>
                        )}
                      </div>
                    </div>
                    {phase === 'saved' && i.setup && <SetupChips setup={i.setup} />}
                  {phase === 'uploading' && <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-primary-600 transition-[width] duration-300" style={{ width: `${i.progress}%` }} /></div>}
                    {job && active && <ExtractionProgress job={job} />}
                    {phase === 'review' && job && <PageNotice job={job} done />}
                    {i.issues && phase === 'review' && (
                      <ul className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-[12.5px] space-y-0.5">
                        {i.issues.map((msg, k) => <li key={k}>{msg}</li>)}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-4 bg-slate-50 border-t border-slate-900/[0.06]">
              <label className="flex items-center gap-2 text-[13px] text-slate-700 flex-1 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-primary-600" checked={autoSave} onChange={(e) => toggleAuto(e.target.checked)} />
                <span>Save each PDF as a policy as soon as it is read <span className="text-slate-500">(you can edit it later)</span></span>
              </label>
              {!autoSave && count('review') > 0 && (
                <button type="button" className="inline-flex items-center justify-center gap-2 rounded-full border border-primary-200 bg-white text-primary-700 px-4 h-10 text-[13px] font-semibold hover:bg-primary-50" onClick={() => items.filter((i) => i.job?.status === 'COMPLETED' && i.job.form && !i.job.savedPolicyId && !i.autoSaving).forEach((i) => void saveDirect(i))}>
                  <CheckCircle2 className="w-4 h-4" />Save all read PDFs
                </button>
              )}
              {(waiting.length > 0 || uploading) && (
                <button type="button" onClick={uploadAll} disabled={!canPick || uploading || waiting.length === 0} className="inline-flex items-center justify-center gap-2 rounded-full bg-primary-600 text-white px-6 h-11 text-[14px] font-semibold shadow-card hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {uploading ? 'Uploading…' : `Read ${waiting.length} ${waiting.length === 1 ? 'PDF' : 'PDFs'} · ${waiting.length} ${waiting.length === 1 ? 'credit' : 'credits'}`}
                </button>
              )}
            </div>
            {overCredit && waiting.length > 0 && (
              <p className="flex items-start gap-2 px-4 sm:px-5 pb-4 bg-slate-50 text-[12.5px] text-amber-800"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />You have {num(usable ?? 0)} {usable === 1 ? 'credit' : 'credits'} left, so only the first {num(usable ?? 0)} of these PDFs can be read. Remove some, or ask for more credits.</p>
            )}
          </section>
        )}

        {allDone && !opened && (
          <div className={cn('flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl px-4 py-3.5 text-[13.5px]', count('failed') && !count('saved') ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800')} role="status">
            {count('failed') && !count('saved') ? <XCircle className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
            <p className="flex-1">
              {count('saved') > 0 && <strong>{count('saved')} {count('saved') === 1 ? 'policy' : 'policies'} saved. </strong>}
              {count('review') > 0 && `${count('review')} ${count('review') === 1 ? 'needs' : 'need'} a quick review. `}
              {count('failed') > 0 && `${count('failed')} could not be read; a failed reading does not use a credit.`}
            </p>
            {count('saved') > 0 && <Link href="/policies" className="font-semibold underline underline-offset-2">Go to policies</Link>}
          </div>
        )}

        <ExtractionJobs hiddenIds={items.map((i) => i.jobId).filter((x): x is string => !!x)} refreshKey={refreshKey} onOpen={openJob} onChanged={() => { loadConfig(); }} />
        </div>

        {/* Side panel: credits and guidance */}
        <aside className="space-y-4 xl:sticky xl:top-[92px]">
          <section className="hidden xl:block ins-card p-5" aria-label="Policy credits">
            <p className="text-[13px] font-semibold text-slate-900 flex items-center gap-2 mb-4"><Coins className="w-4 h-4 text-primary-600" />{credits?.scope === 'agent' ? 'Your policy credits' : 'Policy credits'}</p>
            {credits ? (
              <CreditSummary credits={credits} />
            ) : (
              <div className="space-y-3" aria-hidden="true">
                <div className="h-8 w-28 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-2 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
              </div>
            )}
          </section>

          <section className="ins-card p-5" aria-label="How it works">
            <p className="text-[13px] font-semibold text-slate-900 mb-4">How it works</p>
            <ol className="relative space-y-5">
              <span aria-hidden="true" className="absolute left-[15px] top-8 bottom-8 w-px bg-slate-200" />
              {[
                { icon: UploadCloud, title: 'Choose PDFs', text: 'Drop one or more policy PDFs.' },
                { icon: Clock3, title: 'AI reads them', text: 'In the background. You can safely leave this page and come back.' },
                { icon: CheckCircle2, title: 'Review & save', text: 'Your draft is kept until you confirm and save the policy.' },
              ].map((st, n) => (
                <li key={st.title} className="relative flex gap-3">
                  <span className={cn('relative z-[1] w-8 h-8 rounded-full flex items-center justify-center shrink-0 ring-4 ring-white', step > n + 1 ? 'bg-primary-600 text-white' : step === n + 1 ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-500')}>
                    <st.icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 pt-1">
                    <p className="text-[13.5px] font-semibold text-slate-900">{st.title}</p>
                    <p className="text-[12.5px] text-slate-500 mt-0.5">{st.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl bg-slate-100 p-5" aria-label="Good to know">
            <p className="text-[13px] font-semibold text-slate-900 mb-3">Good to know</p>
            <ul className="space-y-3">
              {tips.map((t) => (
                <li key={t.title} className="flex gap-3">
                  <t.icon className="w-4 h-4 mt-0.5 text-primary-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800">{t.title}</p>
                    <p className="text-[12.5px] text-slate-500">{t.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* Step 3: the prefilled policy form of the opened PDF */}
      {opened?.job?.form && (
        <div id="policy-review" className="space-y-3 scroll-mt-24">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900 truncate">Policy from {opened.job.file.name}</h2>
              <p className={cn('text-[12.5px]', draftState === 'failed' ? 'text-rose-700' : 'text-slate-500')} role="status">{draftState === 'saving' ? 'Saving your changes…' : draftState === 'saved' ? 'All changes saved' : draftState === 'failed' ? 'Your latest changes could not be saved. Keep this page open and try again.' : 'Your changes are saved as you work. This is a draft until you save the policy.'}</p>
            </div>
            {opened.job.documentAvailable && <button type="button" className="lg:hidden text-xs font-semibold text-primary-700" onClick={() => setShowPdf(!showPdf)}>{showPdf ? 'Hide PDF' : 'Show PDF'}</button>}
          </div>
          {opened.job.result && opened.job.result.warnings.length > 0 && (
            <ul className="rounded-xl bg-amber-50 text-amber-800 px-4 py-3 space-y-1 text-sm">
              {opened.job.result.warnings.map((w, n) => <li key={n}>{w}</li>)}
            </ul>
          )}
          <div className={cn('grid gap-5', opened.job.documentAvailable && 'lg:grid-cols-2')}>
            {opened.job.documentAvailable && (
              <div className={cn('lg:order-2 lg:sticky lg:top-[92px] self-start w-full', showPdf ? 'block' : 'hidden lg:block')}>
                <PdfPreview jobId={opened.job.id} fileName={opened.job.file.name} page={pdfPage} />
              </div>
            )}
            <div className="lg:order-1 min-w-0">
              <PolicyForm
                key={opened.job.id}
                idPrefix={`job-${opened.job.id}`}
                prefill={opened.job.form}
                draftValues={opened.job.review?.values}
                onDraftChange={(values) => void keepDraft(opened.job!.id, values)}
                extraction={{ jobId: opened.job.id, fileName: opened.job.file.name, pages: opened.job.pages.original }}
                onCancel={() => setOpen(null)}
                onShowPage={(page) => {
                  setPdfPage(page);
                  setShowPdf(true);
                }}
                onSaved={(policy) => {
                  setItems((list) => list.map((i) => (i.key === opened.key && i.job ? { ...i, job: { ...i.job, savedPolicyId: policy._id, lifecycle: 'completed', form: null } } : i)));
                  setOpen(null);
                  refreshJobs();
                  if (items.filter((i) => i.job?.status === 'COMPLETED' && !i.job.savedPolicyId).length <= 1) router.push(`/policies/${policy._id}?saved=1`);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UploadPolicyPage() {
  return (
    <Suspense fallback={null}>
      <UploadPolicy />
    </Suspense>
  );
}
