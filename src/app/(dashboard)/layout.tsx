/**
 * Layout for logged-in pages: redirects to /login when not authenticated, shows a loader while
 * the session is restored, and renders the Sidebar, Header and trial banner around the page
 * (the window scrolls; sidebar and top bar are sticky; content uses the full width).
 * Users who must change their password are sent to /change-password. While the workspace is not
 * usable yet (being prepared, waiting for capacity, failed), business pages are replaced by the
 * WorkspaceGate; billing, settings and the password page stay reachable.
 */
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Sidebar } from '../../components/layout/Sidebar';
import { Header, TrialBanner } from '../../components/layout/Header';
import { WorkspaceGate, USABLE_WORKSPACE } from '../../components/layout/WorkspaceGate';
import { ExtractionStatusPill } from '../../components/policies/upload/ExtractionStatusPill';
import { DriveSetupPrompt } from '../../components/settings/DriveSetupPrompt';
import { canOpenPage } from '../../lib/access';
import { Loader2, ShieldOff } from 'lucide-react';

const ALWAYS_OPEN = ['/dashboard', '/billing', '/settings', '/change-password'];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, tenant, mustChangePassword, role, can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) router.push('/login');
    else if (!loading && mustChangePassword && pathname !== '/change-password') router.push('/change-password');
  }, [loading, isAuthenticated, mustChangePassword, pathname, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center space-y-3">
          <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
          <p className="text-[13px] font-semibold text-slate-500">Loading Insuraa Lite...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const gated = tenant && !USABLE_WORKSPACE.includes(tenant.workspaceStatus) && !ALWAYS_OPEN.some((p) => pathname.startsWith(p));

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar: sticky full height on desktop, a drawer on small screens. */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main column: the window scrolls; the top bar sticks. */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
        <TrialBanner />
        <main className="flex-1 w-full px-3 sm:px-5 lg:px-8 pt-4 lg:pt-5 pb-24">{gated ? <WorkspaceGate /> : canOpenPage(pathname, role, can) ? children : (
          <div className="max-w-md mx-auto mt-16 text-center space-y-2">
            <ShieldOff className="w-8 h-8 mx-auto text-slate-400" />
            <h1 className="text-[18px] font-semibold text-slate-900">You don’t have access to this page</h1>
            <p className="text-[13.5px] text-slate-500">Ask your company’s Admin if you need it.</p>
          </div>
        )}</main>
      </div>
      <ExtractionStatusPill />
      {/* After setup: asks owners and admins to connect the agency's Google Drive (when available). */}
      {!gated && <DriveSetupPrompt />}
    </div>
  );
}
