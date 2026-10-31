/**
 * StatCard: a dashboard tile showing a title, value, icon and optional trend.
 */
import React, { ReactNode } from 'react';
import { Card } from './Card';
import { cn } from '../../lib/utils';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  iconBgColor?: string;
  trend?: {
    value: string;
    isPositive: boolean;
  };
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  iconBgColor = 'bg-primary-50 text-primary-600',
  trend,
}) => {
  return (
    <Card className="p-5 flex items-center justify-between">
      <div className="space-y-1">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{title}</p>
        <div className="flex items-baseline space-x-2">
          <h4 className="text-2xl font-bold tracking-tight text-slate-900">{value}</h4>
          {trend && (
            <span
              className={cn(
                'text-xs font-semibold px-1.5 py-0.5 rounded',
                trend.isPositive ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50'
              )}
            >
              {trend.isPositive ? '↑' : '↓'} {trend.value}
            </span>
          )}
        </div>
        {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
      </div>
      <div className={cn('p-3 rounded-xl flex items-center justify-center shrink-0', iconBgColor)}>
        {icon}
      </div>
    </Card>
  );
};

