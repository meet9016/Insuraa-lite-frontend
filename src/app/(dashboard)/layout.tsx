/**
 * Layout for logged-in pages: redirects to /login when not authenticated, shows a loader while
 * the session is restored, and renders the Sidebar, Header and trial banner around the page.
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
import { Loader2 } from 'lucide-react';

const ALWAYS_OPEN = ['/billing', '/settings', '/change-password'];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, tenant, mustChangePassword } = useAuth();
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
          <p className="text-xs font-medium text-slate-500">Loading Insuraa Lite...</p>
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
      {/* Sidebar (Desktop static, Mobile drawer) */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
        <TrialBanner />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{gated ? <WorkspaceGate /> : children}</main>
      </div>
    </div>
  );
}
