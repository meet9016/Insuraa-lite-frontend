/**
 * Shared TypeScript types for API data: User, workspace, permissions, Customer, Policy, Claim, staff,
 * invitations, device sessions and the ApiResponse envelope.
 * Users, workspaces and roles follow the multi-tenant backend: a role belongs to a membership in one workspace.
 */
/** Role inside the current workspace (tenant), highest first. */
export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff' | 'viewer';
export const ROLE_RANK: Record<TenantRole, number> = { owner: 50, admin: 40, manager: 30, staff: 20, viewer: 10 };
export const hasRole = (role: TenantRole | null | undefined, min: TenantRole) => !!role && ROLE_RANK[role] >= ROLE_RANK[min];

/** One person; the same login works in every workspace they belong to. */
export interface User {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  status: 'active' | 'blocked';
  mustChangePassword?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** The company's lifecycle (one state, decided by the backend). */
export type LifecycleState =
  | 'PROVISIONING'
  | 'PROVISIONING_FAILED'
  | 'ACTIVE_TRIAL'
  | 'TRIAL_EXPIRING'
  | 'TRIAL_EXPIRED'
  | 'CLEANUP_ELIGIBLE'
  | 'DELETION_IN_PROGRESS'
  | 'DELETED'
  | 'ACTIVE_PAID'
  | 'SUSPENDED';

/** A countable allowance; assigned null = unlimited. */
export interface Allowance {
  assigned: number | null;
  used: number;
  remaining: number | null;
}

/** Where the workspace's data lives / how far its provisioning is. */
export type WorkspaceStatus = 'NOT_STARTED' | 'PENDING' | 'PROVISIONING' | 'READY' | 'WAITING_CAPACITY' | 'FAILED_NEEDS_REVIEW' | 'LEGACY_SHARED';

/** Permission identifiers (same list as the backend's memberships/permissions.ts). */
export type Permission =
  | 'customers.read' | 'customers.create' | 'customers.update' | 'customers.delete'
  | 'policies.read' | 'policies.create' | 'policies.update' | 'policies.delete'
  | 'claims.read' | 'claims.create' | 'claims.update' | 'claims.decide'
  | 'staff.read' | 'staff.update'
  | 'team.read' | 'team.invite' | 'team.manage'
  | 'billing.read' | 'billing.manage' | 'settings.manage';

/** The workspace the user is signed in to (from /v1/auth/me). */
export interface CurrentTenant {
  id: string;
  name: string;
  slug: string;
  lifecycleState: LifecycleState;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  currentPlanId: string | null;
  limits: { maxUsers: number | null; maxCustomers: number | null };
  usage: { users: number; customers: number };
  /** Policy quota and AI credits (trial: 50 each). */
  entitlements: { source: 'none' | 'trial' | 'subscription'; policies: Allowance; aiCredits: Allowance };
  workspaceStatus: WorkspaceStatus;
}

/** A workspace the user may switch to. */
export interface Workspace {
  tenantId: string;
  name: string;
  slug: string;
  role: TenantRole;
  lifecycleState: LifecycleState;
  workspaceStatus?: WorkspaceStatus;
}

export interface Session {
  user: User;
  tenant: CurrentTenant;
  role: TenantRole;
  permissions: Permission[];
  workspaces: Workspace[];
  mustChangePassword?: boolean;
}

export interface TeamMember {
  _id: string;
  role: TenantRole;
  status: 'invited' | 'active' | 'disabled';
  joinedAt?: string;
  userId: Pick<User, '_id' | 'name' | 'email' | 'status' | 'lastLoginAt'>;
  permissions: Permission[];
  permissionGrants: Permission[];
  permissionDenials: Permission[];
}

export interface Plan {
  _id: string;
  code: string;
  name: string;
  description?: string;
  priceInPaise: number;
  interval: 'month' | 'year';
  limits: { maxUsers: number | null; maxCustomers: number | null };
  features: string[];
}

export interface BillingOverview {
  tenant: CurrentTenant;
  currentSubscription: {
    planSnapshot: { name: string; priceInPaise: number; interval: 'month' | 'year' };
    status: string;
    currentPeriodEnd: string;
  } | null;
  plans: Plan[];
}

export type CustomerStatus = 'Lead' | 'Active' | 'Inactive';

export interface Customer {
  _id: string;
  name: string;
  /** Optional (policy PDFs often mask it). */
  email?: string;
  phone: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
  status: CustomerStatus;
  notes?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type PolicyType = 'Health' | 'Life' | 'Motor' | 'Home' | 'Travel' | 'Commercial' | 'Other';
export const POLICY_TYPES: PolicyType[] = ['Health', 'Life', 'Motor', 'Home', 'Travel', 'Commercial', 'Other'];

export type PolicyStatus = 'Draft' | 'Active' | 'Lapsed' | 'Cancelled' | 'Expired';

export type PremiumFrequency = 'Monthly' | 'Quarterly' | 'HalfYearly' | 'Yearly' | 'Single';
export const PREMIUM_FREQUENCIES: PremiumFrequency[] = ['Monthly', 'Quarterly', 'HalfYearly', 'Yearly', 'Single'];

/** One change in a policy's or claim's history. */
export interface HistoryEntry {
  at: string;
  by: string;
  action: string;
  from?: string | null;
  to?: string | null;
}

/** Amounts are whole paise (1 rupee = 100 paise). */
export interface Policy {
  _id: string;
  policyNumber: string;
  customerId: string;
  customer?: { _id: string; name: string; email?: string; phone?: string } | null;
  type: PolicyType;
  insurer: string;
  planName?: string;
  sumInsuredPaise: number;
  premiumPaise: number;
  premiumFrequency: PremiumFrequency;
  startDate: string;
  endDate: string;
  status: PolicyStatus;
  /** Server view: an Active policy past its end date is Expired. */
  effectiveStatus: PolicyStatus;
  notes?: string;
  claimCount?: number;
  history?: HistoryEntry[];
  // FRD 8.2 policy form fields (optional; older policies don't have them)
  insuranceCompanyId?: string | null;
  companyPlanId?: string | null;
  planType?: 'Fresh' | 'Renewal' | 'Port' | null;
  policyTermYears?: number | null;
  premiumTermYears?: number | null;
  loginDate?: string | null;
  premiumEndDate?: string | null;
  maturityAmountPaise?: number | null;
  netPremiumPaise?: number | null;
  odPremiumPaise?: number | null;
  tpPremiumPaise?: number | null;
  addonPremiumPaise?: number | null;
  gstPaise?: number | null;
  gstPercent?: number | null;
  stampDutyPaise?: number | null;
  /** Net premium = basePremiumPaise (the plan's own premium) + addonPremiumPaise. */
  basePremiumPaise?: number | null;
  /** The payment method as printed (e.g. "IPG"). */
  customerPaymentPrinted?: string | null;
  issueDate?: string | null;
  insuredPersons?: { name: string; gender?: 'Male' | 'Female' | 'Other' | null; dateOfBirth?: string | null; age?: number | null; relationship?: string | null }[];
  addons?: { name: string; premiumPaise?: number | null }[];
  nominee?: { name?: string | null; relationship?: string | null } | null;
  intermediary?: { name?: string | null; code?: string | null; phone?: string | null } | null;
  tpaName?: string | null;
  referenceBy?: string | null;
  commissionPercent?: number | null;
  customerPaymentMode?: 'Cash' | 'Online' | 'Cheque' | 'ECS' | null;
  details?: Record<string, string | number> | null;
  documents?: PolicyDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface PolicyDocument {
  documentId: string;
  fileName: string;
  sizeBytes: number;
  pages: number | null;
  uploadedAt: string;
}

/** The company's own insurance companies and their plans (Settings, policy form). */
export interface InsuranceCompany {
  id: string;
  name: string;
  plans: { id: string; name: string }[];
}

/** Status of one policy-form field prefilled from a PDF. */
export type FieldStatus = 'FOUND' | 'NOT_FOUND' | 'NOT_APPLICABLE' | 'MASKED' | 'NEEDS_REVIEW';
export interface FieldInfo {
  status: FieldStatus;
  page?: number;
  original?: string;
  note?: string;
}
export interface PolicyPrefill {
  prefill: Record<string, unknown> & { details?: Record<string, string | number> };
  fields: Record<string, FieldInfo>;
  matches: {
    customers: { id: string; name: string; email: string; phone: string; reasons: string[] }[];
    /** One clear existing-customer match, used without asking. */
    autoCustomerId?: string | null;
    insurer: { extractedName: string | null; matchedId: string | null; candidates: { id: string; name: string }[] };
    plan: { extractedName: string | null; matchedId: string | null; candidates: { id: string; name: string }[] };
  };
}

export type ClaimStatus = 'Submitted' | 'UnderReview' | 'Approved' | 'Rejected' | 'Settled' | 'Closed';

export interface Claim {
  _id: string;
  claimNumber: string;
  policyId: string;
  customerId: string;
  policy?: { _id: string; policyNumber: string; insurer?: string; type?: string; sumInsuredPaise?: number } | null;
  customer?: { _id: string; name: string; email?: string; phone?: string } | null;
  incidentDate: string;
  reportedDate: string;
  description: string;
  claimedAmountPaise: number;
  approvedAmountPaise?: number | null;
  settledAmountPaise?: number | null;
  status: ClaimStatus;
  decisionNote?: string;
  history?: HistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffProfile {
  designation?: string;
  employeeCode?: string;
  branch?: string;
  department?: string;
  joiningDate?: string;
  employmentStatus: 'Active' | 'OnLeave' | 'Resigned' | 'Terminated';
  workPhone?: string;
  notes?: string;
}

export interface StaffMember {
  userId: string;
  name: string;
  email: string;
  role: TenantRole;
  joinedAt: string | null;
  profile: StaffProfile | null;
}

export interface Invitation {
  id: string;
  email: string;
  role: TenantRole;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  emailStatus: 'SENT' | 'FAILED' | 'SKIPPED';
  sendCount: number;
  createdAt: string;
  acceptedAt: string | null;
}

export interface DeviceSession {
  id: string;
  scope: 'tenant' | 'platform';
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent?: string | null;
  current: boolean;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  errors?: Array<{ field: string; message: string }>;
}


// ---- AI policy extraction (Upload Policy) ----
export type ExtractionStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type ExtractionStage = 'QUEUED' | 'CHECKING_PDF' | 'LIMITING_PAGES' | 'READING_TEXT' | 'AI_READING' | 'VALIDATING' | 'DONE';

export interface ExtractionConfig {
  available: boolean;
  unavailableReason: string | null;
  maxPages: number;
  maxFileSizeMb: number;
  insuranceTypes: string[];
  model: string;
  aiCredits: { assigned: number | null; used: number; remaining: number | null };
  resultRetentionMinutes: number;
}

export interface ExtractionJob {
  id: string;
  status: ExtractionStatus;
  stage: ExtractionStage;
  /** Detected from the PDF by the AI (null until read, or when it can't be told). */
  insuranceType: string | null;
  file: { name: string; sizeBytes: number };
  pages: { original: number | null; processed: number | null; excluded: number | null; maxPages: number };
  method: 'text' | 'ai-vision' | null;
  result: { ai_data: Record<string, unknown>; sourcePages: Record<string, number> | null; missingFields: string[]; warnings: string[] } | null;
  error: { code: string; message: string } | null;
  credit: { charged: boolean; refunded: boolean };
  /** Set once a policy was saved from this PDF. */
  savedPolicyId: string | null;
  documentAvailable: boolean;
  /** The policy form prefilled from this PDF (completed and not yet saved). */
  form?: PolicyPrefill | null;
  cancelRequested: boolean;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  resultExpiresAt: string | null;
}

/** One policy row in the dashboard summary. */
export interface PolicySummaryRow {
  _id: string;
  policyNumber: string;
  type: PolicyType;
  insurer: string;
  planName?: string | null;
  premiumPaise: number;
  startDate: string;
  endDate: string;
  createdAt: string;
  status: PolicyStatus;
  effectiveStatus: PolicyStatus;
  customer: { _id: string; name: string; phone?: string } | null;
}

/** GET /v1/app/policies/summary: the dashboard overview. Amounts are paise. */
export interface PolicySummary {
  totals: { policies: number; premiumPaise: number };
  byStatus: Partial<Record<PolicyStatus, { count: number; premiumPaise: number }>>;
  byType: { type: PolicyType; count: number; premiumPaise: number }[];
  /** Last 6 months, oldest first; month is "YYYY-MM" (India time). */
  monthly: { month: string; count: number; premiumPaise: number }[];
  renewalsDue: { count: number; policies: PolicySummaryRow[] };
  recent: PolicySummaryRow[];
}
