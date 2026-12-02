/**
 * Who can open what, in one place: the three roles people see (Admin, Staff, Agent) and the
 * permission each page needs. The sidebar and the dashboard layout both use it. This only decides
 * what is shown; the backend checks every permission on every request.
 */
import { Permission, TenantRole } from '../types';

export type RoleGroup = 'admin' | 'staff' | 'agent';

/** The owner is the company's Admin account; older manager / viewer members count as Staff. */
export const roleGroup = (role: TenantRole): RoleGroup => (role === 'owner' || role === 'admin' ? 'admin' : role === 'agent' ? 'agent' : 'staff');

export const ROLE_LABELS: Record<RoleGroup, string> = { admin: 'Admin', staff: 'Staff', agent: 'Agent' };
export const roleLabel = (role: TenantRole) => (role === 'owner' ? 'Admin (owner)' : ROLE_LABELS[roleGroup(role)]);

/** Most specific paths first. */
const PAGE_PERMISSIONS: [RegExp, Permission][] = [
  [/^\/policies\/(new|upload)(\/|$)/, 'policies.create'],
  [/^\/policies\/[^/]+\/edit(\/|$)/, 'policies.update'],
  [/^\/policies(\/|$)/, 'policies.read'],
  [/^\/premium-calendar(\/|$)/, 'policies.read'],
  [/^\/follow-ups(\/|$)/, 'followups.read'],
  [/^\/commissions(\/|$)/, 'commissions.read'],
  [/^\/customers(\/|$)/, 'customers.read'],
  [/^\/family-groups(\/|$)/, 'familyGroups.read'],
  [/^\/customer-requests(\/|$)/, 'customerRequests.read'],
  [/^\/agents(\/|$)/, 'agents.read'],
  [/^\/insurers(\/|$)/, 'policies.create'],
  [/^\/team(\/|$)/, 'team.read'],
  [/^\/billing(\/|$)/, 'billing.read'],
];

export const pagePermission = (pathname: string): Permission | null => PAGE_PERMISSIONS.find(([rx]) => rx.test(pathname))?.[1] ?? null;

export const canOpenPage = (pathname: string, role: TenantRole | null | undefined, can: (p: Permission) => boolean) => {
  if (role === 'agent' && /^\/insurers(\/|$)/.test(pathname)) return false;
  const needed = pagePermission(pathname);
  return !needed || can(needed);
};
