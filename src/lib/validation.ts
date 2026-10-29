import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().min(10, 'Please enter a valid 10-digit phone number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['ADMIN', 'AGENT', 'STAFF']).default('AGENT'),
});

export type RegisterFormData = z.infer<typeof registerSchema>;

export const customerSchema = z.object({
  name: z.string().min(2, 'Customer name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(10, 'Valid phone number is required'),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  dateOfBirth: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  status: z.enum(['Lead', 'Active', 'Inactive']).default('Active'),
  notes: z.string().optional(),
});

export type CustomerFormData = z.infer<typeof customerSchema>;

export const policySchema = z.object({
  policyNumber: z.string().min(3, 'Policy number is required'),
  customerId: z.string().min(1, 'Please select a customer'),
  policyType: z.enum([
    'Health',
    'Motor',
    'Life',
    'Term Life',
    'Travel',
    'Home',
    'Commercial',
  ]),
  insurerName: z.string().min(2, 'Insurer name is required'),
  planName: z.string().min(2, 'Plan name is required'),
  premiumAmount: z.coerce.number().min(1, 'Premium amount must be greater than 0'),
  coverageAmount: z.coerce.number().min(1, 'Coverage amount must be greater than 0'),
  paymentFrequency: z.enum(['Monthly', 'Quarterly', 'Half-Yearly', 'Yearly', 'One-Time']).default('Yearly'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  status: z.enum(['Active', 'Expiring Soon', 'Expired', 'Pending', 'Cancelled']).default('Active'),
  notes: z.string().optional(),
});

export type PolicyFormData = z.infer<typeof policySchema>;

