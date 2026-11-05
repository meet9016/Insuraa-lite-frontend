/**
 * ThemeSwitch: a three-way segmented control (Light / Dark / System) for the app theme.
 * compact = an icon button that flips light <-> dark (used in the top bar; only one per page, as its
 * icon carries a view-transition-name).
 */
'use client';

import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemeChoice, useTheme } from '../../lib/theme';
import { cn } from '../../lib/utils';

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export const ThemeSwitch: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { choice, set } = useTheme();

  if (compact) {
    const dark = choice === 'dark';
    return (
      <button
        type="button"
        data-theme-toggle
        onClick={() => set(dark ? 'light' : 'dark')}
        aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        title={dark ? 'Light theme' : 'Dark theme'}
        className="w-10 h-10 rounded-full bg-white shadow-card flex items-center justify-center text-slate-700 hover:text-slate-900"
      >
        {/* .ins-theme-icon: during a switch the old icon turns out and the new one turns in (globals.css). */}
        <span className="ins-theme-icon flex" aria-hidden>
          {dark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </span>
      </button>
    );
  }

  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-xl bg-slate-100 p-[3px] shadow-ring">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          data-theme-toggle
          role="radio"
          aria-checked={choice === o.value}
          onClick={() => set(o.value)}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 h-8 rounded-[9px] text-xs font-semibold transition-colors',
            choice === o.value ? 'bg-white text-slate-900 shadow-card' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          <o.icon className="w-3.5 h-3.5" />
          {o.label}
        </button>
      ))}
    </div>
  );
};
