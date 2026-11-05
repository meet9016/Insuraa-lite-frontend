/**
 * Light / dark theme. The choice ("light", "dark" or "system") is kept in this browser
 * (localStorage "insuraa.theme"; a per-viewer convenience only) and applied as data-theme on
 * <html>; globals.css re-steps the palette under [data-theme="dark"]. "system" follows the
 * operating system and updates live when it changes.
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { THEME_KEY as KEY } from './themeBoot';

export type ThemeChoice = 'light' | 'dark' | 'system';
const EVENT = 'insuraa-theme';

const read = (): ThemeChoice => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'system' ? v : 'light';
  } catch {
    return 'light';
  }
};

let latest = 0;
let running: ViewTransition | null = null;
let queued: ThemeChoice | null = null;

// The browser does not hit-test the page while a View Transition runs, so a click on a theme button
// during the fade lands on <html>. Hand it to the theme button under the pointer ([data-theme-toggle]).
const forwardThemeClick = (e: MouseEvent) => {
  if (e.target !== document.documentElement) return;
  const hit = Array.from(document.querySelectorAll<HTMLElement>('[data-theme-toggle]')).find((el) => {
    const r = el.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  hit?.click();
};

/**
 * Puts the theme on <html> (data-theme) and runs update (the React state of every switch) at the
 * same moment. When the colours change, the browser's View Transitions API cross-fades the old
 * screen into the new one (globals.css, "Theme switch"), so every surface, text, border, shadow,
 * input and chart moves together without repainting the page each frame. While the swap is captured,
 * data-theme-switching turns off element transitions so nothing lags behind. Browsers without View
 * Transitions, and reduced motion, switch instantly.
 *
 * A switch made while a fade is still running updates the switches at once, lets the fade finish
 * and then fades to the latest choice, so the screen never jumps (the fade's new picture is live, so
 * turning the page back mid-fade would snap it).
 */
const apply = (choice: ThemeChoice, update?: () => void) => {
  if (running) {
    update?.();
    queued = choice;
    return;
  }
  const root = document.documentElement;
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const next = dark ? 'dark' : 'light';
  if (root.dataset.theme === next) {
    update?.();
    return;
  }
  const swap = () => {
    root.dataset.themeSwitching = '';
    root.dataset.theme = next;
    update?.();
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || typeof document.startViewTransition !== 'function') {
    // Only the latest instant switch clears the flag.
    const id = ++latest;
    swap();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (id === latest) delete root.dataset.themeSwitching;
      })
    );
    return;
  }
  const vt = document.startViewTransition(swap);
  running = vt;
  document.addEventListener('click', forwardThemeClick);
  const done = () => {
    running = null;
    document.removeEventListener('click', forwardThemeClick);
    delete root.dataset.themeSwitching;
    const q = queued;
    queued = null;
    if (q) apply(q);
  };
  vt.finished.then(done, done);
};

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>('light');

  // Every switch on the page follows the latest choice.
  useEffect(() => {
    setChoice(read());
    const onSet = (e: Event) => setChoice((e as CustomEvent<ThemeChoice>).detail);
    window.addEventListener(EVENT, onSet);
    return () => window.removeEventListener(EVENT, onSet);
  }, []);

  useEffect(() => {
    if (choice !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [choice]);

  const set = useCallback((next: ThemeChoice) => {
    // flushSync: the switches re-render inside the swap, so the cross-fade starts from the old icon.
    apply(next, () =>
      flushSync(() => {
        setChoice(next);
        window.dispatchEvent(new CustomEvent<ThemeChoice>(EVENT, { detail: next }));
      })
    );
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  }, []);

  return { choice, set };
}
