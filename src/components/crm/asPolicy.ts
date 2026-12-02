/**
 * The existing policy dialogs (FollowUpModal, ...) take a Policy; Customer 360 and the premium
 * calendar hold shorter rows with the fields those dialogs show.
 */
import type { AgentRef, Policy, PolicyType } from '../../types';

export const asPolicy = (p: { _id: string; policyNumber: string; type: PolicyType; insurer: string; endDate: string; customerName?: string | null; agent?: Pick<AgentRef, 'name' | 'agentCode'> | null }) =>
  ({ _id: p._id, policyNumber: p.policyNumber, type: p.type, insurer: p.insurer, endDate: p.endDate, customer: p.customerName ? { _id: '', name: p.customerName } : null, agent: p.agent ?? null }) as unknown as Policy;
