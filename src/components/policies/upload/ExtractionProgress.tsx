/**
 * The processing stages of an extraction job, as reported by the backend (job.stage), plus the page
 * notice ("Your PDF contains 85 pages. Only the first 12 pages will be scanned...") once the page
 * count is known. Nothing here is simulated: each step lights up when the backend reaches it.
 */
'use client';

import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { ExtractionJob, ExtractionStage } from '../../../types';
import { BACKGROUND_NOTICE } from '../../../lib/extractionJobs';

const STEPS: { stage: ExtractionStage; label: string }[] = [
  { stage: 'QUEUED', label: 'Document uploaded, processing queued' },
  { stage: 'CHECKING_PDF', label: 'Validating the document' },
  { stage: 'LIMITING_PAGES', label: 'Preparing the pages' },
  { stage: 'READING_TEXT', label: 'Reading the text' },
  { stage: 'AI_READING', label: 'Extracting policy information' },
  { stage: 'VALIDATING', label: 'Checking the result' },
  { stage: 'SAVING_DRAFT', label: 'Saving extracted information' },
  { stage: 'DONE', label: 'Ready for review' },
];

export const PageNotice: React.FC<{ job: ExtractionJob; done?: boolean }> = ({ job, done }) => {
  const { original, processed, excluded, maxPages } = job.pages;
  if (original === null || processed === null) return null;
  if (!excluded) return <p className="text-sm text-ink-muted">Your PDF has {original} {original === 1 ? 'page' : 'pages'}; all of {original === 1 ? 'it' : 'them'} {done ? 'were' : 'will be'} read.</p>;
  return (
    <p className="text-sm rounded-tile bg-info-soft text-info px-4 py-3">
      Your PDF contains <strong>{original}</strong> pages. Only the first <strong>{Math.min(processed, maxPages)}</strong> pages {done ? 'were' : 'will be'} scanned for AI extraction; the other {excluded} {excluded === 1 ? 'page is' : 'pages are'} not sent to the AI.
    </p>
  );
};

export const ExtractionProgress: React.FC<{ job: ExtractionJob; onCancel?: () => void; cancelling?: boolean }> = ({ job, onCancel, cancelling }) => {
  const current = STEPS.findIndex((s) => s.stage === job.stage);
  return (
    <div className="ins-glass p-6 space-y-5 ins-fade-in" aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Reading your policy</p>
          <p className="font-semibold text-ink truncate mt-1" title={job.file.name}>{job.file.name}</p>
          <p className="text-xs text-ink-muted">{job.insuranceType ? `${job.insuranceType} insurance` : 'The insurance type is detected from the document'}</p>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={cancelling || job.cancelRequested} className="rounded-full px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-50">
            {job.cancelRequested ? 'Stopping…' : 'Cancel'}
          </button>
        )}
      </div>
      <p className="text-[13px] text-ink-muted">{BACKGROUND_NOTICE}</p>
      <PageNotice job={job} />
      <ol className="space-y-2.5">
        {STEPS.map((step, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={step.stage} className={cn('flex items-center gap-3 text-sm', done ? 'text-ink' : active ? 'text-ink font-semibold' : 'text-ink-faint')}>
              <span className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0', done ? 'bg-accent text-accent-on' : active ? 'bg-accent-soft text-accent-strong' : 'bg-surface-sunken')}>
                {done ? <Check className="w-3.5 h-3.5" /> : active ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span className="w-1.5 h-1.5 rounded-full bg-ink-faint" />}
              </span>
              {step.label}
            </li>
          );
        })}
      </ol>
      {job.cancelRequested && <p className="text-xs text-warn">Stopping. Your credit will be returned.</p>}
    </div>
  );
};
