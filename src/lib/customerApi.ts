/**
 * API client for the customer website (/customer/*), talking to the customer API (/api/v1/customer).
 *
 * Fully separate from the staff client (lib/api.ts): its own axios instance, its own storage keys and
 * its own refresh. A customer token is never sent to the staff API and a staff token never here.
 *
 * Session storage (localStorage, shared by the customer's tabs on this browser):
 * - access token (15 min), refresh token (rotated on every refresh) and the active agency link.
 * - The customer API takes the refresh token in the request body (as the mobile app does), so it is
 *   kept by this page; signing out revokes it on the server.
 *
 * Interceptors:
 * - 401 TOKEN_EXPIRED: refresh once (shared by parallel requests) and retry.
 * - Any other 401 (session revoked / expired): clear the session and go to /customer/login.
 * - Failed file downloads arrive as Blob: read first so the error code is visible.
 */
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from './api';
import { clearDocumentCache, fetchDocument, openPendingTab, showOrSave } from './documentCache';

const KEYS = { access: 'insuraa_customer_access', refresh: 'insuraa_customer_refresh', link: 'insuraa_customer_link' } as const;
const store = () => (typeof window === 'undefined' ? null : window.localStorage);

export const customerSession = {
  access: () => store()?.getItem(KEYS.access) ?? null,
  refresh: () => store()?.getItem(KEYS.refresh) ?? null,
  link: () => store()?.getItem(KEYS.link) ?? null,
  save(tokens: { accessToken?: string; refreshToken?: string | null }, linkId?: string | null) {
    const s = store();
    if (!s) return;
    if (tokens.accessToken) s.setItem(KEYS.access, tokens.accessToken);
    if (tokens.refreshToken) s.setItem(KEYS.refresh, tokens.refreshToken);
    if (linkId !== undefined) {
      // Another agency link: documents opened under the previous one are not kept.
      if ((s.getItem(KEYS.link) ?? null) !== (linkId ?? null)) clearDocumentCache();
      if (linkId) s.setItem(KEYS.link, linkId);
      else s.removeItem(KEYS.link);
    }
  },
  clear() {
    clearDocumentCache();
    const s = store();
    if (!s) return;
    Object.values(KEYS).forEach((k) => s.removeItem(k));
  },
};

/** Sent with sign-in and invitation acceptance; shown in the customer's devices list. */
export const WEB_DEVICE = { platform: 'web' as const, appVersion: '1.0.0', deviceName: 'Web browser' };

export const capi = axios.create({ baseURL: `${API_BASE_URL}/v1/customer`, headers: { 'Content-Type': 'application/json' } });

capi.interceptors.request.use((config) => {
  const token = customerSession.access();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string> | null = null;

/** Exchanges the stored refresh token for new tokens, keeping the active agency. */
export const refreshCustomerSession = async (): Promise<string> => {
  const refreshToken = customerSession.refresh();
  if (!refreshToken) throw new Error('No session');
  const linkId = customerSession.link();
  const res = await axios.post(`${API_BASE_URL}/v1/customer/auth/refresh`, { refreshToken, ...(linkId ? { linkId } : {}) });
  const data = res.data.data as { tokens: { accessToken: string; refreshToken: string }; activeLinkId: string | null };
  customerSession.save(data.tokens, data.activeLinkId);
  return data.tokens.accessToken;
};

const PUBLIC = ['/customer/login', '/customer/forgot-password', '/customer/invite', '/app-invite'];

capi.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<{ code?: string; message?: string }>) => {
    if (typeof Blob !== 'undefined' && error.response?.data instanceof Blob) {
      const text = await error.response.data.text().catch(() => '');
      try {
        error.response.data = JSON.parse(text);
      } catch {
        error.response.data = {};
      }
    }
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const onPublic = PUBLIC.some((p) => path.startsWith(p));

    if (status === 401 && original && !original._retry && !original.url?.includes('/auth/')) {
      if (code === 'TOKEN_EXPIRED' && customerSession.refresh()) {
        original._retry = true;
        try {
          refreshing ??= refreshCustomerSession().finally(() => (refreshing = null));
          const token = await refreshing;
          original.headers.Authorization = `Bearer ${token}`;
          return capi(original);
        } catch {
          /* falls through to sign-out */
        }
      }
      customerSession.clear();
      if (!onPublic && typeof window !== 'undefined') window.location.href = `/customer/login?next=${encodeURIComponent(path)}`;
    }
    return Promise.reject(error);
  },
);

/** Where to go after sign-in: only paths inside the customer website (never an outside address). */
export const safeNext = (next: string | null) => (next && /^\/(customer|app-invite)(\/|$|\?)/.test(next) ? next : '/customer');

/** `data` of a `{ success, message, data }` response. */
export const unwrap = <T>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

/** A list endpoint with `meta` (page / total). */
export const unwrapPage = <T>(p: Promise<{ data: { data: T[]; meta?: { total?: number; totalPages?: number; page?: number } } }>) =>
  p.then((r) => ({ items: r.data.data ?? [], total: r.data.meta?.total ?? r.data.data?.length ?? 0, totalPages: r.data.meta?.totalPages ?? 1 }));

/**
 * Opens a protected file (policy PDF, vault document) in a new tab, or downloads it. A file opened
 * before in this tab is only revalidated (lib/documentCache.ts).
 */
export const openCustomerFile = async (url: string, opts: { download?: boolean; fileName?: string; params?: Record<string, unknown> } = {}) => {
  // Open the tab first (inside the click) so pop-up blockers allow it; fill it when the file arrives.
  const tab = opts.download ? null : openPendingTab();
  try {
    // disposition stays in the request: the backend checks it (a share may allow viewing only) and logs it.
    const blob = await fetchDocument(capi, url, { params: { disposition: opts.download ? 'attachment' : 'inline', ...opts.params }, scope: `customer:${customerSession.link() ?? ''}` });
    showOrSave(blob, opts.fileName ?? 'document', tab, !!opts.download);
  } catch (e) {
    tab?.close();
    throw e;
  }
};
