/**
 * Field labels and required-field handling, shared by every form control (Input, Textarea,
 * Dropdown / Select, DatePicker) and by forms that lay out their own fields. Same file in the
 * Super Admin app.
 *
 *   <FieldLabel htmlFor="dob" required>Date of birth</FieldLabel>   -> Date of birth *  (red star)
 *   <FieldLabel htmlFor="ref" optional>Reference</FieldLabel>       -> Reference  Optional
 *
 * Rules (the one standard of the app):
 * - A required field shows a red star right after its label; optional fields show nothing, or a
 *   small "Optional" tag in long forms where people might otherwise assume everything is needed.
 *   Never both.
 * - The star is decorative for screen readers, which hear "required" from the control itself
 *   (required / aria-required) and from the hidden word after the label.
 * - useNativeInvalid(): when the browser blocks a submit (a required field is empty, an email is
 *   malformed, ...), its own bubble is replaced by the field's inline message in Insuraa wording:
 *   "Email is required.", "Please select a gender.", "Enter a valid email address."
 */
'use client';

import React, { useCallback, useState } from 'react';
import { cn } from '../../lib/utils';

export const labelClass = 'block text-[13px] font-semibold text-slate-600';

/** The red star after a required field's label. */
export const RequiredMark = () => (
  <>
    <span className="ml-0.5 font-semibold text-rose-600" aria-hidden="true">*</span>
    <span className="sr-only"> (required)</span>
  </>
);

/** The small grey "Optional" tag, for long forms only. */
export const OptionalTag = () => <span className="ml-1.5 text-[11.5px] font-medium text-slate-400">Optional</span>;

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  optional?: boolean;
  children: React.ReactNode;
}

/** A field's label with the standard required star (or Optional tag). */
export const FieldLabel = ({ required, optional, children, className, ...props }: FieldLabelProps) => (
  <label className={cn(labelClass, className)} {...props}>
    {children}
    {required ? <RequiredMark /> : optional ? <OptionalTag /> : null}
  </label>
);

/** Same look for a group's caption (radio / checkbox groups): use inside <fieldset>. */
export const FieldLegend = ({ required, optional, children, className }: { required?: boolean; optional?: boolean; children: React.ReactNode; className?: string }) => (
  <legend className={cn(labelClass, 'mb-1.5', className)}>
    {children}
    {required ? <RequiredMark /> : optional ? <OptionalTag /> : null}
  </legend>
);

/** "Full name *" (older label style) -> { text: "Full name", starred: true }. */
export const splitStar = (label?: string) => ({ text: (label ?? '').replace(/\s*\*\s*$/, ''), starred: /\*\s*$/.test(label ?? '') });

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const lower = (label: string) => (/^[A-Z]{2,}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));

/** The message for a field the browser found invalid, in the app's wording. */
export const validityMessage = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, label?: string, kind?: 'select' | 'date' | 'file' | 'check'): string => {
  const v = el.validity;
  const name = (label ?? '').replace(/\s*\*\s*$/, '').replace(/\s*\((optional|required)\)\s*$/i, '').trim();
  const type = kind ?? (el instanceof HTMLSelectElement ? 'select' : (el as HTMLInputElement).type);
  if (v.valueMissing) {
    if (type === 'select') return name ? `Please select ${article(name)} ${lower(name)}.` : 'Please select an option.';
    if (type === 'date' || type === 'datetime-local') return name ? `Please select the ${lower(name)}.` : 'Please select a date.';
    if (type === 'file') return 'Please upload the required document.';
    if (type === 'checkbox' || type === 'check') return 'Please tick this box to continue.';
    if (type === 'radio') return name ? `Please choose ${article(name)} ${lower(name)}.` : 'Please choose an option.';
    return name ? `${name} is required.` : 'This field is required.';
  }
  if (v.typeMismatch) return type === 'email' ? 'Enter a valid email address, e.g. name@example.com.' : type === 'url' ? 'Enter a valid web address.' : `${name || 'This field'} is not valid.`;
  if (v.tooShort) return `${name || 'This field'} must be at least ${(el as HTMLInputElement).minLength} characters.`;
  if (v.tooLong) return `${name || 'This field'} can be at most ${(el as HTMLInputElement).maxLength} characters.`;
  if (v.rangeUnderflow) return `Enter ${(el as HTMLInputElement).min} or more.`;
  if (v.rangeOverflow) return `Enter ${(el as HTMLInputElement).max} or less.`;
  if (v.stepMismatch) return (el as HTMLInputElement).step === '1' || !(el as HTMLInputElement).step ? 'Enter a whole number.' : 'Enter a valid number.';
  if (v.badInput) return 'Enter a valid number.';
  if (v.patternMismatch) return el.title || `${name || 'This field'} is not in the right format.`;
  return `${name || 'This field'} is not valid.`;
};

/**
 * Replaces the browser's validation bubble with an inline message. Spread `onInvalid` on the
 * control; call `clear()` when its value changes. `message` is shown until then.
 */
export const useNativeInvalid = (label?: string, kind?: 'select' | 'date' | 'file' | 'check') => {
  const [message, setMessage] = useState<string | null>(null);
  const onInvalid = useCallback(
    (e: React.FormEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      e.preventDefault(); // no browser bubble
      setMessage(validityMessage(e.currentTarget, label, kind));
    },
    [label, kind]
  );
  const clear = useCallback(() => setMessage(null), []);
  return { message, onInvalid, clear };
};

/** The inline error line under a field (same look everywhere). */
export const FieldError = ({ id, children }: { id?: string; children?: React.ReactNode }) =>
  children ? (
    <p id={id} className="text-xs text-rose-600 font-medium" role="alert">
      {children}
    </p>
  ) : null;
