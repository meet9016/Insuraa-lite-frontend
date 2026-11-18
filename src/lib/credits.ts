/**
 * Policy credits (/v1/app/policy-credits): one credit per policy PDF uploaded and read by the AI.
 * The backend decides everything (plan total, agents' allocations, what is free); these are only
 * the calls and the wording shared by the dashboard, the upload page and the Agents page.
 */
import api from './api';
import { AgentCredits, CompanyCredits, CreditOverview, PolicyCredits } from '../types';

export const getMyCredits = async (): Promise<PolicyCredits> => (await api.get('/v1/app/policy-credits/me')).data.data;

export const getCreditOverview = async (): Promise<CreditOverview> => (await api.get('/v1/app/policy-credits')).data.data;

export const setAllocation = async (membershipId: string, allocated: number): Promise<{ company: CompanyCredits; agent: AgentCredits }> =>
  (await api.put(`/v1/app/policy-credits/agents/${encodeURIComponent(membershipId)}`, { allocated })).data.data;

export const num = (n: number) => n.toLocaleString('en-IN');

/** Credits this member can still use for uploads (null = unlimited). */
export const usableCredits = (c: PolicyCredits): number | null => (c.scope === 'agent' ? c.remaining : c.unallocated);

/** Share used, 0-100 (0 when unlimited or nothing assigned). */
export const usedPercent = (c: PolicyCredits) => {
  const total = c.scope === 'agent' ? c.allocated : c.total;
  return !total ? 0 : Math.min(100, Math.round((c.used / total) * 100));
};

/** Why an upload is not possible right now, or null when it is. */
export const blockedReason = (c: PolicyCredits): string | null => {
  if (c.scope === 'agent') {
    if (c.allocated === 0) return 'Your company has not given you any policy credits yet. Ask your company admin to allocate some.';
    if (c.remaining <= 0) return `You have used all ${num(c.allocated)} policy credits your company gave you. Ask your company admin for more.`;
    return null;
  }
  if (c.total === null) return null;
  if ((c.remaining ?? 0) <= 0) return 'You have used all the policy credits of your plan. Contact Insuraa to upgrade or renew.';
  if ((c.unallocated ?? 0) <= 0) return 'All your remaining credits are allocated to agents. Lower an agent’s allocation on the Agents page to use them yourself.';
  return null;
};
