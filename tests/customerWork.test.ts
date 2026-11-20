/**
 * Staff helpers for the Insuraa Customer app features (src/lib/customerWork.ts).
 * Run: ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/customerWork.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalPermission, formatBytes, nextStatuses, requestChanges } from '../src/lib/customerWork';

test('profile change rows show current -> proposed, including address parts', () => {
  const rows = requestChanges({ type: 'profile_update', payload: { email: 'new@x.in', address: { city: 'Surat' } }, current: { email: 'old@x.in', address: { city: 'Ahmedabad' } } });
  assert.deepEqual(rows, [
    { label: 'Email', from: 'old@x.in', to: 'new@x.in' },
    { label: 'City', from: 'Ahmedabad', to: 'Surat' },
  ]);
});

test('family requests are described for review', () => {
  assert.deepEqual(requestChanges({ type: 'family_add', payload: { name: 'Kavya', relationship: 'Daughter' }, current: null }), [
    { label: 'Name', from: null, to: 'Kavya' },
    { label: 'Relationship', from: null, to: 'Daughter' },
  ]);
  assert.deepEqual(requestChanges({ type: 'relationship_correction', payload: { relationship: 'Son' }, current: { name: 'Aarav', relationship: 'Brother' } }), [{ label: 'Relationship of Aarav', from: 'Brother', to: 'Son' }]);
  assert.equal(requestChanges({ type: 'family_remove', payload: {}, current: { name: 'Aarav' } })[0].to, 'Remove from the family group');
});

test('approval permission and claim-help status moves mirror the backend', () => {
  assert.equal(approvalPermission('profile_update'), 'customers.update');
  assert.equal(approvalPermission('family_add'), 'familyGroups.manage');
  assert.deepEqual(nextStatuses('InfoRequested'), ['InReview', 'ClaimRegistered', 'Closed']);
  assert.deepEqual(nextStatuses('Closed'), []);
  assert.deepEqual(nextStatuses('Cancelled'), []);
  assert.equal(formatBytes(2_621_440), '2.5 MB');
});
