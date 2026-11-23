/**
 * Client for AI policy extraction (/v1/app/policy-extractions). The browser only talks to the
 * Insuraa backend; no AI key or AI address exists in the frontend.
 *
 * - startExtraction(): uploads ONE PDF (multipart) with upload progress and an AbortSignal, and an
 *   Idempotency-Key chosen once per selected file, so retrying the same upload never charges twice.
 * - getExtraction() / cancelExtraction(): polling and cancel (the job's creator only).
 * - listExtractions(), saveExtractionDraft(), retryExtraction(), deleteExtraction(): the user's
 *   readings as stored on the backend, which is the source of truth (nothing is kept in the browser).
 */
import api from './api';
import { ExtractionConfig, ExtractionJob } from '../types';

/** Tells the floating status pill to check again (a reading was started, retried, cancelled, ...). */
export const EXTRACTIONS_CHANGED = 'insuraa:extractions-changed';
/** With `change`, the pill updates its counts at once instead of asking the server. */
export const notifyExtractionsChanged = (change?: { active?: number; review?: number }) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EXTRACTIONS_CHANGED, { detail: change ?? null }));
};

export const getExtractionConfig = async (): Promise<ExtractionConfig> => (await api.get('/v1/app/policy-extractions/config')).data.data;

/** The insurance type is not sent: the backend's AI detects it from the document. */
export const startExtraction = async (input: { file: File; idempotencyKey: string; signal?: AbortSignal; onProgress?: (percent: number) => void }): Promise<ExtractionJob> => {
  const form = new FormData();
  form.append('file', input.file, input.file.name);
  const res = await api.post('/v1/app/policy-extractions', form, {
    headers: { 'Content-Type': 'multipart/form-data', 'Idempotency-Key': input.idempotencyKey },
    signal: input.signal,
    timeout: 0,
    onUploadProgress: (e) => {
      if (e.total) input.onProgress?.(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    },
  });
  notifyExtractionsChanged();
  return res.data.data;
};

/** The uploaded PDF of a reading, as a blob (shown beside the policy form while it is reviewed). */
export const getExtractionDocument = async (id: string): Promise<Blob> =>
  (await api.get(`/v1/app/policy-extractions/${encodeURIComponent(id)}/document`, { responseType: 'blob' })).data;

export const getExtraction = async (id: string): Promise<ExtractionJob> => (await api.get(`/v1/app/policy-extractions/${encodeURIComponent(id)}`)).data.data;

export const listExtractions = async (view: 'all' | 'active' | 'review' | 'failed' | 'saved' = 'all'): Promise<{ jobs: ExtractionJob[]; counts: { active: number; review: number; failed: number; saved: number } }> =>
  (await api.get('/v1/app/policy-extractions', { params: { view, limit: 100 } })).data.data;

/** Keeps the review form on the backend. Never runs the AI again. */
export const saveExtractionDraft = async (id: string, values: unknown): Promise<ExtractionJob> => (await api.put(`/v1/app/policy-extractions/${encodeURIComponent(id)}/draft`, { values })).data.data;

/** Only the counts, for the floating status pill. */
export const getExtractionCounts = async (): Promise<{ active: number; review: number }> => {
  const { counts } = (await api.get('/v1/app/policy-extractions', { params: { view: 'active', limit: 1 } })).data.data;
  return { active: counts.active, review: counts.review };
};

export const retryExtraction = async (id: string): Promise<ExtractionJob> => {
  notifyExtractionsChanged({ active: 1 });
  try {
    return (await api.post(`/v1/app/policy-extractions/${encodeURIComponent(id)}/retry`)).data.data;
  } finally {
    notifyExtractionsChanged();
  }
};

export const deleteExtraction = async (id: string, wasInReview = false): Promise<void> => {
  if (wasInReview) notifyExtractionsChanged({ review: -1 });
  try {
    await api.delete(`/v1/app/policy-extractions/${encodeURIComponent(id)}`);
  } finally {
    notifyExtractionsChanged();
  }
};

export const cancelExtraction = async (id: string): Promise<ExtractionJob> => {
  notifyExtractionsChanged({ active: -1 });
  try {
    return (await api.post(`/v1/app/policy-extractions/${encodeURIComponent(id)}/cancel`)).data.data;
  } finally {
    notifyExtractionsChanged();
  }
};

/** A new key per selected file (letters, digits, - and _ only). */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Checks the first bytes of the file (not the whole file) for the PDF signature. */
export const looksLikePdf = async (file: File): Promise<boolean> => {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = Array.from(head, (b) => String.fromCharCode(b)).join('');
  return text.includes('%PDF-');
};

export const formatBytes = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
