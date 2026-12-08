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
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import type { PublicOffer } from '@/lib/offer-ui';

type InstallEvent = { event: string; level: number | null; at: string };

type SessionPayload = {
  session: { status: string; clickedAt: string | null; verifiedAt: string | null; startedAt: string };
  verifySeconds: number;
  remainingSeconds: number | null;
  requiredEvents: string[];
  events: InstallEvent[];
  missingEvents: string[];
};

type CreditResult = {
  payoutCents: number;
  balanceCents: number;
  streakBonusCents: number;
  streakDays: number;
};

const EVENT_LABEL: Record<string, string> = {
  install: 'Install reported by the app',
  open: 'First open reported by the app',
  level_complete: 'In-app milestone reported',
  purchase: 'In-app purchase reported',
};

const storageKey = (slug: string) => `cashcade.app-session.${slug}`;

/**
 * App install offers pay on evidence, not on a timer: the offer only verifies
 * when the app (or its attribution partner) has posted the required events to
 * /api/track/app with this session's install token. This panel polls that
 * session and shows the real checklist filling in live.
 */
export function AppInstallPanel({ offer }: { offer: PublicOffer }) {
  const { refresh, toast } = useLive();
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreditResult | null>(null);
  const autoVerified = useRef(false);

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

  // Restore a session created before a reload or after returning from the App Store.
  useEffect(() => {
    const stored = localStorage.getItem(storageKey(offer.slug));
    if (!stored) return;
    setToken(stored);
    void loadSession(stored).catch(() => undefined);
  }, [offer.slug, loadSession]);

  // Live updates while the app is reporting events. Four seconds keeps the
  // checklist honest without hammering the database.
  useEffect(() => {
    if (!token || result) return;
    if (session?.session.verifiedAt) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void loadSession(token).catch(() => undefined);
    }, 4_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadSession(token).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, result, session?.session.verifiedAt, loadSession]);

  const missing = session?.missingEvents ?? [];
  const waited = (session?.remainingSeconds ?? 0) === 0;

  // Verify as soon as the provider has reported everything and the settle time
  // has passed. The server re-checks both, so this is a convenience not a claim.
  useEffect(() => {
    if (!token || result || autoVerified.current) return;
    if (session?.session.verifiedAt) {
      autoVerified.current = true;
      return;
    }
    if (missing.length > 0 || !waited) return;
    autoVerified.current = true;
    void verify();
  }, [token, result, missing.length, waited, session?.session.verifiedAt]);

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
      localStorage.setItem(storageKey(offer.slug), sessionToken);
      setToken(sessionToken);
      setTrackingUrl(data.trackingUrl as string);
      autoVerified.current = false;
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

  async function verify() {
    if (!token) return;
    setChecking(true);
    setError(null);
    try {
      const response = await fetch(`/api/apps/${offer.slug}/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Verification is not ready yet.');
        return;
      }
      if (data.result) {
        setResult(data.result as CreditResult);
        localStorage.removeItem(storageKey(offer.slug));
        await refresh();
        toast(
          `+${formatCents(data.result.payoutCents)} credited`,
          'success',
          'Install verified',
          undefined,
          `offer-credit:${offer.slug}`,
        );
      }
    } catch {
      setError('Network error while verifying.');
    } finally {
      setChecking(false);
    }
  }

  if (result) {
    return (
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="h-display mt-4 text-xl font-semibold">Install credited</h2>
        <p className="num mt-1 text-3xl font-semibold text-mint-300">
          +{formatCents(result.payoutCents + result.streakBonusCents)}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          New balance {formatCents(result.balanceCents)} · {result.streakDays} day streak
        </p>
        <div className="mt-5 space-y-2">
          <Link href="/dashboard/cashout" className="btn-primary w-full py-2.5">
            Cash out in crypto <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/dashboard/offers" className="btn-ghost w-full py-2.5">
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
          ['Install and open the app', 'The app reports the install and your first open back to Cashcade.'],
          ['Wait for the checklist', 'The payout verifies itself once every required event is on the session.'],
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
            Events reported by the app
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
            {missing.length
              ? `Waiting for ${missing.join(' and ')} — this updates automatically.`
              : 'All required events received. Verifying…'}
          </p>
        </div>
      )}

      {checkedIn && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin text-gold' : 'text-slate-500'}`} />
          <span className="text-slate-400">
            {checking
              ? 'Checking with the provider…'
              : waitingCopy(session?.remainingSeconds ?? 0, missing.length)}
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
        onClick={token ? verify : start}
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
            ? 'Check verification'
            : 'Open App Store through Cashcade'}
      </button>

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
        Apple shares no install receipts with websites, so nothing here is claimed by the browser. The app (or its
        attribution partner) has to post install and first-open events with your session token, and the credit only
        fires once the server sees them.
      </p>
    </div>
  );
}

function waitingCopy(remainingSeconds: number, missing: number) {
  if (remainingSeconds > 0) return `Settle window: ${remainingSeconds}s left before the provider check can pass.`;
  if (missing > 0) return `Settle window passed — still waiting on ${missing} event${missing === 1 ? '' : 's'}.`;
  return 'Everything is reported. Auto-verifying now.';
}

export function VideoOfferPanel({ offer }: { offer: PublicOffer }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-coral/15 text-coral">
            <PlayCircle className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-white">Random video · {offer.videoSeconds ?? 30}s</p>
            <p className="text-[10px] text-slate-500">Tracked on Cashcade’s own watch page</p>
          </div>
          <span className="num ml-auto text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
        </div>
      </div>

      <ul className="mt-4 space-y-2 text-[11px] leading-relaxed text-slate-400">
        {[
          'We assign a random embeddable YouTube video and open /watch/<token>.',
          'The player reports position; the server counts only forward, visible playback.',
          'Pausing, seeking, hiding the tab or backgrounding pauses the clock.',
          `At ${offer.videoSeconds ?? 30}s watched and ${offer.videoSeconds ?? 30}s elapsed, the credit fires automatically.`,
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
        {busy ? 'Creating watch session…' : `Start watched video · +${formatCents(offer.payoutCents)}`}
      </button>
      <p className="mt-3 text-center text-[10px] text-slate-600">
        One credit per day · the watch page opens on this site
      </p>
    </div>
  );
}
