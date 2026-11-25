import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { configureApi } from '../api/client';
import { type Banker, type Role, bankerFromToken, secondsLeft } from './tokens';

/**
 * Sign-in for the banker workbench. One Keycloak realm for the whole system, so a banker signed in
 * here is signed in everywhere.
 *
 * - **Redirect** is the real flow: authorization code with PKCE, Keycloak hosts the login page.
 * - **Password** signs in without leaving the app, through the realm's direct access grant. It is
 *   the same credentials and the same token; it exists because a test driving four roles should not
 *   have to drive Keycloak's own pages.
 *
 * Both keep the access token in sessionStorage and refresh it before it expires.
 */

const KEYCLOAK_URL = import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8080';
const REALM = import.meta.env.VITE_KEYCLOAK_REALM ?? 'lendflow';
const CLIENT_ID = import.meta.env.VITE_KEYCLOAK_CLIENT_ID ?? 'lendflow-banker-web';
const TOKEN_URL = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/token`;

const TOKEN_KEY = 'lendflow.banker.token';
const REFRESH_KEY = 'lendflow.banker.refresh';
/** Refresh this many seconds before the token runs out. */
const REFRESH_MARGIN = 45;

export interface AuthContextValue {
  status: 'loading' | 'signedIn' | 'signedOut';
  banker: Banker | null;
  signInWithPassword: (username: string, password: string) => Promise<void>;
  signInRedirect: (returnTo?: string) => Promise<void>;
  completeRedirect: () => Promise<string>;
  signOut: () => Promise<void>;
  has: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let userManager: UserManager | null = null;
function getUserManager(): UserManager {
  if (!userManager) {
    userManager = new UserManager({
      authority: `${KEYCLOAK_URL}/realms/${REALM}`,
      client_id: CLIENT_ID,
      redirect_uri: `${window.location.origin}/auth/callback`,
      post_logout_redirect_uri: window.location.origin,
      response_type: 'code',
      scope: 'openid profile email',
      userStore: new WebStorageStateStore({ store: window.sessionStorage }),
      automaticSilentRenew: true,
    });
  }
  return userManager;
}

const read = (key: string) => {
  try { return sessionStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string | null) => {
  try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch { /* storage blocked */ }
};

interface TokenResponse { access_token: string; refresh_token?: string }

async function passwordGrant(username: string, password: string): Promise<TokenResponse> {
  const body = new URLSearchParams({ grant_type: 'password', client_id: CLIENT_ID, username, password, scope: 'openid profile email' });
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = (await res.json().catch(() => null)) as (TokenResponse & { error_description?: string }) | null;
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description === 'Invalid user credentials'
      ? 'That username and password do not match.'
      : (data?.error_description ?? 'Keycloak could not sign you in.'));
  }
  return data;
}

async function refreshGrant(refreshToken: string): Promise<TokenResponse> {
  const body = new URLSearchParams({ grant_type: 'refresh_token', client_id: CLIENT_ID, refresh_token: refreshToken });
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !data?.access_token) throw new Error('The session could not be renewed.');
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const tokenRef = useRef<string | null>(read(TOKEN_KEY));
  const refreshRef = useRef<string | null>(read(REFRESH_KEY));
  const timer = useRef<number | null>(null);
  const [banker, setBanker] = useState<Banker | null>(() => {
    const t = tokenRef.current;
    return t && secondsLeft(t) > 0 ? bankerFromToken(t) : null;
  });
  const [status, setStatus] = useState<AuthContextValue['status']>(() =>
    tokenRef.current && secondsLeft(tokenRef.current) > 0 ? 'signedIn' : 'signedOut');

  const apply = useCallback((tokens: TokenResponse | null) => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    const token = tokens?.access_token ?? null;
    tokenRef.current = token;
    refreshRef.current = tokens?.refresh_token ?? (token ? refreshRef.current : null);
    write(TOKEN_KEY, token);
    write(REFRESH_KEY, refreshRef.current);
    setBanker(token ? bankerFromToken(token) : null);
    setStatus(token ? 'signedIn' : 'signedOut');
    if (!token) { qc.clear(); return; }

    // Keep the session alive: renew a little before the token runs out.
    const delay = Math.max(5, secondsLeft(token) - REFRESH_MARGIN) * 1000;
    timer.current = window.setTimeout(async () => {
      const refresh = refreshRef.current;
      if (!refresh) {
        try {
          const user = await getUserManager().signinSilent();
          if (user?.access_token) { apply({ access_token: user.access_token }); return; }
        } catch { /* fall through to signing out */ }
        apply(null);
        return;
      }
      try {
        apply(await refreshGrant(refresh));
      } catch {
        apply(null);
      }
    }, delay);
  }, [qc]);

  useEffect(() => {
    configureApi({ getToken: () => tokenRef.current, onUnauthorized: () => apply(null) });
  }, [apply]);

  // A token already in sessionStorage keeps its refresh timer after a reload.
  useEffect(() => {
    const token = tokenRef.current;
    if (token && secondsLeft(token) > 0) apply({ access_token: token, refresh_token: refreshRef.current ?? undefined });
    else if (token) apply(null);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    status,
    banker,
    has: (...roles: Role[]) => !!banker && roles.some((r) => banker.roles.includes(r)),
    async signInWithPassword(username, password) {
      apply(await passwordGrant(username, password));
    },
    async signInRedirect(returnTo) {
      await getUserManager().signinRedirect({ state: { returnTo: returnTo ?? '/' } });
    },
    async completeRedirect() {
      const user = await getUserManager().signinRedirectCallback();
      apply({ access_token: user.access_token, refresh_token: user.refresh_token });
      return (user.state as { returnTo?: string } | undefined)?.returnTo ?? '/';
    },
    async signOut() {
      const wasRedirect = !!(await getUserManager().getUser().catch(() => null));
      apply(null);
      if (wasRedirect) await getUserManager().signoutRedirect().catch(() => {});
    },
  }), [status, banker, apply]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
