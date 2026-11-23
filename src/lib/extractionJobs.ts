/**
 * How policy readings are grouped and what can be done with each. Plain functions (no browser), so
 * they are unit-tested. The backend is the source of truth: everything here is worked out from the
 * job it returned.
 */
import type { ExtractionJob } from '../types';
import type { PolicyFormValues } from './policyForm';

export type JobTab = 'active' | 'review' | 'failed' | 'saved';
export type JobAction = 'status' | 'cancel' | 'review' | 'retry' | 'delete' | 'viewPolicy';

export const JOB_TABS: { key: JobTab; label: string; empty: string }[] = [
  { key: 'active', label: 'Processing', empty: 'Nothing is being read right now.' },
  { key: 'review', label: 'Ready for review', empty: 'No readings are waiting for your review.' },
  { key: 'failed', label: 'Failed', empty: 'No failed readings.' },
  { key: 'saved', label: 'Saved policies', empty: 'Policies you save from a PDF appear here.' },
];

export const BACKGROUND_NOTICE = 'Your policy is being processed in the background. You can safely leave this page and return later to review the extracted information.';

export const tabOf = (job: Pick<ExtractionJob, 'lifecycle'>): JobTab => {
  switch (job.lifecycle) {
    case 'queued':
    case 'processing':
      return 'active';
    case 'review_ready':
    case 'review_in_progress':
      return 'review';
    case 'completed':
      return 'saved';
    default:
      return 'failed';
  }
};

export const groupJobs = <T extends Pick<ExtractionJob, 'id' | 'lifecycle'>>(jobs: T[], hiddenIds: readonly string[] = []) => {
  const groups: Record<JobTab, T[]> = { active: [], review: [], failed: [], saved: [] };
  for (const job of jobs) if (!hiddenIds.includes(job.id)) groups[tabOf(job)].push(job);
  return groups;
};

export const LIFECYCLE_LABEL: Record<ExtractionJob['lifecycle'], { label: string; tone: string }> = {
  queued: { label: 'Queued', tone: 'bg-slate-100 text-slate-700' },
  processing: { label: 'Processing', tone: 'bg-primary-50 text-primary-700' },
  review_ready: { label: 'Ready for review', tone: 'bg-amber-50 text-amber-800' },
  review_in_progress: { label: 'Review in progress', tone: 'bg-amber-50 text-amber-800' },
  completed: { label: 'Saved', tone: 'bg-emerald-50 text-emerald-700' },
  failed: { label: 'Failed', tone: 'bg-rose-50 text-rose-700' },
  cancelled: { label: 'Cancelled', tone: 'bg-slate-100 text-slate-700' },
};

export const actionsFor = (job: Pick<ExtractionJob, 'lifecycle' | 'canRetry' | 'cancelRequested' | 'savedPolicyId'>): JobAction[] => {
  switch (job.lifecycle) {
    case 'queued':
    case 'processing':
      return job.cancelRequested ? ['status'] : ['status', 'cancel'];
    case 'review_ready':
    case 'review_in_progress':
      return ['review', 'delete'];
    case 'completed':
      return job.savedPolicyId ? ['viewPolicy'] : [];
    case 'failed':
      return job.canRetry ? ['retry', 'delete'] : ['delete'];
    default:
      return ['delete'];
  }
};

/** Checks every few seconds only while something is running; not at all otherwise. */
export const POLL_MS = 4000;
export const nextPoll = (jobs: Pick<ExtractionJob, 'lifecycle'>[], pageVisible = true): number | null => (pageVisible && jobs.some((j) => tabOf(j) === 'active') ? POLL_MS : null);

/** How a reading looks the moment the user acts, before the server has answered. */
export const asCancelled = (job: ExtractionJob): ExtractionJob => ({
  ...job,
  status: 'CANCELLED',
  lifecycle: 'cancelled',
  stage: 'DONE',
  cancelRequested: true,
  canRetry: false,
  error: { code: 'CANCELLED', message: 'Cancelled. Your credit was refunded.' },
  credit: { ...job.credit, refunded: true },
});
export const asRetrying = (job: ExtractionJob): ExtractionJob => ({ ...job, status: 'QUEUED', lifecycle: 'queued', stage: 'QUEUED', canRetry: false, cancelRequested: false, error: null });

/** The floating pill: what is running first, then what is waiting for the user. */
export const pillState = ({ active, review }: { active: number; review: number }): { kind: 'processing' | 'review'; title: string; detail: string } | null => {
  if (active > 0) return { kind: 'processing', title: `${active} ${active === 1 ? 'policy' : 'policies'} processing`, detail: review > 0 ? `${review} ready for review` : 'AI is reading · safe to leave this page' };
  if (review > 0) return { kind: 'review', title: `${review} ready for review`, detail: 'Open to check and save' };
  return null;
};
export const PILL_IDLE_POLL_MS = 60_000;
export const pillPollDelay = (active: number) => (active > 0 ? POLL_MS : PILL_IDLE_POLL_MS);

/** The review form: what the PDF gave, with the user's saved corrections on top. */
export const mergeDraft = (base: PolicyFormValues, saved?: Record<string, unknown> | null): PolicyFormValues => {
  if (!saved) return base;
  const values = saved as Partial<PolicyFormValues>;
  return { ...base, ...values, details: { ...base.details, ...(values.details ?? {}) }, newCustomer: { ...base.newCustomer, ...(values.newCustomer ?? {}) } };
};
