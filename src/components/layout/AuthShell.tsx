/**
 * AuthShell: the frame shared by every sign-in screen (login, registration, email verification,
 * forgot / reset password, invitation, account paused).
 *
 * Large screens: a brand side (lockup, headline, three things the product does, the shield and
 * policy illustration, a navy wave with a short trust line) and the page's card on the right.
 * Tablet: brand text + card. Phone: the card only (it carries the lockup itself).
 * Top right: a Light / Dark toggle that saves the same choice as the app's switch, so the theme
 * picked here is the theme after signing in (applied before first paint, no flash).
 * Visual only: each page keeps its own form, validation and API calls.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { BadgeCheck, CalendarClock, Moon, Sun, Users } from 'lucide-react';
import { useTheme } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { AuthIllustration, BrandLockup, BrandMark } from '../brand/BrandArt';

const POINTS = [
  { icon: Users, title: 'Customer management', text: 'Every customer and family, organised' },
  { icon: CalendarClock, title: 'Policy tracking', text: 'Policies, renewals and follow-ups' },
  { icon: BadgeCheck, title: 'Agents and commissions', text: 'Each agent sees their own book' },
];

/** Two-way Light / Dark pill (the app's sidebar also offers System). */
const ThemePill = () => {
  const { choice, set } = useTheme();
  // The theme actually on screen (System follows the device), read after each change.
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const read = () => setDark(document.documentElement.dataset.theme === 'dark');
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, [choice]);
  const opt = (value: 'light' | 'dark', Icon: typeof Sun, label: string, on: boolean) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      data-theme-toggle
      onClick={() => set(value)}
      className={cn('flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors', on ? 'bg-white text-slate-900 shadow-card' : 'text-slate-500 hover:text-slate-800')}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-full bg-slate-100/90 p-1 shadow-ring backdrop-blur">
      {opt('light', Sun, 'Light', !dark)}
      {opt('dark', Moon, 'Dark', dark)}
    </div>
  );
};

/** The lockup shown at the top of every auth card. */
export const AuthBrand = () => (
  <div className="flex justify-center">
    <BrandLockup size={38} label="Lite" priority />
  </div>
);

export const AuthShell = ({ children }: { children: React.ReactNode }) => (
  <div className="ins-auth relative flex min-h-screen flex-col overflow-hidden bg-slate-50">
    {/* Soft background: brand glows and two large curves. */}
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-primary-500/[0.10] blur-3xl" />
      <div className="absolute right-[-10%] top-[20%] h-[560px] w-[560px] rounded-full bg-sky-500/[0.08] blur-3xl" />
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 1440 900">
        <path d="M760 0c-60 220 10 420 260 560 180 100 300 210 420 340V0H760Z" fill="rgb(var(--c-primary-500) / 0.045)" />
        <path d="M0 640c260-60 520-20 700 120 70 55 120 100 160 140H0V640Z" fill="rgb(var(--c-sky-500) / 0.05)" />
      </svg>
    </div>

    {/* Navy wave with the trust line (large screens). */}
    <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 hidden h-[190px] w-[52%] lg:block">
      <svg className="h-full w-full" preserveAspectRatio="none" viewBox="0 0 760 190">
        <defs>
          <linearGradient id="ins-auth-wave" x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="#0d2b52" />
            <stop offset="1" stopColor="#123d6b" />
          </linearGradient>
        </defs>
        <path d="M0 60C190 10 420 40 600 120c60 26 110 50 160 70H0V60Z" fill="url(#ins-auth-wave)" />
        <path d="M0 52C200 0 430 30 610 112c56 25 104 48 150 68" stroke="#3cc2b5" strokeWidth="4" fill="none" opacity=".9" />
      </svg>
    </div>

    <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5 sm:px-10 sm:pt-7">
      <Link href="/" aria-label="Insuraa Lite home" className="hidden lg:inline-flex">
        <BrandLockup size={44} label="Lite" priority />
      </Link>
      <span className="lg:hidden" />
      <ThemePill />
    </header>

    <main className="relative z-10 mx-auto grid w-full max-w-[1320px] flex-1 items-center gap-10 px-5 py-8 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(400px,500px)] xl:grid-cols-[minmax(0,410px)_minmax(0,1fr)_minmax(420px,500px)] xl:gap-6">
      {/* Brand text */}
      <section className="hidden lg:block">
        <h1 className="text-[44px] font-bold leading-[1.08] tracking-tight text-slate-900 xl:text-[50px]">
          Your insurance business, <span className="text-primary-600">simplified</span>
        </h1>
        <p className="mt-5 max-w-md text-[16px] leading-relaxed text-slate-600">Manage customers, policies, renewals and commissions with ease, all in one place.</p>
        <ul className="mt-9 space-y-5">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 shadow-ring">
                <Icon className="h-[22px] w-[22px]" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-slate-900">{title}</span>
                <span className="block text-[13.5px] text-slate-500">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Illustration (wide screens) */}
      <div className="hidden xl:flex xl:justify-center">
        <AuthIllustration className="w-full max-w-[440px]" />
      </div>

      {/* The page's card */}
      <div className="flex w-full justify-center lg:justify-end">{children}</div>
    </main>

    {/* On the navy wave: fixed white in both themes. */}
    <div className="relative z-10 hidden px-10 pb-0 lg:-mb-6 lg:block" data-on-art>
      <p className="flex items-center gap-2.5 text-[13px] font-semibold text-[#fff]">
        <BrandMark size={22} />
        <span>
          Built for insurance agencies
          <span className="block text-[12px] font-normal text-[rgb(255_255_255/0.72)]">Across India</span>
        </span>
      </p>
    </div>

    <footer className="relative z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-5 pb-4 text-[12.5px] text-slate-500 sm:px-10 lg:justify-end">
      <span>© {new Date().getFullYear()} Insuraa Lite. All rights reserved.</span>
      <span className="hidden sm:inline">· Your agency's data stays in its own private workspace.</span>
    </footer>
  </div>
);
