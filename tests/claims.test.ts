/**
 * Claim rules used on Customer 360 / Policy 360 (src/lib/claims.ts), and that they match the server.
 * Run: ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/claims.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAIM_STATUSES, CLAIM_TRANSITIONS, DECISION_STATUSES, claimFormErrors, isOpenClaim, statusChoices } from '../src/lib/claims';
import { CLAIM_STATUSES as SERVER_STATUSES, CLAIM_TRANSITIONS as SERVER_TRANSITIONS } from '../../Insuraa-lite-backend/src/modules/tenant/claims/claim.model';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// claim.service loads the server's configuration, so its decision list is read from the source.
const serviceSource = readFileSync(join(__dirname, '../../Insuraa-lite-backend/src/modules/tenant/claims/claim.service.ts'), 'utf8');
const SERVER_DECISIONS = JSON.parse(serviceSource.match(/DECISION_STATUSES[^=]*=\s*(\[[^\]]*\])/)![1].replace(/'/g, '"')) as string[];

const perms = (...p: string[]) => (x: string) => p.includes(x);
const inr = (paise: number) => `₹${paise / 100}`;
const policy = { startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-31T00:00:00.000Z', sumInsuredPaise: 500000_00 };

test('statuses, transitions and decisions are the same as on the server', () => {
  assert.deepEqual([...CLAIM_STATUSES], [...SERVER_STATUSES]);
  assert.deepEqual(CLAIM_TRANSITIONS, SERVER_TRANSITIONS);
  assert.deepEqual([...DECISION_STATUSES], [...SERVER_DECISIONS]);
});

test('without claims.update no status change is offered', () => {
  for (const s of CLAIM_STATUSES) assert.deepEqual(statusChoices(s, perms('claims.read', 'claims.decide')), []);
});

test('claims.update without claims.decide cannot approve, reject or settle', () => {
  const can = perms('claims.update');
  assert.deepEqual(statusChoices('Submitted', can), ['UnderReview', 'Closed']);
  assert.deepEqual(statusChoices('UnderReview', can), ['Closed']);
  assert.deepEqual(statusChoices('Approved', can), ['Closed']);
});

test('claims.decide adds the decisions, following the transitions only', () => {
  const can = perms('claims.update', 'claims.decide');
  assert.deepEqual(statusChoices('Submitted', can), ['UnderReview', 'Rejected', 'Closed']);
  assert.deepEqual(statusChoices('UnderReview', can), ['Approved', 'Rejected', 'Closed']);
  assert.deepEqual(statusChoices('Approved', can), ['Settled', 'Closed']);
  assert.deepEqual(statusChoices('Closed', can), []);
});

test('open claims are the ones still being worked on', () => {
  assert.deepEqual(CLAIM_STATUSES.filter(isOpenClaim), ['Submitted', 'UnderReview', 'Approved']);
});

test('a valid claim has no form errors', () => {
  const e = claimFormErrors({ policyId: 'p1', incidentDate: '2026-03-10', amountPaise: 25000_00, description: 'Hospitalised after an accident' }, policy, '2026-06-01', inr);
  assert.ok(Object.values(e).every((x) => x === undefined), JSON.stringify(e));
});

test('form errors: missing policy, future or out-of-period date, amount above cover, short description', () => {
  assert.equal(claimFormErrors({ policyId: '', incidentDate: '2026-03-10', amountPaise: 1, description: 'Accident' }, policy, '2026-06-01', inr).policyId, 'Choose the policy.');
  assert.equal(claimFormErrors({ policyId: 'p', incidentDate: '2026-07-01', amountPaise: 1, description: 'Accident' }, policy, '2026-06-01', inr).incidentDate, 'The incident date cannot be in the future.');
  assert.equal(claimFormErrors({ policyId: 'p', incidentDate: '2025-12-31', amountPaise: 1, description: 'Accident' }, policy, '2026-06-01', inr).incidentDate, 'The incident date must be within the policy period.');
  assert.match(claimFormErrors({ policyId: 'p', incidentDate: '2026-03-10', amountPaise: 500000_01, description: 'Accident' }, policy, '2026-06-01', inr).amount!, /cannot exceed the sum insured/);
  assert.equal(claimFormErrors({ policyId: 'p', incidentDate: '2026-03-10', amountPaise: null, description: 'Accident' }, policy, '2026-06-01', inr).amount, 'Enter the claimed amount.');
  assert.match(claimFormErrors({ policyId: 'p', incidentDate: '2026-03-10', amountPaise: 1, description: ' ab ' }, policy, '2026-06-01', inr).description!, /at least 5/);
});

test('editing a claim does not ask for the policy again', () => {
  assert.equal(claimFormErrors({ policyId: '', incidentDate: '2026-03-10', amountPaise: 1, description: 'Accident' }, policy, '2026-06-01', inr, true).policyId, undefined);
});
