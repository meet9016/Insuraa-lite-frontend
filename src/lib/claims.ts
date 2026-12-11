/**
 * Claim statuses and the rules the claims screens follow (Customer 360, Policy 360).
 * Same as the server (claim.model.ts CLAIM_TRANSITIONS, claim.service.ts DECISION_STATUSES); the
 * server enforces them, the screens only hide what it would refuse. tests/claims.test.ts keeps the
 * two in step.
 */
export const CLAIM_STATUSES = ['Submitted', 'UnderReview', 'Approved', 'Rejected', 'Settled', 'Closed'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  Submitted: ['UnderReview', 'Rejected', 'Closed'],
  UnderReview: ['Approved', 'Rejected', 'Closed'],
  Approved: ['Settled', 'Closed'],
  Rejected: ['Closed'],
  Settled: ['Closed'],
  Closed: [],
};
/** These need claims.decide as well as claims.update. */
export const DECISION_STATUSES: readonly ClaimStatus[] = ['Approved', 'Rejected', 'Settled'];
/** The details (amount, incident date, description) can be edited only while the claim is open for review. */
export const EDITABLE_STATUSES: readonly ClaimStatus[] = ['Submitted', 'UnderReview'];

export const CLAIM_LABEL: Record<ClaimStatus, string> = { Submitted: 'Submitted', UnderReview: 'Under review', Approved: 'Approved', Rejected: 'Rejected', Settled: 'Settled', Closed: 'Closed' };

/** Still needs work (not settled, rejected or closed). */
export const isOpenClaim = (s: ClaimStatus) => s !== 'Settled' && s !== 'Rejected' && s !== 'Closed';

/** The statuses this user can move the claim to. */
export const statusChoices = (status: ClaimStatus, can: (perm: 'claims.update' | 'claims.decide') => boolean): ClaimStatus[] =>
  can('claims.update') ? CLAIM_TRANSITIONS[status].filter((s) => !DECISION_STATUSES.includes(s) || can('claims.decide')) : [];

const day = (d: string) => d.slice(0, 10);

/** Form checks before sending a new or edited claim (the server checks all of it again). */
export const claimFormErrors = (
  v: { policyId: string; incidentDate: string; amountPaise: number | null; description: string },
  policy: { startDate: string; endDate: string; sumInsuredPaise?: number | null } | undefined,
  today: string,
  formatAmount: (paise: number) => string,
  editing = false
): Record<'policyId' | 'incidentDate' | 'amount' | 'description', string | undefined> => ({
  policyId: !editing && !v.policyId ? 'Choose the policy.' : undefined,
  incidentDate: !v.incidentDate
    ? 'Choose the incident date.'
    : v.incidentDate > today
      ? 'The incident date cannot be in the future.'
      : policy && (v.incidentDate < day(policy.startDate) || v.incidentDate > day(policy.endDate))
        ? 'The incident date must be within the policy period.'
        : undefined,
  amount: !v.amountPaise || v.amountPaise <= 0 ? 'Enter the claimed amount.' : policy?.sumInsuredPaise && v.amountPaise > policy.sumInsuredPaise ? `The claimed amount cannot exceed the sum insured (${formatAmount(policy.sumInsuredPaise)}).` : undefined,
  description: v.description.trim().length < 5 ? 'Describe what happened (at least 5 characters).' : undefined,
});
