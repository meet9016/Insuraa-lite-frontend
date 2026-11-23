/**
 * Exports through the shared API client (src/lib/api.ts): a file download whose session expired
 * refreshes and retries instead of signing the user out, and a refused download shows the backend's
 * message. No browser or server: Axios adapters answer the requests.
 * Run (from this folder): npx tsx --test tests/exportSession.test.ts
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

const memory = new Map<string, string>();
const location = { pathname: '/policies', href: 'http://localhost/policies', reload: () => undefined };
Object.assign(globalThis, {
  window: {
    location,
    sessionStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) },
    localStorage: { removeItem: () => undefined },
    dispatchEvent: () => true,
  },
});

const fail = (config: InternalAxiosRequestConfig, status: number, body: unknown) => {
  const data = new Blob([JSON.stringify(body)], { type: 'application/json' });
  const response = { data, status, statusText: '', headers: {}, config };
  return Promise.reject(new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response));
};

beforeEach(() => {
  memory.clear();
  memory.set('insuraa_tab_token', 'old-token');
  memory.set('insuraa_tab_tenant', 'tenant-1');
  location.href = 'http://localhost/policies';
});

test('an expired session during an export refreshes, retries and stays signed in', async () => {
  const { default: api } = await import('../src/lib/api');
  const seen: string[] = [];
  api.defaults.adapter = async (config) => {
    seen.push(String(config.headers.Authorization));
    if (seen.length === 1) return fail(config, 401, { code: 'TOKEN_EXPIRED', message: 'Expired' });
    return { data: new Blob(['a,b']), status: 200, statusText: 'OK', headers: {}, config };
  };
  axios.defaults.adapter = async (config) => ({ data: { data: { next: 'app', tokens: { accessToken: 'new-token' }, tenant: { id: 'tenant-1' } } }, status: 200, statusText: 'OK', headers: {}, config });
  const res = await api.get('/v1/app/policies/export', { responseType: 'blob' });
  assert.equal(res.status, 200);
  assert.deepEqual(seen, ['Bearer old-token', 'Bearer new-token']);
  assert.equal(memory.get('insuraa_tab_token'), 'new-token', 'still signed in');
  assert.equal(location.href, 'http://localhost/policies', 'not sent to the login page');
});

test('a refused export shows the backend’s message, and keeps the session', async () => {
  const { default: api, getErrorMessage, getErrorCode } = await import('../src/lib/api');
  api.defaults.adapter = async (config) => fail(config, 403, { code: 'PERMISSION_REQUIRED', message: 'You do not have access to this export.' });
  await assert.rejects(api.get('/v1/app/policies/export', { responseType: 'blob' }), (err) => {
    assert.equal(getErrorCode(err), 'PERMISSION_REQUIRED');
    assert.equal(getErrorMessage(err), 'You do not have access to this export.');
    return true;
  });
  assert.equal(memory.get('insuraa_tab_token'), 'old-token');
});

test('a failure that is not JSON still gives a safe error', async () => {
  const { default: api, getErrorMessage } = await import('../src/lib/api');
  api.defaults.adapter = async (config) => {
    const response = { data: new Blob(['<html>Bad gateway</html>']), status: 502, statusText: '', headers: {}, config };
    return Promise.reject(new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, response));
  };
  await assert.rejects(api.get('/v1/app/reports/x/export', { responseType: 'blob' }), (err) => {
    assert.ok(!getErrorMessage(err).includes('<html>'));
    return true;
  });
});
