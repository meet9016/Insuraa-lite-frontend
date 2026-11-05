/**
 * Shared form-control classes, so every input and dropdown in the app looks the same in light and
 * dark mode. Colours come from the theme tokens (globals.css); the dropdown arrow, option colours
 * and padding for every <select> are set once in globals.css.
 *
 *   control  filter bars and inline controls (auto width)
 *   field    form fields inside cards and dialogs (full width)
 */
const base =
  'h-10 rounded-xl border border-slate-900/[0.12] bg-white px-3 text-[13.5px] text-slate-900 transition-colors hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:hover:border-slate-900/[0.12]';

export const control = base;
export const field = `w-full ${base}`;
/** Small control used by table footers (page size). */
export const controlSm = 'h-8 rounded-lg border border-slate-900/[0.12] bg-white px-2 text-[13px] text-slate-900 hover:border-slate-900/25 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20';
