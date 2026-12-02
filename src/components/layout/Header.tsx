/**
 * Top bar for logged-in pages (sticky, on the canvas colour).
 *
 * Left: mobile menu toggle, then breadcrumbs — the workspace name (a switcher when the user
 * belongs to more than one workspace; calls AuthContext.switchTenant()) / the current page.
 * Centre: a search pill that opens My Policies filtered by the text (policy number, customer,
 * insurer or plan). Right: theme button, "Upload" (with policies.create) and the user's avatar.
 * Below the bar: TrialBanner, which shows days left in a trial.
 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, ChevronDown, Check, AlertTriangle, Clock, Search, UploadCloud, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeSwitch } from './ThemeSwitch';
import { useToast } from '../ui/Toast';

interface HeaderProps {
  onToggleSidebar: () => void;
}

const PAGES: [RegExp, string][] = [
  [/^\/dashboard/, 'Overview'],
  [/^\/policies\/upload/, 'Upload policy'],
  [/^\/policies\/new/, 'New policy'],
  [/^\/policies\/[^/]+\/edit/, 'Edit policy'],
  [/^\/policies\/[^/]+/, 'Policy'],
  [/^\/policies/, 'My Policies'],
  [/^\/customers\/[^/]+/, 'Customer'],
  [/^\/customers/, 'Customer Book'],
  [/^\/insurers/, 'Insurance companies'],
  [/^\/agents\/[^/]+/, 'Agent'],
  [/^\/agents/, 'Agents'],
  [/^\/premium-calendar/, 'Premium Calendar'],
  [/^\/follow-ups/, 'Follow-ups'],
  [/^\/family-groups\/[^/]+/, 'Family group'],
  [/^\/family-groups/, 'Family groups'],
  [/^\/commissions/, 'Commissions'],
  [/^\/reports\/./, 'Report'],
  [/^\/reports/, 'Reports'],
  [/^\/staff/, 'Staff'],
  [/^\/team/, 'Team'],
  [/^\/billing/, 'Billing'],
  [/^\/settings/, 'Settings'],
  [/^\/change-password/, 'Change password'],
];
const pageTitle = (path: string) => PAGES.find(([rx]) => rx.test(path))?.[1] ?? '';

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const { user, tenant, role, workspaces, switchTenant, can } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const canSwitch = workspaces.length > 1;
  const title = pageTitle(pathname);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const choose = async (tenantId: string) => {
    if (tenantId === tenant?.id) return setOpen(false);
    setSwitching(tenantId);
    try {
      await switchTenant(tenantId);
    } catch (err) {
      setSwitching(null);
      toast.apiError(err, 'Could not switch workspace. Please try again.');
    }
  };

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/policies?search=${encodeURIComponent(q)}` : '/policies');
  };

  return (
    <header className="sticky top-0 z-30 bg-slate-50/85 backdrop-blur-md supports-[backdrop-filter]:bg-slate-50/75">
      <div className="flex min-h-[64px] lg:min-h-[76px] items-center gap-3 px-3 sm:px-5 lg:px-8">
        <button onClick={onToggleSidebar} aria-label="Toggle Sidebar" className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 min-w-0 text-[13px] font-semibold text-slate-500">
          <div className="relative min-w-0" ref={ref}>
            <button
              type="button"
              data-testid="workspace-switcher"
              onClick={() => canSwitch && setOpen((o) => !o)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 min-w-0 ${canSwitch ? 'hover:bg-slate-100 hover:text-slate-900 cursor-pointer' : 'cursor-default'}`}
            >
              <span className="truncate max-w-[130px] sm:max-w-[220px]" data-testid="current-workspace">
                {tenant?.name}
              </span>
              {canSwitch && <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            </button>

            {open && (
              <div className="absolute left-0 mt-1 w-72 rounded-2xl bg-white shadow-lift p-1.5 z-40 ins-fade-in">
                <p className="px-2.5 py-1.5 text-xs font-semibold text-slate-500">Switch workspace</p>
                {workspaces.map((w) => (
                  <button
                    key={w.tenantId}
                    type="button"
                    disabled={!!switching}
                    onClick={() => choose(w.tenantId)}
                    className="w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-left hover:bg-slate-100 disabled:opacity-60"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">{w.name}</span>
                      <span className="block text-[13px] text-slate-500 capitalize">{w.role}</span>
                    </span>
                    {w.tenantId === tenant?.id && <Check className="w-4 h-4 text-primary-600" />}
                    {switching === w.tenantId && <span className="text-[12px] text-slate-400">Opening…</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          {title && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-900 truncate">{title}</span>
            </>
          )}
        </div>

        <div className="flex-1" />

        {can('policies.read') && (
          <form onSubmit={search} role="search" className="hidden md:flex items-center gap-2.5 h-11 w-[min(380px,30vw)] rounded-full bg-white shadow-card pl-4 pr-2 text-slate-500 focus-within:ring-2 focus-within:ring-primary-500/30">
            <Search className="w-4 h-4 shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search policies, customers, insurers…"
              aria-label="Search policies"
              className="flex-1 min-w-0 bg-transparent text-[13.5px] font-medium text-slate-900 placeholder:text-slate-500 outline-none"
            />
            <kbd className="hidden lg:inline rounded-md bg-slate-100 px-1.5 py-0.5 text-[12px] font-semibold text-slate-500">Enter</kbd>
          </form>
        )}

        <ThemeSwitch compact />

        {can('policies.create') && (
          <Link href="/policies/upload" className="hidden sm:inline-flex items-center gap-2 h-10 rounded-full bg-primary-600 px-4 text-[13px] font-semibold text-white hover:bg-primary-700 transition-colors">
            <UploadCloud className="w-4 h-4" />
            Upload
          </Link>
        )}

        <div className="flex items-center gap-2.5 pl-1" title={`${user?.email ?? ''} · ${role ?? ''}`}>
          <span className="w-10 h-10 rounded-full bg-tile-1 text-slate-900 font-bold text-[13px] flex items-center justify-center">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</span>
          <span className="hidden xl:block leading-tight">
            <span className="block text-[13px] font-semibold text-slate-900">{user?.name}</span>
            <span className="block text-[13px] text-slate-500 capitalize">{role}</span>
          </span>
        </div>
      </div>
    </header>
  );
};

/** Trial countdown for the current workspace (not shown to agents: the company's plan isn't theirs). */
export const TrialBanner: React.FC = () => {
  const { tenant, role } = useAuth();
  if (!tenant || role === 'agent') return null;

  // The days left and allowances come from the backend; nothing here decides access.
  if ((tenant.lifecycleState === 'ACTIVE_TRIAL' || tenant.lifecycleState === 'TRIAL_EXPIRING') && tenant.trialDaysLeft !== null) {
    const urgent = tenant.lifecycleState === 'TRIAL_EXPIRING' || tenant.trialDaysLeft <= 2;
    const policies = tenant.entitlements?.policies;
    const credits = tenant.entitlements?.aiCredits;
    return (
      <div className="px-3 sm:px-5 lg:px-8">
        <div
          data-testid="trial-banner"
          className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-4 py-2.5 text-[13px] font-medium shadow-ring ${urgent ? 'bg-amber-50 text-amber-800' : 'bg-primary-50 text-primary-800'}`}
        >
          <span className="flex items-center gap-1.5">
            {urgent ? <AlertTriangle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
            Free trial: <strong>{tenant.trialDaysLeft} {tenant.trialDaysLeft === 1 ? 'day' : 'days'} left</strong>
          </span>
          {policies && policies.assigned !== null && (
            <span>
              Policies: <strong>{policies.used} / {policies.assigned}</strong>
            </span>
          )}
          {credits && credits.assigned !== null && (
            <span>
              Policy credits: <strong>{credits.remaining} left</strong>
            </span>
          )}
          <Link href="/billing" className="ml-auto font-semibold underline underline-offset-2">
            See plans
          </Link>
        </div>
      </div>
    );
  }
  return null;
};
