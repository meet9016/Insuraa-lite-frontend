/**
 * Dropdown: the app's one dropdown, used in place of a native <select> everywhere so every list
 * opens with the same look (components/ui/SearchSelect.tsx: themed panel, ticked selection, hover,
 * keyboard, search box for lists longer than 7, layer above dialogs and tables).
 *
 * Drop-in for <select>: takes the same <option> children (also inside fragments or conditions) and
 * calls onChange with an event whose target.value is the chosen value, so existing handlers such as
 * (e) => setX(e.target.value) keep working. An <option> without a value uses its text, like a
 * native one. From className only the width / layout classes are kept (the control's look is
 * shared); h-8 picks the small size and a rose border shows the error outline.
 */
'use client';

import React from 'react';
import { useNativeInvalid } from './FieldLabel';
import { SearchSelect, type SearchSelectOption } from './SearchSelect';

export interface DropdownProps {
  value: string | number;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  children: React.ReactNode;
  className?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  /**
   * Like a native required select: the form won't submit while the value is empty, and an inline
   * "Please select a …" message appears under it instead of the browser's bubble.
   */
  required?: boolean;
  /** The field's name for that message (defaults to aria-label), e.g. "gender". */
  fieldLabel?: string;
  title?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
  /** Force the search box on or off (default: on for more than 7 options). */
  searchable?: boolean;
  emptyText?: string;
}

const textOf = (node: React.ReactNode): string =>
  React.Children.toArray(node)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : React.isValidElement<{ children?: React.ReactNode }>(c) ? textOf(c.props.children) : ''))
    .join('');

const optionsOf = (children: React.ReactNode): SearchSelectOption[] => {
  const out: SearchSelectOption[] = [];
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(c)) return;
    if (c.type === React.Fragment) {
      out.push(...optionsOf(c.props.children));
      return;
    }
    if (c.type !== 'option') return;
    const label = textOf(c.props.children);
    out.push({ value: c.props.value !== undefined ? String(c.props.value) : label, label, disabled: c.props.disabled });
  });
  return out;
};

const LAYOUT = /(^|:)(w-|min-w-|max-w-|flex-1|flex-none|grow|shrink|basis-|col-span|row-span|self-|justify-self-|order-|m[trblxy]?-|-m[trblxy]?-|hidden$|block$|inline-flex$)/;

export const Dropdown = ({ value, onChange, children, className = '', id, name, disabled, required, fieldLabel, title, searchable, emptyText, ...rest }: DropdownProps) => {
  const native = useNativeInvalid(fieldLabel ?? rest['aria-label'] ?? title, 'select');
  const options = optionsOf(children);
  const tokens = className.split(/\s+/).filter(Boolean);
  const layout = tokens.filter((t) => LAYOUT.test(t)).join(' ');
  const small = tokens.includes('h-8');
  const outsideInvalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true' || tokens.some((t) => /^border-rose-500/.test(t));
  const invalid = outsideInvalid || !!native.message;
  const fire = (v: string) => (native.clear(), onChange?.({ target: { value: v, name }, currentTarget: { value: v, name } } as unknown as React.ChangeEvent<HTMLSelectElement>));
  const box = (
    <SearchSelect
      id={id}
      aria-label={rest['aria-label']}
      value={String(value ?? '')}
      onChange={fire}
      options={options}
      disabled={disabled}
      title={title}
      searchable={searchable}
      emptyText={emptyText}
      invalid={invalid}
      required={required}
      size={small ? 'sm' : 'md'}
      className={layout || (small ? 'min-w-[4.5rem]' : 'min-w-[9rem]')}
    />
  );
  if (!required) return box;
  // A hidden required field keeps the browser's "please select" check on submit (message inline).
  return (
    <span className={`relative ${layout.includes('w-full') ? 'block w-full' : 'inline-block'}`}>
      {box}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required
        value={String(value ?? '')}
        onChange={() => undefined}
        onInvalid={(e) => {
          native.onInvalid(e);
          // Put the person on the dropdown, as the browser would for a native select.
          (e.currentTarget.parentElement?.querySelector('button') as HTMLButtonElement | null)?.focus();
        }}
        className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
      />
      {/* The page's own error (aria-invalid) wins; otherwise the browser check's message. */}
      {!outsideInvalid && native.message && <span role="alert" className="mt-1.5 block text-xs font-medium text-rose-600">{native.message}</span>}
    </span>
  );
};
