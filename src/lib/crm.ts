/**
 * Customer 360, Policy 360 and premium calendar: API types and small helpers shared by their pages.
 * Amounts are paise; calendar days are "YYYY-MM-DD" (the API sends them as UTC midnights).
 */
import api from './api';
import { openPolicyDocument } from './insurers';
import { openPendingTab, showOrSave } from './documentCache';
import { fetchStaffDocument, prefetchStaffDocument } from './staffDocuments';
import { inr } from './workflow';
import type { BadgeProps } from '../components/ui/Badge';
import type { FollowUpType, PolicyStatus, PolicyType } from '../types';

type Variant = NonNullable<BadgeProps['variant']>;

// ---------- renewals ----------

/** The stages a person sets, in the order of the work. Upcoming and Expired follow from the date. */
export const RENEWAL_STAGES = ['Contact Pending', 'Contacted', 'Follow-up Required', 'Quote Shared', 'Awaiting Customer', 'Renewed', 'Lost'] as const;
export type RenewalStage = (typeof RENEWAL_STAGES)[number];
export type ShownStage = RenewalStage | 'Upcoming' | 'Expired';
export const ALL_STAGES: ShownStage[] = ['Upcoming', ...RENEWAL_STAGES, 'Expired'];
export const isOpenStage = (s: ShownStage | null) => s !== null && s !== 'Renewed' && s !== 'Lost';

export const STAGE_VARIANT: Record<ShownStage, Variant> = {
  Upcoming: 'neutral',
  'Contact Pending': 'warning',
  Contacted: 'info',
  'Follow-up Required': 'warning',
  'Quote Shared': 'info',
  'Awaiting Customer': 'info',
  Renewed: 'success',
  Lost: 'neutral',
  Expired: 'danger',
};

export type EventKind = 'renewal' | 'premium' | 'maturity';
export const KIND_LABEL: Record<EventKind, string> = { renewal: 'Renewal', premium: 'Premium due', maturity: 'Maturity' };

export interface GroupRef {
  _id: string;
  name: string;
  code: string | null;
}

export interface RenewalRow {
  key: string;
  kind: EventKind;
  policyId: string;
  policyNumber: string;
  date: string;
  daysLeft: number;
  type: PolicyType;
  typeName: string;
  insurer: string;
  planName: string | null;
  premiumPaise: number;
  estimatedPremiumPaise: number;
  /** Premium dates: whether it was received. */
  payment: DueStatus | null;
  policyStatus: PolicyStatus;
  stage: ShownStage | null;
  workStage: RenewalStage | null;
  remark: string | null;
  lostReason: string | null;
  customer: { _id: string; name: string; code: string | null; phone: string; email: string | null } | null;
  agent: { _id: string; name: string; agentCode: string | null; active: boolean } | null;
  group: GroupRef | null;
  nextFollowUp?: { _id: string; dueAt: string; type: FollowUpType } | null;
}

export interface PolicyRenewal {
  renewable: boolean;
  /** Instalments of the next 12 months (life policies). */
  premiumDates: RenewalRow[];
  current: (RenewalRow & { renewedAs: { _id: string; policyNumber: string } | null }) | null;
  cycles: { cycleEnd: string; stage: ShownStage; renewalPremiumPaise: number | null; lostReason: string | null; remark: string | null; renewedAs: { _id: string; policyNumber: string } | null; updatedAt: string }[];
  history: { cycleEnd: string; at: string; by: { name: string } | null; from: RenewalStage | null; to: RenewalStage; remark: string | null }[];
  candidates: { _id: string; policyNumber: string; insurer: string; startDate: string; endDate: string; premiumPaise: number }[];
}

export interface CalendarMonth {
  month: string;
  renewals: number;
  estimatedPremiumPaise: number;
  stages: Partial<Record<ShownStage, number>>;
  premiumDues: number;
  premiumDuePaise: number;
  maturities: number;
}
export interface CalendarOverview {
  fy: string;
  summary: { total: number; upcoming: number; dueSoon: number; renewed: number; lost: number; expired: number; estimatedPremiumPaise: number; openPremiumPaise: number; renewedPremiumPaise: number; receivedPremiumPaise: number; premiumDues: number; premiumDuePaise: number; maturities: number; stages: Partial<Record<ShownStage, number>> };
  months: CalendarMonth[];
  filters: { agents: { _id: string; name: string }[]; insurers: string[]; types: { code: string; name: string }[]; groups: { code: string | null; name: string }[] };
}

/** "12 days left", "Today", "3 days ago". */
export const daysText = (n: number) => (n === 0 ? 'Today' : n > 0 ? `${n} day${n === 1 ? '' : 's'} left` : `${-n} day${n === -1 ? '' : 's'} ago`);

// ---------- premium receipts ----------

export const RECEIPT_MODES = ['Cash', 'Cheque', 'UPI', 'Bank transfer', 'Card', 'Online', 'ECS', 'Other'] as const;
export type DueStatus = 'Paid' | 'Part paid' | 'Due' | 'Overdue' | 'Not recorded';
export interface PremiumDue {
  date: string;
  amountPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  status: DueStatus;
}
export interface PremiumReceipt {
  _id: string;
  policyId: string;
  dueDate: string;
  amountPaise: number;
  paidOn: string;
  mode: string;
  reference: string | null;
  note: string | null;
  createdBy: { _id: string; name: string } | null;
  voidedAt: string | null;
  voidedBy: { name: string } | null;
  voidReason: string | null;
}
export interface PolicyPremium {
  tracked: boolean;
  dues: PremiumDue[];
  outstandingPaise: number;
  receivedPaise: number;
  receipts: PremiumReceipt[];
}
export interface CustomerPremium {
  tracked: boolean;
  outstandingPaise: number;
  receivedPaise: number;
  policies: { policyId: string; policyNumber: string; tracked: boolean; outstandingPaise: number; receivedPaise: number; nextDue: PremiumDue | null }[];
  receipts: (PremiumReceipt & { policyNumber: string })[];
}

/** A random id; crypto.randomUUID only exists on https and localhost, and the app is also opened on a LAN address. */
export const newRequestId = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/** The answer of an action on many renewals. */
export interface BulkResult {
  done: number;
  failed: number;
  results: { policyId: string; ok: boolean; message: string | null }[];
}

/** The text a WhatsApp reminder opens with; the person can change it before sending. */
export const reminderText = (r: Pick<RenewalRow, 'customer' | 'typeName' | 'insurer' | 'date'>, agency?: string) => {
  const day = new Date(`${r.date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `Hello ${r.customer?.name ?? ''}, your ${r.typeName} policy with ${r.insurer} is due for renewal on ${day}. Please let us know if you would like us to renew it.${agency ? ` - ${agency}` : ''}`;
};

// ---------- financial years ----------

/** The financial year ("2026-27") a month ("2026-11") belongs to. */
export const fyOfMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  const a = m >= 4 ? y : y - 1;
  return `${a}-${String((a + 1) % 100).padStart(2, '0')}`;
};
export const addMonth = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
};
/** Years to choose from: four back, four ahead, always including the one shown. */
export const fyChoices = (current: string, shown: string) => {
  const start = Number(current.slice(0, 4));
  const years = Array.from({ length: 9 }, (_, i) => start + 4 - i);
  const own = Number(shown.slice(0, 4));
  if (!years.includes(own)) years.push(own);
  return years.sort((a, b) => b - a).map((a) => `${a}-${String((a + 1) % 100).padStart(2, '0')}`);
};
export const monthName = (month: string, style: 'short' | 'long' = 'long') => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1, 12).toLocaleDateString('en-IN', { month: style, year: 'numeric' });
};
/** The weeks of a month, Monday first; null outside the month. */
export const monthWeeks = (month: string): (string | null)[][] => {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7;
  const days = new Date(y, m, 0, 12).getDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
};

// ---------- notes and activity ----------

export const NOTE_TYPES = ['Conversation', 'Phone Call', 'WhatsApp', 'Email', 'Meeting', 'Renewal Discussion', 'Payment Discussion', 'Service Request', 'Follow-up', 'General'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

export interface CustomerNote {
  _id: string;
  type: NoteType;
  content: string;
  policy: { _id: string; policyNumber: string } | null;
  followUpAt: string | null;
  reminder: 'open' | 'overdue' | 'done' | null;
  attachments: { _id: string; name: string; mimeType: string; sizeBytes: number }[];
  createdBy: { _id: string; name: string } | null;
  mine: boolean;
  createdAt: string;
  editedAt: string | null;
}

export type TimelineKind = 'note' | 'followup' | 'renewal' | 'policy' | 'document' | 'customer';
export interface TimelineEvent {
  id: string;
  kind: TimelineKind;
  at: string;
  title: string;
  text: string | null;
  by: { _id: string; name: string } | null;
  policy: { _id: string; policyNumber: string } | null;
  status?: string | null;
  changes?: { field: string; from: string | null; to: string | null }[];
  note?: CustomerNote;
}

// ---------- files ----------

export const FILE_CATEGORIES = ['KYC', 'Identity', 'Policy Document', 'Policy Schedule', 'Endorsement', 'Proposal', 'Receipt', 'Medical', 'Claim', 'Other'] as const;

export interface CustomerFile {
  _id: string;
  source: 'file' | 'policy';
  category: string;
  name: string;
  documentDate: string | null;
  mimeType: string;
  sizeBytes: number;
  pages: number | null;
  policy: { _id: string; policyNumber: string } | null;
  uploadedBy: { _id: string; name: string } | null;
  uploadedAt: string;
  mine: boolean;
  /** Where it is kept: server (default), the agency's Google Drive, or being copied there. */
  storage?: import('./driveStorage').StorageBadge;
}

export const uploadCustomerFile = async (customerId: string, file: File, fields: { category: string; name?: string; policyId?: string; documentDate?: string }): Promise<CustomerFile> => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v) body.append(k, v);
  body.append('file', file);
  return (await api.post(`/v1/app/customers/${customerId}/files`, body, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 0 })).data.data;
};

const fileUrl = (customerId: string, f: Pick<CustomerFile, '_id'>) => `/v1/app/customers/${customerId}/files/${f._id}/content`;
const policyFileUrl = (f: Pick<CustomerFile, '_id' | 'policy'>) => `/v1/app/policies/${f.policy!._id}/documents/${f._id}`;

/**
 * Opens a file in a new tab, or downloads it (fetched with the session, never a public link). A file
 * opened before in this tab is only revalidated: no bytes move when it is unchanged (lib/documentCache.ts).
 */
export const openCustomerFile = async (customerId: string, f: Pick<CustomerFile, '_id' | 'name'>, download = false) => {
  // Opened before the request, so the browser still counts it as the person's click.
  const win = download ? null : openPendingTab();
  try {
    saveOrShow(await fetchStaffDocument(fileUrl(customerId, f), { disposition: download ? 'attachment' : 'inline' }), f.name, win, download);
  } catch (err) {
    win?.close();
    throw err;
  }
};
const saveOrShow = showOrSave;
/** A listed file of either kind: an agency file, or a PDF attached to a policy. */
export const openAnyFile = async (customerId: string, f: CustomerFile, download = false) => {
  if (f.source === 'file') return openCustomerFile(customerId, f, download);
  if (!download) return openPolicyDocument(f.policy!._id, f._id);
  saveOrShow(await fetchStaffDocument(policyFileUrl(f)), f.name, null, true);
};
/** Starts loading a listed file the pointer rests on (small files only; as for a preview), so opening it is immediate. */
export const prefetchAnyFile = (customerId: string, f: CustomerFile) =>
  f.source === 'file' ? prefetchStaffDocument(fileUrl(customerId, f), f.sizeBytes, { disposition: 'inline' }) : prefetchStaffDocument(policyFileUrl(f), f.sizeBytes);

// ---------- groups ----------

export const GROUP_TYPES = ['Family', 'Household', 'Business', 'Other'] as const;
export type GroupType = (typeof GROUP_TYPES)[number];

export interface PortfolioFigures {
  policies: number;
  active: number;
  activePremiumPaise: number;
  upcomingRenewals: number;
  nextRenewal: { date: string; policyId: string; policyNumber: string } | null;
}

// ---------- contact ----------

/** The 10-digit mobile of a full Indian number; null when masked or incomplete. */
export const mobileDigits = (phone?: string | null) => {
  const d = (phone ?? '').replace(/\D/g, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
};
export const callLink = (phone?: string | null) => (mobileDigits(phone) ? `tel:+91${mobileDigits(phone)}` : null);
export const whatsAppLink = (phone?: string | null, text?: string) => (mobileDigits(phone) ? `https://wa.me/91${mobileDigits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null);

/** ₹12.5L, ₹1.2Cr, ₹35K: for tiles and calendar cells. */
export const compactInr = (paise: number) => {
  const r = paise / 100;
  if (r >= 1e7) return `₹${+(r / 1e7).toFixed(2)}Cr`;
  if (r >= 1e5) return `₹${+(r / 1e5).toFixed(2)}L`;
  if (r >= 1e3) return `₹${+(r / 1e3).toFixed(1)}K`;
  return `₹${Math.round(r)}`;
};
export { inr };
