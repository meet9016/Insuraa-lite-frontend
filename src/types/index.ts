/**
 * Shared TypeScript types for API data: User, workspace, permissions, Customer, Policy, staff,
 * invitations, device sessions and the ApiResponse envelope.
 * Users, workspaces and roles follow the multi-tenant backend: a role belongs to a membership in one workspace.
 */
/** Role inside the current workspace (tenant), highest first. */
export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff' | 'agent' | 'viewer';
/** An agent sees only the policies assigned to them (enforced by the backend). */
export const ROLE_RANK: Record<TenantRole, number> = { owner: 50, admin: 40, manager: 30, staff: 20, agent: 15, viewer: 10 };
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
  | 'customers.read' | 'customers.create' | 'customers.update' | 'customers.delete' | 'customers.appInvite'
  | 'documents.request' | 'documents.sharedRead' | 'customerRequests.read' | 'customerRequests.manage'
  | 'policies.read' | 'policies.create' | 'policies.update' | 'policies.delete' | 'policies.assign' | 'policies.team' | 'policies.export'
  | 'agents.read' | 'agents.manage'
  | 'followups.read' | 'followups.manage'
  | 'familyGroups.read' | 'familyGroups.manage' | 'familyGroups.export'
  | 'commissions.read' | 'commissions.manage' | 'commissions.approve' | 'commissions.export'
  | 'reports.export'
  | 'claims.read' | 'claims.create' | 'claims.update' | 'claims.decide'
  | 'staff.read' | 'staff.update'
  | 'team.read' | 'team.invite' | 'team.manage'
  | 'billing.read' | 'billing.manage' | 'settings.manage'
  | 'storage.manage';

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
  /** Policy quota and policy credits (trial: 50 each). aiCredits = policy credits (one per PDF read). */
  entitlements: { source: 'none' | 'trial' | 'subscription'; policies: Allowance; aiCredits: Allowance & { allocated?: number; unallocated?: number | null } };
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
  status: 'invited' | 'active' | 'suspended' | 'disabled';
  joinedAt?: string;
  userId: Pick<User, '_id' | 'name' | 'email' | 'status' | 'lastLoginAt'>;
  permissions: Permission[];
  permissionGrants: Permission[];
  permissionDenials: Permission[];
  /** The member's organization profile (present with staff.read). */
  profile?: StaffProfile | null;
}

/** GET /v1/app/team/permission-catalog: what the Staff and Team page offers. */
export interface PermissionCatalog {
  roles: ('admin' | 'staff' | 'agent')[];
  modules: { key: string; label: string; actions: { label: string; permissions: Permission[] }[] }[];
  staffDefaults: Permission[];
}

export interface Plan {
  _id: string;
  code: string;
  name: string;
  description?: string;
  priceInPaise: number;
  interval: 'month' | 'year';
  /** policyCredits: policy uploads per billing period (null = unlimited). */
  limits: { maxUsers: number | null; policyCredits?: number | null };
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

export interface BillingSubscription {
  _id: string;
  planId: string;
  planSnapshot: {
    code?: string;
    name: string;
    priceInPaise: number;
    currency?: string;
    interval: 'month' | 'year';
    limits?: { maxUsers?: number | null; policyCredits?: number | null };
    features?: string[];
  };
  status: 'active' | 'past_due' | 'cancelled' | 'expired';
  policyCredits?: number | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  gateway: 'manual' | 'razorpay' | 'stripe';
  gatewaySubscriptionId?: string;
  createdAt: string;
}

export interface BillingPayment {
  _id: string;
  subscriptionId?: string | null;
  amountInPaise: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  gateway: 'manual' | 'razorpay' | 'stripe';
  gatewayPaymentId?: string;
  gatewayOrderId?: string;
  note?: string;
  paidAt?: string;
  createdAt: string;
}

export interface BillingHistory {
  subscriptions: BillingSubscription[];
  payments: BillingPayment[];
}

export interface RazorpayPlanPayment {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  status: string;
  method: string;
  planId: string;
  planName: string;
  interval: string;
  description: string;
  errorDescription?: string;
  verified: boolean;
  createdAt: number;
}

export type CustomerStatus = 'Lead' | 'Active' | 'Inactive';

export interface Customer {
  _id: string;
  /** Customer id shown to people (CUS-1001). */
  code?: string;
  name: string;
  /** Optional (policy PDFs often mask it). */
  email?: string;
  /** PAN (read from a policy PDF or entered). */
  pan?: string | null;
  phone: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  /** Individual (a person) or Corporate (a company); older records are Individual. */
  customerType?: 'Individual' | 'Corporate';
  firstName?: string;
  middleName?: string;
  lastName?: string;
  companyName?: string;
  source?: string;
  height?: string;
  weightKg?: number | null;
  maritalStatus?: 'Single' | 'Married' | 'Divorced' | 'Widowed';
  education?: string;
  /** Last 4 digits of the Aadhaar number (the full number is never stored). */
  aadhaarLast4?: string | null;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  status: CustomerStatus;
  notes?: string;
  /** Agent who owns this customer (created it from their portal). */
  ownerAgentId?: string | null;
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

/** One change in a policy's history. */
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
  customer?: { _id: string; name: string; code?: string | null; email?: string; phone?: string } | null;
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
  history?: HistoryEntry[];
  // FRD 8.2 policy form fields (optional; older policies don't have them)
  insuranceCompanyId?: string | null;
  /** Insurance Type Master code. */
  insuranceTypeCode?: string | null;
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
  nominee?: { name?: string | null; relationship?: string | null; dateOfBirth?: string | null } | null;
  intermediary?: { name?: string | null; code?: string | null; phone?: string | null } | null;
  tpaName?: string | null;
  imdName?: string | null;
  referenceBy?: string | null;
  commissionPercent?: number | null;
  customerPaymentMode?: 'Cash' | 'Online' | 'Cheque' | 'ECS' | null;
  /** The company's own agent the policy is assigned to (set with POST /policies/:id/agent). */
  agentId?: string | null;
  agent?: AgentRef | null;
  /** Not Life: the total premium is paid in instalments, by premiumFrequency. */
  payInInstalments?: boolean;
  familyGroupId?: string | null;
  familyGroup?: { _id: string; name: string; code: string | null } | null;
  /** Policy details only: the policyholder's own group, when the policy has none. */
  customerGroup?: { _id: string; name: string; code: string | null } | null;
  /** Policy details only: who had the policy before and after each agent change. */
  agentHistory?: { at: string; by: { _id: string; name: string } | null; from: string | null; fromName: string | null; to: string | null; toName: string | null }[];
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
  /** Company master (Phase 3). */
  active?: boolean;
  aliases?: string[];
  source?: 'manual' | 'pdf' | 'catalog';
  catalog?: CatalogInsurer | null;
  usage?: number;
  createdAt?: string;
  updatedAt?: string;
}

/** A legal insurer of the platform catalogue, with its group. */
export interface CatalogInsurer {
  id: string;
  code: string;
  displayName: string;
  legalName: string;
  category: 'Life' | 'General' | 'Health' | 'Reinsurance';
  group: { id: string; code: string; name: string } | null;
  aliases?: string[];
  inMyList?: boolean;
}
export interface InsurerCandidate extends CatalogInsurer {
  confidence: 'High' | 'Medium' | 'Low';
  reasons: string[];
}
export interface InsurerMatch {
  printed: string | null;
  insurer: CatalogInsurer | null;
  candidates: InsurerCandidate[];
}

/** Insurance Type Master (GET /v1/app/insurance-types). */
export interface InsuranceTypeMaster {
  code: string;
  name: string;
  description: string | null;
  formType: PolicyType;
  category: string | null;
  subTypeField: string | null;
  aliases: string[];
  subTypes: { code: string; name: string }[];
}
export interface TypeMatch {
  typeCode: string | null;
  typeName: string | null;
  formType: string | null;
  subTypeField: string | null;
  subTypeCode: string | null;
  subTypeName: string | null;
  confidence: 'High' | 'Medium' | 'Low' | null;
  reasons: string[];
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
    customers: { id: string; name: string; email: string; phone: string; reasons: string[]; confidence?: 'High' | 'Medium' | 'Low'; conflicts?: string[] }[];
    /** One clear existing-customer match, used without asking. */
    autoCustomerId?: string | null;
    insurer: { extractedName: string | null; matchedId: string | null; candidates: { id: string; name: string }[]; catalog?: InsurerMatch | null };
    insuranceType?: TypeMatch | null;
    insuredCustomers?: { insuredName: string; relationship: string | null; customers: { id: string; name: string; phone: string }[] }[];
    plan: { extractedName: string | null; matchedId: string | null; candidates: { id: string; name: string }[] };
    /** Households the policy probably belongs to (only for users who may read family groups). */
    familyGroups?: FamilySuggestion[];
    /** The printed agent compared with the Agent Master (only for users who may assign agents). */
    agent?: { extracted: { name: string | null; code: string | null; phone: string | null; imdName: string | null }; candidates: AgentCandidate[]; autoAgentId: string | null } | null;
  };
}

export type Confidence = 'High' | 'Medium' | 'Low';
export interface MatchReason {
  strength: 'strong' | 'supporting' | 'weak';
  text: string;
}
export interface FamilySuggestion {
  groupId: string;
  name: string;
  memberCount: number;
  confidence: Confidence;
  reasons: MatchReason[];
}
export interface AgentCandidate {
  id: string;
  name: string;
  agentCode: string | null;
  parentName: string | null;
  confidence: Confidence;
  reasons: MatchReason[];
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

export interface Invitation {
  id: string;
  email: string;
  role: TenantRole;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  /** QUEUED: accepted for delivery, the email worker sends it shortly. */
  emailStatus: 'QUEUED' | 'SENT' | 'FAILED' | 'SKIPPED';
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
export type ExtractionStage = 'QUEUED' | 'CHECKING_PDF' | 'LIMITING_PAGES' | 'READING_TEXT' | 'AI_READING' | 'VALIDATING' | 'SAVING_DRAFT' | 'DONE';
export type ExtractionLifecycle = 'queued' | 'processing' | 'review_ready' | 'review_in_progress' | 'completed' | 'failed' | 'cancelled';

export interface ExtractionConfig {
  available: boolean;
  unavailableReason: string | null;
  maxPages: number;
  maxFileSizeMb: number;
  insuranceTypes: string[];
  model: string;
  /** The signed-in member's credits: an agent's allocation, or the company's pool. */
  credits: PolicyCredits;
  aiCredits: { assigned: number | null; used: number; remaining: number | null };
}

// ---- Zero-touch save from a PDF (POST /policy-extractions/:id/save) ----
export interface SetupSummary {
  customer: { id: string; name: string; action: 'created' | 'matched' | 'chosen'; matchedBy: string | null; filled: string[] };
  family: { id: string; name: string; action: 'created' | 'joined'; membersAdded: string[] } | null;
  agent: { id: string; name: string } | null;
  warnings: string[];
}

// ---- Policy credits (one per policy PDF uploaded and read) ----
export interface CompanyCredits {
  scope?: 'company';
  /** null = unlimited. */
  total: number | null;
  used: number;
  remaining: number | null;
  allocatedToAgents: number;
  usedByAgents: number;
  usedByCompany: number;
  /** Not reserved for any agent: what the company can still use or allocate. */
  unallocated: number | null;
  low: boolean;
}

export interface AgentCredits {
  scope?: 'agent';
  allocated: number;
  used: number;
  remaining: number;
  low: boolean;
}

export type PolicyCredits = (CompanyCredits & { scope: 'company' }) | (AgentCredits & { scope: 'agent' });

export interface AgentCreditRow extends AgentCredits {
  membershipId: string;
  agentId: string;
  name: string;
  email: string | null;
  agentCode: string | null;
  status: 'active' | 'inactive' | 'removed';
}

export interface CreditOverview {
  company: CompanyCredits;
  agents: AgentCreditRow[];
}

export interface ExtractionJob {
  id: string;
  status: ExtractionStatus;
  /** Where this reading is, as people see it (worked out by the backend). */
  lifecycle: ExtractionLifecycle;
  stage: ExtractionStage;
  /** Detected from the PDF by the AI (null until read, or when it can't be told). */
  insuranceType: string | null;
  file: { name: string; sizeBytes: number };
  pages: { original: number | null; processed: number | null; excluded: number | null; maxPages: number };
  method: 'text' | 'ai-vision' | null;
  result: { ai_data: Record<string, unknown>; sourcePages: Record<string, number> | null; missingFields: string[]; warnings: string[] } | null;
  error: { code: string; message: string } | null;
  credit: { charged: boolean; refunded: boolean; settled: boolean };
  /** The review draft: the form as the user last left it (null until they change something). */
  review: { status: 'PENDING' | 'IN_PROGRESS' | 'SAVED'; values: Record<string, unknown> | null };
  /** A failed reading whose file is kept and can be read again. */
  canRetry: boolean;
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

// ---- Agents, follow-ups, family groups, commissions ----

export interface AgentRef {
  _id: string;
  name: string;
  agentCode: string | null;
  active: boolean;
}

export interface AgentProfile extends StaffProfile {
  agentCode?: string;
  address?: string;
  firstName?: string;
  lastName?: string;
  contactEmail?: string;
  pincode?: string;
  parentAgentId?: string | null;
}

export type AgentStats = { policies: number; activePolicies: number; premiumPaise: number; commission: Partial<Record<CommissionStatus, { count: number; payoutPaise: number }>> };

/**
 * An agent or sub-agent of the current company (GET /v1/app/agents). userId is the agent id
 * (a login agent's user id, or the Agent Master record's id). Amounts are paise.
 */
export interface Agent {
  userId: string;
  membershipId: string | null;
  name: string;
  /** Login email, else the record's contact email. */
  email: string | null;
  loginEmail: string | null;
  /** active: can sign in; invited: login invitation pending; none: record only. */
  login: 'active' | 'invited' | 'none';
  invitedEmail: string | null;
  phone?: string | null;
  status: 'active' | 'inactive';
  accountStatus: 'active' | 'blocked' | null;
  lastLoginAt: string | null;
  joinedAt: string | null;
  profile: AgentProfile | null;
  parent: { userId: string; name: string } | null;
  subAgentCount: number;
  stats: AgentStats;
  byProduct?: { type: PolicyType; count: number; premiumPaise: number }[];
  monthly?: { month: string; count: number; premiumPaise: number }[];
  recentPolicies?: Pick<Policy, '_id' | 'policyNumber' | 'type' | 'insurer' | 'premiumPaise' | 'endDate' | 'status'>[];
  subAgents?: { userId: string; name: string; status: 'active' | 'inactive'; agentCode: string | null; stats: AgentStats }[];
}

/** An active agent to choose when assigning a policy (GET /v1/app/agents/options). */
export interface AgentOption {
  _id: string;
  name: string;
  agentCode: string | null;
  mobile: string | null;
  parentName: string | null;
}

/** GET /v1/app/agents/me/dashboard: the signed-in agent's own figures. Amounts are paise. */
export interface AgentDashboard {
  policies: { total: number; active: number; renewalsDue30: number; premiumPaise: number; mine: number; team: number };
  followUps: { today: number; upcoming: number; overdue: number };
  commission: { pendingPaise: number; approvedPaise: number; paidPaise: number };
  subAgents: number;
}

export type FollowUpStatus = 'Pending' | 'Completed' | 'Rescheduled' | 'Cancelled';
export const FOLLOW_UP_TYPES = ['Renewal', 'Customer Call', 'Payment', 'Documentation', 'Policy Issuance', 'Claim Enquiry', 'General'] as const;
export type FollowUpType = (typeof FOLLOW_UP_TYPES)[number];
export const FOLLOW_UP_PRIORITIES = ['Low', 'Normal', 'High'] as const;
export type FollowUpPriority = (typeof FOLLOW_UP_PRIORITIES)[number];
export interface FollowUp {
  _id: string;
  policyId: string | null;
  customerId?: string | null;
  /** Set when it is about a customer, not one of their policies. */
  customer?: { _id: string; name: string; phone?: string } | null;
  dueAt: string;
  type?: FollowUpType;
  priority?: FollowUpPriority;
  notes?: string | null;
  status: FollowUpStatus;
  /** Pending and past its time = Overdue (computed by the backend). */
  effectiveStatus: FollowUpStatus | 'Overdue';
  outcome?: string | null;
  closedAt?: string | null;
  closedBy?: { _id: string; name: string } | null;
  createdBy?: { _id: string; name: string } | null;
  rescheduledFromId?: string | null;
  rescheduledToId?: string | null;
  createdAt: string;
  policy: { _id: string; policyNumber: string; type: PolicyType; insurer: string; endDate: string; customer: { name: string; phone?: string } | null; agent: AgentRef | null } | null;
}

/** Relationship to the household's member marked Self. Spouse is kept for older records. */
export const RELATIONSHIPS = ['Self', 'Husband', 'Wife', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Father-in-law', 'Mother-in-law', 'Grandfather', 'Grandmother', 'Grandson', 'Granddaughter', 'Other'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];
/** Offered for new members (Spouse is replaced by Husband / Wife). */
export const MEMBER_RELATIONSHIPS = RELATIONSHIPS.filter((r) => r !== 'Spouse');

export interface FamilyMember {
  _id: string;
  name: string;
  relationship: Relationship;
  gender?: 'Male' | 'Female' | 'Other' | null;
  dateOfBirth?: string | null;
  mobile?: string | null;
  email?: string | null;
  customerId?: string | null;
  notes?: string | null;
  customer?: { _id: string; name: string; code?: string | null; phone?: string; email?: string | null } | null;
  /** Group details only: this member's policies. */
  stats?: import('../lib/crm').PortfolioFigures | null;
}

export interface FamilyGroup {
  _id: string;
  /** Group code (GRP-1001). */
  code?: string;
  groupType?: import('../lib/crm').GroupType;
  /** Group details only: the members' policies and renewals together. */
  combined?: import('../lib/crm').PortfolioFigures & { renewals: import('../lib/crm').RenewalRow[] };
  name: string;
  primaryContactName?: string | null;
  primaryContactMobile?: string | null;
  secondaryMobile?: string | null;
  primaryMemberId?: string | null;
  email?: string | null;
  address?: string | null;
  description?: string | null;
  members: FamilyMember[];
  memberCount?: number;
  policyCount?: number;
  policies?: (Pick<Policy, '_id' | 'policyNumber' | 'type' | 'insurer' | 'planName' | 'premiumPaise' | 'sumInsuredPaise' | 'startDate' | 'endDate' | 'status' | 'effectiveStatus'> & {
    customer: { name: string; phone?: string } | null;
    agent: AgentRef | null;
    insuredPersons: { name: string; relationship: string | null }[];
  })[];
  createdBy?: { _id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export type CommissionStatus = 'Pending' | 'Approved' | 'Paid' | 'Cancelled';
export type PremiumBasis = 'Net' | 'Gross' | 'OD';
/** Amounts are paise; rates are basis points (1% = 100). */
export interface Commission {
  _id: string;
  policyId: string;
  policyNumber: string;
  agentId?: string | null;
  agent?: AgentRef | null;
  product: PolicyType;
  insurer: string;
  premiumBasis: PremiumBasis;
  premiumPaise: number;
  calculation: CommissionCalculation;
  rateBp?: number | null;
  fixedPaise?: number | null;
  commissionPaise: number;
  tdsBp: number;
  tdsPaise: number;
  payoutPaise: number;
  customer?: string | null;
  distribution?: 'unset' | 'agency' | 'shared';
  agentShareType?: 'Percentage' | 'Fixed' | 'Manual' | null;
  agentShareBp?: number | null;
  agentFixedPaise?: number | null;
  agentGrossPaise?: number;
  agentTdsBp?: number;
  agentTdsPaise?: number;
  agentNetPaise?: number;
  agencyAdjustmentPaise?: number;
  agentAdjustmentPaise?: number;
  onHold?: boolean;
  holdReason?: string | null;
  ledger: CommissionLedger;
  allocations?: CommissionAllocationRow[];
  adjustments?: { at: string; by: { name: string } | null; agencyPaise: number; agentPaise: number; reason: string }[];
  status: CommissionStatus;
  notes?: string | null;
  approvedAt?: string | null;
  approvedBy?: { name: string } | null;
  paidAt?: string | null;
  paidBy?: { name: string } | null;
  paymentReference?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdBy?: { name: string } | null;
  history?: { at: string; by: { name: string } | null; action: string; from?: string | null; to?: string | null }[];
  createdAt: string;
  updatedAt: string;
}
export type CommissionCalculation = 'Percentage' | 'Fixed' | 'Manual' | 'Override';
export type AgencySettlement = 'Pending' | 'Partially Settled' | 'Settled' | 'On Hold' | 'Cancelled' | 'Paid Earlier';
export type AgentSettlement = 'Payable' | 'Partially Paid' | 'Paid' | 'On Hold' | 'Cancelled';
/** Insurer -> agency and agency -> agent, always separate. Agents get only their own side. */
export interface CommissionLedger {
  distribution: 'unset' | 'agency' | 'shared';
  needsShare: boolean;
  grossPaise: number | null;
  retainedPaise: number | null;
  agency: { expectedPaise: number; receivedPaise: number; outstandingPaise: number; status: AgencySettlement } | null;
  agent: { payablePaise: number; paidPaise: number; outstandingPaise: number; status: AgentSettlement } | null;
}
export interface CommissionAllocationRow {
  _id: string;
  paymentId: string;
  commissionId: string;
  policyId: string;
  policyNumber: string;
  direction: 'incoming' | 'outgoing';
  amountPaise: number;
  state: 'Active' | 'Reversed';
  reversalReason?: string | null;
  createdAt: string;
  createdBy?: { name: string } | null;
  payment?: { reference: string; paymentDate: string; mode: string; transactionRef?: string | null; insurerName?: string | null } | null;
}
export type CommissionPaymentStatus = 'Unallocated' | 'Partially Allocated' | 'Fully Allocated' | 'Reversed';
export interface CommissionPayment {
  _id: string;
  direction: 'incoming' | 'outgoing';
  reference: string;
  party: string;
  insuranceCompanyId?: string | null;
  agentId?: string | null;
  amountPaise: number;
  allocatedPaise: number;
  unallocatedPaise: number;
  paymentStatus: CommissionPaymentStatus;
  paymentDate: string;
  mode: string;
  transactionRef?: string | null;
  bankRef?: string | null;
  notes?: string | null;
  attachment?: { fileName: string; sizeBytes: number } | null;
  state: 'Active' | 'Reversed';
  reversalReason?: string | null;
  reversedAt?: string | null;
  createdBy?: { name: string } | null;
  createdAt: string;
  allocations?: CommissionAllocationRow[];
  history?: { at: string; by: { name: string } | null; action: string; from?: string | null; to?: string | null }[];
}
export interface EligibleCommission {
  commissionId: string;
  policyId: string;
  policyNumber: string;
  customer: string | null;
  product: string;
  insurer: string;
  expectedPaise: number;
  settledPaise: number;
  remainingPaise: number;
}
export interface CommissionSummary {
  records: number;
  agency: { expectedPaise: number; receivedPaise: number; outstandingPaise: number } | null;
  agent: { payablePaise: number; paidPaise: number; outstandingPaise: number };
  unallocated: { incoming: { amountPaise: number; count: number }; outgoing: { amountPaise: number; count: number } };
  paidEarlier: { count: number; payoutPaise: number } | null;
  needsShare: number;
  hasAgentCommission: boolean;
}
export interface AgentCommissionRow {
  agent: AgentRef | null;
  policies: number;
  payablePaise: number;
  paidPaise: number;
  outstandingPaise: number;
  needsShare: number;
  paymentStatus: string;
}
export type CommissionTotals = Partial<Record<CommissionStatus, { count: number; commissionPaise: number; tdsPaise: number; payoutPaise: number }>>;

/** GET /v1/app/family-groups/summary. */
export interface FamilySummary {
  families: number;
  members: number;
  linkedPolicies: number;
  policiesWithoutFamily: number;
  averageSize: number;
}

/** A person suggested for a household (GET /v1/app/family-groups/:id/suggestions). */
export interface SuggestedPerson {
  name: string;
  relationship: Relationship;
  gender: 'Male' | 'Female' | 'Other' | null;
  dateOfBirth: string | null;
  customerId: string | null;
  mobile: string | null;
  email: string | null;
  confidence: Confidence;
  reasons: string[];
}
export interface GroupSuggestions {
  people: SuggestedPerson[];
  policies: { _id: string; policyNumber: string; type: PolicyType; insurer: string; customerName: string | null; reason: string }[];
}

/** A household that could be created or completed from existing records (GET /v1/app/family-groups/discover). */
export interface HouseholdProposal {
  key: string;
  kind: 'new' | 'existing';
  group: { id: string; name: string } | null;
  suggestedName: string;
  reasons: string[];
  customers: { id: string; name: string; phone: string; email: string | null }[];
  people: { name: string; relationship: Relationship; gender: 'Male' | 'Female' | 'Other' | null; dateOfBirth: string | null; source: string }[];
  policies: { id: string; policyNumber: string; type: PolicyType; insurer: string | null; customerName: string | null }[];
  ignoreIds: string[];
}

// ---- Customer Book (Phase 3) ----

export interface BookSummary {
  customers: number;
  multiPolicy: number;
  premiumUnderManagementPaise: number;
  livePolicies: number;
  atRisk: { premiumPaise: number; policies: number; firstDue: string | null };
  overdue: { premiumPaise: number; policies: number };
  unreachable: { customers: number; premiumPaise: number };
  top: { _id: string; name: string; policies: number; premiumPaise: number }[];
  statusBreakdown: Partial<Record<PolicyStatus, number>>;
  newCustomersByMonth: { month: string; count: number }[];
  byInsurer: { name: string; count: number; premiumPaise: number }[];
  byGroup: { name: string; count: number; premiumPaise: number }[];
  byType: { code: string; name: string; count: number; premiumPaise: number }[];
}

export interface BookCustomer {
  _id: string;
  name: string;
  phone: string;
  email: string | null;
  reachable: boolean;
  policies: number;
  livePolicies: number;
  premiumPaise: number;
  insurers: string[];
  nextRenewal: { date: string; policyNumber: string; policyId: string } | null;
  dueSoon: number;
  overdue: number;
  agents: { _id: string; name: string }[];
  owner: string | null;
  family: { _id: string; name: string; code: string | null } | null;
  code: string | null;
  status: CustomerStatus;
  /** Another customer has the same name. */
  sameName: boolean;
  lastActivity: string;
  createdAt: string;
}

export interface DuplicateCandidate {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  confidence: 'High' | 'Medium' | 'Low';
  reasons: string[];
  code: string | null;
  group: { _id: string; name: string; code: string | null } | null;
  agent: string | null;
  policies: string[];
}

export interface PortalLinkInfo {
  _id: string;
  customerId: string;
  linkHint: string;
  status: 'active' | 'revoked';
  locked: boolean;
  createdAt: string;
  revokedAt: string | null;
  lastAccessAt: string | null;
  accessCount: number;
  createdBy?: { _id: string; name: string } | null;
  customer?: { _id: string; name: string; phone: string } | null;
}

export interface CustomerProfile {
  customer: Customer & { reachable: boolean; owner: string | null; canRename: boolean };
  totals: { policies: number; livePolicies: number; premiumPaise: number; insurers: string[] };
  metrics: {
    policies: number;
    active: number;
    expiredOrLapsed: number;
    upcomingRenewals: number;
    overdueRenewals: number;
    activePremiumPaise: number;
    nextRenewal: import('../lib/crm').RenewalRow | null;
    nextPremiumDue: import('../lib/crm').RenewalRow | null;
    lastInteraction: string | null;
    premium: { tracked: boolean; outstandingPaise: number; receivedPaise: number };
  };
  renewalItems: import('../lib/crm').RenewalRow[];
  reminders: { noteId: string; dueAt: string; content: string; type: string }[];
  policies: {
    premiumFrequency: PremiumFrequency;
    paymentMode: string | null;
    _id: string;
    policyNumber: string;
    type: PolicyType;
    typeName: string;
    insurer: string;
    planName: string | null;
    premiumPaise: number;
    sumInsuredPaise: number;
    startDate: string;
    endDate: string;
    status: PolicyStatus;
    agent: AgentRef | null;
    insuredPersons: { name: string; relationship: string | null }[];
    nominee: { name: string; relationship: string | null } | null;
    familyGroupId: string | null;
    documents?: { documentId: string; fileName: string; sizeBytes: number }[];
  }[];
  renewals: { policyNumber: string; insurer: string; startDate: string; endDate: string; status: PolicyStatus }[];
  insuredPersons: { name: string; relationships: string[]; policies: string[] }[];
  families: { _id: string; name: string; code: string | null; groupType: string; relationship: string | null; members: { name: string; relationship: string }[] }[];
  followUps: { _id: string; policyId: string | null; priority?: FollowUpPriority; dueAt: string; status: FollowUpStatus; effectiveStatus: FollowUpStatus | 'Overdue'; type?: FollowUpType; notes: string | null; outcome: string | null; policyNumber: string | null }[];
  duplicates: DuplicateCandidate[];
  portalLinks: PortalLinkInfo[];
}
