/**
 * Theme constants shared by the root layout (a server component) and src/lib/theme.ts.
 * THEME_BOOT_SCRIPT runs inline before first paint and sets data-theme on <html> from the saved
 * choice, so a reload never flashes the wrong colours. Plain ES5, no imports.
 */
export const THEME_KEY = 'insuraa.theme';

export const THEME_BOOT_SCRIPT = `(function(d){try{var t=localStorage.getItem('${THEME_KEY}')||'light';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.dataset.theme=t==='dark'?'dark':'light'}catch(e){}})(document.documentElement);`;
