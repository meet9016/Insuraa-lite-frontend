/**
 * Policy readings on the upload page (src/lib/extractionJobs.ts): grouping, the actions each state
 * offers, polling, and putting a saved draft back into the form. Plain functions, no browser.
 * Run (from this folder): npx tsx --test tests/extractionJobs.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKGROUND_NOTICE, JOB_TABS, PILL_IDLE_POLL_MS, POLL_MS, actionsFor, asCancelled, asRetrying, groupJobs, mergeDraft, nextPoll, pillPollDelay, pillState, tabOf } from '../src/lib/extractionJobs';
import { emptyPolicyForm } from '../src/lib/policyForm';
import type { ExtractionJob, ExtractionLifecycle } from '../src/types';

const job = (id: string, lifecycle: ExtractionLifecycle, over: Partial<{ canRetry: boolean; cancelRequested: boolean; savedPolicyId: string | null }> = {}) => ({ id, lifecycle, canRetry: false, cancelRequested: false, savedPolicyId: null, ...over });

test('every backend state lands in one tab', () => {
  const expected: Record<ExtractionLifecycle, string> = { queued: 'active', processing: 'active', review_ready: 'review', review_in_progress: 'review', completed: 'saved', failed: 'failed', cancelled: 'failed' };
  for (const [state, tab] of Object.entries(expected)) assert.equal(tabOf({ lifecycle: state as ExtractionLifecycle }), tab);
});

test('refresh / recovery: the list is rebuilt from the backend, without showing a job twice', () => {
  const jobs = [job('a', 'processing'), job('b', 'review_ready'), job('c', 'failed'), job('d', 'completed')];
  const all = groupJobs(jobs);
  assert.deepEqual([all.active.length, all.review.length, all.failed.length, all.saved.length], [1, 1, 1, 1]);
  assert.equal(groupJobs(jobs, ['b']).review.length, 0, 'already shown in the current upload list');
});

test('empty state: every tab has its own message', () => {
  assert.equal(JOB_TABS.length, 4);
  assert.ok(JOB_TABS.every((t) => t.empty.length > 0));
  assert.deepEqual(groupJobs([]), { active: [], review: [], failed: [], saved: [] });
});

test('actions follow the state', () => {
  assert.deepEqual(actionsFor(job('a', 'processing')), ['status', 'cancel']);
  assert.deepEqual(actionsFor(job('a', 'processing', { cancelRequested: true })), ['status'], 'no second cancel');
  assert.deepEqual(actionsFor(job('a', 'review_ready')), ['review', 'delete']);
  assert.deepEqual(actionsFor(job('a', 'review_in_progress')), ['review', 'delete']);
  assert.deepEqual(actionsFor(job('a', 'failed', { canRetry: true })), ['retry', 'delete']);
  assert.deepEqual(actionsFor(job('a', 'failed')), ['delete'], 'a corrupt file cannot be retried');
  assert.deepEqual(actionsFor(job('a', 'completed', { savedPolicyId: 'p1' })), ['viewPolicy'], 'a saved reading cannot be deleted');
});

test('polling: only while something runs and the tab is visible', () => {
  assert.equal(nextPoll([job('a', 'processing')]), POLL_MS);
  assert.equal(nextPoll([job('a', 'processing')], false), null);
  assert.equal(nextPoll([job('a', 'review_ready'), job('b', 'failed')]), null);
  assert.ok(POLL_MS >= 3000, 'not aggressive');
});

test('reopening a draft: saved corrections go over the PDF values; other values stay', () => {
  const base = { ...emptyPolicyForm(), policyNumber: 'FROM-PDF', notes: 'pdf note', details: { health_cover_type: 'Single', other: 'kept' } };
  const merged = mergeDraft(base, { policyNumber: 'CORRECTED', details: { health_cover_type: 'Floater' } });
  assert.equal(merged.policyNumber, 'CORRECTED');
  assert.equal(merged.notes, 'pdf note');
  assert.deepEqual(merged.details, { health_cover_type: 'Floater', other: 'kept' });
  assert.equal(mergeDraft(base, null), base, 'no draft: the PDF values');
});

test('the processing message says it is safe to leave', () => {
  assert.equal(BACKGROUND_NOTICE, 'Your policy is being processed in the background. You can safely leave this page and return later to review the extracted information.');
});

test('status pill: what is running first, then what is ready; hidden when nothing is', () => {
  assert.equal(pillState({ active: 0, review: 0 }), null);
  assert.deepEqual(pillState({ active: 1, review: 0 }), { kind: 'processing', title: '1 policy processing', detail: 'AI is reading · safe to leave this page' });
  assert.deepEqual(pillState({ active: 3, review: 2 }), { kind: 'processing', title: '3 policies processing', detail: '2 ready for review' });
  assert.deepEqual(pillState({ active: 0, review: 2 }), { kind: 'review', title: '2 ready for review', detail: 'Open to check and save' });
  assert.equal(pillPollDelay(2), POLL_MS);
  assert.equal(pillPollDelay(0), PILL_IDLE_POLL_MS);
});

test('on the click: a cancelled or retried reading moves to its tab before the server answers', () => {
  const running = { id: 'a', status: 'PROCESSING', lifecycle: 'processing', stage: 'AI_READING', canRetry: false, cancelRequested: false, error: null, credit: { charged: true, refunded: false, settled: false } } as unknown as ExtractionJob;
  const cancelled = asCancelled(running);
  assert.equal(tabOf(cancelled), 'failed');
  assert.deepEqual(actionsFor(cancelled), ['delete']);
  assert.equal(cancelled.credit.refunded, true);
  assert.equal(running.status, 'PROCESSING', 'the original is untouched, for putting it back');
  const failed = { ...running, status: 'FAILED', lifecycle: 'failed', canRetry: true, error: { code: 'AI_TIMEOUT', message: 'x' } } as ExtractionJob;
  const retrying = asRetrying(failed);
  assert.equal(tabOf(retrying), 'active');
  assert.equal(retrying.error, null);
});
