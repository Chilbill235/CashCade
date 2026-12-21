'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

type LandingSession = {
  signedIn: boolean;
  username: string | null;
  balanceCents: number;
};

const LandingSessionContext = createContext<LandingSession | null>(null);

type SessionPayload = {
  authenticated?: boolean;
  account?: { username?: string; balanceCents?: number; status?: string } | null;
};

/**
 * Shared live sign-in state for the home page. The server renders the first
 * paint from the session cookie; this provider then confirms it from the API
 * and refreshes on focus, tab switch and browser back/forward so buttons never
 * show "Sign in" to a signed-in user (or the reverse).
 */
export function LandingSessionProvider({
  initialSignedIn,
  initialUsername,
  initialBalanceCents,
  children,
}: {
  initialSignedIn: boolean;
  initialUsername?: string | null;
  initialBalanceCents?: number;
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<LandingSession>({
    signedIn: initialSignedIn,
    username: initialUsername ?? null,
    balanceCents: initialBalanceCents ?? 0,
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json()) as SessionPayload;
        if (!active) return;
        const account = data?.account ?? null;
        const signedIn = Boolean(
          data?.authenticated && account && String(account.status ?? 'active') !== 'banned',
        );
        setSession({
          signedIn,
          username: signedIn && typeof account?.username === 'string' ? account.username : null,
          balanceCents: signedIn && typeof account?.balanceCents === 'number' ? account.balanceCents : 0,
        });
      } catch {
        /* offline: keep the server-rendered value */
      }
    };
    void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', load);
    window.addEventListener('pageshow', load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', load);
      window.removeEventListener('pageshow', load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const value = useMemo(() => session, [session]);
  return <LandingSessionContext.Provider value={value}>{children}</LandingSessionContext.Provider>;
}

export function useLandingSession(): LandingSession | null {
  return useContext(LandingSessionContext);
}
