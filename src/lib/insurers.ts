/**
 * The company's own insurance companies and plans (/v1/app/insurers) and policy documents.
 * Records are only ever added by the user (Settings, or "Add" in the policy form).
 */
import api from './api';
import { openPendingTab, showOrSave } from './documentCache';
import { fetchStaffDocument, prefetchStaffDocument } from './staffDocuments';
import { InsuranceCompany } from '../types';

export const listInsurers = async (): Promise<InsuranceCompany[]> => (await api.get('/v1/app/insurers')).data.data;
export const addInsurer = async (name: string): Promise<InsuranceCompany> => (await api.post('/v1/app/insurers', { name })).data.data;
export const addPlan = async (companyId: string, name: string): Promise<{ id: string; name: string }> => (await api.post(`/v1/app/insurers/${companyId}/plans`, { name })).data.data;
export const removeInsurer = async (id: string) => api.delete(`/v1/app/insurers/${id}`);
export const removePlan = async (companyId: string, planId: string) => api.delete(`/v1/app/insurers/${companyId}/plans/${planId}`);

/**
 * Opens an attached policy PDF in a new tab (fetched with the signed-in session, never a public link).
 * Opened again in this tab, it is only revalidated (lib/documentCache.ts).
 */
export const openPolicyDocument = async (policyId: string, documentId: string) => {
  const win = openPendingTab();
  try {
    const blob = await fetchStaffDocument(`/v1/app/policies/${policyId}/documents/${documentId}`);
    showOrSave(asPdf(blob), 'policy.pdf', win, false);
  } catch (err) {
    win?.close();
    throw err;
  }
};

/** Saves an attached policy PDF to the device under its own name (same signed-in fetch and cache as View). */
export const downloadPolicyDocument = async (policyId: string, documentId: string, fileName = 'policy.pdf') => {
  const blob = await fetchStaffDocument(`/v1/app/policies/${policyId}/documents/${documentId}`);
  showOrSave(asPdf(blob), /\.pdf$/i.test(fileName) ? fileName : `${fileName}.pdf`, null, true);
};

/** Warms the cache when the pointer rests on a View or Download button (small files only). */
export const prefetchPolicyDocument = (policyId: string, documentId: string, sizeBytes?: number) =>
  prefetchStaffDocument(`/v1/app/policies/${policyId}/documents/${documentId}`, sizeBytes);

const asPdf = (blob: Blob) => (blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' }));
