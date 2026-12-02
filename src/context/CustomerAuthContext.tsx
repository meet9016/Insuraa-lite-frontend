/**
 * Customer session for the customer website (/customer/*, /app-invite/*). Separate from the staff
 * AuthContext: a person can be signed in as staff and as a customer in the same browser.
 *
 * - On load: if a customer refresh token is stored, GET /me (refreshing the access token if needed).
 * - signIn(result): stores the tokens of a login / invitation acceptance and the chosen agency.
 * - Several agencies: when the backend did not pick one (activeLinkId null), the portal layout shows
 *   the agency picker; switchAgency() binds the session to the chosen one.
 * - signOut(): revokes this session on the server, then clears the browser.
 */
'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { capi, customerSession, refreshCustomerSession, unwrap } from '../lib/customerApi';
import { AgencyLink, CustomerAccount, SignInResult } from '../lib/customerTypes';

interface CustomerAuthState {
  loading: boolean;
  account: CustomerAccount | null;
  links: AgencyLink[];
  activeLinkId: string | null;
  activeAgency: AgencyLink | null;
  signIn: (result: SignInResult) => void;
  switchAgency: (linkId: string) => Promise<void>;
  reload: () => Promise<void>;
  signOut: (everywhere?: boolean) => Promise<void>;
}

const Ctx = createContext<CustomerAuthState | null>(null);

export const CustomerAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [links, setLinks] = useState<AgencyLink[]>([]);
  const [activeLinkId, setActiveLinkId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const me = await unwrap<{ account: CustomerAccount; links: AgencyLink[] }>(capi.get('/me'));
    setAccount(me.account);
    setLinks(me.links);
    // The stored agency must still be usable; otherwise the only usable one, else the picker.
    const usable = me.links.filter((l) => l.availability === 'available');
    const stored = customerSession.link();
    const keep = stored && usable.some((l) => l.id === stored) ? stored : null;
    if (keep) setActiveLinkId(keep);
    else if (usable.length === 1) {
      const r = await unwrap<{ accessToken: string; activeLinkId: string }>(capi.post('/auth/switch', { linkId: usable[0].id }));
      customerSession.save({ accessToken: r.accessToken }, r.activeLinkId);
      setActiveLinkId(r.activeLinkId);
    } else {
      customerSession.save({}, null);
      setActiveLinkId(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (!customerSession.refresh()) return;
        if (!customerSession.access()) await refreshCustomerSession();
        await reload();
      } catch {
        customerSession.clear();
        setAccount(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [reload]);

  const signIn = (r: SignInResult) => {
    customerSession.save(r.tokens, r.activeLinkId);
    setAccount(r.account);
    setLinks(r.links);
    setActiveLinkId(r.activeLinkId);
    setLoading(false);
  };

  const switchAgency = async (linkId: string) => {
    const r = await unwrap<{ accessToken: string; activeLinkId: string }>(capi.post('/auth/switch', { linkId }));
    customerSession.save({ accessToken: r.accessToken }, r.activeLinkId);
    setActiveLinkId(r.activeLinkId);
  };

  const signOut = async (everywhere = false) => {
    try {
      await capi.post(everywhere ? '/auth/logout-all' : '/auth/logout');
    } catch {
      /* already signed out on the server */
    }
    customerSession.clear();
    setAccount(null);
    setLinks([]);
    setActiveLinkId(null);
    window.location.href = '/customer/login';
  };

  const activeAgency = links.find((l) => l.id === activeLinkId) ?? null;

  return <Ctx.Provider value={{ loading, account, links, activeLinkId, activeAgency, signIn, switchAgency, reload, signOut }}>{children}</Ctx.Provider>;
};

export const useCustomerAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCustomerAuth outside CustomerAuthProvider');
  return c;
};
