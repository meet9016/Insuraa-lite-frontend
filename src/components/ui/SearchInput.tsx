/**
 * SearchInput: the search box of every list and picker (icon on the left, clear button on the
 * right, Escape clears). Same file in the Super Admin app.
 *
 *   <SearchInput aria-label="Search customers" value={search} onChange={setSearch} placeholder="Name or mobile" />
 *
 * It only reports the text; the list decides when to fetch (lists wait ~250 ms after typing, and
 * reset to page 1 when the search changes).
 */
'use client';

import React, { forwardRef } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: string;
  onChange: (value: string) => void;
  /** Classes for the wrapper (width, flex). */
  className?: string;
  inputClassName?: string;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(({ value, onChange, className, inputClassName, placeholder = 'Search', onKeyDown, ...props }, ref) => (
  <div className={cn('relative w-full', className)}>
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    <input
      ref={ref}
      type="search"
      inputMode="search"
      autoComplete="off"
      spellCheck={false}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && value) {
          e.preventDefault();
          e.stopPropagation();
          onChange('');
        }
        onKeyDown?.(e);
      }}
      className={cn(
        'h-10 w-full rounded-xl border border-slate-900/[0.12] bg-white pl-9 pr-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 [&::-webkit-search-cancel-button]:hidden',
        inputClassName
      )}
      {...props}
    />
    {value && (
      <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30">
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
));
SearchInput.displayName = 'SearchInput';
