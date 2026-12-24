/**
 * Documents (PDFs, images) already opened in this browser tab, kept in memory so that opening one
 * again is near-instant and moves no bytes:
 *
 * - The backend sends a strong ETag with every document (backend platform/storage/documentDelivery.ts).
 *   A document opened again is asked for with If-None-Match: the backend checks access as always and
 *   answers 304 (no body, no disk or Google read) when it is unchanged, and the kept copy is shown.
 *   Access is therefore re-checked on every open; nothing is shown from memory without the backend's OK.
 * - Memory only (a Map of Blobs in this tab). Never localStorage, IndexedDB, a service worker or the
 *   browser's HTTP cache (the backend says no-store), so nothing survives the tab, and a shared
 *   computer keeps nothing on disk. Cleared at sign-out and when the tab switches organization.
 * - Simultaneous opens of the same document share one request.
 * - Bounded: at most MAX_TOTAL bytes, documents up to MAX_ITEM bytes; least recently used goes first.
 *
 * Kept separate from api.ts (it takes the axios instance) so api.ts can clear it without a cycle.
 */
import type { AxiosInstance } from 'axios';

export const MAX_TOTAL = 80 * 1024 * 1024;
export const MAX_ITEM = 20 * 1024 * 1024;

interface Entry {
  blob: Blob;
  etag: string;
}

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<Blob>>();
let used = 0;
/** Changes when the cache is cleared: answers to requests made before are not kept. */
let generation = 0;

const drop = (key: string) => {
  const e = entries.get(key);
  if (!e) return;
  entries.delete(key);
  used -= e.blob.size;
};

const keep = (key: string, entry: Entry) => {
  drop(key);
  if (entry.blob.size > MAX_ITEM) return;
  while (used + entry.blob.size > MAX_TOTAL && entries.size) drop(entries.keys().next().value as string);
  entries.set(key, entry);
  used += entry.blob.size;
};

/** Forget every kept document (sign-out, organization switch). */
export const clearDocumentCache = () => {
  entries.clear();
  inflight.clear();
  used = 0;
  generation++;
};

export const documentCacheStats = () => ({ entries: entries.size, bytes: used });

const keyOf = (scope: string, url: string, params: Record<string, unknown>) =>
  `${scope}|${url}?${Object.keys(params)
    .sort()
    .map((k) => `${k}=${String(params[k])}`)
    .join('&')}`;

/**
 * The document at `url` as a Blob: from memory when the backend confirms it is unchanged (304),
 * otherwise downloaded (and kept when the backend sent an ETag). `scope` separates sessions that
 * share this tab (organization, customer link): a different scope never sees another's entries.
 */
export const fetchDocument = (client: AxiosInstance, url: string, opts: { params?: Record<string, unknown>; scope: string }): Promise<Blob> => {
  const params = opts.params ?? {};
  const key = keyOf(opts.scope, url, params);
  const running = inflight.get(key);
  if (running) return running;
  const gen = generation;
  const request = (async () => {
    const kept = entries.get(key);
    const res = await client.get(url, {
      params,
      responseType: 'blob',
      headers: kept ? { 'If-None-Match': kept.etag } : {},
      // 304 is an answer here (the kept copy is current), not an error.
      validateStatus: (s) => (s >= 200 && s < 300) || (s === 304 && !!kept),
    });
    if (res.status === 304 && kept) {
      keep(key, kept); // most recently used
      return kept.blob;
    }
    const blob = res.data as Blob;
    const etag = (res.headers as Record<string, string | undefined>).etag;
    if (etag && gen === generation) keep(key, { blob, etag });
    else drop(key);
    return blob;
  })();
  const shared = request.finally(() => {
    if (inflight.get(key) === shared) inflight.delete(key);
  });
  inflight.set(key, shared);
  return shared;
};

/**
 * Starts loading a document the person is likely to open (pointer resting on its button), so the
 * click finds it ready. Errors are ignored (the click reports them). Skipped for large documents.
 */
export const prefetchDocument = (client: AxiosInstance, url: string, opts: { params?: Record<string, unknown>; scope: string; sizeBytes?: number }) => {
  if (opts.sizeBytes !== undefined && opts.sizeBytes > 5 * 1024 * 1024) return;
  if (entries.has(keyOf(opts.scope, url, opts.params ?? {}))) return;
  fetchDocument(client, url, opts).catch(() => undefined);
};

/**
 * A tab opened inside the person's click (so pop-up blockers allow it) that says the document is on
 * its way, until showInTab() fills it.
 */
export const openPendingTab = (): Window | null => {
  const win = window.open('', '_blank');
  if (win) {
    try {
      win.document.title = 'Opening document…';
      win.document.body.style.cssText = 'margin:0;font:14px system-ui,sans-serif;color:#475569;display:flex;align-items:center;justify-content:center;height:100vh';
      win.document.body.textContent = 'Opening the document…';
    } catch {
      /* the tab is still usable without the message */
    }
  }
  return win;
};

/** Shows a Blob in the pending tab, or saves it as a file. The object URL is released after a minute. */
export const showOrSave = (blob: Blob, fileName: string, win: Window | null, download: boolean) => {
  const url = URL.createObjectURL(blob);
  if (!download && win) win.location.href = url;
  else if (!download) window.location.href = url;
  else {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
