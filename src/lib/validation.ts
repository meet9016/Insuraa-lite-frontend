/**
 * Zod schemas and form types for login, registration, policies, invitations
 * and password reset (used with react-hook-form), plus rupee/paise helpers.
 */
import type React from 'react';
import { z } from 'zod';

/** The field rules every form shares (the backend's are in core/validation/fields.ts). */
export const EMAIL_RX = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/;
export const isEmail = (v: string) => EMAIL_RX.test(v.trim());

/** 10-digit Indian mobile number from what was typed (+91 / 0 prefixes and spaces removed), or null. */
export const indianMobile = (v: string): string | null => {
  if (!/^[\d+\s-]+$/.test(v.trim())) return null;
  const d = v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};
/** A full Indian mobile, or one masked as printed on a policy PDF (XXXXXX5365, at least 4 digits shown). */
export const isMobileOrMasked = (v: string) => {
  const value = v.trim();
  if (/[x*]/i.test(value)) return /^[0-9xX*+\-\s]{6,20}$/.test(value) && value.replace(/\D/g, '').length >= 4;
  return indianMobile(value) !== null;
};

export type FieldFormat = 'mobile' | 'mobileMasked' | 'pincode' | 'pan' | 'aadhaar';

const mobileDigitsOnly = (v: string) => {
  const d = v.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d.slice(0, 10);
};

/** For each format: what may be typed, when it is complete, and the message when it isn't. */
export const FIELD_FORMATS: Record<FieldFormat, { clean: (v: string) => string; valid: (v: string) => boolean; message: string; inputMode: 'numeric' | 'tel' | 'text' }> = {
  mobile: { clean: mobileDigitsOnly, valid: (v) => indianMobile(v) !== null, message: 'Enter a valid 10-digit mobile number.', inputMode: 'numeric' },
  mobileMasked: { clean: (v) => (/[x*]/i.test(v) ? v.replace(/[^0-9xX*]/g, '').slice(0, 12) : mobileDigitsOnly(v)), valid: isMobileOrMasked, message: 'Enter a valid 10-digit mobile number.', inputMode: 'tel' },
  pincode: { clean: (v) => v.replace(/\D/g, '').slice(0, 6), valid: (v) => /^[1-9]\d{5}$/.test(v.trim()), message: 'Enter a valid 6-digit pincode.', inputMode: 'numeric' },
  pan: { clean: (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), valid: (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.trim().toUpperCase()), message: 'Enter a valid PAN, e.g. ABCDE1234F.', inputMode: 'text' },
  aadhaar: { clean: (v) => v.replace(/\D/g, '').slice(0, 12), valid: (v) => /^\d{12}$/.test(v.replace(/\s/g, '')), message: 'Enter the 12-digit Aadhaar number.', inputMode: 'numeric' },
};

/** Number fields in this app are never negative: stops -, + and e being typed. */
export const blockNumberKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
};

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

/**
 * Company registration (7-day free trial). The backend checks everything again (GST, pincode,
 * duplicates) and nothing is created until the email address is verified (no SMS / mobile verification).
 */
export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  companyName: z.string().trim().min(2, 'Company name must be at least 2 characters').max(150),
  phone: z.string().trim().regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  gstNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN, or leave it empty')
    .optional(),
  address: z.object({
    line1: z.string().trim().min(3, 'Enter the company address').max(200),
    line2: z.string().trim().max(200).optional(),
    pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit pincode'),
    city: z.string().trim().min(2, 'Enter the city').max(100),
    state: z.string().trim().min(2, 'Enter the state').max(100),
  }),
});

export type RegisterFormData = z.infer<typeof registerSchema>;

/** Amounts are entered in rupees and sent as paise. */
export const policySchema = z
  .object({
    policyNumber: z.string().min(3, 'Policy number is required').max(50).regex(/^[A-Za-z0-9/_-]+$/, 'Use letters, digits, / _ or -'),
    customerId: z.string().min(1, 'Please select a customer'),
    type: z.enum(['Health', 'Life', 'Motor', 'Home', 'Travel', 'Commercial', 'Other']),
    insurer: z.string().min(2, 'Insurer name is required'),
    planName: z.string().optional(),
    sumInsured: z.coerce.number().min(1, 'Sum insured must be greater than 0'),
    premium: z.coerce.number().min(1, 'Premium must be greater than 0'),
    premiumFrequency: z.enum(['Monthly', 'Quarterly', 'HalfYearly', 'Yearly', 'Single']),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    activate: z.boolean(),
    notes: z.string().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate > v.startDate, { message: 'End date must be after the start date', path: ['endDate'] });

export type PolicyFormData = z.infer<typeof policySchema>;

export const inviteSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  role: z.enum(['admin', 'staff', 'agent']),
});

export type InviteFormData = z.infer<typeof inviteSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128, 'Password must be at most 128 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

/** Rupees (form) -> paise (API), and back. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const fromPaise = (paise: number | null | undefined) => (paise ?? 0) / 100;
