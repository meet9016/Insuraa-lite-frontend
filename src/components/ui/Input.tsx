/**
 * Text input with label and inline error message, forwarding its ref for react-hook-form.
 * Password fields get a show / hide button (the value and validation are unchanged).
 */
'use client';

import React, { InputHTMLAttributes, forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  /** Optional icon shown inside the field on the left (e.g. a mail icon for an email field). */
  icon?: React.ComponentType<{ className?: string }>;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', label, error, helperText, id, icon: Icon, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const isPassword = type === 'password';
    const [shown, setShown] = useState(false);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-600">
            {label}
          </label>
        )}
        <div className="relative">
          {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />}
          <input
            id={inputId}
            type={isPassword && shown ? 'text' : type}
            ref={ref}
            aria-invalid={error ? true : undefined}
            className={cn(
              'w-full h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 hover:border-slate-900/25 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
              isPassword && 'pr-10',
              Icon && 'pl-11',
              error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20',
              className
            )}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShown((s) => !s)}
              aria-label={shown ? 'Hide password' : 'Show password'}
              aria-pressed={shown}
              aria-controls={inputId}
              disabled={props.disabled}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 disabled:pointer-events-none"
            >
              {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>
        {error && <p className="text-xs text-rose-600 font-medium" role="alert">{error}</p>}
        {helperText && !error && <p className="text-xs text-slate-500">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
