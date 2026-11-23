/**
 * The allocation screen's arithmetic (src/lib/commissions.ts). Plain functions, no browser.
 * Run (from this folder): npx tsx --test tests/commissions.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPORTS, SETTLEMENT_TONE, autoAllocate, checkAllocation, primaryExport, signedPaise } from '../src/lib/commissions';

const rows = [
  { commissionId: 'a', remainingPaise: 300_000 },
  { commissionId: 'b', remainingPaise: 300_000 },
];

test('lump sum: 5,000 across two policies of 3,000 leaves B partly settled', () => {
  const inputs = autoAllocate(500_000, rows);
  assert.deepEqual(inputs, { a: '3000.00', b: '2000.00' });
  const c = checkAllocation(500_000, rows, inputs);
  assert.equal(c.valid, true);
  assert.equal(c.allocatedPaise, 500_000);
  assert.equal(c.remainingPaise, 0);
});

test('automatic fill never exceeds a balance; extra money stays unallocated', () => {
  const inputs = autoAllocate(700_000, rows);
  assert.deepEqual(inputs, { a: '3000.00', b: '3000.00' });
  assert.equal(checkAllocation(700_000, rows, inputs).remainingPaise, 100_000);
  assert.deepEqual(autoAllocate(0, rows), {});
});

test('nothing typed: valid and fully unallocated (a payment can be saved without allocation)', () => {
  const c = checkAllocation(100_000, rows, {});
  assert.equal(c.valid, true);
  assert.deepEqual(c.items, []);
  assert.equal(c.remainingPaise, 100_000);
});

test('validation: above the balance, above the payment, zero, negative and over 2 decimals', () => {
  assert.equal(checkAllocation(900_000, rows, { a: '3000.01' }).errors.a, 'More than the balance.');
  const over = checkAllocation(100_000, rows, { a: '1000', b: '500' });
  assert.equal(over.valid, false);
  assert.equal(over.overPaise, 50_000);
  for (const bad of ['0', '-5', 'abc', '10.555']) assert.equal(checkAllocation(900_000, rows, { a: bad }).valid, false, bad);
});

test('amounts stay exact in paise', () => {
  const c = checkAllocation(30, [{ commissionId: 'a', remainingPaise: 30 }], { a: '0.30' });
  assert.equal(c.valid, true);
  assert.equal(c.allocatedPaise, 30);
});

test('adjustments: signed amounts only', () => {
  assert.equal(signedPaise('500'), 50_000);
  assert.equal(signedPaise('-12.50'), -1250);
  assert.equal(signedPaise('+1'), 100);
  for (const bad of ['', 'abc', '1.234', '--5']) assert.equal(signedPaise(bad), null, bad);
});

test('every status has a colour, and agency-only exports are marked', () => {
  for (const s of ['Pending', 'Partially Settled', 'Settled', 'On Hold', 'Cancelled', 'Paid Earlier', 'Payable', 'Partially Paid', 'Paid', 'Unallocated', 'Partially Allocated', 'Fully Allocated', 'Reversed'] as const) assert.ok(SETTLEMENT_TONE[s], s);
  assert.deepEqual(EXPORTS.filter((e) => e.agency).map((e) => e.value), ['agency-received', 'agency-outstanding']);
});

test('the Export button downloads what is on screen', () => {
  assert.equal(primaryExport('policies'), 'policies');
  assert.equal(primaryExport('payments'), 'payments');
  assert.equal(primaryExport('agents'), 'by-agent');
  for (const v of ['policies', 'payments', 'agents'] as const) assert.ok(EXPORTS.some((e) => e.value === primaryExport(v)));
});
