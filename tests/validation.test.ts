/**
 * Shared field rules (src/lib/validation.ts), page access (src/lib/access.ts) and the Health default
 * of a new policy. Plain functions, no browser.
 * Run (from this folder): npx tsx --test tests/validation.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_FORMATS, indianMobile, isEmail, isMobileOrMasked } from '../src/lib/validation';
import { canOpenPage, roleGroup, roleLabel } from '../src/lib/access';
import { emptyPolicyForm, newPolicyForm, toPolicyRequest, validatePolicyForm } from '../src/lib/policyForm';
import type { Permission } from '../src/types';

test('mobile: 10 digits starting 6-9, with +91 / 0 accepted', () => {
  for (const ok of ['9876543210', '+91 98765 43210', '098765-43210']) assert.equal(indianMobile(ok), ok.includes('9876') ? '9876543210' : null);
  for (const bad of ['12345', '1234567890', '98765432101', 'abcdefghij', '98765x3210']) assert.equal(indianMobile(bad), null, bad);
});

test('mobile: typing can never go past 10 digits or include letters', () => {
  const { clean } = FIELD_FORMATS.mobile;
  assert.equal(clean('98765432109999'), '9876543210');
  assert.equal(clean('98a76-5 43210'), '9876543210');
  assert.equal(clean('+91 9876543210'), '9876543210');
  assert.equal(clean('09876543210'), '9876543210');
  assert.equal(clean('9198765432'), '9198765432', 'a number that starts with 91 is kept');
});

test('masked mobile from a PDF is accepted only with 4 visible digits', () => {
  assert.ok(isMobileOrMasked('XXXXXX5365'));
  assert.ok(isMobileOrMasked('98XXXXXX05'));
  assert.ok(!isMobileOrMasked('XXXXXXXX65'));
  assert.equal(FIELD_FORMATS.mobileMasked.clean('xxxxxx5365'), 'xxxxxx5365');
});

test('email, pincode, PAN and Aadhaar', () => {
  assert.ok(isEmail(' name@example.co.in '));
  for (const bad of ['meet', 'a@b', 'a b@c.com', 'a@b.c']) assert.ok(!isEmail(bad), bad);
  assert.ok(FIELD_FORMATS.pincode.valid('380001'));
  assert.ok(!FIELD_FORMATS.pincode.valid('012345'));
  assert.equal(FIELD_FORMATS.pincode.clean('38a0001999'), '380001');
  assert.equal(FIELD_FORMATS.pan.clean('abcde1234f9'), 'ABCDE1234F');
  assert.ok(FIELD_FORMATS.pan.valid('ABCDE1234F'));
  assert.ok(!FIELD_FORMATS.pan.valid('ABCDE12345'));
  assert.equal(FIELD_FORMATS.aadhaar.clean('1234 5678 9012 34'), '123456789012');
  assert.ok(!FIELD_FORMATS.aadhaar.valid('12345'));
});

test('a new policy starts on Health and sends Health; PDFs and edits are not defaulted', () => {
  const f = newPolicyForm();
  assert.equal(f.type, 'Health');
  assert.equal(emptyPolicyForm().type, '', 'prefill and edit start from their own type');
  assert.ok(!('type' in validatePolicyForm(f, { isNew: true })), 'no "choose a type" error');
  assert.equal(toPolicyRequest({ ...f, policyNumber: 'H-1', premium: '100', sumInsured: '1000', startDate: '2026-01-01', endDate: '2027-01-01' }, 'c1').type, 'Health');
  assert.equal(toPolicyRequest({ ...f, type: 'Motor', policyNumber: 'M-1', premium: '100', sumInsured: '1000', startDate: '2026-01-01', endDate: '2027-01-01' }, 'c1').type, 'Motor', 'the user can still change it');
});

test('roles shown as Admin, Staff or Agent', () => {
  assert.deepEqual((['owner', 'admin', 'manager', 'staff', 'viewer', 'agent'] as const).map(roleGroup), ['admin', 'admin', 'staff', 'staff', 'staff', 'agent']);
  assert.equal(roleLabel('owner'), 'Admin (owner)');
  assert.equal(roleLabel('manager'), 'Staff');
});

test('pages follow the member’s permissions', () => {
  const holds = (...list: Permission[]) => (p: Permission) => list.includes(p);
  assert.ok(canOpenPage('/policies', 'staff', holds('policies.read')));
  assert.ok(!canOpenPage('/policies/new', 'staff', holds('policies.read')));
  assert.ok(!canOpenPage('/policies/abc/edit', 'staff', holds('policies.read')));
  assert.ok(!canOpenPage('/billing', 'staff', holds('policies.read')));
  assert.ok(!canOpenPage('/insurers', 'agent', holds('policies.create')));
  assert.ok(canOpenPage('/dashboard', 'staff', holds()));
  assert.ok(canOpenPage('/settings', 'staff', holds()));
});
