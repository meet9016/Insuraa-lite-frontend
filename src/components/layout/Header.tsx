/**
 * Top bar for logged-in pages.
 *
 * Left: mobile menu toggle and the current workspace name. When the user belongs to more than
 * one workspace, the name opens a switcher that calls AuthContext.switchTenant().
 * Right: the user's name, email and role in this workspace.
 * Below the bar: TrialBanner, which shows days left in a trial or that the plan has ended.
 */
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Menu, Building2, ChevronDown, Check, AlertTriangle, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface HeaderProps {
  onToggleSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const { user, tenant, role, workspaces, switchTenant } = useAuth();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const canSwitch = workspaces.length > 1;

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
    } catch {
      setSwitching(null);
      alert('Could not switch workspace.');
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur lg:px-8">
      <div className="flex items-center space-x-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle Sidebar"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative" ref={ref}>
          <button
            type="button"
            data-testid="workspace-switcher"
            onClick={() => canSwitch && setOpen((o) => !o)}
            className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-900 ${canSwitch ? 'hover:bg-slate-100 cursor-pointer' : 'cursor-default'}`}
          >
            <Building2 className="w-4 h-4 text-primary-600 shrink-0" />
            <span className="truncate max-w-[180px] sm:max-w-xs" data-testid="current-workspace">{tenant?.name}</span>
            {canSwitch && <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {open && (
            <div className="absolute left-0 mt-1 w-72 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 z-40">
              <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Switch workspace</p>
              {workspaces.map((w) => (
                <button
                  key={w.tenantId}
                  type="button"
                  disabled={!!switching}
                  onClick={() => choose(w.tenantId)}
                  className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 disabled:opacity-60"
                >
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{w.name}</span>
                    <span className="block text-[11px] text-slate-500 capitalize">{w.role}</span>
                  </span>
                  {w.tenantId === tenant?.id && <Check className="w-4 h-4 text-primary-600" />}
                  {switching === w.tenantId && <span className="text-[11px] text-slate-400">Opening…</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <div className="w-8 h-8 rounded-full bg-primary-600 text-white font-semibold text-xs flex items-center justify-center shadow-sm">
          {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
        </div>
        <div className="hidden sm:block text-left">
          <p className="text-xs font-semibold text-slate-900 leading-tight">{user?.name}</p>
          <p className="text-[10px] text-slate-500">
            {user?.email} · <span className="capitalize">{role}</span>
          </p>
        </div>
      </div>
    </header>
  );
};

/** Trial countdown or "plan ended" notice for the current workspace. */
export const TrialBanner: React.FC = () => {
  const { tenant } = useAuth();
  if (!tenant) return null;

  // The days left and allowances come from the backend; nothing here decides access.
  if ((tenant.lifecycleState === 'ACTIVE_TRIAL' || tenant.lifecycleState === 'TRIAL_EXPIRING') && tenant.trialDaysLeft !== null) {
    const urgent = tenant.lifecycleState === 'TRIAL_EXPIRING' || tenant.trialDaysLeft <= 2;
    const policies = tenant.entitlements?.policies;
    const credits = tenant.entitlements?.aiCredits;
    return (
      <div data-testid="trial-banner" className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-xs ${urgent ? 'bg-amber-50 text-amber-800' : 'bg-primary-50 text-primary-800'}`}>
        <span className="flex items-center gap-1.5">
          {urgent ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
          Free trial: <strong>{tenant.trialDaysLeft} {tenant.trialDaysLeft === 1 ? 'day' : 'days'} left</strong>
        </span>
        {policies && policies.assigned !== null && <span>Policies: <strong>{policies.used} / {policies.assigned}</strong></span>}
        {credits && credits.assigned !== null && <span>AI credits: <strong>{credits.remaining} left</strong></span>}
        <Link href="/billing" className="font-semibold underline">Plans</Link>
      </div>
    );
  }
  return null;
};
