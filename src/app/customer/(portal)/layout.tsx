/**
 * Signed-in customer pages (/customer, /customer/policies, ...).
 *
 * - Not signed in: go to /customer/login (and come back here afterwards).
 * - Signed in but no agency chosen (several agencies, none remembered): the agency picker.
 * - No usable agency (all paused / closed): a message, sign-out only.
 * - Otherwise: the sidebar (Home, Policies, Renewals, Claims, Family, Documents, Requests,
 *   Notifications with the unread count, Profile), the agency switcher and the page.
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Building2, ChevronRight, FileText, FolderLock, HeartPulse, Home, Inbox, Loader2, LogOut, Menu, RefreshCw, ShieldCheck, User, Users, X } from 'lucide-react';
import { useCustomerAuth } from '../../../context/CustomerAuthContext';
import { capi, unwrap } from '../../../lib/customerApi';
import { BrandLockup } from '../../../components/brand/BrandArt';
import { ThemeSwitch } from '../../../components/layout/ThemeSwitch';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/utils';

const NAV = [
  { name: 'Home', href: '/customer', icon: Home, exact: true },
  { name: 'Policies', href: '/customer/policies', icon: ShieldCheck },
  { name: 'Renewals', href: '/customer/renewals', icon: RefreshCw },
  { name: 'Claims', href: '/customer/claims', icon: HeartPulse },
  { name: 'Family', href: '/customer/family', icon: Users },
  { name: 'Documents', href: '/customer/documents', icon: FolderLock },
  { name: 'Requests', href: '/customer/requests', icon: Inbox },
  { name: 'Notifications', href: '/customer/notifications', icon: Bell },
  { name: 'Profile', href: '/customer/profile', icon: User },
];

const FullScreen = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5">{children}</div>
);

/** Several agencies and none chosen yet, or the chosen one is no longer usable. */
const AgencyPicker = () => {
  const { links, switchAgency, signOut, account } = useCustomerAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const usable = links.filter((l) => l.availability === 'available');
  return (
    <FullScreen>
      <div className="w-full max-w-md space-y-5 rounded-card bg-white p-7 shadow-card">
        <div className="flex justify-center"><BrandLockup size={36} /></div>
        <div className="text-center">
          <h1 className="text-[22px] font-semibold text-slate-900">{usable.length ? 'Choose your agency' : 'No agency available'}</h1>
          <p className="mt-1 text-[13px] text-slate-500">
            {usable.length ? `Hi ${account?.name ?? ''}, which agency would you like to open?` : 'None of your agencies can be opened right now. Please contact your agent, or try again later.'}
          </p>
        </div>
        <div className="space-y-2">
          {links.map((l) => {
            const ok = l.availability === 'available';
            return (
              <button
                key={l.id}
                type="button"
                disabled={!ok || !!busy}
                onClick={async () => {
                  setBusy(l.id);
                  try {
                    await switchAgency(l.id);
                  } finally {
                    setBusy(null);
                  }
                }}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:border-primary-400 hover:bg-primary-50/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-50 text-primary-600"><Building2 className="h-4 w-4" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{l.agencyName}</span>
                    {!ok && <span className="block text-[12px] capitalize text-slate-500">{l.availability === 'preparing' ? 'Being set up' : 'Not available right now'}</span>}
                  </span>
                </span>
                {busy === l.id ? <Loader2 className="h-4 w-4 animate-spin text-primary-600" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
              </button>
            );
          })}
        </div>
        <Button variant="ghost" className="w-full" onClick={() => signOut()}>Sign out</Button>
      </div>
    </FullScreen>
  );
};

export default function CustomerPortalLayout({ children }: { children: React.ReactNode }) {
  const { loading, account, activeLinkId, activeAgency, links, switchAgency, signOut } = useCustomerAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!loading && !account) router.replace(`/customer/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, account, pathname, router]);

  // Unread notifications: on each page change and every 2 minutes.
  useEffect(() => {
    if (!activeLinkId) return;
    let stop = false;
    const load = () => unwrap<{ unread: number }>(capi.get('/notifications/unread-count')).then((r) => !stop && setUnread(r.unread ?? 0)).catch(() => undefined);
    load();
    const t = setInterval(load, 120_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [activeLinkId, pathname]);

  useEffect(() => setOpen(false), [pathname]);

  if (loading || !account) {
    return <FullScreen><Loader2 className="h-6 w-6 animate-spin text-primary-600" aria-label="Loading" /></FullScreen>;
  }
  if (!activeLinkId) return <AgencyPicker />;

  const isOn = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const usable = links.filter((l) => l.availability === 'available');

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Customer menu">
      <Link href="/customer" className="mb-4 px-2"><BrandLockup size={34} /></Link>
      {NAV.map(({ name, href, icon: Icon, exact }) => (
        <Link
          key={href}
          href={href}
          aria-current={isOn(href, exact) ? 'page' : undefined}
          className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition-colors', isOn(href, exact) ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}
        >
          <Icon className="h-[18px] w-[18px]" />
          <span className="flex-1">{name}</span>
          {name === 'Notifications' && unread > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[11.5px] font-bold text-white tabular-nums">{unread > 99 ? '99+' : unread}</span>}
        </Link>
      ))}
      <div className="mt-auto space-y-3 border-t border-slate-900/[0.07] pt-4">
        <div className="px-2">
          <ThemeSwitch />
        </div>
        <div className="flex items-center gap-3 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-100 text-[13px] font-bold text-primary-700">{account.name.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-semibold text-slate-900">{account.name}</p>
            <p className="truncate text-[12px] text-slate-500">Customer</p>
          </div>
          <button type="button" onClick={() => signOut()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Sign out" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-900/[0.07] bg-white lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 bg-white shadow-lift">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-900/[0.07] bg-white/90 px-4 backdrop-blur sm:px-6">
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-primary-600" />
            {usable.length > 1 ? (
              <select
                aria-label="Agency"
                value={activeLinkId}
                onChange={(e) => switchAgency(e.target.value)}
                className="min-w-0 truncate rounded-lg border border-slate-900/[0.12] bg-white py-1.5 pl-2 pr-7 text-[13.5px] font-semibold text-slate-900"
              >
                {usable.map((l) => <option key={l.id} value={l.id}>{l.agencyName}</option>)}
              </select>
            ) : (
              <span className="truncate text-[14px] font-semibold text-slate-900">{activeAgency?.agencyName}</span>
            )}
          </div>
          <Link href="/customer/notifications" className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />}
          </Link>
          <Link href="/customer/documents" className="hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 sm:block" aria-label="Documents"><FileText className="h-5 w-5" /></Link>
        </header>
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
