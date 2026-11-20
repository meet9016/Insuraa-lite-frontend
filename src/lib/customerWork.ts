/**
 * Staff side of the Insuraa Customer app features: types, labels and small pure helpers for
 * document requests, documents shared with staff, customer requests (profile / family changes) and
 * claim assistance. API under /v1/app (see the backend's tenant/customerRequests/staff.routes.ts).
 * The backend enforces every permission and the agent scope; nothing here grants access.
 */
import api from './api';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const VAULT_CATEGORIES = [
  { value: 'identity', label: 'Identity proof' },
  { value: 'address', label: 'Address proof' },
  { value: 'health', label: 'Health insurance' },
  { value: 'motor', label: 'Motor insurance' },
  { value: 'life', label: 'Life insurance' },
  { value: 'medical', label: 'Medical records' },
  { value: 'financial', label: 'Financial' },
  { value: 'family', label: 'Family' },
  { value: 'other', label: 'Other' },
] as const;
export const categoryLabel = (c: string) => VAULT_CATEGORIES.find((x) => x.value === c)?.label ?? c;

// ---------- document requests / shared documents ----------

export interface DocumentRequest {
  id: string;
  customerId: string;
  title: string;
  category: string;
  reason: string;
  requestedBy: { name: string; role: string };
  requestedByUserId: string;
  requestedPermissions: { view: boolean; download: boolean };
  accessDays: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Fulfilled' | 'Cancelled' | 'Expired' | 'Revoked';
  expiresAt: string;
  response: { respondedAt: string; rejectReason: string | null } | null;
  grantId: string | null;
  documentName: string | null;
  createdAt: string;
}

export const DOC_REQUEST_STATUS: Record<DocumentRequest['status'], { label: string; variant: BadgeVariant }> = {
  Pending: { label: 'Waiting for customer', variant: 'warning' },
  Approved: { label: 'Shared with you', variant: 'success' },
  Fulfilled: { label: 'Fulfilled', variant: 'success' },
  Rejected: { label: 'Declined', variant: 'danger' },
  Cancelled: { label: 'Cancelled', variant: 'neutral' },
  Expired: { label: 'Expired', variant: 'neutral' },
  Revoked: { label: 'Access revoked', variant: 'neutral' },
};

export interface SharedDocument {
  grantId: string;
  documentName: string;
  category: string;
  customerId: string;
  customerName: string;
  version: number;
  mimeType: string | null;
  sizeBytes: number | null;
  permissions: { view: boolean; download: boolean };
  purpose: 'share' | 'request' | 'claim_assistance';
  expiresAt: string | null;
  grantedAt: string;
}

/** Opens (or downloads) a document shared with this member; the backend re-checks the grant every time. */
export const openSharedDocument = async (grantId: string, download: boolean, fileName = 'document') => {
  const res = await api.get(`/v1/app/shared-documents/${grantId}/content`, { params: { disposition: download ? 'attachment' : 'inline' }, responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  if (download) {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const formatBytes = (n: number | null | undefined) => (n == null ? '—' : n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// ---------- customer requests ----------

export type CustomerRequestType = 'profile_update' | 'family_add' | 'family_remove' | 'relationship_correction';
export interface CustomerRequest {
  id: string;
  type: CustomerRequestType;
  customerId: string;
  customerName: string;
  familyGroupId: string | null;
  familyGroupName: string | null;
  memberId: string | null;
  payload: Record<string, unknown>;
  current: Record<string, unknown> | null;
  note: string | null;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  decision: { by: string; at: string; reason: string | null } | null;
  createdAt: string;
}

export const REQUEST_TYPE_LABELS: Record<CustomerRequestType, string> = {
  profile_update: 'Profile / contact change',
  family_add: 'Add family member',
  family_remove: 'Remove family member',
  relationship_correction: 'Relationship correction',
};
export const REQUEST_STATUS: Record<CustomerRequest['status'], { label: string; variant: BadgeVariant }> = {
  Pending: { label: 'Pending', variant: 'warning' },
  Approved: { label: 'Approved', variant: 'success' },
  Rejected: { label: 'Rejected', variant: 'danger' },
  Cancelled: { label: 'Cancelled by customer', variant: 'neutral' },
};

const FIELD_LABELS: Record<string, string> = { name: 'Name', email: 'Email', phone: 'Mobile', dateOfBirth: 'Date of birth', gender: 'Gender', relationship: 'Relationship', street: 'Street', city: 'City', state: 'State', zipCode: 'PIN code' };

/** Flattens a request into "field: current → proposed" rows for review. */
export const requestChanges = (r: Pick<CustomerRequest, 'type' | 'payload' | 'current'>): { label: string; from: string | null; to: string }[] => {
  const cur = (r.current ?? {}) as Record<string, unknown>;
  const show = (v: unknown) => (v == null || v === '' ? null : String(v));
  if (r.type === 'family_remove') return [{ label: 'Member', from: show(cur.name), to: 'Remove from the family group' }];
  if (r.type === 'relationship_correction') return [{ label: `Relationship of ${show(cur.name) ?? 'member'}`, from: show(cur.relationship), to: String(r.payload.relationship) }];
  const rows: { label: string; from: string | null; to: string }[] = [];
  for (const [k, v] of Object.entries(r.payload)) {
    if (k === 'address' && v && typeof v === 'object') {
      const curAddr = (cur.address ?? {}) as Record<string, unknown>;
      for (const [ak, av] of Object.entries(v as Record<string, unknown>)) rows.push({ label: FIELD_LABELS[ak] ?? ak, from: show(curAddr[ak]), to: String(av) });
    } else if (v != null && v !== '') rows.push({ label: FIELD_LABELS[k] ?? k, from: r.type === 'family_add' ? null : show(cur[k]), to: String(v) });
  }
  return rows;
};

/** Which permission approving a request needs (the backend checks it too). */
export const approvalPermission = (type: CustomerRequestType) => (type === 'profile_update' ? 'customers.update' : 'familyGroups.manage');

// ---------- claim assistance ----------

export type ClaimAssistStatus = 'Submitted' | 'InReview' | 'InfoRequested' | 'ClaimRegistered' | 'Closed' | 'Cancelled';
export interface ClaimAssistance {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  policy: { id: string; policyNumber?: string; type?: string; insurer?: string };
  claimType: string;
  incidentDate: string;
  description: string;
  estimatedAmountPaise: number | null;
  status: ClaimAssistStatus;
  open: boolean;
  linkedClaimId: string | null;
  messages: { id: string; at: string; from: { kind: 'customer' | 'staff' | 'system'; name: string }; text: string; requestsInfo: boolean; attachments: { documentId: string; name: string; version: number; grantId: string }[] }[];
  history: { at: string; by: string; status: ClaimAssistStatus; note: string | null }[];
  createdAt: string;
  updatedAt: string;
}

export const ASSIST_STATUS: Record<ClaimAssistStatus, { label: string; variant: BadgeVariant }> = {
  Submitted: { label: 'New', variant: 'info' },
  InReview: { label: 'In review', variant: 'info' },
  InfoRequested: { label: 'Waiting for customer', variant: 'warning' },
  ClaimRegistered: { label: 'Claim registered', variant: 'success' },
  Closed: { label: 'Closed', variant: 'neutral' },
  Cancelled: { label: 'Cancelled by customer', variant: 'neutral' },
};
export const CLAIM_TYPES: Record<string, string> = {
  hospitalisation: 'Hospitalisation',
  accident: 'Accident',
  vehicle_damage: 'Vehicle damage',
  theft: 'Theft',
  death: 'Death',
  travel: 'Travel',
  property: 'Property damage',
  other: 'Other',
};

/** Status changes staff may make from the current status (mirrors the backend rules). */
export const nextStatuses = (s: ClaimAssistStatus): ClaimAssistStatus[] =>
  ({ Submitted: ['InReview', 'InfoRequested', 'ClaimRegistered', 'Closed'], InReview: ['InfoRequested', 'ClaimRegistered', 'Closed'], InfoRequested: ['InReview', 'ClaimRegistered', 'Closed'], ClaimRegistered: ['Closed'], Closed: [], Cancelled: [] } as Record<ClaimAssistStatus, ClaimAssistStatus[]>)[s];
