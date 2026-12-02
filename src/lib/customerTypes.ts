/**
 * Types and display helpers for the customer website. The shapes mirror the customer API
 * (/api/v1/customer) and the mobile app's models (Insuraa_application/lib/features/{feature}/data).
 */

// ---------- account ----------
export type AgencyAvailability = 'available' | 'preparing' | 'expired' | 'suspended' | 'closed';
export interface CustomerAccount { id: string; name: string; email?: string | null; emailVerified?: boolean; mobile?: string | null; mobileVerified?: boolean; preferredLanguage: string }
export interface AgencyLink { id: string; agencyName: string; availability: AgencyAvailability | string; linkedAt?: string }
export interface TokenBundle { accessToken: string; refreshToken?: string; accessExpiresIn?: number }
export interface SignInResult { account: CustomerAccount; links: AgencyLink[]; activeLinkId: string | null; tokens: TokenBundle }
export interface InvitationPreview { agencyName: string; channel: string; destinationHint: string; language: string; expiresAt: string; accountExists: boolean }
export interface OtpSent { sentTo: string; resendAfterSec: number; expiresInSec: number }
export interface DeviceSession { id: string; device?: string | null; createdAt?: string; lastUsedAt?: string; current?: boolean }

// ---------- agency data ----------
export interface PolicyBrief {
  id: string; policyNumber: string; type: string; insurer: string; planName?: string | null; status: string;
  sumInsuredPaise: number; premiumPaise: number; premiumFrequency: string; startDate?: string | null; endDate?: string | null;
  daysToExpiry: number; documentsCount?: number; insuredCount?: number; bucket?: 'overdue' | 'due_30' | 'due_60' | 'due_90' | null;
}
export interface AgentContact { name: string; phone?: string | null; email?: string | null; policiesCount?: number }
export interface PolicyDetail extends PolicyBrief {
  planType?: string | null; policyTermYears?: number | null; premiumTermYears?: number | null; issueDate?: string | null; premiumEndDate?: string | null;
  maturityAmountPaise?: number | null; netPremiumPaise?: number | null; gstPaise?: number | null;
  insuredPersons: { name: string; relationship?: string | null; gender?: string | null; age?: number | null }[];
  nominee?: { name: string; relationship?: string | null } | null;
  addons: { name: string; premiumPaise?: number | null }[];
  tpaName?: string | null; details?: Record<string, unknown> | null; agent?: AgentContact | null;
  documents: { documentId: string; fileName: string; sizeBytes?: number; pages?: number | null }[];
}
export interface Claim {
  id: string; claimNumber: string; policy?: { id: string; policyNumber: string; type: string; insurer: string } | null;
  incidentDate?: string | null; reportedDate?: string | null; claimedAmountPaise: number; approvedAmountPaise?: number | null; settledAmountPaise?: number | null;
  status: string; open: boolean; description?: string | null; timeline?: { at: string; status: string }[];
}
export interface Dashboard {
  agency: { name: string }; counts: { activePolicies: number; renewalsDue60d: number; openClaims: number; familyMembers: number };
  totalSumInsuredPaise: number; upcomingRenewals: PolicyBrief[]; recentClaims: Claim[];
}
export interface AgencyInfo { name: string; phone?: string | null; address?: string | null; supportContact?: string | null; agents: AgentContact[] }
export interface CustomerProfile { agency: { name: string }; name: string; email?: string | null; phone?: string | null; dateOfBirth?: string | null; gender?: string | null; address?: { street?: string; city?: string; state?: string; zipCode?: string } | null }
export interface FamilyMemberBrief { id: string; name: string; relationship: string; isMe?: boolean; isPrimary?: boolean }
export interface FamilyGroup { id: string; name: string; myPoliciesCount: number; members: FamilyMemberBrief[] }
export interface FamilyMemberDetail extends FamilyMemberBrief { familyGroup?: { id: string; name: string } | null; gender?: string | null; dateOfBirth?: string | null; coveredBy: PolicyBrief[] }

// ---------- vault ----------
export const VAULT_CATEGORIES = ['identity', 'address', 'health', 'motor', 'life', 'medical', 'financial', 'family', 'other'] as const;
export interface VaultSummary { counts: Record<string, number>; total: number; usedBytes: number; quotaBytes: number; maxFileBytes: number; pendingRequests: number }
export interface VaultDocumentBrief { id: string; name: string; category: string; expiryDate?: string | null; mimeType: string; sizeBytes: number; version: number; scanStatus: string; available: boolean; sharedCount: number; updatedAt?: string }
export interface DocumentShare {
  id: string; documentId: string; documentName?: string | null; version: number; grantee: { kind: string; name: string; role: string };
  permissions: { view: boolean; download: boolean }; purpose: string; expiresAt?: string | null; status: string; grantedAt?: string; revokedAt?: string | null;
}
export interface VaultDocumentDetail extends Omit<VaultDocumentBrief, 'sharedCount'> {
  notes?: string | null; relatedPolicyId?: string | null; createdAt?: string;
  versions: { version: number; mimeType: string; sizeBytes: number; pages?: number | null; scanStatus: string; uploadedAt?: string; uploadedBy?: string; available: boolean }[];
  grants: DocumentShare[];
}
export interface ShareTarget { userId: string; name: string; role: string }
export interface DocumentRequestItem {
  id: string; title: string; category: string; reason: string; requestedBy: { name: string; role?: string };
  requestedPermissions: { view: boolean; download: boolean }; accessDays: number; relatedPolicyId?: string | null; status: string; expiresAt?: string | null;
  response?: { documentId?: string; version?: number; respondedAt?: string; rejectReason?: string | null } | null; createdAt?: string;
}
export interface ActivityItem { id: string; action: string; actor: { name: string; role?: string }; version?: number | null; documentId?: string | null; documentName?: string | null; at: string }

// ---------- requests, notifications, claim help ----------
export interface CustomerRequestItem {
  id: string; type: 'profile_update' | 'family_add' | 'family_remove' | 'relationship_correction'; familyGroupId?: string | null; memberId?: string | null;
  payload: Record<string, unknown>; current?: Record<string, unknown> | null; note?: string | null; status: string;
  decision?: { by: string; at: string; reason?: string | null } | null; createdAt?: string;
}
export interface NotificationItem { id: string; type: string; params: Record<string, unknown>; entity?: { kind: string; id: string } | null; read: boolean; createdAt: string }
export interface NotificationPrefs { push: boolean; renewals: boolean; documents: boolean; requests: boolean; claims: boolean }
export const CLAIM_ASSIST_TYPES = ['hospitalisation', 'accident', 'vehicle_damage', 'theft', 'death', 'travel', 'property', 'other'] as const;
export interface ClaimAssistance {
  id: string; reference: string; policy: { id: string; policyNumber?: string; type?: string; insurer?: string }; claimType: string;
  incidentDate?: string | null; description: string; estimatedAmountPaise?: number | null; status: string; open: boolean; awaitingCustomer: boolean;
  messages: { id: string; at: string; from: { kind: string; name: string }; text: string; requestsInfo?: boolean; attachments: { documentId: string; name: string; version: number }[] }[];
  history: { at: string; by: string; status: string; note?: string | null }[]; createdAt?: string; updatedAt?: string;
}

export const RELATIONSHIPS = ['Husband', 'Wife', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Father-in-law', 'Mother-in-law', 'Grandfather', 'Grandmother', 'Grandson', 'Granddaughter', 'Other'] as const;

// ---------- formatting ----------
const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const rupees = (paise?: number | null) => (paise === null || paise === undefined ? '—' : inrFmt.format(paise / 100));
export const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  const t = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(t.getTime()) ? '—' : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const fmtDateTime = (d?: string | null) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
export const fmtBytes = (n?: number) => (!n ? '0 KB' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const humanize = (s?: string | null) => (s ? s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—');

export const CATEGORY_LABEL: Record<string, string> = { identity: 'Identity', address: 'Address proof', health: 'Health', motor: 'Motor', life: 'Life', medical: 'Medical', financial: 'Financial', family: 'Family', other: 'Other' };
export const categoryLabel = (c?: unknown) => CATEGORY_LABEL[String(c)] ?? humanize(String(c ?? ''));

export const REQUEST_TYPE_LABEL: Record<string, string> = { profile_update: 'Profile change', family_add: 'Add family member', family_remove: 'Remove family member', relationship_correction: 'Relationship correction' };
export const ASSIST_TYPE_LABEL: Record<string, string> = { hospitalisation: 'Hospitalisation', accident: 'Accident', vehicle_damage: 'Vehicle damage', theft: 'Theft', death: 'Death', travel: 'Travel', property: 'Property damage', other: 'Other' };

export const renewalBucketLabel = (b?: string | null) => ({ overdue: 'Overdue', due_30: 'Within 30 days', due_60: 'Within 60 days', due_90: 'Within 90 days' })[b ?? ''] ?? '';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export const statusTone = (s?: string | null): Tone => {
  const v = (s ?? '').toLowerCase();
  if (['active', 'approved', 'settled', 'clean', 'completed', 'fulfilled', 'resolved', 'available'].includes(v)) return 'success';
  if (['pending', 'open', 'submitted', 'under review', 'in_progress', 'in progress', 'awaiting_customer', 'expiring', 'due', 'pending_scan', 'preparing'].includes(v)) return 'warning';
  if (['expired', 'lapsed', 'rejected', 'cancelled', 'revoked', 'infected', 'closed', 'suspended', 'declined', 'overdue'].includes(v)) return 'danger';
  return 'neutral';
};

/** Notification title and text, as the mobile app shows them (lib/l10n/app_en.arb). */
export const notificationText = (n: NotificationItem): { title: string; body: string; href: string | null } => {
  const p = (k: string) => String(n.params?.[k] ?? '');
  const policy = humanize(p('policyType'));
  const map: Record<string, [string, string]> = {
    renewal_due: ['Renewal due', `${policy} with ${p('insurer')} ends on ${fmtDate(p('endDate'))}.`],
    policy_expired: ['Policy expired', `${policy} with ${p('insurer')} ended on ${fmtDate(p('endDate'))}. Contact your agent to renew.`],
    document_expiring: ['Document expiring', `A document in “${categoryLabel(p('category'))}” expires on ${fmtDate(p('expiryDate'))}.`],
    document_request: ['Document requested', `${p('requester')} asked you for a document (${categoryLabel(p('category'))}).`],
    document_request_cancelled: ['Request cancelled', `A document request (${categoryLabel(p('category'))}) was cancelled.`],
    document_request_fulfilled: ['Document received', `Your agency received the document you shared (${categoryLabel(p('category'))}).`],
    customer_request_approved: ['Request approved', `Your request was approved: ${REQUEST_TYPE_LABEL[p('requestType')] ?? 'Request'}.`],
    customer_request_rejected: ['Request not approved', `Your request was not approved: ${REQUEST_TYPE_LABEL[p('requestType')] ?? 'Request'}. Open it to see why.`],
    claim_assist_update: ['Claim help update', `${p('reference')}: ${humanize(p('status'))}.`],
    claim_assist_message: ['New message', `Your agency replied on ${p('reference')}.`],
  };
  const [title, body] = map[n.type] ?? ['Update', ''];
  const e = n.entity;
  const href = !e ? null
    : e.kind === 'policy' ? `/customer/policies/${e.id}`
    : e.kind === 'document' ? `/customer/documents/${e.id}`
    : e.kind === 'document_request' ? `/customer/documents/requests/${e.id}`
    : e.kind === 'customer_request' ? '/customer/requests'
    : e.kind === 'claim_assistance' ? `/customer/claims/assistance/${e.id}`
    : null;
  return { title, body, href };
};
