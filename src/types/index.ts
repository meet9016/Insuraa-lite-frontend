export type UserRole = 'ADMIN' | 'AGENT' | 'STAFF';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CustomerStatus = 'Lead' | 'Active' | 'Inactive';

export interface Customer {
  _id: string;
  name: string;
  email: string;
  phone: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
  status: CustomerStatus;
  notes?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type PolicyType =
  | 'Health'
  | 'Motor'
  | 'Life'
  | 'Term Life'
  | 'Travel'
  | 'Home'
  | 'Commercial';

export type PolicyStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'Pending' | 'Cancelled';

export type PaymentFrequency = 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly' | 'One-Time';

export interface Policy {
  _id: string;
  policyNumber: string;
  customerId: Customer | string;
  policyType: PolicyType;
  insurerName: string;
  planName: string;
  premiumAmount: number;
  coverageAmount: number;
  paymentFrequency: PaymentFrequency;
  startDate: string;
  endDate: string;
  status: PolicyStatus;
  notes?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DashboardMetrics {
  totalCustomers: number;
  totalPolicies: number;
  activePolicies: number;
  expiredPolicies: number;
  totalPremiumAmount: number;
  policyTypeDistribution: { type: string; count: number }[];
  recentPolicies: Policy[];
  upcomingRenewalsCount: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  errors?: Array<{ field: string; message: string }>;
}

