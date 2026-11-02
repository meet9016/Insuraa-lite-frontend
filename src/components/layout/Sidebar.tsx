/**
 * Left navigation for logged-in pages (a drawer on small screens, sticky full-height on desktop).
 *
 * Layout, top to bottom:
 *   brand · Quick actions (Upload policy, New customer, Raise claim) ·
 *   Menu (Dashboard, My Policies → All Policies / Upload Policy, Customers, Claims) ·
 *   Workspace (Staff, Team, Billing, Settings, Documents — coming soon) ·
 *   footer: the user's name and role, theme switch and sign out.
 * Items are shown only when the user's permissions in THIS workspace allow them (visibility only;
 * the backend enforces every permission).
 */
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Users, UserCog, FileText, ClipboardList, IdCard, CreditCard, Settings, LogOut, Shield, LayoutDashboard, ChevronDown, UploadCloud, Files, FolderOpen, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { Permission } from '../../types';
import { ThemeSwitch } from './ThemeSwitch';

export interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

type Leaf = { name: string; href: string; icon: typeof Users; permission?: Permission; exact?: boolean };
type Group = { name: string; icon: typeof Users; children: Leaf[] };
type Item = Leaf | Group;

const QUICK: Leaf[] = [
  { name: 'Upload policy', href: '/policies/upload', icon: UploadCloud, permission: 'policies.create' },
  { name: 'New customer', href: '/customers/new', icon: Users, permission: 'customers.create' },
  { name: 'Raise claim', href: '/claims/new', icon: ClipboardList, permission: 'claims.create' },
];

const MENU: Item[] = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  {
    name: 'My Policies',
    icon: FileText,
    children: [
      // "All Policies" stays highlighted on policy detail pages, not on Upload.
      { name: 'All Policies', href: '/policies', icon: Files, permission: 'policies.read' },
      { name: 'Upload Policy', href: '/policies/upload', icon: UploadCloud, permission: 'policies.create', exact: true },
    ],
  },
  { name: 'Customers', href: '/customers', icon: Users, permission: 'customers.read' },
  { name: 'Claims', href: '/claims', icon: ClipboardList, permission: 'claims.read' },
];

const WORKSPACE: Leaf[] = [
  { name: 'Staff', href: '/staff', icon: IdCard, permission: 'staff.read' },
  { name: 'Team', href: '/team', icon: UserCog, permission: 'team.read' },
  { name: 'Billing', href: '/billing', icon: CreditCard },
  { name: 'Settings', href: '/settings', icon: Settings },
];

const isGroup = (item: Item): item is Group => 'children' in item;

const leafActive = (leaf: Leaf, pathname: string) => {
  if (leaf.exact) return pathname === leaf.href;
  if (leaf.href === '/policies') return pathname === '/policies' || (pathname.startsWith('/policies/') && !pathname.startsWith('/policies/upload'));
  return pathname === leaf.href || pathname.startsWith(`${leaf.href}/`);
};

const linkClass = (active: boolean) =>
  cn(
    'group flex h-10 items-center gap-3 rounded-xl px-3.5 text-[13.5px] font-semibold transition-colors duration-150',
    active ? 'bg-white text-slate-900 shadow-card' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
  );
const iconClass = (active: boolean) => cn('w-[18px] h-[18px] shrink-0', active ? 'text-primary-600' : 'text-slate-500 group-hover:text-slate-700');

const SectionHead = ({ children }: { children: React.ReactNode }) => <p className="px-3.5 pb-2 text-xs font-semibold text-slate-500">{children}</p>;

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();
  const { user, role, logout, can } = useAuth();
  const allowed = (leaf: Leaf) => !leaf.permission || can(leaf.permission);
  const policiesOpenByPath = pathname.startsWith('/policies');
  const [policiesOpen, setPoliciesOpen] = useState(true);
  useEffect(() => {
    if (policiesOpenByPath) setPoliciesOpen(true);
  }, [policiesOpenByPath]);

  const quick = QUICK.filter(allowed);
  const workspace = WORKSPACE.filter(allowed);

  const leaf = (item: Leaf, extra?: string) => {
    const Icon = item.icon;
    const active = leafActive(item, pathname);
    return (
      <Link key={item.href} href={item.href} onClick={onClose} className={cn(linkClass(active), extra)} aria-current={active ? 'page' : undefined}>
        <Icon className={iconClass(active)} />
        <span className="truncate">{item.name}</span>
      </Link>
    );
  };

  return (
    <>
      {isOpen && <div onClick={onClose} className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] lg:hidden" />}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-slate-50 border-r border-slate-900/[0.08] transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]',
          'lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          isOpen ? 'translate-x-0 shadow-lift lg:shadow-none' : '-translate-x-full'
        )}
        aria-label="Sidebar"
      >
        <div className="flex items-center justify-between px-5 pt-6 pb-2">
          <Link href="/dashboard" className="flex items-center gap-2.5 rounded-xl" onClick={onClose}>
            <span className="w-9 h-9 rounded-[11px] bg-primary-600 text-white flex items-center justify-center">
              <Shield className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[19px] font-bold tracking-tight text-slate-900">
              Insuraa<span className="ml-1 align-middle text-[10.5px] font-bold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded-full">Lite</span>
            </span>
          </Link>
          <button type="button" onClick={onClose} aria-label="Close menu" className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 [scrollbar-width:none]" aria-label="Main">
          {quick.length > 0 && (
            <div className="py-4 border-b border-slate-900/[0.08] space-y-0.5">
              <SectionHead>Quick actions</SectionHead>
              {quick.map((q) => (
                <Link key={q.href} href={q.href} onClick={onClose} className="flex h-[38px] items-center gap-3 rounded-xl px-3.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900">
                  <span className="w-[26px] h-[26px] rounded-lg bg-white shadow-ring flex items-center justify-center text-slate-800">
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                  {q.name}
                </Link>
              ))}
            </div>
          )}

          <div className="py-4 border-b border-slate-900/[0.08] space-y-0.5">
            <SectionHead>Menu</SectionHead>
            {MENU.map((item) => {
              if (!isGroup(item)) return allowed(item) ? leaf(item) : null;
              const children = item.children.filter(allowed);
              if (children.length === 0) return null;
              const Icon = item.icon;
              const groupActive = children.some((c) => leafActive(c, pathname));
              return (
                <div key={item.name}>
                  <button type="button" onClick={() => setPoliciesOpen((o) => !o)} className={cn(linkClass(groupActive && !policiesOpen), 'w-full')} aria-expanded={policiesOpen}>
                    <Icon className={iconClass(groupActive)} />
                    <span className="flex-1 text-left">{item.name}</span>
                    <ChevronDown className={cn('w-4 h-4 text-slate-400 transition-transform duration-200', policiesOpen && 'rotate-180')} />
                  </button>
                  {policiesOpen && <div className="mt-0.5 ml-[25px] pl-2.5 border-l border-slate-900/[0.1] space-y-0.5">{children.map((c) => leaf(c, 'h-9 text-[13px]'))}</div>}
                </div>
              );
            })}
          </div>

          <div className="py-4 space-y-0.5">
            <SectionHead>Workspace</SectionHead>
            {workspace.map((w) => leaf(w))}
            <div className="flex h-10 items-center gap-3 rounded-xl px-3.5 text-[13.5px] font-semibold text-slate-400 cursor-not-allowed" aria-disabled="true" title="Documents is coming soon">
              <FolderOpen className="w-[18px] h-[18px]" />
              <span>Documents</span>
              <span className="ins-pill bg-slate-100 text-slate-500 ml-auto">Soon</span>
            </div>
          </div>
        </nav>

        <div className="border-t border-slate-900/[0.08] p-3 space-y-2">
          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-tile-2 text-slate-900 font-bold text-[13px] flex items-center justify-center shrink-0">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-slate-900 truncate">{user?.name || 'User'}</span>
              <span className="block text-[11.5px] text-slate-500 truncate capitalize">{role || 'member'}</span>
            </span>
            <button onClick={() => logout()} title="Sign out" aria-label="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <ThemeSwitch />
        </div>
      </aside>
    </>
  );
};
