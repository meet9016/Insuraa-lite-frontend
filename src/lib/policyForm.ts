/**
 * The policy form (FRD 8.2) as plain data: its values, which fields apply to which insurance type,
 * client-side checks (the backend checks everything again), prefill from an AI extraction, and the
 * request body for POST /v1/app/policies. Amounts are rupees in the form and paise in the API.
 */
import { Customer, Policy, PolicyPrefill, PolicyType } from '../types';

export interface PersonRow {
  name: string;
  gender: string;
  dateOfBirth: string;
  age: string;
  relationship: string;
}
export interface AddonRow {
  name: string;
  premium: string;
}

export interface PolicyFormValues {
  customerMode: 'existing' | 'new';
  customerId: string;
  newCustomer: { name: string; email: string; phone: string; address: string; dateOfBirth: string; gender: string; pan: string };
  /** The mobile number as printed in the PDF when it is masked (e.g. XXXXXX5365); a full number must end the same way. */
  maskedMobile: string;
  /** Editing: the customer's current number, accepted as is even if it is not a 10-digit mobile. */
  knownPhone: string;
  insuranceCompanyId: string;
  companyPlanId: string;
  /** Not in the list yet (e.g. read from the PDF): added to the list when the policy is saved. */
  newCompanyName: string;
  newPlanName: string;
  type: PolicyType | '';
  policyNumber: string;
  premiumFrequency: string;
  planType: string;
  policyTermYears: string;
  premiumTermYears: string;
  loginDate: string;
  startDate: string;
  premiumEndDate: string;
  endDate: string;
  sumInsured: string;
  maturityAmount: string;
  netPremium: string;
  odPremium: string;
  tpPremium: string;
  addonPremium: string;
  basePremium: string;
  gstAmount: string;
  gstPercent: string;
  stampDuty: string;
  premium: string;
  customerPaymentMode: string;
  customerPaymentPrinted: string;
  issueDate: string;
  insuredPersons: PersonRow[];
  addons: AddonRow[];
  nomineeName: string;
  nomineeRelationship: string;
  nomineeDateOfBirth: string;
  intermediaryName: string;
  intermediaryCode: string;
  intermediaryPhone: string;
  tpaName: string;
  imdName: string;
  referenceBy: string;
  commissionPercent: string;
  /** Editing only: the company's own agent (saved with the Assign agent API, not the policy body). */
  agentId: string;
  /** Insurance Type Master code (empty: worked out by the server from the type and details). */
  insuranceTypeCode: string;
  /** The legal insurer (platform catalogue) confirmed for a new insurance company entry. */
  catalogInsurerId: string;
  details: Record<string, string>;
  notes: string;
  activate: boolean;
}

export const emptyPolicyForm = (): PolicyFormValues => ({
  customerMode: 'existing',
  customerId: '',
  newCustomer: { name: '', email: '', phone: '', address: '', dateOfBirth: '', gender: '', pan: '' },
  maskedMobile: '',
  knownPhone: '',
  insuranceCompanyId: '',
  companyPlanId: '',
  newCompanyName: '',
  newPlanName: '',
  type: '',
  policyNumber: '',
  premiumFrequency: 'Yearly',
  planType: '',
  policyTermYears: '',
  premiumTermYears: '',
  loginDate: '',
  startDate: '',
  premiumEndDate: '',
  endDate: '',
  sumInsured: '',
  maturityAmount: '',
  netPremium: '',
  odPremium: '',
  tpPremium: '',
  addonPremium: '',
  basePremium: '',
  gstAmount: '',
  gstPercent: '',
  stampDuty: '',
  premium: '',
  customerPaymentMode: '',
  customerPaymentPrinted: '',
  issueDate: '',
  insuredPersons: [],
  addons: [],
  nomineeName: '',
  nomineeRelationship: '',
  nomineeDateOfBirth: '',
  intermediaryName: '',
  intermediaryCode: '',
  intermediaryPhone: '',
  tpaName: '',
  imdName: '',
  referenceBy: '',
  commissionPercent: '',
  agentId: '',
  insuranceTypeCode: '',
  catalogInsurerId: '',
  details: {},
  notes: '',
  activate: true,
});

export const GENDERS = ['Male', 'Female', 'Other'];
/** Relationship of an insured person / nominee to the policyholder (a value outside the list is kept as typed). */
export const RELATIONSHIP_OPTIONS = ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Father-in-law', 'Mother-in-law', 'Grandfather', 'Grandmother', 'Grandson', 'Granddaughter', 'Other'];
export const emptyPerson = (): PersonRow => ({ name: '', gender: '', dateOfBirth: '', age: '', relationship: '' });

export const PAYMENT_MODES = [
  { value: 'Yearly', label: 'Yearly' },
  { value: 'HalfYearly', label: 'Half-Yearly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Single', label: 'Single premium' },
];
/** Fresh = new, Renewal = same insurer again, Port = moved from another insurer (portability). */
export const PLAN_TYPES = ['Fresh', 'Renewal', 'Port'];
export const CUSTOMER_PAYMENT_MODES = ['Cash', 'Online', 'Cheque', 'ECS'];

/** Which form fields apply to which insurance type (others are hidden and not sent). */
export const appliesTo = (field: string, type: string): boolean => {
  if (['premiumTermYears', 'premiumEndDate', 'maturityAmount'].includes(field)) return type === 'Life';
  if (['odPremium', 'tpPremium'].includes(field)) return type === 'Motor';
  return true;
};

export interface DetailField {
  key: string;
  label: string;
  options?: string[];
  kind?: 'number' | 'date';
}
/** Insurance-specific details (stored in policy.details with these keys). */
export const DETAIL_FIELDS: Record<string, DetailField[]> = {
  Life: [
    { key: 'insured_person_name', label: 'Life assured' },
    { key: 'maturity_date', label: 'Maturity date', kind: 'date' },
  ],
  Health: [
    { key: 'health_cover_type', label: 'Cover type', options: ['Single', 'Floater', 'Group'] },
  ],
  Motor: [
    { key: 'vehicle_category', label: 'Vehicle', options: ['Private Car', 'Two Wheeler', 'Goods Carrying Vehicle', 'Passenger Carrying Vehicle', 'Miscellaneous / Special Vehicle'] },
    { key: 'registration_number', label: 'Registration number' },
    { key: 'vehicle_make', label: 'Make' },
    { key: 'vehicle_model', label: 'Model' },
    { key: 'vehicle_variant', label: 'Variant' },
    { key: 'make_model_variant', label: 'Make / model as printed' },
    { key: 'vehicle_type', label: 'Vehicle type', options: ['New Vehicle', 'Old Vehicle'] },
    { key: 'class_of_vehicle', label: 'Class of vehicle' },
    { key: 'motor_cover_type', label: 'Cover type', options: ['Package', 'Liability', 'Comprehensive', 'OD'] },
    { key: 'mfy_year_of_manufacture', label: 'Year of manufacture' },
    { key: 'vehicle_value_idv', label: 'IDV (₹)', kind: 'number' },
    { key: 'ncb_percent', label: 'NCB %', kind: 'number' },
    { key: 'engine_number', label: 'Engine number' },
    { key: 'chasis_no', label: 'Chassis number' },
    { key: 'fuel_type', label: 'Fuel type' },
    { key: 'cubic_capacity', label: 'CC', kind: 'number' },
    { key: 'gross_vehicle_weight', label: 'GVW (kg)', kind: 'number' },
    { key: 'seating_capacity', label: 'Seating capacity', kind: 'number' },
    { key: 'tp_start_date', label: 'TP start date', kind: 'date' },
    { key: 'tp_end_date', label: 'TP end date', kind: 'date' },
  ],
  Other: [
    { key: 'other_policy_type', label: 'Policy type (as printed)' },
    { key: 'policy_category', label: 'Category', options: ['Fire', 'Marine', 'Burglary', 'Travel', 'Home', 'Personal Accident', 'Liability', 'Engineering', 'Crop', 'Cyber', 'Other'] },
  ],
};
export const detailFieldsFor = (type: string) => DETAIL_FIELDS[type] ?? DETAIL_FIELDS.Other;
/** Motor details shown in their own "Vehicle information" section (the rest stay under Policy details). */
export const VEHICLE_KEYS = ['vehicle_category', 'registration_number', 'vehicle_make', 'vehicle_model', 'vehicle_variant', 'make_model_variant', 'vehicle_type', 'class_of_vehicle', 'mfy_year_of_manufacture', 'fuel_type', 'cubic_capacity', 'gross_vehicle_weight', 'seating_capacity', 'engine_number', 'chasis_no'];

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Form values from an AI extraction's prefill (nothing is selected for the user except exact matches). */
export const fromPrefill = (p: PolicyPrefill): PolicyFormValues => {
  const v = p.prefill;
  const base = emptyPolicyForm();
  const customer = { name: str(v.customerName), email: str(v.customerEmail), phone: str(v.customerMobile), address: str(v.customerAddress), dateOfBirth: str(v.customerDateOfBirth), gender: str(v.customerGender), pan: str(v.customerPan) };
  const persons = Array.isArray(v.insuredPersons) ? (v.insuredPersons as Record<string, unknown>[]) : [];
  const addons = Array.isArray(v.addons) ? (v.addons as Record<string, unknown>[]) : [];
  const details: Record<string, string> = {};
  for (const [k, val] of Object.entries(v.details ?? {})) details[k] = str(val);
  return {
    ...base,
    customerMode: p.matches.customers.length ? 'existing' : 'new',
    newCustomer: customer,
    maskedMobile: p.fields.customerMobile?.status === 'MASKED' ? str(p.fields.customerMobile.original) : '',
    insuranceCompanyId: str(v.insuranceCompanyId),
    companyPlanId: str(v.companyPlanId),
    newCompanyName: v.insuranceCompanyId ? '' : str(v.newInsuranceCompany),
    newPlanName: v.companyPlanId ? '' : str(v.newCompanyPlan),
    type: (str(v.type) as PolicyType) || '',
    policyNumber: str(v.policyNumber),
    premiumFrequency: str(v.premiumFrequency) || base.premiumFrequency,
    planType: str(v.planType),
    policyTermYears: str(v.policyTermYears),
    premiumTermYears: str(v.premiumTermYears),
    loginDate: str(v.loginDate),
    startDate: str(v.startDate),
    premiumEndDate: str(v.premiumEndDate),
    endDate: str(v.endDate),
    sumInsured: str(v.sumInsured),
    maturityAmount: str(v.maturityAmount),
    netPremium: str(v.netPremium),
    odPremium: str(v.odPremium),
    tpPremium: str(v.tpPremium),
    addonPremium: str(v.addonPremium),
    basePremium: str(v.basePremium),
    gstAmount: str(v.gstAmount),
    gstPercent: str(v.gstPercent),
    stampDuty: str(v.stampDuty),
    premium: str(v.premium),
    customerPaymentMode: str(v.customerPaymentMode),
    customerPaymentPrinted: str(v.customerPaymentPrinted),
    issueDate: str(v.issueDate),
    insuredPersons: persons.map((p) => ({ name: str(p.name), gender: str(p.gender), dateOfBirth: str(p.dateOfBirth), age: str(p.age), relationship: str(p.relationship) })),
    addons: addons.map((a) => ({ name: str(a.name), premium: str(a.premium) })),
    nomineeName: str(v.nomineeName),
    nomineeRelationship: str(v.nomineeRelationship),
    nomineeDateOfBirth: str(v.nomineeDateOfBirth),
    intermediaryName: str(v.intermediaryName),
    intermediaryCode: str(v.intermediaryCode),
    intermediaryPhone: str(v.intermediaryPhone),
    tpaName: str(v.tpaName),
    // Only a clear match (same agent code or mobile) is pre-selected; the user confirms by saving.
    agentId: str(v.agentId),
    insuranceTypeCode: str(v.insuranceTypeCode),
    catalogInsurerId: str(v.catalogInsurerId),
    details,
    notes: '',
    activate: true,
  };
};

const rupees = (paise?: number | null) => (paise === null || paise === undefined ? '' : String(paise / 100));
const day = (v?: string | null) => (v ? v.slice(0, 10) : '');

/** Form values of a saved policy (editing); the customer's details go in the customer fields. */
export const fromPolicy = (p: Policy, customer: Customer | null): PolicyFormValues => {
  const base = emptyPolicyForm();
  const phone = customer?.phone ?? '';
  const details: Record<string, string> = {};
  for (const [k, val] of Object.entries(p.details ?? {})) details[k] = str(val);
  return {
    ...base,
    // With the customer's record: its details are edited here; without (no access): only kept.
    customerMode: customer ? 'new' : 'existing',
    customerId: customer?._id ?? p.customerId,
    newCustomer: { name: customer?.name ?? '', email: customer?.email ?? '', phone, address: customer?.address?.street ?? '', dateOfBirth: day(customer?.dateOfBirth), gender: customer?.gender ?? '', pan: customer?.pan ?? '' },
    maskedMobile: /[x*]/i.test(phone) ? phone : '',
    knownPhone: phone,
    insuranceCompanyId: p.insuranceCompanyId ?? '',
    companyPlanId: p.companyPlanId ?? '',
    // Older / imported policies keep the insurer and plan as names only: offered as "add to your list".
    newCompanyName: p.insuranceCompanyId ? '' : (p.insurer ?? ''),
    newPlanName: p.companyPlanId ? '' : (p.planName ?? ''),
    type: p.type,
    policyNumber: p.policyNumber,
    premiumFrequency: p.premiumFrequency,
    planType: p.planType ?? '',
    policyTermYears: str(p.policyTermYears),
    premiumTermYears: str(p.premiumTermYears),
    loginDate: day(p.loginDate),
    startDate: day(p.startDate),
    premiumEndDate: day(p.premiumEndDate),
    endDate: day(p.endDate),
    sumInsured: rupees(p.sumInsuredPaise),
    maturityAmount: rupees(p.maturityAmountPaise),
    netPremium: rupees(p.netPremiumPaise),
    odPremium: rupees(p.odPremiumPaise),
    tpPremium: rupees(p.tpPremiumPaise),
    addonPremium: rupees(p.addonPremiumPaise),
    basePremium: rupees(p.basePremiumPaise),
    gstAmount: rupees(p.gstPaise),
    gstPercent: str(p.gstPercent),
    stampDuty: rupees(p.stampDutyPaise),
    premium: rupees(p.premiumPaise),
    customerPaymentMode: p.customerPaymentMode ?? '',
    customerPaymentPrinted: p.customerPaymentPrinted ?? '',
    issueDate: day(p.issueDate),
    insuredPersons: (p.insuredPersons ?? []).map((x) => ({ name: x.name, gender: x.gender ?? '', dateOfBirth: day(x.dateOfBirth), age: str(x.age), relationship: x.relationship ?? '' })),
    addons: (p.addons ?? []).map((a) => ({ name: a.name, premium: rupees(a.premiumPaise) })),
    nomineeName: p.nominee?.name ?? '',
    nomineeRelationship: p.nominee?.relationship ?? '',
    nomineeDateOfBirth: day(p.nominee?.dateOfBirth),
    intermediaryName: p.intermediary?.name ?? '',
    intermediaryCode: p.intermediary?.code ?? '',
    intermediaryPhone: p.intermediary?.phone ?? '',
    tpaName: p.tpaName ?? '',
    imdName: p.imdName ?? '',
    referenceBy: p.referenceBy ?? '',
    commissionPercent: str(p.commissionPercent),
    agentId: p.agentId ?? '',
    insuranceTypeCode: p.insuranceTypeCode ?? '',
    catalogInsurerId: '',
    details,
    notes: p.notes ?? '',
    activate: false,
  };
};

const DAY = 86_400_000;
/** start + n years - 1 day (same convention as the backend). */
export const addYearsMinusDay = (start: string, years: number): string => {
  const [y, m, d] = start.split('-').map(Number);
  const yy = y + years;
  const last = new Date(Date.UTC(yy, m, 0)).getUTCDate();
  const anniversary = Date.UTC(yy, m - 1, Math.min(d, last));
  return new Date(anniversary - DAY).toISOString().slice(0, 10);
};

const money = (v: string) => (v.trim() === '' ? null : Number(v));
const POLICY_NUMBER = /^[A-Za-z0-9/_-]{3,50}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 10-digit Indian mobile number from what was typed (+91 / 0 prefixes and spaces removed), or null. */
export const indianMobile = (v: string): string | null => {
  const d = v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};
/** The digits left visible in a masked number ("XXXXXX5365" -> "5365", "98******05" -> "05"). */
export const visibleDigits = (masked: string) => (/[x*]/i.test(masked) ? (masked.match(/(\d+)$/)?.[1] ?? '') : '');

/** Client-side checks; returns field -> message. */
export const validatePolicyForm = (f: PolicyFormValues): Record<string, string> => {
  const e: Record<string, string> = {};
  if (f.customerMode === 'existing' && !f.customerId) e.customerId = 'Select a customer, or create a new one.';
  if (f.customerMode === 'new') {
    if (f.newCustomer.name.trim().length < 2) e['newCustomer.name'] = 'Enter the customer name.';
    if (f.newCustomer.email.trim() && !EMAIL.test(f.newCustomer.email.trim())) e['newCustomer.email'] = 'Enter a valid email, or leave it empty.';
    if (f.newCustomer.pan.trim() && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(f.newCustomer.pan.trim())) e['newCustomer.pan'] = 'Enter a valid PAN (e.g. ABCDE1234F), or leave it empty.';
    const phone = f.newCustomer.phone.trim();
    const mobile = indianMobile(phone);
    const shown = visibleDigits(f.maskedMobile);
    // The masked number as printed (or the customer's current number when editing) is accepted:
    // it is saved as is and can be completed later.
    const keptAsIs = (!!f.maskedMobile && phone === f.maskedMobile) || (!!f.knownPhone && phone === f.knownPhone);
    if (!keptAsIs) {
      if (!mobile) e['newCustomer.phone'] = shown ? `Enter the full 10-digit mobile number (the PDF shows one ending in ${shown}), or keep it as printed.` : 'Enter the full 10-digit mobile number.';
      else if (shown && !mobile.endsWith(shown)) e['newCustomer.phone'] = `This number doesn't match the PDF, which shows one ending in ${shown}.`;
    }
  }
  if (!f.insuranceCompanyId && f.newCompanyName.trim().length < 2) e.insuranceCompanyId = 'Select the insurance company (or add it).';
  if (!f.type) e.type = 'Choose the insurance type.';
  if (!POLICY_NUMBER.test(f.policyNumber.trim())) e.policyNumber = 'Use 3–50 letters, digits, / _ or -.';
  for (const k of ['policyTermYears', 'premiumTermYears'] as const) {
    if (!appliesTo(k, f.type) || f[k].trim() === '') continue;
    const n = Number(f[k]);
    if (!Number.isInteger(n) || n < 1 || n > 100) e[k] = 'A whole number of years from 1 to 100.';
  }
  if (!f.startDate) e.startDate = 'Enter the start date.';
  if (!f.endDate) e.endDate = 'Enter the end date.';
  if (f.startDate && f.endDate && f.endDate <= f.startDate) e.endDate = 'The end date must be after the start date.';
  for (const k of ['sumInsured', 'premium'] as const) {
    const n = money(f[k]);
    if (n === null || !(n > 0)) e[k] = k === 'premium' ? 'Enter the total premium.' : 'Enter the sum assured.';
  }
  for (const k of ['maturityAmount', 'netPremium', 'odPremium', 'tpPremium', 'addonPremium', 'basePremium', 'gstAmount', 'stampDuty'] as const) {
    if (!appliesTo(k, f.type)) continue;
    const n = money(f[k]);
    if (n !== null && (Number.isNaN(n) || n < 0)) e[k] = 'Enter an amount (0 or more).';
  }
  if (f.gstPercent.trim() && (Number.isNaN(Number(f.gstPercent)) || Number(f.gstPercent) < 0 || Number(f.gstPercent) > 100)) e.gstPercent = 'From 0 to 100.';
  if (f.commissionPercent.trim() && (Number.isNaN(Number(f.commissionPercent)) || Number(f.commissionPercent) < 0 || Number(f.commissionPercent) > 100)) e.commissionPercent = 'From 0 to 100.';
  if (f.newCustomer.dateOfBirth && f.newCustomer.dateOfBirth > new Date().toISOString().slice(0, 10)) e['newCustomer.dateOfBirth'] = 'Date of birth is in the future.';
  const today = new Date().toISOString().slice(0, 10);
  if (f.nomineeDateOfBirth && f.nomineeDateOfBirth > today) e.nomineeDateOfBirth = 'Date of birth is in the future.';
  if (f.issueDate && f.endDate && f.issueDate > f.endDate) e.issueDate = 'The issue date is after the end date.';
  const tpStart = f.details.tp_start_date ?? '';
  const tpEnd = f.details.tp_end_date ?? '';
  if (f.type === 'Motor' && tpStart && tpEnd && tpEnd <= tpStart) e['details.tp_end_date'] = 'The TP end date must be after the TP start date.';
  f.insuredPersons.forEach((p, i) => {
    const used = Object.values(p).some((x) => x.trim());
    if (p.dateOfBirth && p.dateOfBirth > today) e[`insuredPersons.${i}`] = 'Date of birth is in the future.';
    else if (used && !p.name.trim()) e[`insuredPersons.${i}`] = 'Enter the name, or remove this person.';
    else if (p.age.trim() && !(Number.isInteger(Number(p.age)) && Number(p.age) >= 0 && Number(p.age) <= 120)) e[`insuredPersons.${i}`] = 'Age: a whole number from 0 to 120.';
  });
  f.addons.forEach((a, i) => {
    if ((a.premium.trim() || a.name.trim()) && !a.name.trim()) e[`addons.${i}`] = 'Enter the add-on name, or remove it.';
    else if (a.premium.trim() && !(Number(a.premium) >= 0)) e[`addons.${i}`] = 'Premium: an amount (0 or more).';
  });
  return e;
};

/**
 * Printed parts vs total: net premium (add-ons included; Motor: OD + TP when no net) + GST + stamp
 * duty; and net vs plan premium + add-ons. A message when they differ by more than Rs 1 (insurers
 * round the total to the rupee).
 */
export const premiumMismatch = (f: PolicyFormValues): string | null => {
  const total = money(f.premium);
  const gst = money(f.gstAmount);
  const net = money(f.netPremium) ?? (f.type === 'Motor' && money(f.odPremium) !== null && money(f.tpPremium) !== null ? money(f.odPremium)! + money(f.tpPremium)! : null);
  const base = money(f.basePremium);
  const addon = money(f.addonPremium);
  if (net !== null && base !== null && addon !== null && Math.abs(base + addon - net) > 1) {
    return `Plan premium + add-ons = ₹${(Math.round((base + addon) * 100) / 100).toLocaleString('en-IN')}, but the net premium is ₹${net.toLocaleString('en-IN')}. Check which is right.`;
  }
  if (total === null || gst === null || net === null) return null;
  const stamp = money(f.stampDuty) ?? 0;
  const parts = Math.round((net + gst + stamp) * 100) / 100;
  return Math.abs(parts - total) > 1 ? `Net + GST${stamp ? ' + stamp duty' : ''} = ₹${parts.toLocaleString('en-IN')}, but the total is ₹${total.toLocaleString('en-IN')}. Check which is right.` : null;
};

const paise = (v: string) => (v.trim() === '' ? null : Math.round(Number(v) * 100));

/** The body for POST /v1/app/policies (fields that don't apply to the type are left out). */
export const toPolicyRequest = (f: PolicyFormValues, customerId: string, extractionJobId?: string) => {
  const has = (k: string) => appliesTo(k, f.type);
  const numberDetails = new Set(detailFieldsFor(f.type).filter((d) => d.kind === 'number').map((d) => d.key));
  const details: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(f.details)) {
    if (!v.trim()) continue;
    details[k] = numberDetails.has(k) && !Number.isNaN(Number(v)) ? Number(v) : v.trim();
  }
  const body: Record<string, unknown> = {
    policyNumber: f.policyNumber.trim(),
    customerId,
    type: f.type,
    ...(f.insuranceCompanyId ? { insuranceCompanyId: f.insuranceCompanyId } : { newInsuranceCompany: f.newCompanyName.trim(), ...(f.catalogInsurerId ? { catalogInsurerId: f.catalogInsurerId } : {}) }),
    ...(f.insuranceTypeCode ? { insuranceTypeCode: f.insuranceTypeCode } : {}),
    ...(f.companyPlanId ? { companyPlanId: f.companyPlanId } : f.newPlanName.trim() ? { newCompanyPlan: f.newPlanName.trim() } : {}),
    sumInsuredPaise: paise(f.sumInsured),
    premiumPaise: paise(f.premium),
    premiumFrequency: f.premiumFrequency,
    startDate: f.startDate,
    endDate: f.endDate,
    planType: f.planType || null,
    policyTermYears: f.policyTermYears ? Number(f.policyTermYears) : null,
    loginDate: f.loginDate || null,
    netPremiumPaise: paise(f.netPremium),
    addonPremiumPaise: paise(f.addonPremium),
    basePremiumPaise: paise(f.basePremium),
    gstPaise: paise(f.gstAmount),
    gstPercent: f.gstPercent ? Number(f.gstPercent) : null,
    stampDutyPaise: paise(f.stampDuty),
    customerPaymentMode: f.customerPaymentMode || null,
    customerPaymentPrinted: f.customerPaymentPrinted.trim() || null,
    issueDate: f.issueDate || null,
    insuredPersons: f.insuredPersons
      .filter((p) => p.name.trim())
      .map((p) => ({ name: p.name.trim(), gender: p.gender || null, dateOfBirth: p.dateOfBirth || null, age: p.age.trim() ? Number(p.age) : null, relationship: p.relationship.trim() || null })),
    addons: f.addons.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), premiumPaise: paise(a.premium) })),
    nominee: f.nomineeName.trim() || f.nomineeRelationship.trim() || f.nomineeDateOfBirth ? { name: f.nomineeName.trim() || null, relationship: f.nomineeRelationship.trim() || null, dateOfBirth: f.nomineeDateOfBirth || null } : null,
    intermediary: f.intermediaryName.trim() || f.intermediaryCode.trim() || f.intermediaryPhone.trim() ? { name: f.intermediaryName.trim() || null, code: f.intermediaryCode.trim() || null, phone: f.intermediaryPhone.trim() || null } : null,
    tpaName: f.tpaName.trim() || null,
    imdName: f.imdName.trim() || null,
    referenceBy: f.referenceBy.trim() || null,
    commissionPercent: f.commissionPercent.trim() ? Number(f.commissionPercent) : null,
    details,
    activate: f.activate,
    ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
    ...(extractionJobId ? { extractionJobId } : {}),
  };
  if (has('premiumTermYears')) {
    body.premiumTermYears = f.premiumTermYears ? Number(f.premiumTermYears) : null;
    body.premiumEndDate = f.premiumEndDate || null;
    body.maturityAmountPaise = paise(f.maturityAmount);
  }
  if (has('odPremium')) {
    body.odPremiumPaise = paise(f.odPremium);
    body.tpPremiumPaise = paise(f.tpPremium);
  }
  return body;
};
