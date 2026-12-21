'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Apple,
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import type { PublicOffer } from '@/lib/offer-ui';

type InstallEvent = { event: string; level: number | null; at: string };

type SessionPayload = {
  session: { status: string; clickedAt: string | null; verifiedAt: string | null; startedAt: string };
  verifySeconds: number;
  remainingSeconds: number | null;
  requiredEvents: string[];
  verificationConnected: boolean;
  /** No partner integration: the return visit is the install evidence. */
  selfReported: boolean;
  events: InstallEvent[];
  missingEvents: string[];
};

type CreditResult = {
  payoutCents: number;
  balanceCents: number;
  streakBonusCents: number;
  streakDays: number;
  pendingReview?: boolean;
};

const EVENT_LABEL: Record<string, string> = {
  install: 'Install',
  open: 'First open',
  level_complete: 'In-app milestone',
  purchase: 'In-app purchase',
};

// Codes that only mean "not yet" — they read as status, never as a failure.
const PENDING_CODES = new Set([
  'verify_too_soon',
  'install_not_reported',
  'store_not_opened',
  'not_started',
  'verification_unconfigured',
]);

const storageKey = (slug: string) => `cashcade.app-session.${slug}`;

/** Sessions used to be stored as a bare token; keep restoring those. */
function parseStoredSession(raw: string): { token: string; url: string | null } {
  try {
    const parsed = JSON.parse(raw) as { token?: unknown; url?: unknown };
    if (typeof parsed?.token === 'string' && parsed.token) {
      return { token: parsed.token, url: typeof parsed.url === 'string' ? parsed.url : null };
    }
  } catch {
    /* legacy plain-token value */
  }
  return { token: raw, url: null };
}

/**
 * App install offers pay on evidence, not on a timer. The tracked store click
 * records the install; the return to this page after the settle window records
 * the open (or an attribution partner reports both). This panel polls the
 * session, retries verification on its own, and shows the checklist live.
 */
export function AppInstallPanel({ offer }: { offer: PublicOffer }) {
  const { refresh, toast } = useLive();
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [result, setResult] = useState<CreditResult | null>(null);
  const checkingRef = useRef(false);
  // Set when the server rejects the install outright, so the poll loop stops
  // hammering it while a manual retry stays available.
  const hardFailRef = useRef(false);

  const loadSession = useCallback(
    async (value: string) => {
      const response = await fetch(`/api/apps/${offer.slug}/session?token=${encodeURIComponent(value)}`, {
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const data = (await response.json()) as SessionPayload;
      setSession(data);
      return data;
    },
    [offer.slug],
  );

  const verify = useCallback(
    async (manual = true) => {
      if (!token || checkingRef.current) return;
      checkingRef.current = true;
      setChecking(true);
      if (manual) {
        hardFailRef.current = false;
        setError(null);
        setPending(null);
      }
      try {
        const response = await fetch(`/api/apps/${offer.slug}/verify`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const message = typeof data?.error === 'string' ? data.error : 'Verification is not ready yet.';
          if (PENDING_CODES.has(String(data?.code ?? ''))) {
            setPending(message);
            setError(null);
          } else {
            hardFailRef.current = true;
            setError(message);
          }
          return;
        }
        if (data.result) {
          setPending(null);
          setError(null);
          setResult(data.result as CreditResult);
          localStorage.removeItem(storageKey(offer.slug));
          await refresh();
          if (data.result.pendingReview) {
            toast(
              `Submitted for review · ${formatCents(data.result.payoutCents)} pending`,
              'info',
              'Waiting for moderator',
              undefined,
              `offer-pending:${offer.slug}`,
            );
          } else {
            toast(
              `+${formatCents(data.result.payoutCents)} credited`,
              'success',
              'Install verified',
              undefined,
              `offer-credit:${offer.slug}`,
              false,
              'reward',
            );
          }
        }
      } catch {
        if (manual) setError('Network error while verifying.');
      } finally {
        checkingRef.current = false;
        setChecking(false);
      }
    },
    [token, offer.slug, refresh, toast],
  );

  // Restore a session created before a reload or after returning from the App Store.
  useEffect(() => {
    const stored = localStorage.getItem(storageKey(offer.slug));
    if (!stored) return;
    const restored = parseStoredSession(stored);
    setToken(restored.token);
    if (restored.url) setTrackingUrl(restored.url);
    void loadSession(restored.token).catch(() => undefined);
  }, [offer.slug, loadSession]);

  // One loop keeps the checklist live and retries verification by itself once
  // the settle window has passed — a failed attempt must never strand the flow.
  useEffect(() => {
    if (!token || result) return;
    let active = true;

    const tick = async () => {
      if (!active || hardFailRef.current || document.visibilityState !== 'visible') return;
      const data = await loadSession(token).catch(() => null);
      if (!active || !data || data.session.verifiedAt) return;
      if (!data.session.clickedAt) return;
      // Without a partner integration the install is confirmed by the user on
      // return, so never auto-credit from a timer alone.
      if (data.selfReported) return;
      if ((data.remainingSeconds ?? 1) > 0) return;
      await verify(false);
    };

    void tick();
    const timer = setInterval(() => void tick(), 4_000);
    const onVisible = () => void tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, result, loadSession, verify]);

  const missing = session?.missingEvents ?? [];

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/offers/${offer.slug}/start`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not start the tracked install.');
        return;
      }
      const sessionToken = data.sessionToken as string;
      const url = data.trackingUrl as string;
      localStorage.setItem(storageKey(offer.slug), JSON.stringify({ token: sessionToken, url }));
      setToken(sessionToken);
      setTrackingUrl(url);
      hardFailRef.current = false;
      setPending(null);
      setError(null);
      // A same-tab navigation survives popup blockers (an async window.open is
      // commonly blocked). The token is in localStorage, so returning restores
      // the session and its event checklist.
      window.location.href = data.trackingUrl as string;
    } catch {
      setError('Network error — nothing was tracked.');
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const held = Boolean(result.pendingReview);
    return (
      <div className="text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${held ? 'bg-gold/15 text-gold' : 'bg-mint-400/15 text-mint-300'}`}>
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="h-display mt-4 text-xl font-semibold">{held ? 'Submitted for review' : 'Install credited'}</h2>
        <p className={`num mt-1 text-3xl font-semibold ${held ? 'text-gold' : 'text-mint-300'}`}>
          {held ? formatCents(result.payoutCents) : `+${formatCents(result.payoutCents + result.streakBonusCents)}`}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          {held
            ? 'Pending moderator confirmation. The credit lands automatically once approved.'
            : `New balance ${formatCents(result.balanceCents)} · ${result.streakDays} day streak`}
        </p>
        <div className="mt-5 space-y-2">
          {!held && (
            <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
              Cash out in crypto <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          <Link href="/dashboard/offers" className={`${held ? 'btn-primary' : 'btn-ghost'} w-full py-2.5`}>
            Next offer
          </Link>
        </div>
      </div>
    );
  }

  const checkedIn = Boolean(session?.session.clickedAt);

  return (
    <div>
      <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-white">
          <Apple className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">{offer.storeName ?? 'App Store'} · iOS</p>
          <p className="truncate text-[10px] text-slate-500">Official listing · tracked redirect</p>
        </div>
        <span className="num ml-auto text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
      </div>

      <ol className="mt-4 space-y-2.5">
        {[
          ['Open the tracked link', 'Cashcade logs the click and sends you to the real App Store listing.'],
          ['Install and open the app', 'Install it from the store, then open it once.'],
          [
            'Come back and verify',
            'Return to this tab once the settle window passes. A signed app or partner report verifies it by itself; otherwise tap the check button.',
          ],
        ].map(([title, body], index) => (
          <li key={title} className="flex gap-2.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-mint-400/15 text-[10px] font-semibold text-mint-300">
              {index + 1}
            </span>
            <div>
              <p className="text-[11px] font-medium text-white">{title}</p>
              <p className="text-[10px] leading-relaxed text-slate-500">{body}</p>
            </div>
          </li>
        ))}
      </ol>

      {trackingUrl && (
        <a
          href={trackingUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] text-slate-300 transition hover:border-mint-400/40 hover:text-mint-300"
        >
          <span className="flex items-center gap-1.5">
            <ExternalLink className="h-3.5 w-3.5" /> Reopen tracked App Store link
          </span>
          <span className="text-[10px] text-slate-600">logged</span>
        </a>
      )}

      {session && (
        <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Tracked install events
          </p>
          <ul className="mt-2 space-y-1.5">
            {(session.requiredEvents.length ? session.requiredEvents : ['install']).map((event) => {
              const got = !session.missingEvents.includes(event);
              const hit = session.events.find((row) => row.event === event);
              return (
                <li key={event} className="flex items-center gap-2 text-[11px]">
                  {got ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mint-300" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                  )}
                  <span className={got ? 'text-slate-300' : 'text-slate-500'}>
                    {EVENT_LABEL[event] ?? event}
                  </span>
                  {hit && (
                    <span className="ml-auto text-[10px] text-slate-600">
                      {new Date(hit.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            {session.selfReported
              ? missing.length
                ? 'No partner integration is connected, so Cashcade verifies this install from your tracked store click and this return visit. Open the app once, then tap “I installed it — verify”.'
                : 'Install tracked from your store click and return visit. Tap the button below to claim it.'
              : missing.length
                ? `Waiting for the app to report ${missing.join(' and ')}. Install it, open it once, then check again.`
                : 'All required events received. Verifying…'}
          </p>
        </div>
      )}

      {checkedIn && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin text-gold' : 'text-slate-500'}`} />
          <span className="text-slate-400">
            {checking
              ? 'Checking the tracked install…'
              : (pending ?? waitingCopy(session?.remainingSeconds ?? 0, missing.length, Boolean(session?.selfReported)))}
          </span>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={token ? () => void verify() : start}
        disabled={busy || checking}
        className="btn-primary mt-4 w-full py-3"
      >
        {busy || checking ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : token ? (
          <ShieldCheck className="h-4 w-4" />
        ) : (
          <Smartphone className="h-4 w-4" />
        )}
        {busy || checking
          ? 'Working…'
          : token
            ? session?.selfReported
              ? 'I installed it — verify now'
              : 'Check verification'
            : 'Open App Store through Cashcade'}
      </button>

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
        Apple shares no install receipts with websites. With an app SDK or attribution partner connected, only a signed
        report pays. Without one, the tracked store click plus your confirmed return visit are the install evidence —
        the click alone never pays.
      </p>
    </div>
  );
}

function waitingCopy(remainingSeconds: number, missing: number, selfReported = false) {
  if (remainingSeconds > 0) return `Settle window: ${remainingSeconds}s left before verification can pass.`;
  if (selfReported) return 'Settle window passed — open the app once, then tap the verify button.';
  if (missing > 0) return `Settle window passed — still waiting on ${missing} event${missing === 1 ? '' : 's'}.`;
  return 'Everything is recorded. Verifying now.';
}

export function VideoOfferPanel({ offer }: { offer: PublicOffer }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quiz = offer.videoQuiz ?? [];
  const baseCents = Math.max(30, Math.min(900, Math.round((offer.videoSeconds ?? 90) * 3)));
  const maxCents = quiz.length ? Math.round(baseCents * 1.5) : 540;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/offers/${offer.slug}/start`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not start the watch session.');
        return;
      }
      window.location.href = data.watchUrl as string;
    } catch {
      setError('Network error — the watch session was not created.');
    } finally {
      // Without this a "already credited today" refusal left the button stuck on
      // "Creating watch session…" forever.
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
        <div className="flex items-start gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-coral/15 text-coral">
            <PlayCircle className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white">
              {quiz.length ? `Video + ${quiz.length} mid-roll questions` : 'Random video · 90–180s'}
            </p>
            <p className="text-[10px] leading-snug text-slate-500">
              {quiz.length ? `${offer.videoSeconds ?? 60}s tracked film · live timer` : 'Tracked on Cashcade’s own watch page'}
            </p>
          </div>
          <span className="num shrink-0 text-right text-xs font-semibold leading-tight text-mint-300 sm:text-sm">
            {quiz.length ? `up to ${formatCents(maxCents)}` : `${formatCents(270)}–${formatCents(540)}`}
          </span>
        </div>
      </div>

      <ul className="mt-4 space-y-2 text-[11px] leading-relaxed text-slate-400">
        {[
          quiz.length
            ? `We open a ${offer.videoSeconds ?? 60}-second film on Cashcade’s own tracked player.`
            : `We assign a random embeddable YouTube video and open /watch/video/${offer.slug}/<token>.`,
          quiz.length
            ? `${quiz.length} question${quiz.length === 1 ? '' : 's'} appear mid-video and pause playback until you answer.`
            : 'Each session asks for 90, 120, 150 or 180 seconds — 3¢ per second, so longer clips pay more.',
          quiz.length
            ? `Base watch credit is ${formatCents(baseCents)}; correct answers add up to a 50% bonus (max ${formatCents(maxCents)}).`
            : 'The player reports position; the server counts only forward, visible playback.',
          'The player reports its real position every second; the live timer is synced to the server clock.',
          'Pausing, seeking, hiding the tab or backgrounding pauses the clock. Credit fires the instant both clocks pass.',
        ].map((line) => (
          <li key={line} className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-mint-400/80" />
            {line}
          </li>
        ))}
      </ul>

      {error && (
        <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
          {error}
        </div>
      )}

      <button type="button" onClick={start} disabled={busy} className="btn-primary mt-4 w-full py-3">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
        {busy ? 'Creating watch session…' : quiz.length ? 'Start video + quiz' : 'Start watched video'}
      </button>
      <p className="mt-3 text-center text-[10px] text-slate-600">
        {offer.repeatable === 'daily' ? 'One credit per day' : 'One credit per account'} · the watch page opens on this site
      </p>
    </div>
  );
}
