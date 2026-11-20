/**
 * Date-only values ("YYYY-MM-DD") without timezone surprises.
 *
 * A date of birth or a policy start date is a calendar day, not an instant: it is kept as the
 * string "2026-11-20" end to end. Never pass it through new Date("2026-11-20") (that is UTC
 * midnight, which is the previous day in timezones west of UTC) or toISOString() (UTC again).
 * These helpers build and read days in local time only. Same file in the Super Admin app.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** A local Date (only its year / month / day are used) as "YYYY-MM-DD". */
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Today in this browser's timezone, "YYYY-MM-DD" (unlike new Date().toISOString(), which is UTC). */
export const todayISO = () => toISODate(new Date());

/** "YYYY-MM-DD" (or the date part of an ISO timestamp) as a local Date at noon; null if invalid. */
export const parseISODate = (value?: string | null): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
};

/** Accepts what people type: 20/11/2026, 20-11-2026, 20.11.26, 2026-11-20, 20 Nov 2026. */
export const parseTypedDate = (text: string): string | null => {
  const t = text.trim();
  if (!t) return null;
  const iso = parseISODate(t);
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(t)) return toISODate(iso);
  const dmy = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2}|\d{4})$/.exec(t);
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const named = /^(\d{1,2})\s*([a-z]{3})[a-z]*\.?,?\s*(\d{2}|\d{4})$/i.exec(t);
  let day: number, month: number, year: number;
  if (dmy) [day, month, year] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else if (named && months.includes(named[2].toLowerCase())) [day, month, year] = [Number(named[1]), months.indexOf(named[2].toLowerCase()) + 1, Number(named[3])];
  else return null;
  if (year < 100) year += year > (new Date().getFullYear() % 100) + 10 ? 1900 : 2000;
  const d = new Date(year, month - 1, day, 12);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? toISODate(d) : null;
};

/** "2026-11-20" -> "20 Nov 2026" (no timezone conversion). */
export const formatISODate = (value?: string | null, fallback = '') => {
  const d = parseISODate(value);
  return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : fallback;
};

/** Days between two "YYYY-MM-DD" values compare as strings; these keep call sites readable. */
export const isBefore = (a: string, b: string) => a < b;
export const clampISO = (value: string, min?: string, max?: string) => (min && value < min ? min : max && value > max ? max : value);

export const addDays = (value: string, days: number) => {
  const d = parseISODate(value) ?? new Date();
  d.setDate(d.getDate() + days);
  return toISODate(d);
};
export const addMonths = (value: string, months: number) => {
  const d = parseISODate(value) ?? new Date();
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toISODate(d);
};
