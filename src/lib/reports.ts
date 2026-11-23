/**
 * Reports hub (/v1/app/reports): the six registers, their look on the hub, and value formatting.
 * The backend decides which reports a member may open and builds every number.
 */
import { BadgeCheck, BarChart3, CalendarClock, FileSpreadsheet, IndianRupee, Sparkles, Users } from 'lucide-react';
import api from './api';

export type ColumnKind = 'text' | 'money' | 'number' | 'date' | 'percent';
export interface ReportColumn { key: string; label: string; kind: ColumnKind }
export interface ReportKpi { label: string; value: number | string; kind: ColumnKind; note?: string }
export interface ReportChart { title: string; kind: ColumnKind; points: { label: string; value: number }[] }
export interface ReportCard { key: string; title: string; description: string; count: number }
export interface ReportView {
  key: string;
  title: string;
  description: string;
  columns: ReportColumn[];
  kpis: ReportKpi[];
  charts: ReportChart[];
  notes: string[];
  rows: Record<string, string | number | null>[];
  total: number;
  page: number;
  limit: number;
  truncated: boolean;
  generatedAt: string;
}

export const getReports = async (): Promise<ReportCard[]> => (await api.get('/v1/app/reports')).data.data;
export const getReport = async (key: string, params: { page: number; limit: number; search?: string }, signal?: AbortSignal): Promise<ReportView> =>
  (await api.get(`/v1/app/reports/${encodeURIComponent(key)}`, { params: { ...params, search: params.search || undefined }, signal })).data.data;
/** What the Export button downloads for a report (with the search on screen). */
export const reportExport = (key: string, label: string, search?: string) => ({ path: `/v1/app/reports/${encodeURIComponent(key)}/export`, params: { search: search || undefined }, fileName: `${key}.csv`, label });

/** Look and wording of each report on the hub (the count goes into `blurb`). */
export const REPORT_META: Record<string, { icon: typeof BarChart3; tone: string; unit: (n: number) => string }> = {
  'policy-register': { icon: FileSpreadsheet, tone: 'bg-tile-1', unit: (n) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'policy' : 'policies'}` },
  'expected-commission': { icon: IndianRupee, tone: 'bg-tile-2', unit: (n) => `${n.toLocaleString('en-IN')} commissionable ${n === 1 ? 'policy' : 'policies'}` },
  'client-portfolio': { icon: Users, tone: 'bg-tile-3', unit: (n) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'client' : 'clients'}` },
  renewals: { icon: CalendarClock, tone: 'bg-tile-4', unit: (n) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'renewal' : 'renewals'} in the window` },
  'team-performance': { icon: BadgeCheck, tone: 'bg-tile-2', unit: (n) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'person' : 'people'}` },
  'ai-ledger': { icon: Sparkles, tone: 'bg-tile-1', unit: (n) => `${n.toLocaleString('en-IN')} ledger ${n === 1 ? 'entry' : 'entries'}` },
};

const rupee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
/** Short rupees for KPIs: ₹1.25L, ₹3.4Cr. */
export const shortRupees = (v: number) => (v >= 1e7 ? `₹${+(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${+(v / 1e5).toFixed(2)}L` : rupee.format(v));

export const formatCell = (value: string | number | null | undefined, kind: ColumnKind, short = false): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' && kind !== 'date') return value;
  switch (kind) {
    case 'money':
      return short ? shortRupees(Number(value)) : rupee.format(Number(value));
    case 'number':
      return Number(value).toLocaleString('en-IN');
    case 'percent':
      return `${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
    case 'date':
      return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    default:
      return String(value);
  }
};
