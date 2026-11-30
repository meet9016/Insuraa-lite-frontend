/**
 * Insuraa Customer app access of one customer record (customer page → "Customer app").
 * Data: GET /v1/app/customers/:id/app-access. Actions (customers.appInvite; agents only for customers
 * they can see — the backend checks, a refused customer answers "not found"):
 *   invite / resend   POST /v1/app/customers/:id/app-invitations { channel: 'email', language }
 *                     (a new invitation replaces the pending one; never creates a customer record)
 *   revoke invitation POST /v1/app/customers/:id/app-invitations/:invitationId/revoke
 *   revoke access     POST /v1/app/customers/:id/app-access/revoke
 * Pure functions (no React), tested in tests/appAccess.test.ts.
 */
export type InvitationLanguage = 'en' | 'gu' | 'hi';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

export interface AppInvitation {
  id: string;
  channel: 'email';
  destinationHint: string;
  language: InvitationLanguage;
  status: InvitationStatus;
  expiresAt: string;
  deliveryStatus: 'QUEUED' | 'SENT' | 'FAILED' | 'SKIPPED';
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
}

export interface AppAccess {
  customerId: string;
  canInvite: boolean;
  inviteBlockedReason: 'ALREADY_LINKED' | 'CUSTOMER_EMAIL_REQUIRED' | null;
  destinationHint: string | null;
  link: { id: string; status: 'active' | 'revoked'; linkedAt: string; lastUsedAt: string | null } | null;
  invitations: AppInvitation[];
}

export const INVITATION_LANGUAGES: { value: InvitationLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
];

export const languageLabel = (code: string) => INVITATION_LANGUAGES.find((l) => l.value === code)?.label ?? code;

export type AppAccessState = 'linked' | 'pending' | 'not_invited' | 'needs_email';

export interface AppAccessView {
  state: AppAccessState;
  pending: AppInvitation | null;
  actions: { invite: boolean; resend: boolean; revokeInvitation: boolean; revokeAccess: boolean };
  /** Why nothing can be sent right now (shown under the status). */
  hint: string | null;
}

/** What the panel shows and which buttons are offered (the backend re-checks everything). */
export const appAccessView = (a: AppAccess, canManage: boolean): AppAccessView => {
  const pending = a.invitations.find((i) => i.status === 'PENDING') ?? null;
  const state: AppAccessState = a.link ? 'linked' : pending ? 'pending' : a.inviteBlockedReason === 'CUSTOMER_EMAIL_REQUIRED' ? 'needs_email' : 'not_invited';
  return {
    state,
    pending,
    actions: {
      invite: canManage && state === 'not_invited' && a.canInvite,
      resend: canManage && state === 'pending' && a.canInvite,
      revokeInvitation: canManage && !!pending && !a.link,
      revokeAccess: canManage && !!a.link,
    },
    hint:
      state === 'needs_email'
        ? 'Add the customer’s full email address (Edit) to invite them. Masked addresses read from a PDF can’t receive the invitation.'
        : state === 'pending' && pending?.deliveryStatus === 'FAILED'
          ? 'The last invitation email could not be delivered. Check the email address and resend.'
          : null,
  };
};

export const STATE_LABELS: Record<AppAccessState, { label: string; variant: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  linked: { label: 'Using the app', variant: 'success' },
  pending: { label: 'Invitation sent', variant: 'warning' },
  not_invited: { label: 'Not invited', variant: 'neutral' },
  needs_email: { label: 'Email needed', variant: 'danger' },
};

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, { label: string; variant: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  PENDING: { label: 'Pending', variant: 'warning' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  EXPIRED: { label: 'Expired', variant: 'neutral' },
  REVOKED: { label: 'Revoked', variant: 'neutral' },
};

/** Clear staff messages for the backend's app-access error codes (else the server message). */
export const appAccessErrorMessage = (code: string | undefined, fallback: string): string => {
  switch (code) {
    case 'CUSTOMER_EMAIL_REQUIRED':
      return 'This customer has no full email address. Edit the customer, add it, then invite them.';
    case 'ALREADY_LINKED':
      return 'This customer already uses the app. Revoke their access first to send a new invitation.';
    case 'INVITATION_IN_PROGRESS':
      return 'An invitation was just sent to this customer. Wait a moment and try again.';
    case 'PERMISSION_REQUIRED':
      return 'You don’t have permission to manage app access for customers.';
    case 'RATE_LIMITED':
      return 'Too many requests. Please wait a few minutes and try again.';
    default:
      return fallback;
  }
};
