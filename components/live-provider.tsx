'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getClientDevice } from '@/lib/device-client';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { WalletSnapshot } from '@/lib/types';

type Tone = 'success' | 'error' | 'info';
type Toast = { id: number; title?: string; message: string; tone: Tone; url?: string };

type LiveContextValue = {
  snapshot: WalletSnapshot;
  tick: number;
  connected: boolean;
  lastEventAt: string | null;
  refresh: () => Promise<void>;
  toast: (message: string, tone?: Tone, title?: string, url?: string, toastKey?: string) => void;
};

const LiveContext = createContext<LiveContextValue | null>(null);

let toastSeed = 0;

export function LiveProvider({ initial, children }: { initial: WalletSnapshot; children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<WalletSnapshot>(initial);
  const [tick, setTick] = useState(0);
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const recentToastKeys = useRef(new Map<string, number>());

  const pushToast = useCallback((message: string, tone: Tone = 'info', title?: string, url?: string, toastKey?: string, fromServer = false) => {
    // Server events only become toasts while this tab is the active, focused
    // page. Otherwise the server sends a push notification instead.
    if (fromServer && !(document.visibilityState === 'visible' && document.hasFocus())) return;
    if (toastKey) {
      const now = Date.now();
      const last = recentToastKeys.current.get(toastKey);
      if (last && now - last < 12_000) return;
      recentToastKeys.current.set(toastKey, now);
      if (recentToastKeys.current.size > 60) {
        for (const [key, at] of recentToastKeys.current) {
          if (now - at > 12_000) recentToastKeys.current.delete(key);
        }
      }
    }
    const id = ++toastSeed;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone, title, url }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), tone === 'error' ? 8000 : 6000);
  }, []);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch('/api/wallet', { cache: 'no-store' });
      if (response.ok) {
        const data = (await response.json()) as WalletSnapshot;
        setSnapshot(data);
        setTick((value) => value + 1);
      }
    } catch {
      /* offline */
    } finally {
      inFlight.current = false;
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      void refresh();
    }, 350);
  }, [refresh]);

  useEffect(() => {
    let source: EventSource | null = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      source = new EventSource('/api/events');
      source.onopen = () => setConnected(true);
      source.onerror = () => setConnected(false);
      source.onmessage = (event) => {
        setLastEventAt(new Date().toISOString());
        try {
          const payload = JSON.parse(event.data) as {
            id: number;
            type: string;
            payload?: Record<string, any>;
            createdAt?: string;
          };
          const body = payload.payload ?? {};

          if (payload.type === 'notification') {
            // The notification stream is the single source of live toasts. Offer and
            // payout events below only refresh, so one action never toasts twice.
            pushToast(
              String(body.body ?? 'New activity on your account.'),
              'info',
              String(body.title ?? 'Cashcade'),
              typeof body.url === 'string' ? body.url : undefined,
              typeof body.toastKey === 'string' ? body.toastKey : `notification:${body.id ?? payload.id}`,
              true,
            );
            scheduleRefresh();
            return;
          }

          if (payload.type === 'account_status') {
            const status = String(body.status ?? '');
            const statusReason = typeof body.reason === 'string' ? body.reason : null;
            setSnapshot((prev) => ({ ...prev, account: { ...prev.account, status, statusReason } }));
            scheduleRefresh();
            if (status === 'banned') window.location.assign('/suspended?state=banned');
            return;
          }

          if (payload.type === 'owner_alert' || payload.type === 'owner_alerts_cleared') {
            window.dispatchEvent(new CustomEvent('cashcade:owner-alert'));
            scheduleRefresh();
            return;
          }

          if (payload.type === 'account_role') {
            const role = String(body.role ?? '');
            const elevated = role === 'owner' || role === 'mod';
            // Demotion must close an already-open moderator console immediately.
            if (!elevated && window.location.pathname.startsWith('/dashboard/admin')) {
              window.location.assign('/dashboard');
              return;
            }
            // Reload so server-rendered navigation, guards and console access
            // all switch on the same request instead of waiting for a refresh.
            window.location.reload();
            return;
          }

          if (
            [
              'offer_completed',
              'withdrawal_created',
              'withdrawal_updated',
              'withdrawal_failed',
              'notifications_read',
              'notifications_cleared',
              'prefs_updated',
              'app_event',
              'profile_updated',
              'account_status',
              'account_role',
            ].includes(payload.type)
          ) {
            scheduleRefresh();
          }
        } catch {
          /* malformed frame */
        }
      };
    };

    connect();

    // The stream already pushes every change; polling is only a fallback for a
    // dropped connection, so a healthy tab costs no extra requests.
    const poll = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (source?.readyState === EventSource.OPEN) return;
      void refresh();
    }, 30_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      source?.close();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [pushToast, refresh, scheduleRefresh]);

  // Cheap fallback watchdog for a dropped event stream: status changes must
  // still kick a banned/frozen or demoted session without a manual reload.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json().catch(() => null);
        if (stopped || !data?.authenticated || !data.account) return;
        const status = String(data.account.status ?? '');
        if (status === 'banned') {
          window.location.assign('/suspended?state=banned');
          return;
        }
        if (status && status !== snapshot.account.status) {
          setSnapshot((prev) => ({ ...prev, account: { ...prev.account, status, statusReason: data.account.statusReason ?? null } }));
          scheduleRefresh();
        }
        const role = String(data.account.role ?? 'user');
        if (role === 'user' && window.location.pathname.startsWith('/dashboard/admin')) {
          window.location.assign('/dashboard');
        }
      } catch {
        /* offline */
      }
    };
    const timer = setInterval(check, 12_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [scheduleRefresh, snapshot.account.status]);

  // Register this browser's persistent device UUID + fingerprint. The server
  // stores it on the session, links it to the account, and flags VPN/proxy use.
  useEffect(() => {
    let stopped = false;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/device', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(getClientDevice()),
        });
        if (stopped) return;
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          const code = String(json?.code ?? '');
          if (code === 'vpn_blocked' || code === 'device_banned') {
            window.location.assign(`/suspended?state=blocked&reason=${encodeURIComponent(code)}`);
          }
          return;
        }
        if (json?.vpn && process.env.NODE_ENV !== 'development') {
          window.location.assign('/suspended?state=blocked&reason=vpn_blocked');
        }
      } catch {
        /* identity capture is best-effort; never break the dashboard */
      }
    }, 900);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Presence heartbeat drives server-side push routing. Hidden or unfocused
  // tabs are deliberately marked offline so push can reach the device.
  useEffect(() => {
    let stopped = false;
    const tabId =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const send = (visible: boolean, focused: boolean, beacon = false) => {
      if (stopped) return;
      const body = JSON.stringify({ tabId, visible, focused, path: window.location.pathname });
      if (beacon && navigator.sendBeacon) {
        navigator.sendBeacon('/api/presence', new Blob([body], { type: 'application/json' }));
        return;
      }
      fetch('/api/presence', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => undefined);
    };
    const sync = () => send(document.visibilityState === 'visible', document.hasFocus());

    sync();
    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') send(true, document.hasFocus());
    }, 25_000);
    const pagehide = () => send(false, false, true);

    window.addEventListener('focus', sync);
    window.addEventListener('blur', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', pagehide);

    return () => {
      // Mark this tab offline immediately on route change/unmount instead of
      // waiting for the 75s freshness window to expire.
      send(false, false, true);
      stopped = true;
      clearInterval(heartbeat);
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', sync);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', pagehide);
    };
  }, []);

  useEffect(() => {
    const unread = snapshot.stats.unread;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    nav.setAppBadge?.(unread).catch(() => undefined);
    if (unread === 0) nav.clearAppBadge?.().catch(() => undefined);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((registration) => registration.active?.postMessage({ type: 'SET_BADGE', count: unread }))
        .catch(() => undefined);
    }
  }, [snapshot.stats.unread]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'PUSH_RECEIVED') void refresh();
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, [refresh]);

  const value = useMemo<LiveContextValue>(
    () => ({ snapshot, tick, connected, lastEventAt, refresh, toast: pushToast }),
    [snapshot, tick, connected, lastEventAt, refresh, pushToast],
  );

  return (
    <LiveContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[45] flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[22rem]"
      >
        {toasts.map((toast) => {
          const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertTriangle : Info;
          const tone =
            toast.tone === 'success'
              ? 'border-mint-400/30 text-mint-300'
              : toast.tone === 'error'
                ? 'border-coral/30 text-coral'
                : 'border-plum-500/30 text-plum-300';
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex w-full animate-slide-in items-start gap-3 rounded-2xl border bg-ink-900/95 p-3.5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl ${tone}`}
            >
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[0.06]">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                {toast.title && <p className="text-xs font-semibold leading-snug text-white">{toast.title}</p>}
                <p className="mt-0.5 line-clamp-3 text-[11px] leading-relaxed text-slate-400">{toast.message}</p>
                {toast.url && (
                  <a href={toast.url} className="mt-1 inline-block text-[11px] font-medium text-mint-300 hover:underline">
                    View →
                  </a>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-white/[0.06] hover:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </LiveContext.Provider>
  );
}

export function useLive(): LiveContextValue {
  const context = useContext(LiveContext);
  if (!context) throw new Error('useLive must be used inside LiveProvider');
  return context;
}
