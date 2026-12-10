/**
 * Google Drive settings wording and helpers (src/lib/driveStorage.ts), and that they match the server.
 * Run: ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/driveStorage.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accountState, blockedMessage, connectErrorMessage, formatStorage, STORAGE_BADGE } from '../src/lib/driveStorage';
import { FILE_CATEGORIES } from '../src/lib/crm';
import { FILE_CATEGORIES as SERVER_CATEGORIES } from '../../Insuraa-lite-backend/src/modules/tenant/customerFiles/customerFile.model';
import { PERMISSIONS } from '../../Insuraa-lite-backend/src/modules/platform/memberships/permissions';

const account = (over: Record<string, unknown> = {}) => ({
  email: 'agency@example.com',
  status: 'connected' as const,
  connectedAt: '2026-12-01T00:00:00Z',
  quota: { limit: 100, usage: 10, usageInDrive: 5, checkedAt: null, percentUsed: 10 },
  storageFull: false,
  lastError: null,
  warningLevel: null,
  ...over,
});

test('storage sizes read naturally', () => {
  assert.equal(formatStorage(512), '512 B');
  assert.equal(formatStorage(1536), '1.5 KB');
  assert.equal(formatStorage(15 * 1024 ** 3), '15 GB');
  assert.equal(formatStorage(2 * 1024 ** 4), '2 TB');
  assert.equal(formatStorage(null), '—');
});

test('account state: connected, warning, full, needs reconnecting', () => {
  assert.deepEqual(accountState(account()), { tone: 'success', label: 'Connected', detail: null });
  assert.equal(accountState(account({ warningLevel: 80 })).tone, 'warning');
  const full = accountState(account({ storageFull: true }));
  assert.equal(full.label, 'Storage full');
  assert.match(full.detail!, /never uses another Google account/);
  assert.match(full.detail!, /Insuraa server/);
  assert.equal(accountState(account({ status: 'needs_reconnect', storageFull: true })).label, 'Needs reconnecting');
});

test('every callback reason the server can send has a clear message', () => {
  const routes = readFileSync(join(__dirname, '../../Insuraa-lite-backend/src/modules/platform/storage/storageAccount.service.ts'), 'utf8');
  const codes = [...routes.matchAll(/refuse\('([A-Z_]+)'/g)].map((m) => m[1]);
  assert.ok(codes.length >= 4);
  const generic = connectErrorMessage('SOMETHING_ELSE');
  for (const c of [...codes, 'DRIVE_OAUTH_STATE_INVALID']) assert.notEqual(connectErrorMessage(c), generic, c);
  assert.ok(blockedMessage('DRIVE_COMPLIANCE_PENDING')!.includes('approval'));
  assert.equal(blockedMessage(null), null);
});

test('badges: server documents show nothing extra; the rest explain where the file is', () => {
  assert.equal(STORAGE_BADGE.server, null);
  assert.match(STORAGE_BADGE.copying!.hint, /Insuraa server/);
});

test('categories and the permission match the server', () => {
  assert.deepEqual([...FILE_CATEGORIES], [...SERVER_CATEGORIES]);
  assert.ok((PERMISSIONS as readonly string[]).includes('storage.manage'));
});

test('Drive errors from the server reach the person: "reconnect" is a word, not a system error code', async () => {
  const { toFriendlyError } = await import('../src/lib/errors');
  const server = readFileSync(join(__dirname, '../../Insuraa-lite-backend/src/modules/platform/storage/documentStorage.ts'), 'utf8');
  const notConnected = /const NOT_CONNECTED = "([^"]+)"/.exec(server)![1];
  const res = (status: number, message: string, code: string) => ({ isAxiosError: true, response: { status, data: { success: false, message, code } } });
  assert.equal(toFriendlyError(res(409, notConnected, 'DRIVE_ACCESS_REVOKED')).message, notConnected);
  assert.equal(toFriendlyError(res(409, 'Reconnect Google Drive in Settings.', 'X')).message, 'Reconnect Google Drive in Settings.');
  // Real system errors are still hidden.
  assert.notEqual(toFriendlyError(res(409, 'read ECONNRESET', 'X')).message, 'read ECONNRESET');
  assert.notEqual(toFriendlyError(res(404, 'getaddrinfo ENOTFOUND www.googleapis.com', 'X')).message, 'getaddrinfo ENOTFOUND www.googleapis.com');
});
