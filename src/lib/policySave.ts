/**
 * Saving the policy form (one place for: the form's Save button, the automatic save after a PDF is
 * read, and editing a saved policy).
 *
 * - createPolicyFromForm(): the customer first (an existing one, or a new one created from the form),
 *   then POST /v1/app/policies (with the extraction id when it comes from a PDF, which attaches it).
 *   "Activate" on a policy that has already ended is recorded as Expired by the server.
 * - updatePolicyFromForm(): PATCH the policy, and the customer's contact details when they changed.
 * - autoFormFromPrefill(): the form values a PDF gives, with a clear existing-customer match used
 *   automatically (the backend's autoCustomerId), for saving without opening the form.
 */
import api from './api';
import { Customer, Policy, PolicyPrefill, SetupSummary } from '../types';
import { PolicyFormValues, fromPrefill, indianMobile, toPolicyRequest } from './policyForm';

/** The customer API body from the form's customer fields. */
export const customerBody = (c: PolicyFormValues['newCustomer']) => ({
  name: c.name.trim(),
  ...(c.email.trim() ? { email: c.email.trim() } : {}),
  ...(c.pan?.trim() ? { pan: c.pan.trim().toUpperCase() } : {}),
  phone: indianMobile(c.phone) ?? c.phone.trim(),
  ...(c.dateOfBirth ? { dateOfBirth: c.dateOfBirth } : {}),
  ...(c.gender ? { gender: c.gender } : {}),
  ...(c.address.trim() ? { address: { street: c.address.trim() } } : {}),
});

export const createPolicyFromForm = async (
  f: PolicyFormValues,
  opts: { extractionJobId?: string; createdCustomerId?: string | null; onCustomerCreated?: (id: string) => void } = {}
): Promise<Policy> => {
  let customerId = f.customerMode === 'existing' ? f.customerId : opts.createdCustomerId ?? null;
  if (!customerId) {
    customerId = (await api.post('/v1/app/customers', customerBody(f.newCustomer))).data.data._id as string;
    opts.onCustomerCreated?.(customerId);
  }
  return (await api.post('/v1/app/policies', toPolicyRequest(f, customerId, opts.extractionJobId))).data.data as Policy;
};

/** The update body: the create body without what can't change after creation. */
export const toPolicyUpdate = (f: PolicyFormValues) => {
  const body = toPolicyRequest(f, '');
  for (const k of ['policyNumber', 'customerId', 'activate', 'extractionJobId']) delete body[k];
  if (!f.notes.trim()) body.notes = '';
  return body;
};

export const updatePolicyFromForm = async (f: PolicyFormValues, policyId: string, customer: Customer | null): Promise<Policy> => {
  if (customer) {
    const next = customerBody(f.newCustomer);
    const changed: Record<string, unknown> = {};
    if (next.name !== customer.name) changed.name = next.name;
    if (next.phone !== customer.phone) changed.phone = next.phone;
    if ((next.email ?? '') !== (customer.email ?? '')) changed.email = next.email ?? '';
    if (next.pan && next.pan !== (customer.pan ?? '')) changed.pan = next.pan;
    if ((next.dateOfBirth ?? '') !== (customer.dateOfBirth ?? '').slice(0, 10)) changed.dateOfBirth = next.dateOfBirth;
    if ((next.gender ?? '') !== (customer.gender ?? '')) changed.gender = next.gender;
    if ((next.address?.street ?? '') !== (customer.address?.street ?? '')) changed.address = { ...(customer.address ?? {}), street: next.address?.street ?? '' };
    if (Object.keys(changed).length) await api.patch(`/v1/app/customers/${customer._id}`, changed);
  }
  return (await api.patch(`/v1/app/policies/${policyId}`, toPolicyUpdate(f))).data.data as Policy;
};

/**
 * Zero-touch save of a read PDF: the backend finds the customer (same PAN, mobile or email) or
 * creates it from the PDF, saves the policy, builds the family tree and assigns the agent, in one
 * request. Only the policy fields are sent (built exactly like the form's own save).
 */
export const saveFromPdf = async (f: PolicyFormValues, extractionJobId: string): Promise<{ policy: Policy; setup: SetupSummary | null; alreadySaved: boolean }> => {
  const policy = toPolicyRequest(f, '');
  delete policy.customerId;
  delete policy.extractionJobId;
  return (await api.post(`/v1/app/policy-extractions/${encodeURIComponent(extractionJobId)}/save`, { policy })).data.data;
};

/** The form's errors that are about the policy itself (the customer is found or created by the backend). */
export const policyOnlyErrors = (errors: Record<string, string>) => Object.entries(errors).filter(([k]) => !k.startsWith('newCustomer') && k !== 'customerId').map(([, v]) => v);

/** Form values from a PDF for saving without the form: a clear customer match is used as is. */
export const autoFormFromPrefill = (p: PolicyPrefill): PolicyFormValues => {
  const f = fromPrefill(p);
  if (p.matches.autoCustomerId) return { ...f, customerMode: 'existing', customerId: p.matches.autoCustomerId };
  return { ...f, customerMode: 'new', customerId: '' };
};
