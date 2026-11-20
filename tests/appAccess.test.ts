/**
 * Customer app access panel rules (src/lib/appAccess.ts): which state is shown and which actions are
 * offered. Plain functions, no browser.
 * Run (from this folder): ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/appAccess.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppAccess, AppInvitation, appAccessErrorMessage, appAccessView, languageLabel } from '../src/lib/appAccess';

const invitation = (over: Partial<AppInvitation> = {}): AppInvitation => ({
  id: 'i1',
  channel: 'email',
  destinationHint: 'p***@e***.com',
  language: 'gu',
  status: 'PENDING',
  expiresAt: '2026-11-21T10:00:00.000Z',
  deliveryStatus: 'SENT',
  createdAt: '2026-11-18T10:00:00.000Z',
  acceptedAt: null,
  revokedAt: null,
  ...over,
});
const access = (over: Partial<AppAccess> = {}): AppAccess => ({
  customerId: 'c1',
  canInvite: true,
  inviteBlockedReason: null,
  destinationHint: 'p***@e***.com',
  link: null,
  invitations: [],
  ...over,
});

test('not invited: only "invite" is offered to someone with customers.appInvite', () => {
  const v = appAccessView(access(), true);
  assert.equal(v.state, 'not_invited');
  assert.deepEqual(v.actions, { invite: true, resend: false, revokeInvitation: false, revokeAccess: false });
});

test('without customers.appInvite nothing can be changed (status is still shown)', () => {
  for (const a of [access(), access({ invitations: [invitation()] }), access({ link: { id: 'l', status: 'active', linkedAt: '2026-11-18', lastUsedAt: null }, canInvite: false, inviteBlockedReason: 'ALREADY_LINKED' })]) {
    const v = appAccessView(a, false);
    assert.deepEqual(v.actions, { invite: false, resend: false, revokeInvitation: false, revokeAccess: false });
  }
});

test('pending invitation: resend and revoke invitation, not a second "invite"', () => {
  const v = appAccessView(access({ invitations: [invitation(), invitation({ id: 'old', status: 'REVOKED' })] }), true);
  assert.equal(v.state, 'pending');
  assert.equal(v.pending?.id, 'i1');
  assert.deepEqual(v.actions, { invite: false, resend: true, revokeInvitation: true, revokeAccess: false });
  assert.equal(v.hint, null);
});

test('an undelivered invitation is pointed out', () => {
  const v = appAccessView(access({ invitations: [invitation({ deliveryStatus: 'FAILED' })] }), true);
  assert.match(v.hint ?? '', /could not be delivered/);
});

test('linked: only revoke access; no invitation can be sent', () => {
  const v = appAccessView(access({ canInvite: false, inviteBlockedReason: 'ALREADY_LINKED', link: { id: 'l', status: 'active', linkedAt: '2026-11-18', lastUsedAt: '2026-11-19' }, invitations: [invitation({ status: 'ACCEPTED' })] }), true);
  assert.equal(v.state, 'linked');
  assert.deepEqual(v.actions, { invite: false, resend: false, revokeInvitation: false, revokeAccess: true });
});

test('no full email: explains how to fix it, nothing to send', () => {
  const v = appAccessView(access({ canInvite: false, inviteBlockedReason: 'CUSTOMER_EMAIL_REQUIRED', destinationHint: null }), true);
  assert.equal(v.state, 'needs_email');
  assert.equal(v.actions.invite, false);
  assert.match(v.hint ?? '', /full email address/);
});

test('expired invitations do not count as pending', () => {
  const v = appAccessView(access({ invitations: [invitation({ status: 'EXPIRED' })] }), true);
  assert.equal(v.state, 'not_invited');
  assert.equal(v.actions.invite, true);
});

test('error codes become clear staff messages; unknown codes keep the server message', () => {
  assert.match(appAccessErrorMessage('CUSTOMER_EMAIL_REQUIRED', 'x'), /no full email/);
  assert.match(appAccessErrorMessage('ALREADY_LINKED', 'x'), /already uses the app/);
  assert.equal(appAccessErrorMessage('SOMETHING_ELSE', 'Server said no'), 'Server said no');
  assert.equal(languageLabel('hi'), 'Hindi (हिन्दी)');
});
