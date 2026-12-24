/**
 * Shared Axios client for the backend (NEXT_PUBLIC_API_URL).
 *
 * Session storage model (per browser TAB):
 * - The 15-minute access token and the organization this tab shows live in sessionStorage, so two
 *   tabs can work in two organizations at once without overwriting each other.
 * - The refresh token is only an httpOnly cookie set by the backend; JavaScript never sees it.
 * - Every request sends X-Tenant-Id = this tab's organization. The backend refuses a request whose
 *   token belongs to another organization (409 TENANT_MISMATCH) instead of saving into the wrong one.
 *
 * Interceptors:
 * - A failed file download arrives as a Blob: it is read first, so every rule below sees its code.
 * - 401 TOKEN_EXPIRED: refresh once via the cookie (shared by parallel requests) and retry.
 * - Other 401: clear this tab's session and go to /login.
 * - 409 TENANT_MISMATCH / 428 TENANT_HEADER_REQUIRED: tell the user and reload; nothing was saved.
 * - 403 PASSWORD_CHANGE_REQUIRED: go to /change-password.
 * - 402 TRIAL_EXPIRED / 403 ACCOUNT_SUSPENDED / 403 ACCOUNT_CLOSED: the whole company is blocked;
 *   this tab's session is cleared and /account-paused shows the backend's message.
 * Also exports the storage helpers and getErrorMessage()/getErrorCode() for forms.
 */
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { friendlyMessage, logErrorForDevelopers } from './errors';
import { clearDocumentCache } from './documentCache';
import { flash } from './flash';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const TOKEN_KEY = 'insuraa_tab_token';
const TENANT_KEY = 'insuraa_tab_tenant';
export const SESSION_KEY = 'insuraa_tab_session';
const LEGACY_KEYS = ['insuraa_token', 'insuraa_refresh_token', 'insuraa_user'];

const store = () => (typeof window === 'undefined' ? null : window.sessionStorage);

/** Removes tokens stored by older versions of the app in localStorage. */
export const clearLegacyStorage = () => {
  if (typeof window === 'undefined') return;
  for (const k of LEGACY_KEYS) window.localStorage.removeItem(k);
};

export const getTabToken = () => store()?.getItem(TOKEN_KEY) ?? null;
export const getTabTenant = () => store()?.getItem(TENANT_KEY) ?? null;

/** Saves this tab's access token and the organization it is bound to. */
export const saveTabSession = (accessToken: string, tenantId: string) => {
  // Documents opened for another organization are never kept across a switch.
  if (getTabTenant() !== tenantId) clearDocumentCache();
  store()?.setItem(TOKEN_KEY, accessToken);
  store()?.setItem(TENANT_KEY, tenantId);
};

export const clearSession = () => {
  clearDocumentCache();
  store()?.removeItem(TOKEN_KEY);
  store()?.removeItem(TENANT_KEY);
  store()?.removeItem(SESSION_KEY);
  clearLegacyStorage();
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getTabToken();
  const tenant = getTabTenant();
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`;
  if (tenant && config.headers) config.headers['X-Tenant-Id'] = tenant;
  return config;
});

export type RefreshResult =
  | { next: 'app'; tokens: { accessToken: string }; tenant: { id: string } }
  | { next: 'select_tenant'; selectionToken: string; workspaces: unknown[] };

/** Why the last refresh failed (backend code and message), e.g. TRIAL_EXPIRED for this tab's company. */
let lastRefreshError: { code?: string; message?: string } | null = null;

/** Uses the httpOnly refresh cookie. With a tenant: a new token for that organization. */
export const refreshWithCookie = async (tenantId?: string | null): Promise<RefreshResult | null> => {
  lastRefreshError = null;
  try {
    const res = await axios.post(
      `${API_BASE_URL}/v1/auth/refresh`,
      tenantId ? { tenantId } : {},
      { withCredentials: true, headers: { 'X-CSRF-Protection': '1' } }
    );
    return res.data.data as RefreshResult;
  } catch (err) {
    lastRefreshError = (err as AxiosError<{ code?: string; message?: string }>)?.response?.data ?? null;
    return null;
  }
};

let refreshing: Promise<string | null> | null = null;

const refreshAccessToken = async (): Promise<string | null> => {
  const tenant = getTabTenant();
  if (!tenant) return null;
  const result = await refreshWithCookie(tenant);
  if (result?.next !== 'app') return null;
  saveTabSession(result.tokens.accessToken, result.tenant.id);
  return result.tokens.accessToken;
};

// The customer website (/customer, /app-invite) has its own session (lib/customerApi.ts): a failed
// staff call there must never send the customer to the staff /login.
// ('/customer/' with the slash: the staff page '/customers' is NOT public.)
const PUBLIC_PATHS = ['/login', '/register', '/invite', '/forgot-password', '/reset-password', '/account-paused', '/customer/', '/app-invite/'];

/** Codes meaning the company itself is blocked (not this one request). */
export const BLOCKED_CODES = ['TRIAL_EXPIRED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_CLOSED'];
export const BLOCKED_MESSAGE_KEY = 'insuraa_blocked_message';

api.interceptors.response.use(
  (response) => response,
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
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const onPublicPage = PUBLIC_PATHS.some((p) => path.startsWith(p)) || path === '/' || path === '/customer';
    const status = error.response?.status;
    const code = error.response?.data?.code;

    if (status === 401 && original && !original._retry && !onPublicPage) {
      if (code === 'TOKEN_EXPIRED') {
        original._retry = true;
        refreshing ??= refreshAccessToken().finally(() => (refreshing = null));
        const token = await refreshing;
        if (token) {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        }
      }
      clearSession();
      // This tab's company is blocked (e.g. its trial ended): show why. The device stays signed in
      // (the backend did not touch the refresh cookie), so the person's other companies still work.
      const blocked = lastRefreshError?.code && BLOCKED_CODES.includes(lastRefreshError.code) ? lastRefreshError : null;
      if (blocked) window.sessionStorage.setItem(BLOCKED_MESSAGE_KEY, JSON.stringify({ code: blocked.code, message: blocked.message ?? '' }));
      else flash('warning', 'Your session has expired. Please sign in again.');
      window.location.href = blocked ? '/account-paused' : '/login';
    }

    if ((status === 409 && code === 'TENANT_MISMATCH') || (status === 428 && code === 'TENANT_HEADER_REQUIRED')) {
      if (typeof window !== 'undefined') {
        // Shown as a toast after the reload (lib/flash.ts), instead of a blocking browser alert.
        flash('warning', 'This tab was showing a different organization, so nothing was saved. The page was reloaded; please try again.');
        window.location.reload();
      }
    }

    if (status === 403 && code === 'PASSWORD_CHANGE_REQUIRED' && !path.startsWith('/change-password')) {
      window.location.href = '/change-password';
    }

    if (code && BLOCKED_CODES.includes(code) && !onPublicPage && typeof window !== 'undefined') {
      const message = (error.response?.data as { message?: string } | undefined)?.message ?? '';
      window.sessionStorage.setItem(BLOCKED_MESSAGE_KEY, JSON.stringify({ code, message }));
      clearSession();
      window.location.href = '/account-paused';
    }

    return Promise.reject(error);
  }
);

/**
 * A short, safe sentence for this error (lib/errors.ts): the backend's own wording when it is meant
 * for people, standard wording for connection, timeout, permission and server errors, `fallback`
 * when nothing more specific is known. Raw detail is logged to the console outside production.
 */
export const getErrorMessage = (err: unknown, fallback = 'Something went wrong. Please try again.'): string => {
  logErrorForDevelopers(err);
  return friendlyMessage(err, fallback);
};

/** The backend's machine-readable error code, e.g. PLAN_LIMIT_REACHED. */
export const getErrorCode = (err: unknown): string | undefined => (err as AxiosError<{ code?: string }>)?.response?.data?.code;

export default api;
