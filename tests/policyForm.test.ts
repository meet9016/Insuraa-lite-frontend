/**
 * Policy form logic (src/lib/policyForm.ts): prefill from an AI extraction, editing, checks and the
 * request sent to POST /v1/app/policies. Plain functions, no browser.
 * Run (from this folder): ../Insuraa-lite-backend/node_modules/.bin/tsx --test tests/policyForm.test.ts
 * (the client app has no test runner of its own; the backend's tsx is used, nothing is installed).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_TYPES, addYearsMinusDay, indianMobile, visibleDigits, appliesTo, fromPolicy, fromPrefill, premiumMismatch, toPolicyRequest, validatePolicyForm } from '../src/lib/policyForm';
import type { Policy, PolicyPrefill } from '../src/types';

const healthPrefill = (): PolicyPrefill => ({
  prefill: {
    type: 'Health',
    customerName: 'Mr Sample Holder',
    customerMobile: '',
    customerEmail: 'holder@example.com',
    customerAddress: '12 Sample Road',
    insurer: 'CARE HEALTH INSURANCE LIMITED',
    planName: 'Care Supreme',
    insuranceCompanyId: 'c1',
    companyPlanId: 'p1',
    policyNumber: '58460089',
    premiumFrequency: 'Single',
    planType: 'Fresh',
    policyTermYears: 1,
    premiumTermYears: '',
    startDate: '2025-09-05',
    endDate: '2026-09-04',
    sumInsured: 1000000,
    netPremium: 29759.57,
    gstAmount: 5356.43,
    gstPercent: 18,
    premium: 35116,
    customerPaymentMode: 'Online',
    details: { health_cover_type: 'Single', insured_members: 'Sample Holder' },
    notes: '',
  },
  fields: { customerMobile: { status: 'MASKED', original: 'XXXXXXXX5365' } },
  matches: { customers: [], insurer: { extractedName: 'CARE HEALTH INSURANCE LIMITED', matchedId: 'c1', candidates: [] }, plan: { extractedName: 'Care Supreme', matchedId: 'p1', candidates: [] } },
});

test('prefill: the form starts with the PDF values; no existing customer is chosen; new customer when none matches', () => {
  const f = fromPrefill(healthPrefill());
  assert.equal(f.type, 'Health');
  assert.equal(f.policyNumber, '58460089');
  assert.equal(f.premiumFrequency, 'Single');
  assert.equal(f.customerPaymentMode, 'Online');
  assert.equal(f.insuranceCompanyId, 'c1');
  assert.equal(f.details.health_cover_type, 'Single');
  assert.equal(f.customerId, '', 'never chosen for the user');
  assert.equal(f.customerMode, 'new');
  assert.equal(f.newCustomer.name, 'Mr Sample Holder');
  assert.equal(f.newCustomer.phone, '', 'masked mobile not prefilled');
  const withMatch = healthPrefill();
  withMatch.matches.customers = [{ id: 'k1', name: 'Sample Holder', email: 'holder@example.com', phone: '9000000000', reasons: ['same email'] }];
  const g = fromPrefill(withMatch);
  assert.equal(g.customerMode, 'existing');
  assert.equal(g.customerId, '', 'suggested, not selected');
});

test('checks: required fields, masked mobile must be entered, terms 1-100, end after start', () => {
  const f = fromPrefill(healthPrefill());
  let e = validatePolicyForm(f);
  assert.ok(e['newCustomer.phone'], 'full mobile needed');
  assert.match(e['newCustomer.phone'], /ending in 5365/);
  assert.ok(!e['newCustomer.email'], 'email is optional');
  f.newCustomer.phone = '9876543210';
  assert.match(validatePolicyForm(f)['newCustomer.phone'], /doesn't match the PDF/, 'must end like the masked number');
  f.newCustomer.phone = '+91 98765 45365';
  e = validatePolicyForm(f);
  assert.deepEqual(Object.keys(e), []);
  f.policyTermYears = '101';
  f.endDate = '2025-09-01';
  f.policyNumber = '58 46';
  e = validatePolicyForm(f);
  assert.ok(e.policyTermYears && e.endDate && e.policyNumber);
  f.premiumTermYears = '0';
  assert.ok(!validatePolicyForm(f).premiumTermYears, 'premium term is ignored for Health');
  f.type = 'Life';
  assert.ok(validatePolicyForm(f).premiumTermYears, 'checked for Life');
});

test('request: fields that do not apply to the type are not sent; amounts in paise; extraction id included', () => {
  const f = fromPrefill(healthPrefill());
  f.newCustomer.phone = '9876543210';
  f.odPremium = '100';
  f.premiumTermYears = '5';
  const body = toPolicyRequest(f, 'cust1', 'job1');
  assert.equal(body.customerId, 'cust1');
  assert.equal(body.extractionJobId, 'job1');
  assert.equal(body.premiumPaise, 3511600);
  assert.equal(body.netPremiumPaise, 2975957);
  assert.equal(body.premiumFrequency, 'Single');
  assert.ok(!('odPremiumPaise' in body) && !('premiumTermYears' in body), 'Motor / Life fields not sent for Health');
  assert.deepEqual(body.details, { health_cover_type: 'Single', insured_members: 'Sample Holder' });
  f.type = 'Motor';
  f.sumInsured = '350000'; // a vehicle's IDV follows the sum insured
  f.details = { vehicle_value_idv: '300000', registration_number: ' GJ01AB1234 ' };
  const motor = toPolicyRequest(f, 'cust1');
  assert.equal(motor.odPremiumPaise, 10000);
  assert.deepEqual(motor.details, { vehicle_value_idv: 350000, registration_number: 'GJ01AB1234' });
  assert.ok(!('extractionJobId' in motor), 'manual entry has no extraction');
  assert.ok(appliesTo('maturityAmount', 'Life') && !appliesTo('maturityAmount', 'Health'));
});

test('dates and totals: end date convention; printed total vs parts', () => {
  assert.equal(addYearsMinusDay('2025-09-05', 1), '2026-09-04');
  assert.equal(addYearsMinusDay('2024-02-29', 1), '2025-02-27');
  const f = fromPrefill(healthPrefill());
  assert.equal(premiumMismatch(f), null, '29759.57 + 5356.43 = 35116');
  f.premium = '36000';
  assert.match(premiumMismatch(f)!, /total is ₹36,000/);
  f.type = 'Motor';
  f.netPremium = '';
  f.odPremium = '4000';
  f.tpPremium = '2000';
  f.gstAmount = '1080';
  f.addonPremium = '';
  f.premium = '7080';
  assert.equal(premiumMismatch(f), null, 'OD + TP + GST');
});

test('company and plan from the PDF not in the list: proposed as new, sent by name, added on save', () => {
  const p = healthPrefill();
  p.prefill.insuranceCompanyId = '';
  p.prefill.companyPlanId = '';
  p.prefill.newInsuranceCompany = 'Care Health Insurance Limited';
  p.prefill.newCompanyPlan = 'Care Supreme';
  const f = fromPrefill(p);
  assert.equal(f.newCompanyName, 'Care Health Insurance Limited');
  assert.equal(f.newPlanName, 'Care Supreme');
  f.newCustomer.phone = '9876543210';
  assert.ok(!validatePolicyForm(f).insuranceCompanyId, 'a new company counts as chosen');
  const body = toPolicyRequest(f, 'cust1', 'job1');
  assert.equal(body.newInsuranceCompany, 'Care Health Insurance Limited');
  assert.equal(body.newCompanyPlan, 'Care Supreme');
  assert.ok(!('insuranceCompanyId' in body) && !('companyPlanId' in body));
  f.newCompanyName = '';
  assert.ok(validatePolicyForm(f).insuranceCompanyId, 'no company at all');
  const matched = fromPrefill(healthPrefill());
  assert.equal(matched.newCompanyName, '', 'matched company: nothing new');
  assert.equal(toPolicyRequest(matched, 'c').insuranceCompanyId, 'c1');
});

test('Port plan type; stamp duty counted in the total; masked email not prefilled', () => {
  assert.deepEqual(PLAN_TYPES, ['Fresh', 'Renewal', 'Port']);
  const p = healthPrefill();
  p.prefill.customerEmail = '';
  p.fields.customerEmail = { status: 'MASKED', original: 'DXXXXXX2@GMAIL.COM' };
  p.prefill.planType = 'Port';
  const f = fromPrefill(p);
  assert.equal(f.newCustomer.email, '');
  assert.equal(f.planType, 'Port');
  f.netPremium = '36040';
  f.gstAmount = '0';
  f.stampDuty = '1';
  f.premium = '36041';
  assert.equal(premiumMismatch(f), null, '36,040 + 0 + stamp duty 1');
  f.premium = '36100';
  assert.match(premiumMismatch(f)!, /stamp duty/);
  assert.equal(toPolicyRequest(f, 'c').stampDutyPaise, 100);
});

test('mobile and email: 10-digit Indian mobile, masked digits must match, email optional but valid', () => {
  assert.equal(indianMobile('+91 98765 45365'), '9876545365');
  assert.equal(indianMobile('09876545365'), '9876545365');
  assert.equal(indianMobile('12345'), null);
  assert.equal(indianMobile('5876545365'), null, 'Indian mobiles start with 6-9');
  assert.equal(visibleDigits('XXXXXX5365'), '5365');
  assert.equal(visibleDigits('98******05'), '05');
  assert.equal(visibleDigits('9876545365'), '', 'not masked');
  const f = fromPrefill(healthPrefill());
  assert.equal(f.maskedMobile, 'XXXXXXXX5365');
  f.newCustomer.phone = '9876545365';
  f.newCustomer.email = '';
  assert.deepEqual(Object.keys(validatePolicyForm(f)), [], 'no email needed');
  f.newCustomer.email = 'DXXXXXX2@';
  assert.ok(validatePolicyForm(f)['newCustomer.email'], 'an entered email must be valid');
});

test('insured persons, add-ons, nominee, agent and issue date: prefilled, checked and sent', () => {
  const p = healthPrefill();
  Object.assign(p.prefill, {
    issueDate: '2025-09-07',
    customerDateOfBirth: '1965-09-19',
    customerGender: 'Male',
    nomineeName: 'SAMPLE NOMINEE',
    nomineeRelationship: 'Son',
    intermediaryName: 'Sample Broking',
    intermediaryCode: '20000001',
    intermediaryPhone: '+91-9000000001',
    insuredPersons: [{ name: 'Sample Holder', gender: '', dateOfBirth: '1965-09-19', age: 59, relationship: 'MEMBER' }],
    addons: [{ name: 'Care Shield', premium: '' }, { name: 'Care OPD', premium: 608 }],
  });
  const f = fromPrefill(p);
  assert.equal(f.newCustomer.dateOfBirth, '1965-09-19');
  assert.equal(f.newCustomer.gender, 'Male');
  assert.equal(f.insuredPersons[0].age, '59');
  assert.equal(f.addons[1].premium, '608');
  f.newCustomer.phone = '9876545365';
  assert.deepEqual(Object.keys(validatePolicyForm(f)), []);
  f.insuredPersons.push({ name: '', gender: 'Female', dateOfBirth: '', age: '', relationship: '' });
  assert.ok(validatePolicyForm(f)['insuredPersons.1'], 'a person needs a name');
  f.insuredPersons[1].name = 'Second';
  f.insuredPersons[1].age = '130';
  assert.match(validatePolicyForm(f)['insuredPersons.1'], /0 to 120/);
  f.insuredPersons.pop();
  f.commissionPercent = '120';
  assert.ok(validatePolicyForm(f).commissionPercent);
  f.commissionPercent = '15';
  f.referenceBy = 'Walk-in';
  const body = toPolicyRequest(f, 'c', 'job');
  assert.equal(body.issueDate, '2025-09-07');
  assert.deepEqual(body.insuredPersons, [{ name: 'Sample Holder', gender: null, dateOfBirth: '1965-09-19', age: 59, relationship: 'MEMBER' }]);
  assert.deepEqual(body.addons, [{ name: 'Care Shield', premiumPaise: null }, { name: 'Care OPD', premiumPaise: 60800 }]);
  assert.deepEqual(body.nominee, { name: 'SAMPLE NOMINEE', relationship: 'Son', dateOfBirth: null });
  assert.deepEqual(body.intermediary, { name: 'Sample Broking', code: '20000001', phone: '+91-9000000001' });
  assert.equal(body.commissionPercent, 15);
  assert.equal(body.referenceBy, 'Walk-in');
  const blank = toPolicyRequest(fromPrefill(healthPrefill()), 'c');
  assert.equal(blank.nominee, null);
  assert.deepEqual(blank.insuredPersons, []);
});

test('masked mobile kept as printed is accepted; editing keeps the customer number; saved policy back into the form', async () => {
  const p = healthPrefill();
  p.prefill.customerMobile = 'XXXXXXXX5365';
  const f = fromPrefill(p);
  assert.equal(f.newCustomer.phone, 'XXXXXXXX5365');
  assert.ok(!validatePolicyForm(f)['newCustomer.phone'], 'kept as printed: saved, completed later');
  f.newCustomer.phone = 'XXXX';
  assert.ok(validatePolicyForm(f)['newCustomer.phone'], 'anything else must be a full number');

  const { fromPolicy } = await import('../src/lib/policyForm');
  const policy = {
    _id: 'p1', policyNumber: '58460089', customerId: 'c1', type: 'Health', insurer: 'Care Health Insurance Limited', sumInsuredPaise: 100000000, premiumPaise: 3511600,
    premiumFrequency: 'Single', startDate: '2025-09-05T00:00:00.000Z', endDate: '2026-09-04T00:00:00.000Z', status: 'Expired', effectiveStatus: 'Expired',
    netPremiumPaise: 2975957, gstPaise: 535672, issueDate: '2025-09-07T00:00:00.000Z', insuredPersons: [{ name: 'Sample Holder', dateOfBirth: '1965-09-19T00:00:00.000Z', age: 59 }],
    addons: [{ name: 'Care OPD', premiumPaise: 60800 }], nominee: { name: 'N', relationship: 'Son' }, createdAt: '', updatedAt: '',
  } as any;
  const g = fromPolicy(policy, { _id: 'c1', name: 'Sample Holder', phone: '08012345', status: 'Active' } as any);
  assert.equal(g.premium, '35116');
  assert.equal(g.netPremium, '29759.57');
  assert.equal(g.issueDate, '2025-09-07');
  assert.equal(g.insuredPersons[0].dateOfBirth, '1965-09-19');
  assert.equal(g.addons[0].premium, '608');
  assert.ok(!validatePolicyForm(g)['newCustomer.phone'], 'the existing number is kept even if not a 10-digit mobile');
  const body = toPolicyRequest(g, 'c1');
  assert.equal(body.premiumPaise, 3511600, 'amounts round-trip exactly');
  const noAccess = fromPolicy(policy, null);
  assert.equal(noAccess.customerMode, 'existing');
  assert.equal(noAccess.customerId, 'c1');
});

test('premium split: net = plan premium + add-ons; total = net + GST + stamp duty (add-ons are inside net)', () => {
  const f = fromPrefill(healthPrefill());
  f.netPremium = '29759.57';
  f.basePremium = '26641.13';
  f.addonPremium = '3118.44';
  f.gstAmount = '5356.72';
  f.premium = '35116';
  assert.equal(premiumMismatch(f), null, 'rounded total, add-ons not counted twice');
  f.addonPremium = '3000';
  assert.match(premiumMismatch(f)!, /Plan premium \+ add-ons/);
  const body = toPolicyRequest({ ...f, addonPremium: '3118.44', customerPaymentPrinted: 'IPG' }, 'c');
  assert.equal(body.basePremiumPaise, 2664113);
  assert.equal(body.customerPaymentPrinted, 'IPG');
});

test('edit policy additions: IMD name and nominee date of birth sent; TP dates, nominee and insured dates of birth checked', () => {
  const f = { ...fromPrefill(healthPrefill()), customerMode: 'new' as const, newCustomer: { name: 'Ravi', email: '', phone: '9876543210', address: '', dateOfBirth: '', gender: '', pan: '' }, insuranceCompanyId: 'ic1', policyNumber: 'POL-1', startDate: '2026-04-01', endDate: '2027-03-31', sumInsured: '500000', premium: '42527' };
  const body = toPolicyRequest({ ...f, imdName: ' IMD Surat ', nomineeName: 'Sita', nomineeRelationship: 'Spouse', nomineeDateOfBirth: '1990-05-01' }, 'c');
  assert.equal(body.imdName, 'IMD Surat');
  assert.deepEqual(body.nominee, { name: 'Sita', relationship: 'Spouse', dateOfBirth: '1990-05-01' });
  assert.equal('agentId' in body, false, 'the agent is saved through its own API, never in the policy body');
  const future = '2999-01-01';
  assert.ok(validatePolicyForm({ ...f, nomineeDateOfBirth: future }).nomineeDateOfBirth);
  assert.ok(validatePolicyForm({ ...f, insuredPersons: [{ name: 'Kid', gender: '', dateOfBirth: future, age: '', relationship: 'Son' }] })['insuredPersons.0']);
  const motor = { ...f, type: 'Motor' as const };
  assert.ok(validatePolicyForm({ ...motor, details: { tp_start_date: '2026-04-01', tp_end_date: '2026-03-01' } })['details.tp_end_date']);
  assert.equal(validatePolicyForm({ ...motor, details: { tp_start_date: '2026-04-01', tp_end_date: '2029-03-31' } })['details.tp_end_date'], undefined);
});

test('editing a policy whose insurer and plan are names only (not in the list): offered as new and the form can be saved', () => {
  const policy = { _id: 'p1', policyNumber: 'QA-1', customerId: 'c1', type: 'Health', insurer: 'Star Health', planName: 'Family Optima', insuranceCompanyId: null, companyPlanId: null, sumInsuredPaise: 50_000_000, premiumPaise: 4_252_700, premiumFrequency: 'Yearly', startDate: '2026-04-01T00:00:00.000Z', endDate: '2027-03-31T00:00:00.000Z', status: 'Active', effectiveStatus: 'Active', createdAt: '', updatedAt: '' } as unknown as Policy;
  const f = fromPolicy(policy, null);
  assert.equal(f.newCompanyName, 'Star Health');
  assert.equal(f.newPlanName, 'Family Optima');
  assert.equal(validatePolicyForm(f).insuranceCompanyId, undefined, 'no "select the insurance company" error');
  const body = toPolicyRequest(f, 'c1');
  assert.equal(body.newInsuranceCompany, 'Star Health');
  assert.equal(body.newCompanyPlan, 'Family Optima');
  const linked = fromPolicy({ ...policy, insuranceCompanyId: 'ic1', companyPlanId: 'pl1' } as Policy, null);
  assert.equal(linked.newCompanyName, '');
  assert.equal(linked.newPlanName, '');
});

test('PDF agent match: only the pre-selected (clear) agent comes into the form; no match leaves it unassigned', () => {
  const none = fromPrefill(healthPrefill());
  assert.equal(none.agentId, '', 'nothing matched: not assigned');
  const p = healthPrefill();
  p.prefill.agentId = 'agent-1';
  p.matches.agent = { extracted: { name: 'R Patel', code: 'BRK-77', phone: null, imdName: null }, candidates: [{ id: 'agent-1', name: 'Ramesh Patel', agentCode: 'BRK-77', parentName: null, confidence: 'High', reasons: [{ strength: 'strong', text: 'Same agent code (BRK-77).' }] }], autoAgentId: 'agent-1' };
  const f = fromPrefill(p);
  assert.equal(f.agentId, 'agent-1');
  assert.equal(toPolicyRequest(f, 'cust-1').agentId, undefined, 'the agent is saved through the Assign agent API, never in the policy body');
});
