/**
 * My Policies → Upload Policy: one or several policy PDFs → AI reading → the policy form, prefilled →
 * the user checks, completes and saves → a real policy, with its PDF attached.
 *
 * 1. Choose PDFs (drag and drop or browse). Each PDF is a separate reading (its own AI credit, its
 *    own Idempotency-Key), processed independently; nothing is ever mixed between PDFs.
 * 2. Each PDF shows its progress; the insurance type is detected from the document. Only the first
 *    12 pages are read.
 * 3. Open a finished PDF: the shared policy form (FRD 8.2) appears below, prefilled from that PDF only,
 *    with the PDF itself beside it (wide screens; "Show PDF" on small ones). A field's "page N" link
 *    shows that page.
 * 4. Save → the policy is created through the normal policy API and that PDF is attached to it.
 *    "Save automatically" (on by default, remembered in this browser): each PDF is saved as a policy
 *    as soon as it is read, without opening the form (a clear existing customer is used, otherwise a
 *    new one is created; a company / plan not in the list is added). Only a PDF missing something
 *    the policy needs (e.g. no policy number) waits for "Review & save". Every policy can be edited
 *    afterwards. PDFs are uploaded together and read at the same time.
 * The reading ids are kept in the URL (?jobs=...), so a refresh continues instead of uploading again.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, ChevronRight, FileText, Loader2, Sparkles, UploadCloud, X, XCircle } from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import { getErrorCode, getErrorMessage } from '../../../../lib/api';
import { cancelExtraction, formatBytes, getExtraction, getExtractionConfig, looksLikePdf, newIdempotencyKey, startExtraction } from '../../../../lib/extractions';
import { ExtractionConfig, ExtractionJob } from '../../../../types';
import { ExtractionProgress, PageNotice } from '../../../../components/policies/upload/ExtractionProgress';
import { PolicyForm } from '../../../../components/policies/PolicyForm';
import { autoFormFromPrefill, createPolicyFromForm } from '../../../../lib/policySave';
import { validatePolicyForm } from '../../../../lib/policyForm';
import { PdfPreview } from '../../../../components/policies/upload/PdfPreview';
import { cn } from '../../../../lib/utils';

const ACTIVE = ['QUEUED', 'PROCESSING'];
const POLL_MS = 2000;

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
}

const AUTO_KEY = 'insuraa.upload.autoSave';

function UploadPolicy() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useAuth();
  const [config, setConfig] = useState<ExtractionConfig | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [showPdf, setShowPdf] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const attempted = useRef(new Set<string>());
  const [autoSave, setAutoSave] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(AUTO_KEY) === 'off') setAutoSave(false);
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

  useEffect(() => {
    getExtractionConfig().then(setConfig, (err) => setPickError(getErrorMessage(err, 'Could not load the upload settings.')));
  }, []);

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

  const choose = async (files: FileList | null) => {
    setPickError(null);
    if (!files || !config) return;
    const next: Item[] = [];
    for (const f of Array.from(files).slice(0, 10)) {
      if (f.size === 0) setPickError(`${f.name} is empty.`);
      else if (f.size > config.maxFileSizeMb * 1024 * 1024) setPickError(`${f.name} is ${formatBytes(f.size)}; the limit is ${config.maxFileSizeMb} MB.`);
      else if (!(await looksLikePdf(f))) setPickError(`${f.name} is not a PDF.`);
      else next.push({ key: newIdempotencyKey(), file: f, fileName: f.name, progress: 0, uploading: false });
    }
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
            patch(item.key, { uploading: false, jobId: job.id, job, file: undefined });
          } catch (err) {
            patch(item.key, { uploading: false, error: getErrorMessage(err, 'The upload did not work. Try again.') });
          }
        })
    );
  };

  /** Saves a read PDF as a policy without the form; what's missing is listed for "Review & save". */
  const saveDirect = useCallback(
    async (item: Item) => {
      const job = item.job;
      if (!job?.form || job.savedPolicyId) return;
      attempted.current.add(job.id);
      const values = autoFormFromPrefill(job.form);
      const missing = Object.values(validatePolicyForm(values));
      if (missing.length) {
        patch(item.key, { issues: missing });
        return;
      }
      patch(item.key, { autoSaving: true, issues: undefined });
      try {
        const policy = await createPolicyFromForm(values, { extractionJobId: job.id });
        patch(item.key, { autoSaving: false, job: { ...job, savedPolicyId: policy._id, form: null } });
      } catch (err) {
        patch(item.key, { autoSaving: false, issues: [getErrorMessage(err, 'Could not save the policy.')] });
      }
    },
    [patch]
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
  const waiting = items.filter((i) => i.file && !i.jobId);
  const opened = items.find((i) => i.key === open && i.job?.form);

  return (
    <div className={cn('mx-auto space-y-6', opened?.job?.form ? 'max-w-[1600px]' : 'max-w-5xl')}>
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">My Policies</p>
        <h1 className="text-2xl font-bold text-slate-900 mt-1 flex items-center gap-2"><Sparkles className="w-6 h-6 text-primary-600" />Upload Policy</h1>
        <p className="text-sm text-slate-500 mt-1">Upload policy PDFs. The AI finds the insurance type and fills in the policy form for you to check and save. Only the first {config?.maxPages ?? 12} pages of each PDF are read; each PDF uses one AI credit.</p>
      </header>

      {config && !config.available && <p className="text-sm rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3">{config.unavailableReason}</p>}
      {pickError && <div className="flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm" role="alert"><AlertCircle className="w-4 h-4 mt-0.5" />{pickError}</div>}

      {/* Step 1: choose PDFs */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => (e.preventDefault(), setOver(false), void choose(e.dataTransfer.files))}
        className={cn('flex flex-col items-center justify-center text-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 cursor-pointer transition-colors', over ? 'border-primary-500 bg-primary-50' : 'border-slate-300 bg-white hover:border-primary-400')}
      >
        <UploadCloud className="w-8 h-8 text-primary-600" />
        <p className="font-semibold text-slate-900">Drop policy PDFs here, or <span className="text-primary-700 underline">browse</span></p>
        <p className="text-xs text-slate-500">One or more PDFs, up to {config?.maxFileSizeMb ?? 25} MB each</p>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => { void choose(e.target.files); e.target.value = ''; }} />
      </div>

      {/* Step 2: the PDFs and their readings */}
      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-900/[0.06]">
          {items.map((i) => {
            const job = i.job;
            const active = job && ACTIVE.includes(job.status);
            return (
              <div key={i.key} className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-rose-600 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{i.fileName}</p>
                    <p className="text-xs text-slate-500">
                      {i.file && !i.uploading && `${formatBytes(i.file.size)} · ready to upload`}
                      {i.uploading && `Uploading… ${i.progress}%`}
                      {job && active && `Reading… ${job.insuranceType ? `${job.insuranceType} insurance` : 'detecting the insurance type'}`}
                      {job?.status === 'COMPLETED' && (job.savedPolicyId ? `${job.insuranceType ?? ''} insurance · saved as a policy` : i.autoSaving ? 'Saving as a policy…' : i.issues ? 'Needs your input before saving' : `${job.insuranceType ?? 'Unknown'} insurance · ready to review`)}
                      {job && ['FAILED', 'CANCELLED'].includes(job.status) && (job.error?.message ?? 'Could not be read.')}
                      {i.error && <span className="text-rose-600">{i.error}</span>}
                    </p>
                  </div>
                  {job?.status === 'COMPLETED' && job.savedPolicyId && (
                    <span className="inline-flex items-center gap-3">
                      <Link href={`/policies/${job.savedPolicyId}`} className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />View policy</Link>
                      <Link href={`/policies/${job.savedPolicyId}/edit`} className="text-xs font-semibold text-primary-700">Edit</Link>
                    </span>
                  )}
                  {job?.status === 'COMPLETED' && !job.savedPolicyId && job.form && (
                    <button type="button" onClick={() => { setOpen(open === i.key ? null : i.key); setPdfPage(1); }} className="text-xs font-semibold text-primary-700 inline-flex items-center gap-1">{open === i.key ? 'Close form' : 'Review & save'}<ChevronRight className={cn('w-4 h-4 transition-transform', open === i.key && 'rotate-90')} /></button>
                  )}
                  {job && ['FAILED', 'CANCELLED'].includes(job.status) && <XCircle className="w-5 h-5 text-rose-500" />}
                  {active && <button type="button" className="text-xs text-rose-600" onClick={async () => patch(i.key, { job: await cancelExtraction(job!.id).catch(() => job) })}>Cancel</button>}
                  {(i.file || (job && !active && !job.savedPolicyId) || i.error) && !i.uploading && <button type="button" aria-label="Remove" className="text-slate-400 hover:text-slate-700" onClick={() => remove(i.key)}><X className="w-4 h-4" /></button>}
                </div>
                {i.uploading && <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-primary-600 transition-all" style={{ width: `${i.progress}%` }} /></div>}
                {job && active && <ExtractionProgress job={job} />}
                {job?.status === 'COMPLETED' && !job.savedPolicyId && <PageNotice job={job} done />}
                {i.issues && !job?.savedPolicyId && (
                  <ul className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 text-xs space-y-0.5">
                    {i.issues.map((m, n) => <li key={n}>{m}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={autoSave} onChange={(e) => toggleAuto(e.target.checked)} />
        <span>Save each PDF as a policy automatically after reading <span className="text-xs text-slate-500">(you can edit any policy afterwards)</span></span>
      </label>
      {!autoSave && items.some((i) => i.job?.status === 'COMPLETED' && i.job.form && !i.job.savedPolicyId) && (
        <button type="button" className="inline-flex items-center gap-2 rounded-lg border border-primary-200 bg-primary-50 text-primary-700 px-4 py-2 text-sm font-semibold" onClick={() => items.filter((i) => i.job?.status === 'COMPLETED' && i.job.form && !i.job.savedPolicyId && !i.autoSaving).forEach((i) => void saveDirect(i))}>
          <CheckCircle2 className="w-4 h-4" />Save all read PDFs as policies
        </button>
      )}
      {waiting.length > 0 && (
        <div className="flex items-center gap-3">
          <button type="button" onClick={uploadAll} disabled={!config?.available || items.some((i) => i.uploading)} className="inline-flex items-center gap-2 rounded-lg bg-primary-600 text-white px-5 py-2.5 text-sm font-semibold hover:bg-primary-700 disabled:opacity-50">
            {items.some((i) => i.uploading) ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />} Read {waiting.length} PDF{waiting.length > 1 ? 's' : ''}
          </button>
          {config && <span className="text-xs text-slate-500">{config.aiCredits.remaining === null ? 'Unlimited AI credits' : `${config.aiCredits.remaining} AI credits left`}</span>}
        </div>
      )}

      {/* Step 3: the prefilled policy form of the opened PDF */}
      {opened?.job?.form && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Policy from {opened.job.file.name}</h2>
            {opened.job.documentAvailable && <button type="button" className="lg:hidden text-xs font-semibold text-primary-700" onClick={() => setShowPdf(!showPdf)}>{showPdf ? 'Hide PDF' : 'Show PDF'}</button>}
          </div>
          {opened.job.result && opened.job.result.warnings.length > 0 && (
            <ul className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 space-y-1 text-sm">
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
            extraction={{ jobId: opened.job.id, fileName: opened.job.file.name, pages: opened.job.pages.original }}
            onCancel={() => setOpen(null)}
            onShowPage={(page) => {
              setPdfPage(page);
              setShowPdf(true);
            }}
            onSaved={(policy) => {
              setItems((list) => list.map((i) => (i.key === opened.key && i.job ? { ...i, job: { ...i.job, savedPolicyId: policy._id, form: null } } : i)));
              setOpen(null);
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
