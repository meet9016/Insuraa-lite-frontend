/**
 * Zod schemas and form types for login, registration, customers, policies, claims, invitations
 * and password reset (used with react-hook-form), plus rupee/paise helpers.
 */
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

/**
 * Company registration (7-day free trial). The backend checks everything again (GST, pincode,
 * duplicates) and nothing is created until the email and mobile number are verified.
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

export const customerSchema = z.object({
  name: z.string().min(2, 'Customer name is required'),
  email: z.union([z.string().trim().email('Enter a valid email or leave it empty'), z.literal('')]),
  phone: z.string().min(10, 'Valid phone number is required'),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  dateOfBirth: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  status: z.enum(['Lead', 'Active', 'Inactive']).default('Active'),
  notes: z.string().optional(),
});

export type CustomerFormData = z.infer<typeof customerSchema>;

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

export const claimSchema = z.object({
  policyId: z.string().min(1, 'Please select a policy'),
  incidentDate: z.string().min(1, 'Incident date is required'),
  description: z.string().min(5, 'Please describe the claim'),
  claimedAmount: z.coerce.number().min(1, 'Claimed amount must be greater than 0'),
});

export type ClaimFormData = z.infer<typeof claimSchema>;

export const inviteSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  role: z.enum(['admin', 'manager', 'staff', 'viewer']),
});

export type InviteFormData = z.infer<typeof inviteSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

/** Rupees (form) -> paise (API), and back. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const fromPaise = (paise: number | null | undefined) => (paise ?? 0) / 100;
