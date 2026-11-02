/**
 * The company's own insurance companies and plans (/v1/app/insurers) and policy documents.
 * Records are only ever added by the user (Settings, or "Add" in the policy form).
 */
import api from './api';
import { InsuranceCompany } from '../types';

export const listInsurers = async (): Promise<InsuranceCompany[]> => (await api.get('/v1/app/insurers')).data.data;
export const addInsurer = async (name: string): Promise<InsuranceCompany> => (await api.post('/v1/app/insurers', { name })).data.data;
export const addPlan = async (companyId: string, name: string): Promise<{ id: string; name: string }> => (await api.post(`/v1/app/insurers/${companyId}/plans`, { name })).data.data;
export const removeInsurer = async (id: string) => api.delete(`/v1/app/insurers/${id}`);
export const removePlan = async (companyId: string, planId: string) => api.delete(`/v1/app/insurers/${companyId}/plans/${planId}`);

/** Opens an attached policy PDF in a new tab (fetched with the signed-in session, never a public link). */
export const openPolicyDocument = async (policyId: string, documentId: string) => {
  const win = window.open('', '_blank');
  const res = await api.get(`/v1/app/policies/${policyId}/documents/${documentId}`, { responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  if (win) win.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
