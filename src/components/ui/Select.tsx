/**
 * Select with label, options list and inline error message. Uses the app's one dropdown
 * (components/ui/Dropdown.tsx), so it opens like every other list.
 */
'use client';

import React from 'react';
import { Dropdown } from './Dropdown';
import { FieldError, FieldLabel } from './FieldLabel';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  label?: string;
  options: SelectOption[];
  error?: string;
  placeholder?: string;
  id?: string;
  value: string;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  disabled?: boolean;
  className?: string;
  /** Red star on the label; the form won't submit while nothing is chosen. */
  required?: boolean;
}

export const Select = ({ className, label, options, error, placeholder, id, value, onChange, disabled, required }: SelectProps) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <FieldLabel htmlFor={selectId} required={required}>
          {label}
        </FieldLabel>
      )}
      <Dropdown id={selectId} value={value} onChange={onChange} disabled={disabled} required={required} fieldLabel={label} aria-invalid={!!error} className={`w-full ${className ?? ''}`}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Dropdown>
      <FieldError>{error}</FieldError>
    </div>
  );
};
