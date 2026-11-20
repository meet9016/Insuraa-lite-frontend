/**
 * Small helpers: cn() for Tailwind class merging, formatCurrency() (INR) and formatDate().
 */
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * "20 Nov 2026". A calendar day ("2026-11-20", or a timestamp at exactly UTC midnight, which is how
 * the backend stores date-only fields) is shown as that day in every timezone, never the day
 * before; other timestamps are shown in the browser's timezone. Empty or invalid: "—".
 */
export function formatDate(dateString?: string | Date | null): string {
  if (!dateString) return '—';
  const text = typeof dateString === 'string' ? dateString : null;
  const day = text && /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(text) ? text.slice(0, 10) : null;
  const date = day ? new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12) : new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

