/**
 * The tab's in-memory document cache (src/lib/documentCache.ts) against a fake backend.
 * Run: ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/documentCache.test.ts
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { AxiosInstance } from 'axios';
import { clearDocumentCache, documentCacheStats, fetchDocument, MAX_ITEM, prefetchDocument } from '../src/lib/documentCache';

/** A backend answering like documentDelivery.ts: ETag on 200, 304 for a matching If-None-Match. */
const backend = (opts: { etag?: string | null; delayMs?: number; size?: number } = {}) => {
  const calls: { url: string; params: Record<string, unknown>; ifNoneMatch: string | null }[] = [];
  let version = 1;
  const client = {
    async get(url: string, config: { params?: Record<string, unknown>; headers?: Record<string, string>; validateStatus?: (s: number) => boolean }) {
      calls.push({ url, params: config.params ?? {}, ifNoneMatch: config.headers?.['If-None-Match'] ?? null });
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      const etag = opts.etag === null ? undefined : `"v${version}"`;
      const status = etag && config.headers?.['If-None-Match'] === etag ? 304 : 200;
      if (config.validateStatus && !config.validateStatus(status)) throw Object.assign(new Error(`status ${status}`), { response: { status } });
      return { status, data: status === 304 ? new Blob([]) : new Blob([new Uint8Array(opts.size ?? 10).fill(version)], { type: 'application/pdf' }), headers: etag ? { etag } : {} };
    },
  };
  return { client: client as unknown as AxiosInstance, calls, change: () => version++ };
};

beforeEach(() => clearDocumentCache());

test('opened again: revalidated with If-None-Match; 304 shows the kept copy (no bytes); a change is downloaded', async () => {
  const b = backend();
  const first = await fetchDocument(b.client, '/doc/1', { scope: 'staff:A' });
  assert.equal(first.size, 10);
  assert.equal(b.calls[0].ifNoneMatch, null);
  const again = await fetchDocument(b.client, '/doc/1', { scope: 'staff:A' });
  assert.equal(again, first, 'the same Blob');
  assert.equal(b.calls[1].ifNoneMatch, '"v1"', 'access is re-checked by the backend every time');
  b.change();
  const changed = await fetchDocument(b.client, '/doc/1', { scope: 'staff:A' });
  assert.notEqual(changed, first);
  assert.equal(new Uint8Array(await changed.arrayBuffer())[0], 2);
});

test('simultaneous opens share one request; a refusal is passed on and nothing is kept', async () => {
  const b = backend({ delayMs: 5 });
  const all = await Promise.all([1, 2, 3].map(() => fetchDocument(b.client, '/doc/2', { scope: 'staff:A' })));
  assert.equal(b.calls.length, 1);
  assert.ok(all.every((x) => x === all[0]));
  const refusing = { async get() { throw Object.assign(new Error('403'), { response: { status: 403 } }); } } as unknown as AxiosInstance;
  await assert.rejects(fetchDocument(refusing, '/doc/3', { scope: 'staff:A' }));
  await assert.rejects(fetchDocument(refusing, '/doc/3', { scope: 'staff:A' }), 'tried again, not remembered');
});

test('isolation: another organization (scope) or other parameters never get a kept copy; sign-out clears all', async () => {
  const b = backend();
  await fetchDocument(b.client, '/doc/4', { scope: 'staff:A' });
  await fetchDocument(b.client, '/doc/4', { scope: 'staff:B' });
  assert.equal(b.calls[1].ifNoneMatch, null, 'organization B does not revalidate A’s copy');
  await fetchDocument(b.client, '/doc/4', { scope: 'staff:A', params: { disposition: 'attachment' } });
  assert.equal(b.calls[2].ifNoneMatch, null, 'a download is its own request (the backend checks the right to download)');
  assert.equal(documentCacheStats().entries, 3);
  clearDocumentCache();
  assert.deepEqual(documentCacheStats(), { entries: 0, bytes: 0 });
  await fetchDocument(b.client, '/doc/4', { scope: 'staff:A' });
  assert.equal(b.calls[3].ifNoneMatch, null);
});

test('an answer that arrives after sign-out is not kept', async () => {
  const b = backend({ delayMs: 10 });
  const pending = fetchDocument(b.client, '/doc/5', { scope: 'staff:A' });
  clearDocumentCache();
  await pending;
  assert.equal(documentCacheStats().entries, 0);
});

test('only documents with an ETag and under the size limit are kept; prefetch skips large files', async () => {
  const noTag = backend({ etag: null });
  await fetchDocument(noTag.client, '/doc/6', { scope: 'customer:L' });
  assert.equal(documentCacheStats().entries, 0);
  const huge = backend({ size: MAX_ITEM + 1 });
  await fetchDocument(huge.client, '/doc/7', { scope: 'staff:A' });
  assert.equal(documentCacheStats().entries, 0);
  const b = backend();
  prefetchDocument(b.client, '/doc/8', { scope: 'staff:A', sizeBytes: 6 * 1024 * 1024 });
  assert.equal(b.calls.length, 0, 'over 5 MB: not prefetched');
  prefetchDocument(b.client, '/doc/8', { scope: 'staff:A', sizeBytes: 1000 });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(b.calls.length, 1);
  await fetchDocument(b.client, '/doc/8', { scope: 'staff:A' });
  assert.equal(b.calls[1].ifNoneMatch, '"v1"', 'the click finds it ready');
});
