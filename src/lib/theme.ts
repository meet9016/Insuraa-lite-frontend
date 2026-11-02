/**
 * Light / dark theme. The choice ("light", "dark" or "system") is kept in this browser
 * (localStorage "insuraa.theme"; a per-viewer convenience only) and applied as data-theme on
 * <html>; globals.css re-steps the palette under [data-theme="dark"]. "system" follows the
 * operating system and updates live when it changes.
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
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

const apply = (choice: ThemeChoice) => {
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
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
    setChoice(next);
    apply(next);
    window.dispatchEvent(new CustomEvent<ThemeChoice>(EVENT, { detail: next }));
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  }, []);

  return { choice, set };
}
