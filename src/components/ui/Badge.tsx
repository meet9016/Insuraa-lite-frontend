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
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    warning: 'bg-amber-50 text-amber-800 border-amber-200/70',
    danger: 'bg-rose-50 text-rose-700 border-rose-200/70',
    info: 'bg-sky-50 text-sky-700 border-sky-200/70',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const dots = { success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-rose-500', info: 'bg-sky-500', neutral: 'bg-slate-400' };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 pl-2 pr-2.5 py-0.5 rounded-full text-[12.5px] font-semibold border whitespace-nowrap',
        variants[variant],
        className
      )}
    >
      <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', dots[variant])} />
      {children}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  let variant: BadgeProps['variant'] = 'neutral';

  switch (status?.toLowerCase()) {
    case 'active':
    case 'approved':
    case 'paid':
    case 'completed':
      variant = 'success';
      break;
    case 'overdue':
      variant = 'danger';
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

