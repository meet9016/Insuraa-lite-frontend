/**
 * Badge and StatusBadge: small coloured labels, with StatusBadge mapping customer/policy statuses to colours.
 */
import React from 'react';
import { cn } from '../../lib/utils';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className }) => {
  const variants = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  let variant: BadgeProps['variant'] = 'neutral';

  switch (status?.toLowerCase()) {
    case 'active':
      variant = 'success';
      break;
    case 'expiring soon':
      variant = 'warning';
      break;
    case 'expired':
    case 'cancelled':
    case 'inactive':
      variant = 'danger';
      break;
    case 'lead':
    case 'pending':
      variant = 'info';
      break;
    default:
      variant = 'neutral';
  }

  return <Badge variant={variant}>{status}</Badge>;
};

