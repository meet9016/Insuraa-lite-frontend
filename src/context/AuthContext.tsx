/**
 * Auth and workspace state for the client panel (AuthProvider + useAuth).
 *
 * Holds the signed-in user, this tab's workspace (tenant), the user's role and permissions in it,
 * the workspace's provisioning status and the list of workspaces they can switch to, all from
 * GET /v1/auth/me. Each browser tab keeps its own access token and workspace (lib/api.ts), so
 * switching in one tab never changes another tab. Provides:
 * - login(): { next: 'app' } (one workspace) or { next: 'select_tenant', selectionToken, workspaces }
 * - selectTenant(), switchTenant(), completeRegistration(), acceptInvitation()
 * - logout() (this device), refreshSession(), applyTokens() (after a password change)
 * - can(permission): UI visibility only; the backend enforces every permission itself.
 * A new tab without a token restores the session from the httpOnly refresh cookie; if the user
 * works for several organizations it offers the picker (pendingSelection) on /login.
 */
'use client';

import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import api, { SESSION_KEY, clearSession, getTabTenant, getTabToken, refreshWithCookie, saveTabSession, clearLegacyStorage } from '../lib/api';
import { CurrentTenant, Permission, Session, TenantRole, User, Workspace } from '../types';
import { LoginFormData } from '../lib/validation';

type Tokens = { accessToken: string };
type EnterData = { tokens: Tokens; tenant: { id: string } };
export type LoginResult = { next: 'app' } | { next: 'select_tenant'; selectionToken: string; workspaces: Workspace[] };
export type AcceptInvitationInput =
  | { mode: 'existing'; token: string; email: string; password: string }
  | { mode: 'new'; token: string; name: string; password: string; phone?: string };

interface AuthContextType {
  user: User | null;
  tenant: CurrentTenant | null;
  role: TenantRole | null;
  permissions: Permission[];
  workspaces: Workspace[];
  mustChangePassword: boolean;
  loading: boolean;
  isAuthenticated: boolean;
  pendingSelection: { selectionToken: string; workspaces: Workspace[] } | null;
  can: (permission: Permission) => boolean;
  login: (data: LoginFormData) => Promise<LoginResult>;
  selectTenant: (selectionToken: string, tenantId: string) => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
  /** Finishes a verified registration (creates the company, signs the Admin in). */
  completeRegistration: (registrationToken: string) => Promise<void>;
  acceptInvitation: (input: AcceptInvitationInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  applyTokens: (tokens: Tokens) => void;
  /** Kept for existing pages: same as refreshSession(). */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const readCachedSession = (): Session | null => {
  try {
    const raw = typeof window !== 'undefined' ? window.sessionStorage.getItem(SESSION_KEY) : null;
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingSelection, setPendingSelection] = useState<AuthContextType['pendingSelection']>(null);
  const router = useRouter();

  const storeSession = (s: Session | null) => {
    setSession(s);
    if (typeof window === 'undefined') return;
    if (s) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else window.sessionStorage.removeItem(SESSION_KEY);
  };

  const loadMe = useCallback(async () => {
    const res = await api.get('/v1/auth/me');
    const { user, tenant, role, permissions, workspaces, mustChangePassword } = res.data.data;
    storeSession({ user, tenant, role, permissions, workspaces, mustChangePassword });
  }, []);

  useEffect(() => {
    const init = async () => {
      clearLegacyStorage();
      try {
        if (getTabToken() && getTabTenant()) {
          const cached = readCachedSession();
          if (cached?.tenant) setSession(cached);
          await loadMe();
          return;
        }
        // New tab: restore from the refresh cookie (if the user is signed in on this device).
        const result = await refreshWithCookie(null);
        if (result?.next === 'app') {
          saveTabSession(result.tokens.accessToken, result.tenant.id);
          await loadMe();
        } else if (result?.next === 'select_tenant') {
          setPendingSelection({ selectionToken: result.selectionToken, workspaces: result.workspaces as Workspace[] });
        }
      } catch {
        clearSession();
        setSession(null);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [loadMe]);

  /** After any call that returns a token for a workspace: bind this tab to it and open the app. */
  const enter = async (data: EnterData, path = '/customers') => {
    saveTabSession(data.tokens.accessToken, data.tenant.id);
    setPendingSelection(null);
    await loadMe();
    router.push(path);
  };

  const login = async (data: LoginFormData): Promise<LoginResult> => {
    const res = await api.post('/v1/auth/login', data);
    const result = res.data.data;
    if (result.next === 'select_tenant') {
      return { next: 'select_tenant', selectionToken: result.selectionToken, workspaces: result.workspaces };
    }
    await enter(result);
    return { next: 'app' };
  };

  const selectTenant = async (selectionToken: string, tenantId: string) => {
    const res = await api.post('/v1/auth/select-tenant', { selectionToken, tenantId });
    await enter(res.data.data);
  };

  const switchTenant = async (tenantId: string) => {
    const res = await api.post('/v1/auth/switch-tenant', { tenantId });
    saveTabSession(res.data.data.tokens.accessToken, res.data.data.tenant.id);
    window.sessionStorage.removeItem(SESSION_KEY);
    // Full reload of THIS tab so no page keeps the previous workspace's data in memory.
    window.location.href = '/customers';
  };

  const completeRegistration = async (registrationToken: string) => {
    const res = await api.post('/v1/auth/register/complete', { registrationToken });
    await enter(res.data.data);
  };

  const acceptInvitation = async (input: AcceptInvitationInput) => {
    const res = await api.post('/v1/auth/invitations/accept', input);
    await enter(res.data.data);
  };

  const logout = async () => {
    try {
      await api.post('/v1/auth/logout', {}, { headers: { 'X-CSRF-Protection': '1' } });
    } catch {
      // Ignore network failure on logout
    } finally {
      clearSession();
      setSession(null);
      router.push('/login');
    }
  };

  const refreshSession = async () => {
    try {
      await loadMe();
    } catch (err) {
      console.error('Failed to refresh session:', err);
    }
  };

  const applyTokens = (tokens: Tokens) => {
    const tenant = getTabTenant();
    if (tenant) saveTabSession(tokens.accessToken, tenant);
  };

  const permissions = (session?.permissions ?? []) as Permission[];

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        tenant: session?.tenant ?? null,
        role: session?.role ?? null,
        permissions,
        workspaces: session?.workspaces ?? [],
        mustChangePassword: session?.mustChangePassword ?? false,
        loading,
        isAuthenticated: !!session,
        pendingSelection,
        can: (p: Permission) => permissions.includes(p),
        login,
        selectTenant,
        switchTenant,
        completeRegistration,
        acceptInvitation,
        logout,
        refreshSession,
        applyTokens,
        refreshUser: refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
