'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Apple,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PlayCircle,
  ShieldCheck,
  Smartphone,
  Timer,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import type { PublicOffer } from '@/lib/offer-ui';

type SessionPayload = {
  session: { status: string; clickedAt: string | null; verifiedAt: string | null; startedAt: string };
  verifySeconds: number;
  remainingSeconds: number | null;
};

type CreditResult = {
  payoutCents: number;
  balanceCents: number;
  streakBonusCents: number;
  streakDays: number;
};

const storageKey = (slug: string) => `cashcade.app-session.${slug}`;

export function AppInstallPanel({ offer }: { offer: PublicOffer }) {
  const { refresh, toast } = useLive();
  const [token, setToken] = useState<string | null>(null);
  const [verifyAt, setVerifyAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [trackingUrl, setTrackingUrl] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreditResult | null>(null);
  const autoVerifyTried = useRef(false);

  const applySession = useCallback((payload: SessionPayload) => {
    if (!payload.session.clickedAt) return;
    setOpened(true);
    // remainingSeconds is measured by the database, then counted down locally.
    const remaining = Number(payload.remainingSeconds ?? payload.verifySeconds);
    setVerifyAt(Date.now() + Math.max(0, remaining) * 1000);
    setNow(Date.now());
  }, []);

  // Restore a session created before a reload or after returning from the App Store.
  useEffect(() => {
    const stored = localStorage.getItem(storageKey(offer.slug));
    if (!stored) return;
    setToken(stored);
    fetch(`/api/apps/${offer.slug}/session?token=${encodeURIComponent(stored)}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: SessionPayload | null) => {
        if (data) applySession(data);
      })
      .catch(() => undefined);
  }, [offer.slug, applySession]);

  useEffect(() => {
    if (!verifyAt || result) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [verifyAt, result]);

  const remaining = verifyAt ? Math.max(0, Math.ceil((verifyAt - now) / 1000)) : 0;
  const canVerify = Boolean(token && opened && verifyAt && now >= verifyAt) && !result;

  // No manual claim needed: the moment the server-timed window has elapsed and
  // the tab is back in view, verification runs by itself.
  useEffect(() => {
    if (!canVerify || autoVerifyTried.current) return;
    if (document.visibilityState === 'hidden') return;
    autoVerifyTried.current = true;
    void verify();
  }, [canVerify]);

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
      setVerifyAt(Date.now() + Number(data.verifySeconds ?? 30) * 1000);
      setNow(Date.now());
      setOpened(true);
      // A same-tab navigation survives popup blockers (an async window.open is
      // commonly blocked). The token is in localStorage, so returning restores
      // the session and the server-issued countdown.
      window.location.href = data.trackingUrl as string;
    } catch {
      setError('Network error — nothing was tracked.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/apps/${offer.slug}/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not verify the install yet.');
        return;
      }
      if (data.result) {
        setResult(data.result as CreditResult);
        localStorage.removeItem(storageKey(offer.slug));
        await refresh();
        toast(`+${formatCents(data.result.payoutCents)} credited`, 'success', 'Install verified', undefined, `offer-credit:${offer.slug}`);
      }
    } catch {
      setError('Network error while verifying.');
    } finally {
      setBusy(false);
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
          ['Install and open the app', `Keep it installed and open it once. Verification unlocks after ${offer.verifySeconds ?? 30}s.`],
          ['Return — it verifies itself', 'Come back to this tab. The return window is checked by the server and the credit lands automatically.'],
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

      {opened && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
          <Timer className={`h-3.5 w-3.5 ${remaining > 0 ? 'text-gold' : 'text-mint-300'}`} />
          {remaining > 0 ? (
            <span className="text-slate-400">
              Verifying unlocks in <span className="num text-gold">{remaining}s</span>
            </span>
          ) : (
            <span className="text-mint-300">
              {busy ? 'Verifying automatically…' : 'Auto-verified on return — press the button below if it stalled.'}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={opened && token ? verify : start}
        disabled={busy || (opened && Boolean(token) && !canVerify)}
        className="btn-primary mt-4 w-full py-3"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : opened && token ? (
          <ShieldCheck className="h-4 w-4" />
        ) : (
          <Smartphone className="h-4 w-4" />
        )}
        {busy
          ? 'Working…'
          : opened && token
            ? canVerify
              ? 'Verify install & claim'
              : `Verify in ${remaining}s`
            : 'Open App Store through Cashcade'}
      </button>

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
        Apple does not share install receipts with websites. Completion is verified automatically by the tracked
        redirect and server-timed return, or instantly by a signed postback when the app brand or its attribution
        partner is connected. It is never a client-side claim.
      </p>
    </div>
  );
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
