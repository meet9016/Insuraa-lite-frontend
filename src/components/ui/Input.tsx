/**
 * Text input (and Textarea) with label, required star, inline error and helper text, forwarding
 * the ref for react-hook-form. Password fields get a show / hide button.
 *
 * Required fields: pass `required` (the label gets the red star and the browser's own bubble is
 * replaced by an inline message such as "Email is required."). A label written "Full name *"
 * also shows the star, for forms that validate in code. `optional` adds the grey Optional tag.
 * Labels and messages come from FieldLabel.tsx, shared with every other control.
 */
'use client';

import React, { InputHTMLAttributes, TextareaHTMLAttributes, forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FIELD_FORMATS, FieldFormat, blockNumberKeys } from '../../lib/validation';
import { FieldError, OptionalTag, RequiredMark, labelClass, splitStar, useNativeInvalid } from './FieldLabel';

export { RequiredMark } from './FieldLabel';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  /** Show the grey "Optional" tag after the label (long forms only). */
  optional?: boolean;
  /** Optional icon shown inside the field on the left (e.g. a mail icon for an email field). */
  icon?: React.ComponentType<{ className?: string }>;
  /** A known field type: only valid characters can be typed, and a wrong value shows its message on blur. */
  format?: FieldFormat;
}

const fieldBase =
  'w-full rounded-xl border border-slate-900/[0.12] bg-white px-3.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 hover:border-slate-900/25 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';
const fieldError = 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20';

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', label, error, helperText, optional, id, icon: Icon, format, onChange, onBlur, onKeyDown, onInvalid, ...props }, ref) => {
    const { text, starred } = splitStar(label);
    const inputId = id || (text ? text.toLowerCase().replace(/\s+/g, '-') : undefined);
    const isPassword = type === 'password';
    const [shown, setShown] = useState(false);
    const [formatError, setFormatError] = useState<string | null>(null);
    const rule = format ? FIELD_FORMATS[format] : null;
    const native = useNativeInvalid(text || props['aria-label'], type === 'date' ? 'date' : undefined);
    const required = !!props.required || starred;
    const shownError = error || native.message || formatError || undefined;
    const errorId = inputId ? `${inputId}-error` : undefined;

    return (
      <div className="w-full space-y-1.5">
        {text && (
          <label htmlFor={inputId} className={labelClass}>
            {text}
            {required ? <RequiredMark /> : optional ? <OptionalTag /> : null}
          </label>
        )}
        <div className="relative">
          {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />}
          <input
            id={inputId}
            type={isPassword && shown ? 'text' : type}
            ref={ref}
            aria-invalid={shownError ? true : undefined}
            aria-required={required || undefined}
            aria-describedby={shownError ? errorId : undefined}
            inputMode={rule?.inputMode}
            onChange={(e) => {
              native.clear();
              setFormatError(null);
              if (rule) e.target.value = rule.clean(e.target.value);
              onChange?.(e);
            }}
            onBlur={(e) => {
              if (rule) setFormatError(e.target.value.trim() && !rule.valid(e.target.value) ? rule.message : null);
              onBlur?.(e);
            }}
            onKeyDown={(e) => {
              if (type === 'number') blockNumberKeys(e);
              onKeyDown?.(e);
            }}
            onInvalid={(e) => {
              native.onInvalid(e);
              onInvalid?.(e);
            }}
            className={cn('h-10', fieldBase, isPassword && 'pr-10', Icon && 'pl-11', shownError && fieldError, className)}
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
        <FieldError id={errorId}>{shownError}</FieldError>
        {helperText && !shownError && <p className="text-xs text-slate-500">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  optional?: boolean;
}

/** Multi-line text with the same label, star, error and helper text as Input. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, label, error, helperText, optional, id, rows = 3, onChange, onInvalid, ...props }, ref) => {
  const { text, starred } = splitStar(label);
  const fieldId = id || (text ? text.toLowerCase().replace(/\s+/g, '-') : undefined);
  const native = useNativeInvalid(text || props['aria-label']);
  const required = !!props.required || starred;
  const shownError = error || native.message || undefined;
  const errorId = fieldId ? `${fieldId}-error` : undefined;
  return (
    <div className="w-full space-y-1.5">
      {text && (
        <label htmlFor={fieldId} className={labelClass}>
          {text}
          {required ? <RequiredMark /> : optional ? <OptionalTag /> : null}
        </label>
      )}
      <textarea
        id={fieldId}
        ref={ref}
        rows={rows}
        aria-invalid={shownError ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={shownError ? errorId : undefined}
        onChange={(e) => {
          native.clear();
          onChange?.(e);
        }}
        onInvalid={(e) => {
          native.onInvalid(e);
          onInvalid?.(e);
        }}
        className={cn('py-2 leading-relaxed', fieldBase, shownError && fieldError, className)}
        {...props}
      />
      <FieldError id={errorId}>{shownError}</FieldError>
      {helperText && !shownError && <p className="text-xs text-slate-500">{helperText}</p>}
    </div>
  );
});
Textarea.displayName = 'Textarea';
