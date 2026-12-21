'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getClientDevice } from '@/lib/device-client';
import { syncPushSubscription } from '@/lib/push-client';
import { configureMonetag, type MonetagPublicConfig } from '@/lib/monetag';
import { cueForTone, playChime, type SoundCue } from '@/lib/sound';
import { AlertTriangle, Check, CheckCircle2, Info, Loader2, ShieldX, X } from '@/components/icons';
import type { WalletSnapshot } from '@/lib/types';
import { actionClass, buildNotificationActions } from '@/lib/notification-ui';

type Tone = 'success' | 'error' | 'info';
type ToastMeta = {
  id?: string | null;
  approvalId?: string | null;
  type?: string | null;
  kind?: string | null;
  url?: string | null;
  title?: string | null;
};
type Toast = { id: number; title?: string; message: string; tone: Tone; url?: string; duration: number; meta?: ToastMeta };

/**
 * Both ad switches, resolved server-side: `allowed` is the owner's site-wide
 * setting AND this account's own preference. Every ad surface reads it from
 * here so turning ads off (or back on) applies live, in every open tab.
 */
export type LiveAds = {
  allowed: boolean;
  enabled: boolean;
  adBreak: {
    requiredSeconds: number;
    rewardCents: number;
    claimedToday: boolean;
    intervalMs: number;
  } | null;
  monetag?: MonetagPublicConfig;
};

type LiveContextValue = {
  snapshot: WalletSnapshot;
  tick: number;
  connected: boolean;
  lastEventAt: string | null;
  ads: LiveAds | null;
  refresh: () => Promise<void>;
  refreshAds: () => Promise<void>;
  toast: (message: string, tone?: Tone, title?: string, url?: string, toastKey?: string) => void;
};

const LiveContext = createContext<LiveContextValue | null>(null);

let toastSeed = 0;

// The SSE route closes each stream after ~50s and the browser reconnects. The
// cursor has to survive that reconnect, otherwise every status change published
// in the gap is never delivered.
const CURSOR_KEY = 'cashcade:events:lastId';
const CURSOR_TTL_MS = 30 * 60_000;
// Explicit toast keys survive reloads so an event replayed after a reconnect
// or a page refresh never shows the same toast twice.
const SEEN_TOASTS_KEY = 'cashcade:toasts:seen:v1';
const SEEN_TOAST_TTL_MS = 15 * 60_000;

function readCursor(): number {
  try {
    const raw = window.localStorage.getItem(CURSOR_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { id?: number; at?: number };
    if (!parsed?.id || !parsed.at || Date.now() - parsed.at > CURSOR_TTL_MS) return 0;
    return parsed.id;
  } catch {
    return 0;
  }
}

function rememberCursor(id: number) {
  try {
    window.localStorage.setItem(CURSOR_KEY, JSON.stringify({ id, at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

function loadSeenToasts(): Map<string, number> {
  const map = new Map<string, number>();
  try {
    const raw = window.localStorage.getItem(SEEN_TOASTS_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    for (const [key, at] of Object.entries(parsed ?? {})) {
      if (typeof at === 'number' && now - at < SEEN_TOAST_TTL_MS) map.set(key, at);
    }
  } catch {
    /* storage unavailable */
  }
  return map;
}

function saveSeenToasts(map: Map<string, number>) {
  try {
    const now = Date.now();
    const explicit = Array.from(map.entries())
      .filter(([key, at]) => key.startsWith('k:') && now - at < SEEN_TOAST_TTL_MS)
      .slice(-150);
    window.localStorage.setItem(SEEN_TOASTS_KEY, JSON.stringify(Object.fromEntries(explicit)));
  } catch {
    /* storage unavailable */
  }
}

export function LiveProvider({ initial, children }: { initial: WalletSnapshot; children: React.ReactNode }) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<WalletSnapshot>(initial);
  const [tick, setTick] = useState(0);
  const [connected, setConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped whenever a live event carries a fresh balance, so a slower wallet
  // fetch that started earlier cannot overwrite the newer number.
  const walletSeq = useRef(0);
  const inFlight = useRef(false);
  // A refresh requested while one is still running used to be dropped, so an
  // event that arrived mid-fetch was never reflected. Queue it instead.
  const refreshQueued = useRef(false);
  const [ads, setAds] = useState<LiveAds | null>(null);
  const adsInFlight = useRef(false);
  const adsQueued = useRef(false);
  const recentToastKeys = useRef(new Map<string, number>());
  const seenLoadedRef = useRef(false);
  // Remembers the last account state so a restore can be announced differently
  // from an initial "everything is fine" snapshot.
  const accountStatusRef = useRef(initial.account.status);

  const pushToast = useCallback((message: string, tone: Tone = 'info', title?: string, url?: string, toastKey?: string, fromServer = false, sound?: SoundCue | null, meta?: ToastMeta) => {
    // Server events become toasts whenever this tab is visible. Focus is not
    // required: a visible app window is still "in the app", and the service
    // worker uses the same rule — it shows only the toast and never an OS push
    // banner while any Cashcade window is visible.
    if (fromServer && document.visibilityState !== 'visible') return;
    // Dedupe by explicit key AND by title/message text. A local action toast
    // ("+$1.25 credited") and the server notification for the same credit often
    // swap title and body, so matching either string catches the duplicate.
    if (!seenLoadedRef.current && typeof window !== 'undefined') {
      seenLoadedRef.current = true;
      for (const [key, at] of loadSeenToasts()) {
        if (!recentToastKeys.current.has(key)) recentToastKeys.current.set(key, at);
      }
    }
    const now = Date.now();
    const normalized = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
    const candidates: string[] = [];
    if (meta?.id) candidates.push(`k:id:${meta.id}`);
    if (toastKey) {
      candidates.push(`k:${toastKey}`);
      // The SSE toast (notification:<id>) and the service-worker push toast
      // (push:<id>) describe the same notification with different prefixes.
      // Collapse both onto the bare id so one event can never show twice.
      const bare = toastKey.match(/^(?:push|notification|toast)[:_](.+)$/);
      if (bare) candidates.push(`k:id:${bare[1]}`);
    }
    if (title) candidates.push(`t:${normalized(title)}`);
    candidates.push(`m:${normalized(message)}`);
    candidates.push(`c:${title ? normalized(title) : ''}|${normalized(message)}`);
    if (url) candidates.push(`u:${url}`);
    const duplicate = candidates.some((key) => {
      const last = recentToastKeys.current.get(key);
      if (!last) return false;
      // Explicit keys persist across reloads; text-only keys only catch the
      // same action firing twice in a few seconds.
      const ttl = key.startsWith('k:') ? SEEN_TOAST_TTL_MS : 12_000;
      return now - last < ttl;
    });
    if (duplicate) return;
    for (const key of candidates) recentToastKeys.current.set(key, now);
    if (recentToastKeys.current.size > 120) {
      for (const [key, at] of recentToastKeys.current) {
        const ttl = key.startsWith('k:') ? SEEN_TOAST_TTL_MS : 12_000;
        if (now - at > ttl) recentToastKeys.current.delete(key);
      }
    }
    saveSeenToasts(recentToastKeys.current);
    // Every toast that survives the dedupe check gets a short synthesized cue.
    // Hidden tabs are already skipped inside playChime, and the browser blocks
    // audio until the first gesture, so this can never be a surprise blast.
    const cue = sound === null ? null : sound ?? cueForTone(tone);
    if (cue) playChime(cue);
    const id = ++toastSeed;
    const duration = meta?.approvalId ? 60_000 : tone === 'error' ? 12_000 : 7_000;
    // Keep the stack readable: at most four cards, newest on top. Each card owns
    // its timer and pauses while hovered or focused, so a PC toast no longer
    // vanishes mid-read. An identical card already on screen is replaced, not
    // stacked, so the same text can never appear twice.
    setToasts((prev) => {
      const normTitle = title ? normalized(title) : '';
      const normMessage = normalized(message);
      const filtered = prev.filter(
        (item) =>
          !(
            normalized(item.message) === normMessage &&
            (item.title ? normalized(item.title) : '') === normTitle
          ),
      );
      return [...filtered.slice(-3), { id, message, tone, title, url, duration, meta }];
    });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const refresh = useCallback(async function run(): Promise<void> {
    if (inFlight.current) {
      refreshQueued.current = true;
      return;
    }
    inFlight.current = true;
    const seq = walletSeq.current;
    try {
      const response = await fetch('/api/wallet', { cache: 'no-store' });
      if (response.ok) {
        const data = (await response.json()) as WalletSnapshot;
        if (walletSeq.current !== seq) {
          // A live balance event arrived while this fetch was running. Throw
          // this older snapshot away and fetch again so the UI never steps back.
          refreshQueued.current = true;
        } else {
          setSnapshot(data);
          setTick((value) => value + 1);
        }
      }
    } catch {
      /* offline */
    } finally {
      inFlight.current = false;
      if (refreshQueued.current) {
        refreshQueued.current = false;
        void run();
      }
    }
  }, []);

  /**
   * Ad state is shared through the context so the break card, an already-open
   * break and the page ad scripts all follow the owner switch and this
   * account's own preference live, without a reload.
   */
  const refreshAds = useCallback(async function run(): Promise<void> {
    if (adsInFlight.current) {
      adsQueued.current = true;
      return;
    }
    adsInFlight.current = true;
    try {
      const response = await fetch('/api/ads', { cache: 'no-store' });
      if (!response.ok) {
        setAds({ allowed: false, enabled: false, adBreak: null });
        return;
      }
      const data = (await response.json()) as {
        allowed?: boolean;
        enabled?: boolean;
        adBreak?: LiveAds['adBreak'];
        monetag?: MonetagPublicConfig;
      };
      if (data.monetag) configureMonetag(data.monetag);
      setAds({
        allowed: Boolean(data.allowed),
        enabled: Boolean(data.enabled),
        adBreak: data.adBreak ?? null,
        monetag: data.monetag,
      });
    } catch {
      /* offline: keep the last known ad state */
    } finally {
      adsInFlight.current = false;
      if (adsQueued.current) {
        adsQueued.current = false;
        void run();
      }
    }
  }, []);

  // Client-side navigation instead of a full reload: the suspended page renders
  // its own live view, so losing the tab's JS state is unnecessary.
  const goSuspended = useCallback(
    (search: string) => {
      if (window.location.pathname.startsWith('/suspended')) return;
      // No `refresh()` alongside `replace()`: it aborts the navigation and the
      // banned account would stay on the old page.
      router.replace(`/suspended${search}`);
    },
    [router],
  );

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
      const cursor = readCursor();
      source = new EventSource(cursor > 0 ? `/api/events?lastId=${cursor}` : '/api/events');
      source.onopen = () => {
        setConnected(true);
        // Reconcile once after every (re)connect so events published between
        // the last page render and this stream opening are never missed.
        void refresh();
      };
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
          if (Number.isFinite(Number(payload.id))) rememberCursor(Number(payload.id));
          // Apply the new balance immediately when the event carries it. The
          // follow-up snapshot refresh fills in stats, level and the ledger.
          if (typeof body.balanceCents === 'number' && Number.isFinite(body.balanceCents)) {
            walletSeq.current += 1;
            const nextBalance = body.balanceCents;
            setSnapshot((prev) =>
              prev.balanceCents === nextBalance ? prev : { ...prev, balanceCents: nextBalance },
            );
          }

          if (payload.type === 'notification') {
            // The notification stream is the single source of live toasts. Offer and
            // payout events below only refresh, so one action never toasts twice.
            // The cue matches the kind of news: a credit sparkles, a payout has
            // its own warm chime, a security prompt is the urgent double-beep.
            // A replayed old event only refreshes the wallet — it must never
            // toast again after the user already saw it.
            const createdAt = payload.createdAt ? Date.parse(payload.createdAt) : NaN;
            if (Number.isFinite(createdAt) && Date.now() - createdAt > 5 * 60_000) {
              scheduleRefresh();
              return;
            }
            const kind = String(body.type ?? '');
            const cue: SoundCue =
              kind === 'offer'
                ? 'reward'
                : kind === 'cashout'
                  ? 'cashout'
                  : kind === 'bonus'
                    ? 'reward'
                    : kind === 'login'
                      ? 'alert'
                      : 'message';
            pushToast(
              String(body.body ?? 'New activity on your account.'),
              'info',
              String(body.title ?? 'Cashcade'),
              typeof body.url === 'string' ? body.url : undefined,
              typeof body.toastKey === 'string' ? body.toastKey : `notification:${body.id ?? payload.id}`,
              true,
              cue,
              {
                id: typeof body.id === 'string' ? body.id : null,
                approvalId: typeof body.approvalId === 'string' ? body.approvalId : null,
                type: kind,
                kind,
                url: typeof body.url === 'string' ? body.url : null,
                title: String(body.title ?? ''),
              },
            );
            // A sign-in request must reach the approval banner immediately, not
            // on its next 20s poll.
            if (typeof body.url === 'string' && body.url.startsWith('/approve/')) {
              window.dispatchEvent(new CustomEvent('cashcade:approval'));
            }
            scheduleRefresh();
            return;
          }

          if (payload.type === 'account_status') {
            const status = String(body.status ?? '');
            const statusReason = typeof body.reason === 'string' ? body.reason : null;
            const statusUntil =
              typeof body.statusUntil === 'string'
                ? body.statusUntil
                : typeof body.until === 'string'
                  ? body.until
                  : null;
            setSnapshot((prev) => ({
              ...prev,
              account: { ...prev.account, status, statusReason, statusUntil },
            }));
            if (status === 'banned') {
              goSuspended('?state=banned');
              return;
            }
            if (status === 'suspended') {
              goSuspended('?state=suspended');
              return;
            }
            if (status === 'frozen' || status === 'timeout') {
              pushToast(
                statusReason ||
                  (status === 'timeout'
                    ? 'Earning and cashouts are paused for a short time.'
                    : 'Earning and cashouts are paused while we review your account.'),
                'error',
                status === 'timeout' ? 'Account on timeout' : 'Account frozen',
                `/suspended?state=${status}`,
                `account-status:${status}`,
              );
            } else if (status === 'active') {
              const previous = accountStatusRef.current;
              accountStatusRef.current = status;
              if (previous && previous !== 'active') {
                // A restriction was lifted while this tab was open.
                pushToast(
                  previous === 'banned'
                    ? "You're unbanned — offers and cashouts are back."
                    : previous === 'suspended'
                      ? "You're reinstated — offers and cashouts are back."
                      : previous === 'timeout'
                        ? "You're off timeout — offers and cashouts are back."
                        : "You're unfrozen — offers and cashouts are back.",
                  'success',
                  'Account restored',
                  undefined,
                  'account-status:active',
                  false,
                  'restored',
                );
              } else {
                pushToast(
                  'Offers and cashouts are available again.',
                  'success',
                  'Account restored',
                  undefined,
                  'account-status:active',
                );
              }
            }
            // Frozen and restored both happen in place: the shell banner reads
            // the live status, so neither needs a reload. A restored account
            // sitting on the suspended page goes straight back to the dashboard.
            if (status === 'active' && window.location.pathname.startsWith('/suspended')) {
              router.replace('/dashboard');
            }
            scheduleRefresh();
            return;
          }

          if (payload.type === 'approval_requested') {
            // A sign-in is waiting on this account. Approval requests are not
            // filed in the notification list, so this event is what raises the
            // dialog on an open dashboard right away; the service worker covers
            // devices with the app closed.
            window.dispatchEvent(new CustomEvent('cashcade:approval'));
            scheduleRefresh();
            return;
          }

          if (payload.type === 'approval_resolved') {
            // Another device approved or denied the request this tab is showing.
            // The id travels with the event so the prompt is removed instantly
            // instead of after the banner's next poll.
            window.dispatchEvent(
              new CustomEvent('cashcade:approval-resolved', {
                detail: { id: typeof body.id === 'string' ? body.id : null },
              }),
            );
            scheduleRefresh();
            return;
          }

          if (payload.type === 'maintenance_updated') {
            // Account-less broadcast: the root gate and admin panel reload the
            // maintenance state at once, without a page reload.
            window.dispatchEvent(new CustomEvent('cashcade:maintenance-changed', { detail: body }));
            scheduleRefresh();
            return;
          }

          if (payload.type === 'ads_updated' || payload.type === 'prefs_updated') {
            // The owner's kill switch (a site-wide event) or this account's own
            // preference changed somewhere. Apply it on the spot, and tell any
            // screen holding its own copy of the switches (settings) to reload.
            void refreshAds();
            if (payload.type === 'prefs_updated') {
              scheduleRefresh();
              window.dispatchEvent(new CustomEvent('cashcade:prefs-changed'));
            } else {
              window.dispatchEvent(new CustomEvent('cashcade:ads-changed'));
            }
            return;
          }

          if (payload.type === 'sessions_revoked') {
            // This browser may be one of the sessions that was just deleted.
            window.dispatchEvent(new CustomEvent('cashcade:sessions-changed'));
            return;
          }

          if (payload.type === 'admin_users_changed') {
            // Another moderator changed an account: the open console refetches
            // its user list instead of showing stale statuses.
            window.dispatchEvent(new CustomEvent('cashcade:admin-refresh'));
            scheduleRefresh();
            return;
          }

          if (payload.type === 'owner_alert' || payload.type === 'owner_alerts_cleared') {
            // The owner console is a second desk: a new alert should be audible
            // even when the tab is showing the user dashboard.
            if (payload.type === 'owner_alert') playChime('alert');
            window.dispatchEvent(new CustomEvent('cashcade:owner-alert'));
            scheduleRefresh();
            return;
          }

          if (
            payload.type === 'withdrawal_created' ||
            payload.type === 'withdrawal_updated' ||
            payload.type === 'withdrawal_failed'
          ) {
            // The tracker and the history page listen for this instead of
            // waiting for the next poll. It carries the new status so the UI
            // can update before the follow-up fetch returns.
            window.dispatchEvent(
              new CustomEvent('cashcade:withdrawal', {
                detail: {
                  id: typeof body.id === 'string' ? body.id : null,
                  status: typeof body.status === 'string' ? body.status : null,
                  txHash: typeof body.txHash === 'string' ? body.txHash : null,
                  amountCents: typeof body.amountCents === 'number' ? body.amountCents : null,
                  reason: typeof body.reason === 'string' ? body.reason : null,
                },
              }),
            );
            scheduleRefresh();
            return;
          }

          if (payload.type === 'account_role') {
            const role = String(body.role ?? 'user');
            setSnapshot((prev) => ({ ...prev, account: { ...prev.account, role } }));
            const elevated = role === 'owner' || role === 'admin' || role === 'mod';
            // Demotion must close an already-open moderator console immediately.
            if (!elevated && window.location.pathname.startsWith('/dashboard/admin')) {
              router.replace('/dashboard');
              return;
            }
            // Re-render server components (guards, console data) in place. The
            // sidebar already reads the live role, so no full page reload.
            router.refresh();
            scheduleRefresh();
            return;
          }

          // Everything that gets this far changed account state, including
          // event types added later (owner credits publish 'wallet'), so
          // refetch the snapshot instead of dropping the update.
          scheduleRefresh();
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
      // The ad switch has its own endpoint. Without this a dropped stream left
      // sponsored breaks on (or off) until the app was killed and reopened.
      void refreshAds();
    }, 30_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        void refreshAds();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      source?.close();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [goSuspended, pushToast, refresh, refreshAds, router, scheduleRefresh]);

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
        if (stopped) return;
        if (!data?.authenticated) {
          // Signed out somewhere else — logout, session revoke, ban or expiry.
          // The cookie is already dead, so this shell can only show stale data
          // and failing requests. Leave it now instead of on the next click.
          if (window.location.pathname.startsWith('/dashboard') || window.location.pathname.startsWith('/watch')) {
            window.location.replace('/login');
          }
          return;
        }
        if (!data.account) return;
        const status = String(data.account.status ?? '');
        if (status === 'banned') {
          goSuspended('?state=banned');
          return;
        }
        if (status && status !== snapshot.account.status) {
          accountStatusRef.current = status;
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
    // A revoke in another tab publishes `sessions_revoked`; re-check on the spot
    // instead of waiting up to 12s on a cookie that is already gone.
    const onSessions = () => void check();
    window.addEventListener('cashcade:sessions-changed', onSessions);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('cashcade:sessions-changed', onSessions);
    };
  }, [goSuspended, scheduleRefresh, snapshot.account.status]);

  // Register this browser's persistent device UUID + fingerprint. The server
  // stores it on the session, links it to the account, and flags VPN/proxy use.
  useEffect(() => {
    let stopped = false;
    let poll: ReturnType<typeof setInterval> | null = null;

    const checkDevice = async (initial: boolean) => {
      try {
        const response = await fetch('/api/device', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(getClientDevice()),
        });
        if (stopped) return;
        const json = await response.json().catch(() => ({}));
        if (response.status === 401) {
          // A device ban revokes the session, so this tab is signed out. Go to
          // the sign-in screen instead of leaving a dead dashboard on screen.
          if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
          return;
        }
        if (!response.ok) {
          const code = String(json?.code ?? '');
          if (code === 'vpn_blocked' || code === 'device_banned') {
            goSuspended(`?state=blocked&reason=${encodeURIComponent(code)}`);
          }
          return;
        }
        if (initial && json?.vpn && process.env.NODE_ENV !== 'development') {
          goSuspended('?state=blocked&reason=vpn_blocked');
        }
      } catch {
        /* identity capture is best-effort; never break the dashboard */
      }
    };

    const first = setTimeout(() => void checkDevice(true), 900);
    // A device ban or VPN block can be applied while the tab stays open. Re-run
    // the same gate the earning routes use so the page reacts without a reload.
    const repoll = setTimeout(() => {
      poll = setInterval(() => {
        if (document.visibilityState === 'visible') void checkDevice(false);
      }, 60_000);
    }, 5_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkDevice(false);
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      clearTimeout(first);
      clearTimeout(repoll);
      if (poll) clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [goSuspended]);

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

  // The service worker can decide an approval from a notification while this
  // tab is open. Bridge its message into the same window event the SSE path
  // uses, and pull a newer worker build once per session so push/approval fixes
  // reach existing installs without waiting for the browser's own update check.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'APPROVAL_RESOLVED') {
        window.dispatchEvent(new CustomEvent('cashcade:approval-resolved'));
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    try {
      if (!window.sessionStorage.getItem('cashcade:sw-update')) {
        window.sessionStorage.setItem('cashcade:sw-update', '1');
        navigator.serviceWorker
          .getRegistration()
          .then((registration) => registration?.update())
          .catch(() => undefined);
      }
    } catch {
      /* storage unavailable: the browser still updates on its own schedule */
    }
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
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

  // Device-level push identity. Subscriptions saved before this existed carry no
  // device id, which is what made "notify the approver, never the browser that
  // is signing in" impossible. Re-posting the existing subscription once per
  // session backfills it silently — no permission prompt, no welcome push.
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    // Re-save this browser's subscription on every mount. Logout removes the
    // server row, so the old once-per-session guard left push off after a
    // user signed out and signed back in. The sync is silent (no welcome push)
    // and repairs rotated VAPID keys too.
    void syncPushSubscription();
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type !== 'PUSH_RECEIVED') return;
      if (typeof event.data.url === 'string' && event.data.url.includes('/approve/')) {
        window.dispatchEvent(new CustomEvent('cashcade:approval'));
      }
      void refresh();
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, [refresh]);

  // Rich in-app toast for pushes: carries the category and inline actions
  // (Approve/Deny, View Receipt, Reply Now, Cash Out, Inspect) so a focused
  // tab never falls back to a plain text toast without buttons.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type !== 'SW_PUSH_RECEIVED') return;
      const payload = event.data.payload ?? {};
      const title = typeof payload.title === 'string' ? payload.title : 'Notification';
      const body = typeof payload.body === 'string' ? payload.body : 'New activity on your account.';
      const url = typeof payload.url === 'string' ? payload.url : undefined;
      const approvalId = typeof payload.approvalId === 'string' ? payload.approvalId : null;
      const notificationId = typeof payload.notificationId === 'string' ? payload.notificationId : null;
      const kind = typeof payload.kind === 'string' ? payload.kind : 'system';
      pushToast(body, 'info', title, url, `push:${notificationId ?? approvalId ?? title}`, true, undefined, {
        id: notificationId,
        approvalId,
        type: kind,
        kind,
        url: url ?? null,
        title,
      });
      void refresh();
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, [pushToast, refresh]);

  // Native iOS/Android app: a push that arrives while the app is open comes in
  // through the Capacitor listener (foreground banners are turned off in
  // capacitor.config.ts), so show the same in-app toast and never a duplicate
  // OS banner.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; body?: string; data?: Record<string, any> }>).detail ?? {};
      const title = typeof detail.title === 'string' && detail.title ? detail.title : 'Notification';
      const body = typeof detail.body === 'string' && detail.body ? detail.body : 'New activity on your account.';
      const data = detail.data ?? {};
      const notificationId =
        typeof data.notificationId === 'string'
          ? data.notificationId
          : typeof data.id === 'string'
            ? data.id
            : null;
      const approvalId = typeof data.approvalId === 'string' ? data.approvalId : null;
      const url = typeof data.url === 'string' ? data.url : undefined;
      const kind = typeof data.kind === 'string' ? data.kind : 'system';
      pushToast(body, 'info', title, url, `push:${notificationId ?? approvalId ?? title}`, false, undefined, {
        id: notificationId,
        approvalId,
        type: kind,
        kind,
        url: url ?? null,
        title,
      });
      if (url && url.includes('/approve/')) window.dispatchEvent(new CustomEvent('cashcade:approval'));
      void refresh();
    };
    window.addEventListener('cashcade:native-push', handler);
    return () => window.removeEventListener('cashcade:native-push', handler);
  }, [pushToast, refresh]);

  // Load the ad switches once; `ads_updated` and `prefs_updated` keep them in
  // sync from then on.
  useEffect(() => {
    void refreshAds();
  }, [refreshAds]);

  const value = useMemo<LiveContextValue>(
    () => ({ snapshot, tick, connected, lastEventAt, ads, refresh, refreshAds, toast: pushToast }),
    [snapshot, tick, connected, lastEventAt, ads, refresh, refreshAds, pushToast],
  );

  // Toast stack placement. Phones anchor the stack at the bottom, clear of the
  // bottom navigation and safe-area inset; desktop anchors it in the
  // bottom-right corner. The stack sits on the dedicated toast layer above
  // every modal and nav bar, and never renders more than three cards at once.
  const visibleToasts = [...toasts].reverse().slice(0, 3);
  return (
    <LiveContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] left-[max(0.65rem,env(safe-area-inset-left,0px))] right-[max(0.65rem,env(safe-area-inset-right,0px))] z-[var(--z-toast)] mx-auto flex max-w-[30rem] flex-col items-stretch gap-2 sm:bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:left-auto sm:right-[max(1.25rem,env(safe-area-inset-right,0px))] sm:top-auto sm:w-[min(400px,calc(100vw-2.5rem))] sm:max-w-none sm:gap-3"
      >
        {visibleToasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </LiveContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const remaining = useRef(toast.duration);
  const startedAt = useRef(Date.now());
  const pausedRef = useRef(false);
  const hoverRef = useRef(false);
  const focusRef = useRef(false);
  const touchRef = useRef(false);
  const hiddenRef = useRef(false);
  const leavingRef = useRef(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { refresh } = useLive();
  const [settled, setSettled] = useState<'approved' | 'denied' | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const approvalId = toast.meta?.approvalId ?? null;

  // Play a short exit animation before the card is removed from the stack.
  const finish = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    exitTimer.current = setTimeout(() => onDismiss(toast.id), 220);
  }, [onDismiss, toast.id]);

  useEffect(
    () => () => {
      if (exitTimer.current) clearTimeout(exitTimer.current);
    },
    [],
  );

  // Hover and keyboard focus both pause the timer; leaving one keeps it paused
  // while the other is still active, and the progress bar pauses in sync.
  const applyPaused = useCallback((next: boolean) => {
    if (pausedRef.current === next) return;
    pausedRef.current = next;
    if (next) {
      remaining.current = Math.max(400, remaining.current - (Date.now() - startedAt.current));
    }
    setPaused(next);
  }, []);

  // Pause the countdown while the browser tab is hidden so a toast never
  // burns its entire lifetime while the user cannot see it.
  useEffect(() => {
    function onVisibility() {
      const hidden = document.hidden;
      hiddenRef.current = hidden;
      applyPaused(hidden || hoverRef.current || focusRef.current || touchRef.current);
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [applyPaused]);

  // Each toast owns its lifetime so it never disappears while being read.
  // Sign-in approval toasts stay pinned until the user acts on them.
  useEffect(() => {
    if (paused || leaving) return;
    if (approvalId && !settled) return;
    startedAt.current = Date.now();
    const timer = setTimeout(finish, Math.max(400, remaining.current));
    return () => clearTimeout(timer);
  }, [paused, leaving, finish, approvalId, settled]);

  async function decide(decision: 'approve' | 'deny') {
    if (!approvalId) return;
    setActionBusy(decision);
    setActionError(null);
    try {
      const response = await fetch('/api/auth/approvals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: approvalId, decision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setActionError(data?.error ?? 'This sign-in request can no longer be confirmed.');
        return;
      }
      const status = data.status === 'denied' ? 'denied' : 'approved';
      setSettled(status);
      window.dispatchEvent(new CustomEvent('cashcade:approval-resolved', { detail: { id: approvalId, status } }));
      void refresh();
      window.setTimeout(finish, 2200);
    } catch {
      setActionError('Network error. Please try again.');
    } finally {
      setActionBusy(null);
    }
  }

  async function acknowledge() {
    const id = toast.meta?.id;
    if (!id) {
      finish();
      return;
    }
    setActionBusy('mark_read');
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      }).catch(() => undefined);
      void refresh();
      finish();
    } finally {
      setActionBusy(null);
    }
  }

  const pause = () => {
    if (leavingRef.current) return;
    hoverRef.current = true;
    applyPaused(true);
  };
  const resume = () => {
    hoverRef.current = false;
    applyPaused(focusRef.current || touchRef.current || hiddenRef.current);
  };
  const touchStart = () => {
    if (leavingRef.current) return;
    touchRef.current = true;
    applyPaused(true);
  };
  const touchEnd = () => {
    touchRef.current = false;
    applyPaused(hoverRef.current || focusRef.current || hiddenRef.current);
  };
  const focusIn = () => {
    if (leavingRef.current) return;
    focusRef.current = true;
    applyPaused(true);
  };
  const focusOut = (event: React.FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    focusRef.current = false;
    applyPaused(hoverRef.current || touchRef.current || hiddenRef.current);
  };

  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertTriangle : Info;
  const tone =
    toast.tone === 'success'
      ? 'border-mint-400/30 text-mint-300'
      : toast.tone === 'error'
        ? 'border-coral/35 text-coral'
        : 'border-plum-500/35 text-plum-300';
  const barTone = toast.tone === 'success' ? 'bg-mint-400' : toast.tone === 'error' ? 'bg-coral' : 'bg-plum-400';
  const iconTone =
    toast.tone === 'success'
      ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
      : toast.tone === 'error'
        ? 'border-coral/25 bg-coral/10 text-coral'
        : 'border-plum-500/25 bg-plum-500/10 text-plum-300';
  const metaActions = buildNotificationActions({
    type: toast.meta?.type,
    kind: toast.meta?.kind,
    title: toast.title ?? toast.meta?.title,
    url: toast.meta?.url ?? toast.url,
    approvalId: null,
  });

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : undefined}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onTouchStart={touchStart}
      onTouchEnd={touchEnd}
      onTouchCancel={touchEnd}
      onFocusCapture={focusIn}
      onBlurCapture={focusOut}
      className={`toast-card toast-${toast.tone} ${
        leaving ? 'animate-toast-out pointer-events-none' : 'animate-toast-in pointer-events-auto'
      } ${tone}`}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${barTone}`} />
      <span
        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1),0_8px_18px_-12px_rgba(0,0,0,0.9)] ${iconTone}`}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            {toast.title && (
              <p className="break-words text-[13px] font-bold leading-snug tracking-[-0.01em] text-white">
                {toast.title}
              </p>
            )}
            <p className={`break-words text-[11.5px] leading-relaxed text-slate-300/90 ${toast.title ? 'mt-0.5' : ''}`}>
              {toast.message}
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={finish}
            className="pointer-events-auto -mr-1 -mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/[0.06] bg-white/[0.03] text-slate-400 transition hover:border-white/20 hover:bg-white/[0.09] hover:text-white active:scale-90"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {approvalId ? (
          settled ? (
            <p
              className={`pointer-events-auto mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold ${
                settled === 'approved'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {settled === 'approved' ? '✓ Approved' : '✕ Denied'}
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void decide('approve')}
                disabled={actionBusy !== null}
                className="pointer-events-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-transparent bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-[11px] font-extrabold text-[#04130D] transition hover:brightness-110 disabled:opacity-60"
              >
                {actionBusy === 'approve' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                ✓ Approve
              </button>
              <button
                type="button"
                onClick={() => void decide('deny')}
                disabled={actionBusy !== null}
                className="pointer-events-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-60"
              >
                {actionBusy === 'deny' ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldX className="h-3 w-3" />}
                ✕ Deny
              </button>
              {actionError && <p className="basis-full text-[10.5px] text-rose-300">{actionError}</p>}
            </div>
          )
        ) : metaActions.length > 0 ? (
          <div className={`mt-2.5 grid gap-2 ${metaActions.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {metaActions.map((action) =>
              action.href ? (
                <a
                  key={action.key}
                  href={action.href}
                  onClick={() => {
                    if (action.intent === 'mark_read') void acknowledge();
                    else finish();
                  }}
                  className={`pointer-events-auto inline-flex min-h-9 items-center justify-center rounded-lg border px-2.5 text-center text-[11px] font-semibold leading-tight transition ${actionClass(action.tone)}`}
                >
                  {action.label}
                </a>
              ) : (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => void acknowledge()}
                  disabled={actionBusy !== null}
                  className={`pointer-events-auto inline-flex min-h-9 items-center justify-center rounded-lg border px-2.5 text-center text-[11px] font-semibold leading-tight transition disabled:opacity-60 ${actionClass(action.tone)}`}
                >
                  {action.label}
                </button>
              ),
            )}
          </div>
        ) : (
          toast.url && (
            <a
              href={toast.url}
              onClick={() => onDismiss(toast.id)}
              className="pointer-events-auto mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-mint-300 transition hover:border-mint-400/35 hover:bg-mint-400/10 hover:text-mint-200 sm:w-auto"
            >
              View details <span aria-hidden="true">→</span>
            </a>
          )
        )}
        <span className="toast-bar" aria-hidden="true">
          <span
            className={`animate-toast-progress ${barTone}`}
            style={{
              animationDuration: `${toast.duration}ms`,
              animationPlayState: paused || leaving ? 'paused' : 'running',
            }}
          />
        </span>
      </div>
    </div>
  );
}

export function useLive(): LiveContextValue {
  const context = useContext(LiveContext);
  if (!context) throw new Error('useLive must be used inside LiveProvider');
  return context;
}
