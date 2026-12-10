/**
 * Turns any error (Axios, network, timeout, JavaScript) into one short, safe sentence for people.
 * The same file is used by the client app and the Super Admin app.
 *
 * Rules
 *   - No response (offline, server down, CORS): a connection message. Timeout: a timeout message.
 *   - 5xx: never the backend's text (it may hold internal detail in development); a generic message.
 *   - 401 / 403 / 404 / 409 / 413 / 429: the backend's message when it reads like a sentence for
 *     people (the backend writes those on purpose, e.g. "Your plan's users limit has been reached"),
 *     otherwise a standard message for that status.
 *   - 400 validation: the first field problems, worded for people (no field paths, no Zod jargon).
 *   - Anything that looks technical (stack frames, Mongo / Zod / JWT / JS errors) is never shown.
 * Developers still see the raw error: it is logged to the console outside production.
 */
import type { AxiosError } from 'axios';

type ApiBody = { message?: string; code?: string; errors?: Array<{ field?: string; message?: string }> | unknown };

export type ErrorKind = 'network' | 'timeout' | 'auth' | 'forbidden' | 'notFound' | 'validation' | 'conflict' | 'rateLimit' | 'tooLarge' | 'server' | 'unknown';

export interface FriendlyError {
  kind: ErrorKind;
  status: number | null;
  code: string | null;
  message: string;
  /** Per-field messages from a validation error, keyed by the field path ("owner.email"). */
  fields: Record<string, string>;
}

const STANDARD: Record<ErrorKind, string> = {
  network: 'Can’t reach Insuraa right now. Check your internet connection and try again.',
  timeout: 'The server took too long to respond. Please try again.',
  auth: 'Your session has expired. Please sign in again.',
  forbidden: 'You don’t have permission to do this.',
  notFound: 'We couldn’t find this. It may have been removed or moved.',
  validation: 'Some details are missing or invalid. Check the form and try again.',
  conflict: 'This record already exists or was changed by someone else. Refresh and try again.',
  rateLimit: 'Too many attempts. Please wait a minute and try again.',
  tooLarge: 'This file is too large to upload.',
  server: 'Something went wrong on our side. Please try again in a moment.',
  unknown: 'Something went wrong. Please try again.',
};

/** Text that must never reach a person: stack traces, driver / library errors, code fragments. */
const TECHNICAL = [
  /\bat\s+\S+\s+\(/, // stack frame
  /\n\s+at\s/,
  /E11000|MongoServerError|MongoNetworkError|Mongoose|CastError|ObjectId|BSON/i,
  // System error codes: upper case, whole words ("reconnect" in a sentence is not ECONN...).
  /\b(ECONN[A-Z]+|ETIMEDOUT|ENOTFOUND|EAI_AGAIN)\b/,
  /ValidationError:|TypeError|ReferenceError|SyntaxError|RangeError|Cannot read propert|undefined is not|is not a function|null is not/i,
  /\bjwt\b|JsonWebToken|TokenExpiredError|invalid signature/i,
  /Expected \w+, received \w+|Invalid enum value|ZodError|Unrecognized key/i,
  /^Validation Failed$/i,
  /<\/?[a-z][\s\S]*>/i, // HTML (proxy / gateway pages)
  /\{\s*"|":\s*"/, // JSON fragments
  /Request failed with status code/i,
  /Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout/i,
];

const looksTechnical = (text: string) => TECHNICAL.some((rx) => rx.test(text));

/** A sentence the backend wrote for people: short, no jargon. */
const usable = (text: unknown): text is string => typeof text === 'string' && text.trim().length > 2 && text.length <= 300 && !looksTechnical(text);

const LABELS: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  name: 'Name',
  email: 'Email',
  contactEmail: 'Email',
  phone: 'Mobile number',
  mobile: 'Mobile number',
  workPhone: 'Mobile number',
  password: 'Password',
  pincode: 'Pincode',
  agentCode: 'Agent code',
  policyNumber: 'Policy number',
  premiumPaise: 'Premium',
  sumInsuredPaise: 'Sum insured',
  startDate: 'Start date',
  endDate: 'End date',
  dob: 'Date of birth',
  dateOfBirth: 'Date of birth',
  companyName: 'Company name',
  gstNumber: 'GST number',
};

/** "owner.email" -> "Email", "joiningDate" -> "Joining date". */
export const fieldLabel = (path?: string) => {
  const last = (path ?? '').split('.').filter((p) => !/^\d+$/.test(p)).pop() ?? '';
  if (!last) return '';
  if (LABELS[last]) return LABELS[last];
  const words = last.replace(/Paise$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** One validation problem as a sentence for people. */
const fieldSentence = (field: string | undefined, message: string | undefined) => {
  const label = fieldLabel(field);
  const text = (message ?? '').trim();
  if (!text || /^required$/i.test(text) || /received (undefined|null)/i.test(text)) return label ? `${label} is required.` : 'A required field is missing.';
  if (looksTechnical(text) || /^(invalid|expected)\b/i.test(text)) return label ? `${label} is not valid.` : 'A field is not valid.';
  const sentence = /[.!?]$/.test(text) ? text : `${text}.`;
  // Messages already naming the field ("Enter the first name") read fine on their own.
  return sentence;
};

const isAxiosLike = (err: unknown): err is AxiosError<ApiBody> => !!err && typeof err === 'object' && ('isAxiosError' in err || 'response' in err || 'request' in err);

/** Classifies an error and builds the message to show (never technical). */
export const toFriendlyError = (err: unknown, fallback?: string): FriendlyError => {
  const base = (kind: ErrorKind, status: number | null = null, code: string | null = null, message?: string, fields: Record<string, string> = {}): FriendlyError => ({
    kind,
    status,
    code,
    message: message ?? STANDARD[kind],
    fields,
  });

  if (!isAxiosLike(err)) {
    // Plain JS error thrown by our own code: its message is only for developers.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return base('network');
    return base('unknown', null, null, fallback && usable(fallback) ? fallback : STANDARD.unknown);
  }

  const res = err.response;
  if (!res) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || /timeout/i.test(err.message ?? '')) return base('timeout');
    if (err.code === 'ERR_CANCELED') return base('unknown', null, 'CANCELED', fallback ?? STANDARD.unknown);
    return base('network');
  }

  const status = res.status;
  const body: ApiBody = res.data && typeof res.data === 'object' ? res.data : {};
  const code = typeof body.code === 'string' ? body.code : null;
  const backend = usable(body.message) ? body.message!.trim() : null;

  if (status >= 500) {
    // 503 messages are written for people (maintenance, a service starting up); still filtered.
    return base('server', status, code, status === 503 && backend ? backend : STANDARD.server);
  }
  if (status === 400 || status === 422) {
    const list = Array.isArray(body.errors) ? (body.errors as Array<{ field?: string; message?: string }>) : [];
    if (list.length) {
      const fields: Record<string, string> = {};
      for (const e of list) if (e && e.field && !fields[e.field]) fields[e.field] = fieldSentence(e.field, e.message);
      const sentences = [...new Set(list.map((e) => fieldSentence(e?.field, e?.message)))];
      const message = sentences.length > 2 ? `${sentences.slice(0, 2).join(' ')} And ${sentences.length - 2} more.` : sentences.join(' ');
      return base('validation', status, code ?? 'VALIDATION_FAILED', message, fields);
    }
    return base('validation', status, code, backend ?? fallback ?? STANDARD.validation);
  }
  if (status === 401) return base('auth', status, code, backend && !/token/i.test(backend) ? backend : STANDARD.auth);
  if (status === 402 || status === 403) return base('forbidden', status, code, backend ?? STANDARD.forbidden);
  if (status === 404) return base('notFound', status, code, backend ?? fallback ?? STANDARD.notFound);
  if (status === 409) return base('conflict', status, code, backend ?? STANDARD.conflict);
  if (status === 413) return base('tooLarge', status, code, backend ?? STANDARD.tooLarge);
  if (status === 429) return base('rateLimit', status, code, backend ?? STANDARD.rateLimit);
  return base('unknown', status, code, backend ?? fallback ?? STANDARD.unknown);
};

/** Raw detail for developers (never shown in the page). */
export const logErrorForDevelopers = (err: unknown, context?: string) => {
  if (process.env.NODE_ENV === 'production') return;
  const res = isAxiosLike(err) ? err.response : undefined;
  // eslint-disable-next-line no-console
  console.warn(`[insuraa] ${context ?? 'request failed'}`, res ? { status: res.status, url: err && (err as AxiosError).config?.url, data: res.data } : err);
};

/** The sentence to show for this error; `fallback` is used when nothing more specific is known. */
export const friendlyMessage = (err: unknown, fallback?: string) => toFriendlyError(err, fallback).message;
