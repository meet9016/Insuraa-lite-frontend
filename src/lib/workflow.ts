/**
 * Shared helpers for agents, follow-ups, family groups and commissions.
 *
 * - inr(): rupees with paise (Rs 3,423.80); amounts from the API are paise.
 * - downloadExport(): downloads an export (CSV that opens in Excel) with the signed-in session.
 * - commissionPreview(): the same arithmetic as the backend (commission.calc.ts: integer paise and
 *   basis points, half-up rounding), for the live preview only; the backend calculates what is saved.
 * - India-time date/time helpers for follow-ups.
 */
import api from './api';
import { AgentRef } from '../types';

export const inr = (paise: number | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((paise ?? 0) / 100);

export const agentLabel = (a: Pick<AgentRef, 'name' | 'agentCode'> | null | undefined) => (a ? (a.agentCode ? `${a.name} (${a.agentCode})` : a.name) : '—');

/** Downloads GET `path` (with these query params) as a file. Returns true when the file holds only the first rows. */
export const downloadExport = async (path: string, params: Record<string, string | number | undefined>, fallbackName: string) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  const res = await api.get(path, { params: clean, responseType: 'blob' });
  const disposition = String(res.headers['content-disposition'] ?? '');
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return String(res.headers['x-export-truncated'] ?? '') === 'true';
};

/** "12.5" -> 1250 bp; null when not 0-100 with at most 2 decimals. */
export const percentToBp = (value: string): number | null => {
  if (value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  const bp = Math.round(n * 100);
  return Math.abs(bp - n * 100) < 1e-6 ? bp : null;
};

/** Rupees typed in a field -> paise; null when empty or invalid. */
export const rupeesToPaise = (value: string): number | null => {
  if (value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
};

export const applyBp = (paise: number, bp: number) => Number((BigInt(paise) * BigInt(bp) + 5000n) / 10000n);

export const commissionPreview = (premiumPaise: number, calculation: 'Percentage' | 'Fixed' | 'Manual' | 'Override', rateBp: number, fixedPaise: number, tdsBp: number) => {
  const commissionPaise = calculation === 'Percentage' ? applyBp(premiumPaise, rateBp) : fixedPaise;
  const tdsPaise = applyBp(commissionPaise, tdsBp);
  return { commissionPaise, tdsPaise, payoutPaise: commissionPaise - tdsPaise };
};

const IST = 'Asia/Kolkata';
/** Today in India as YYYY-MM-DD. */
export const indiaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
/** The current India time as HH:mm. */
export const indiaNowTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
/** A follow-up time shown in India time: "3 Nov 2026, 2:30 pm". */
export const indiaDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
/** The India date (YYYY-MM-DD) and time (HH:mm) of an ISO timestamp. */
export const indiaParts = (iso: string) => ({
  date: new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)),
  time: new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)),
});

/** Whole years between a date of birth (YYYY-MM-DD) and today; null when empty or in the future. */
export const ageFrom = (dob: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 && age <= 120 ? age : null;
};

/** Current and previous Indian financial years ("2026-27", "2025-26", ...). */
export const financialYears = (count = 6) => {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return Array.from({ length: count }, (_, i) => {
    const a = start - i;
    return `${a}-${String((a + 1) % 100).padStart(2, '0')}`;
  });
};
