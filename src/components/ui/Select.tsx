/**
 * Select with label, options list and inline error message. Uses the app's one dropdown
 * (components/ui/Dropdown.tsx), so it opens like every other list.
 */
'use client';

import React from 'react';
import { Dropdown } from './Dropdown';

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
}

export const Select = ({ className, label, options, error, placeholder, id, value, onChange, disabled }: SelectProps) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-[13px] font-semibold text-slate-600">
          {label}
        </label>
      )}
      <Dropdown id={selectId} value={value} onChange={onChange} disabled={disabled} aria-invalid={!!error} className={`w-full ${className ?? ''}`}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Dropdown>
      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
    </div>
  );
};
