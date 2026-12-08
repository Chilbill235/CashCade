'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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

  const pushToast = useCallback((message: string, tone: Tone = 'info', title?: string, url?: string, toastKey?: string) => {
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
    setToasts((prev) => [...prev.slice(-3), { id, message, tone, title, url }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 6000);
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
            );
            scheduleRefresh();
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
        className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2 lg:bottom-6"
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
              className={`pointer-events-auto flex animate-slide-in items-start gap-3 rounded-xl border bg-ink-900/95 p-3.5 shadow-card backdrop-blur ${tone}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                {toast.title && <p className="text-xs font-semibold text-white">{toast.title}</p>}
                <p className="text-[11px] leading-relaxed text-slate-400">{toast.message}</p>
                {toast.url && (
                  <a href={toast.url} className="mt-1 inline-block text-[11px] font-medium text-mint-300 hover:underline">
                    View →
                  </a>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="text-slate-600 transition hover:text-slate-300"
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
