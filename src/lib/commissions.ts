/**
 * Commission payments on the client: API calls, and the plain arithmetic of the allocation screen
 * (unit-tested). The backend checks and calculates everything again; amounts here are integer paise.
 */
import api from './api';
import { newIdempotencyKey } from './extractions';
import { rupeesToPaise } from './workflow';
import { fetchStaffDocument } from './staffDocuments';
import type { AgencySettlement, AgentSettlement, CommissionPayment, CommissionPaymentStatus, CommissionSummary, EligibleCommission } from '../types';

export const PAYMENT_MODES = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash', 'Other'] as const;

export const EXPORTS: { value: string; label: string; agency?: boolean }[] = [
  { value: 'policies', label: 'Policy commissions' },
  { value: 'by-agent', label: 'By agent summary' },
  { value: 'agency-received', label: 'Agency commission received', agency: true },
  { value: 'agency-outstanding', label: 'Agency outstanding', agency: true },
  { value: 'agent-payable', label: 'Agent commission payable' },
  { value: 'agent-paid', label: 'Agent commission paid' },
  { value: 'agent-outstanding', label: 'Agent outstanding' },
  { value: 'payments', label: 'Payment transactions' },
  { value: 'allocations', label: 'Payment allocations' },
];

/** What the Export button downloads for the view on screen. */
export const primaryExport = (view: 'policies' | 'payments' | 'agents') => (view === 'payments' ? 'payments' : view === 'agents' ? 'by-agent' : 'policies');

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export const SETTLEMENT_TONE: Record<AgencySettlement | AgentSettlement | CommissionPaymentStatus, Tone> = {
  Pending: 'neutral',
  Payable: 'neutral',
  'Partially Settled': 'warning',
  'Partially Paid': 'warning',
  'Partially Allocated': 'warning',
  Unallocated: 'info',
  Settled: 'success',
  Paid: 'success',
  'Fully Allocated': 'success',
  'On Hold': 'warning',
  Cancelled: 'danger',
  Reversed: 'danger',
  'Paid Earlier': 'neutral',
};

export const HISTORY_LABEL: Record<string, string> = {
  created: 'Created',
  updated: 'Calculation edited',
  status: 'Approval changed',
  receipt: 'Received from insurer',
  receipt_reversed: 'Receipt reversed',
  payout: 'Paid to agent',
  payout_reversed: 'Payout reversed',
  adjusted: 'Adjusted',
  on_hold: 'Put on hold',
  released: 'Released from hold',
  recorded: 'Payment recorded',
  allocated: 'Allocated',
  allocation_reversed: 'Allocation reversed',
  reversed: 'Payment reversed',
  attachment: 'Attachment added',
};

/** Fills the oldest policies first, up to their balance and the money available. */
export const autoAllocate = (amountPaise: number, rows: Pick<EligibleCommission, 'commissionId' | 'remainingPaise'>[]): Record<string, string> => {
  let left = amountPaise;
  const out: Record<string, string> = {};
  for (const r of rows) {
    if (left <= 0) break;
    const take = Math.min(left, r.remainingPaise);
    out[r.commissionId] = (take / 100).toFixed(2);
    left -= take;
  }
  return out;
};

/** The allocation being typed: totals, a message per row, and whether it can be saved. */
export const checkAllocation = (availablePaise: number, rows: Pick<EligibleCommission, 'commissionId' | 'remainingPaise'>[], inputs: Record<string, string>) => {
  const errors: Record<string, string> = {};
  const items: { commissionId: string; amountPaise: number }[] = [];
  for (const r of rows) {
    const raw = (inputs[r.commissionId] ?? '').trim();
    if (!raw) continue;
    const paise = rupeesToPaise(raw);
    if (paise === null || paise <= 0 || Math.abs(Number(raw) * 100 - paise) > 1e-6) errors[r.commissionId] = 'Enter a valid amount.';
    else if (paise > r.remainingPaise) errors[r.commissionId] = 'More than the balance.';
    else items.push({ commissionId: r.commissionId, amountPaise: paise });
  }
  const allocatedPaise = items.reduce((n, i) => n + i.amountPaise, 0);
  const overPaise = Math.max(0, allocatedPaise - availablePaise);
  return { items, errors, allocatedPaise, remainingPaise: Math.max(0, availablePaise - allocatedPaise), overPaise, valid: Object.keys(errors).length === 0 && overPaise === 0 };
};

/** "12,500.00" typed with a sign -> signed paise, or null. */
export const signedPaise = (value: string): number | null => {
  const v = value.trim();
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(v)) return null;
  return Math.round(Number(v) * 100);
};

const base = '/v1/app/commissions';
export const newRequestKey = () => newIdempotencyKey().replace(/[^A-Za-z0-9_-]/g, '');
export const getCommissionSummary = async (params: Record<string, string>): Promise<CommissionSummary> => (await api.get(`${base}/summary`, { params })).data.data;
export const listPayments = async (params: Record<string, string | number>) => {
  const r = await api.get(`${base}/payments`, { params });
  return { payments: r.data.data as CommissionPayment[], meta: r.data.meta as { page: number; totalPages: number; total: number } };
};
export const getPayment = async (id: string): Promise<CommissionPayment> => (await api.get(`${base}/payments/${id}`)).data.data;
export const getEligible = async (params: { direction: 'incoming' | 'outgoing'; insuranceCompanyId?: string; agentId?: string }): Promise<EligibleCommission[]> => (await api.get(`${base}/payments/eligible`, { params })).data.data;
/** Commissions of this insurer or agent still waiting for approval (why nothing can be matched yet). */
export const countPendingFor = async (params: { insuranceCompanyId?: string; agentId?: string }): Promise<number> => (await api.get(base, { params: { ...params, status: 'Pending', limit: 1 } })).data.meta.total;
export const createPayment = async (body: Record<string, unknown>): Promise<CommissionPayment> => (await api.post(`${base}/payments`, body)).data.data;
export const allocatePayment = async (id: string, allocations: { commissionId: string; amountPaise: number }[], idempotencyKey: string): Promise<CommissionPayment> => (await api.post(`${base}/payments/${id}/allocate`, { allocations, idempotencyKey })).data.data;
export const reverseAllocation = async (id: string, allocationId: string, reason: string): Promise<CommissionPayment> => (await api.post(`${base}/payments/${id}/allocations/${allocationId}/reverse`, { reason })).data.data;
export const reversePayment = async (id: string, reason: string): Promise<CommissionPayment> => (await api.post(`${base}/payments/${id}/reverse`, { reason })).data.data;
export const attachToPayment = async (id: string, file: File): Promise<CommissionPayment> => {
  const form = new FormData();
  form.append('file', file, file.name);
  return (await api.post(`${base}/payments/${id}/attachment`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 0 })).data.data;
};
export const openPaymentAttachment = async (id: string) => {
  const blob = await fetchStaffDocument(`${base}/payments/${id}/attachment`);
  const url = URL.createObjectURL(blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
