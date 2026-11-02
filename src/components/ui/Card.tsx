/**
 * Card layout primitives: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter.
 * A card is a soft surface: 20px radius, a hairline ring and a low shadow (shadow-card).
 */
import React, { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export const Card = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-card bg-white text-slate-900 shadow-card', className)} {...props} />
);

export const CardHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-col space-y-1 px-5 pt-5 pb-4 sm:px-6 border-b border-slate-900/[0.06]', className)} {...props} />
);

export const CardTitle = ({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={cn('text-[15px] font-semibold leading-tight tracking-tight text-slate-900', className)} {...props} />
);

export const CardDescription = ({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn('text-[13px] text-slate-500', className)} {...props} />
);

export const CardContent = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('p-5 sm:p-6 pt-4 sm:pt-4', className)} {...props} />
);

export const CardFooter = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex items-center px-5 py-4 sm:px-6 border-t border-slate-900/[0.06]', className)} {...props} />
);
