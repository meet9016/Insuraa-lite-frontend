/**
 * StatCard: a pastel KPI tile (label with icon, big value, a short note at the foot).
 * tone picks the tile colour (1 peach, 2 mint, 3 sun, 4 stone); every tone has a dark-mode step.
 * Optional href makes the whole tile a link; optional trend shows a small up/down chip.
 */
import React, { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '../../lib/utils';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: 1 | 2 | 3 | 4;
  href?: string;
  /** Kept for older callers; the tile colour now comes from tone. */
  iconBgColor?: string;
  trend?: {
    value: string;
    isPositive: boolean;
  };
}

const TONES = { 1: 'bg-tile-1', 2: 'bg-tile-2', 3: 'bg-tile-3', 4: 'bg-tile-4' } as const;

export const StatCard: React.FC<StatCardProps> = ({ title, value, subtitle, icon, tone = 4, href, trend }) => {
  const body = (
    <>
      <p className="flex items-center gap-2 text-[12.5px] font-semibold opacity-70">
        <span className="w-7 h-7 rounded-lg bg-white/55 flex items-center justify-center [&_svg]:w-4 [&_svg]:h-4">{icon}</span>
        {title}
      </p>
      <p className="mt-3 text-[26px] font-semibold tracking-tight leading-none tabular-nums">{value}</p>
      <div className="mt-auto pt-3 flex items-end gap-2 text-xs font-semibold opacity-70">
        {trend && (
          <span className="rounded-full bg-white/60 px-1.5 py-0.5 opacity-100">
            {trend.isPositive ? '↑' : '↓'} {trend.value}
          </span>
        )}
        {subtitle && <span className="min-w-0 leading-snug">{subtitle}</span>}
      </div>
    </>
  );
  const cls = cn('ins-kpi ins-fade-in', TONES[tone], href && 'transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600');
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
};
