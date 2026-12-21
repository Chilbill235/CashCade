'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle2, Clock3, EyeOff, Megaphone, X } from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import { acquireAdLock, canShowAd, markAdShown, releaseAdLock } from '@/lib/ad-guard';
import { preloadMonetag, showMonetagAd } from '@/lib/monetag';

/** How long a break must be watched, mirroring the server's requirement. */
const REQUIRED_SECONDS = 30;
/** Fallback gap between offers; the server's configured interval wins. */
const DEFAULT_INTERVAL_MS = 25 * 60_000;
/** Earliest the close button appears (the reward still needs all 30 seconds). */
const CLOSE_AFTER_SECONDS = 5;
const STORAGE_KEY = 'cashcade:ad-break:next';
const OFFER_COUNT_KEY = 'cashcade:ad-break:offers';
/** A session sees at most this many cards, so ignoring them actually stops them. */
const MAX_OFFERS_PER_SESSION = 2;

/**
 * Screens that never get an interstitial: payout steps, the owner console, a
 * tracked watch, and an offer that is mid-task (a modal would break a timed
 * survey or quiz). The offer list itself is fine.
 */
const EXCLUDED = [
  '/dashboard/cashout',
  '/dashboard/withdrawals',
  '/dashboard/admin',
  '/dashboard/offers/',
  '/watch/',
];

type Sponsor = {
  brand: string;
  headline: string;
  line: string;
  glyph: string;
  accent: string;
  href: string;
  cta: string;
};

const SPONSORS: Sponsor[] = [
  {
    brand: 'Nebula Games',
    headline: 'Galaxy Run',
    line: 'Reach level 5 and Cashcade credits $1.20 to your balance.',
    glyph: '🚀',
    accent: '#8b5cf6',
    href: '/dashboard/offers/galaxy-run',
    cta: 'Play free',
  },
  {
    brand: 'PulsePanel',
    headline: 'Streaming pulse',
    line: 'Three questions about what you watch. Pays $1.25 in about four minutes.',
    glyph: '▶',
    accent: '#22d3a0',
    href: '/dashboard/offers/streaming-pulse',
    cta: 'Take survey',
  },
  {
    brand: 'CartLab',
    headline: 'Retail checkout study',
    line: 'Tell them why you abandon a cart and earn $2.10.',
    glyph: '◆',
    accent: '#a78bfa',
    href: '/dashboard/offers/cart-checkout',
    cta: 'Start study',
  },
  {
    brand: 'RecallIQ',
    headline: 'Brand recall sprint',
    line: 'A 60-second memory test that pays $0.85 every time.',
    glyph: '◎',
    accent: '#4ef2c0',
    href: '/dashboard/offers/brand-recall',
    cta: 'Try it',
  },
  {
    brand: 'Tinder',
    headline: 'Install & open',
    line: '$4.00 for installing through the tracked App Store link.',
    glyph: '🔥',
    accent: '#FE3C72',
    href: '/dashboard/offers/tinder-install',
    cta: 'View offer',
  },
];

type Phase = 'idle' | 'watching' | 'claiming' | 'done';

function readNextAt(): number {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? Number(raw) : 0;
  } catch {
    return 0;
  }
}

function writeNextAt(at: number) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, String(at));
  } catch {
    /* private mode: the break simply won't be remembered */
  }
}

function offersShown(): number {
  try {
    return Number(window.sessionStorage.getItem(OFFER_COUNT_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function bumpOffersShown() {
  try {
    window.sessionStorage.setItem(OFFER_COUNT_KEY, String(offersShown() + 1));
  } catch {
    /* private mode */
  }
}

/**
 * The sponsored break. It is opt-in: once a reward is available the dashboard
 * shows a small corner card and nothing opens until the user taps it. Forced
 * full-screen ads every few minutes made the page feel blocked, so a claimed
 * day never prompts again until the reward resets.
 *
 * The reward is not a client timer. Starting a break creates a server row, the
 * page heartbeats while the ad is visibly on screen, and the claim is only
 * accepted after Postgres has seen 30 real seconds with a fresh heartbeat — so
 * hiding the tab, closing it or calling the API directly earns nothing. One
 * reward per UTC day; later breaks in the same day still play, unpaid.
 */
export function SponsoredBreak() {
  const pathname = usePathname();
  const { toast, refresh, ads, refreshAds } = useLive();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [breakId, setBreakId] = useState<string | null>(null);
  const [rewardCents, setRewardCents] = useState(0);
  const [claimedToday, setClaimedToday] = useState(false);
  const [sponsor, setSponsor] = useState<Sponsor>(SPONSORS[0]);
  const [seconds, setSeconds] = useState(0);
  const [required, setRequired] = useState(REQUIRED_SECONDS);
  const [paused, setPaused] = useState(false);
  const [adReady, setAdReady] = useState(false);
  const visibleMsRef = useRef(0);
  const visibleSinceRef = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intervalMs, setIntervalMs] = useState(DEFAULT_INTERVAL_MS);
  const [availableCents, setAvailableCents] = useState(0);
  const [offerVisible, setOfferVisible] = useState(false);
  const [offerLeaving, setOfferLeaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [adSource, setAdSource] = useState<'checking' | 'monetag' | 'fallback'>('fallback');
  const openRef = useRef(false);
  const excluded = EXCLUDED.some((path) => pathname.startsWith(path));
  // The resolved switch from the provider: owner setting AND this account's
  // preference. Unknown until the first `/api/ads` answer arrives.
  const allowed = ads?.allowed ?? false;

  useEffect(() => setMounted(true), []);

  // A closed tab must not leave a stale lock that blocks the next ad forever.
  useEffect(() => () => releaseAdLock(), []);

  // Warm the optional Monetag SDK while the reward card is visible. It is a
  // no-op when the deployment has no zone configured.
  useEffect(() => {
    if (!allowed || availableCents <= 0) return;
    void preloadMonetag();
  }, [allowed, availableCents]);

  // The switches arrive live from the provider. Reading them once per mount was
  // why turning ads off in Settings only took effect after a page reload.
  useEffect(() => {
    if (!ads) return;
    const interval = Number(ads.adBreak?.intervalMs ?? 0);
    setIntervalMs(Number.isFinite(interval) && interval >= 60_000 ? interval : DEFAULT_INTERVAL_MS);
    setAvailableCents(ads.allowed ? Number(ads.adBreak?.rewardCents ?? 0) : 0);
  }, [ads]);

  const close = useCallback(() => {
    openRef.current = false;
    releaseAdLock();
    setOpen(false);
    setClosing(false);
    setOfferVisible(false);
    setOfferLeaving(false);
    setPhase('idle');
    setBreakId(null);
    setSeconds(0);
    setError(null);
    setPaused(false);
    setAdReady(false);
    visibleMsRef.current = 0;
    visibleSinceRef.current = null;
    writeNextAt(Date.now() + intervalMs);
  }, [intervalMs]);

  // Let the card (or the overlay) play its exit animation before unmounting.
  const closingRef = useRef(false);
  const closeAnimated = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => {
      closingRef.current = false;
      close();
    }, 200);
  }, [close]);

  const dismissOffer = useCallback(() => {
    setOfferLeaving(true);
    window.setTimeout(() => {
      setOfferVisible(false);
      setOfferLeaving(false);
    }, 180);
    writeNextAt(Date.now() + intervalMs);
  }, [intervalMs]);

  // Turning ads off lands here immediately: a waiting card disappears and an
  // open break closes, with no reload and no need to reopen the app. Flipping
  // them back on makes the offer eligible right away instead of waiting out the
  // gap that was written while they were off.
  const adsWereAllowed = useRef<boolean | null>(null);
  useEffect(() => {
    if (!ads) return;
    const previous = adsWereAllowed.current;
    adsWereAllowed.current = ads.allowed;
    if (!ads.allowed) {
      setOfferVisible(false);
      if (openRef.current) close();
      return;
    }
    if (previous === false) writeNextAt(Date.now() - 1);
  }, [ads, close]);

  const openBreak = useCallback(async () => {
    if (openRef.current) return;
    if (!canShowAd() || !acquireAdLock()) {
      setOfferVisible(false);
      return;
    }
    openRef.current = true;
    setOfferVisible(false);
    setOfferLeaving(false);
    setClosing(false);
    setSponsor(SPONSORS[Math.floor(Math.random() * SPONSORS.length)]);
    setSeconds(0);
    setError(null);
    setPaused(false);
    setAdReady(false);
    visibleMsRef.current = 0;
    visibleSinceRef.current = null;
    setBreakId(null);
    setAdSource('checking');
    setPhase('watching');
    setOpen(true);
    try {
      const response = await fetch('/api/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error ?? 'Could not start the sponsored break.');
      setBreakId(data.adBreak?.id ?? null);
      setRewardCents(Number(data.adBreak?.rewardCents ?? 0));
      setClaimedToday(Boolean(data.adBreak?.claimedToday));
      // The server owns the duration (it can be tuned with env vars), so the
      // countdown always mirrors what will actually be accepted.
      setRequired(Number(data.adBreak?.requiredSeconds ?? REQUIRED_SECONDS));
      markAdShown();
      // If Monetag is configured, its real rewarded/interstitial ad is the
      // break content. If it fails or is not configured, the built-in sponsor
      // card stays visible and is labelled as a Cashcade sponsor.
      void showMonetagAd({ ymid: data.adBreak?.id, type: 'rewarded' })
        .then((shown) => {
          setAdSource(shown ? 'monetag' : 'fallback');
        })
        .catch(() => {
          setAdSource('fallback');
        })
        .finally(() => {
          setAdReady(true);
        });
    } catch (err) {
      // A missing table (schema not pushed yet) or an offline blip must not
      // leave an overlay in front of the user — skip this break quietly and try
      // again in five minutes.
      console.warn('[ads] sponsored break skipped', err);
      close();
    }
  }, [close]);

  // Scheduling: once the interval has passed and the reward is still unclaimed,
  // surface a non-blocking corner card. Nothing opens by itself.
  useEffect(() => {
    if (excluded || !allowed || availableCents <= 0) return;
    if (!readNextAt()) writeNextAt(Date.now() + intervalMs);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || openRef.current) return;
      // Two cards per session is enough. After that the reward stays available
      // in the rewards page instead of the same card returning every 15 minutes.
      if (offersShown() >= MAX_OFFERS_PER_SESSION) return;
      if (!canShowAd()) return;
      const nextAt = readNextAt();
      if (nextAt && Date.now() >= nextAt) {
        bumpOffersShown();
        writeNextAt(Date.now() + intervalMs);
        setOfferVisible(true);
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [allowed, availableCents, excluded, intervalMs]);

  // Count only time that is actually on screen. Timestamp math (instead of a
  // counter that increments every interval) keeps the countdown exact even when
  // the main thread is busy, and never drifts or skips a second. The countdown
  // starts only after the server row AND the ad/fallback are ready.
  useEffect(() => {
    if (!open || phase !== 'watching' || !breakId || !adReady) return;
    const commit = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') {
        if (visibleSinceRef.current === null) visibleSinceRef.current = now;
        const elapsed = visibleMsRef.current + (now - visibleSinceRef.current);
        const whole = Math.max(0, Math.floor(elapsed / 1000));
        setSeconds((prev) => (prev === whole ? prev : Math.min(required, whole)));
      } else if (visibleSinceRef.current !== null) {
        visibleMsRef.current += now - visibleSinceRef.current;
        visibleSinceRef.current = null;
      }
    };
    const syncVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') {
        if (visibleSinceRef.current === null) visibleSinceRef.current = now;
        setPaused(false);
        commit();
      } else {
        if (visibleSinceRef.current !== null) {
          visibleMsRef.current += now - visibleSinceRef.current;
          visibleSinceRef.current = null;
        }
        setPaused(true);
      }
    };
    syncVisibility();
    const tick = window.setInterval(commit, 200);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      if (visibleSinceRef.current !== null) {
        visibleMsRef.current += Date.now() - visibleSinceRef.current;
        visibleSinceRef.current = null;
      }
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [open, phase, breakId, adReady, required]);

  // Fresh heartbeat every 5 visible seconds keeps the server proof alive; it
  // is independent of the countdown display so a skipped tick can never let
  // last_seen_at go stale and make a completed break fail to claim.
  useEffect(() => {
    if (!open || phase !== 'watching' || !breakId || !adReady) return;
    let stopped = false;
    let inFlight = false;
    const beat = () => {
      if (stopped || inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      void fetch('/api/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'heartbeat', id: breakId }),
        keepalive: true,
      })
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    };
    const first = window.setTimeout(beat, 800);
    const timer = window.setInterval(beat, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') beat();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [breakId, open, phase, adReady]);

  // Navigating into an excluded screen (cashout, withdrawals) dismisses an open
  // break instead of leaving a frozen overlay behind.
  useEffect(() => {
    if (!excluded) return;
    setOfferVisible(false);
    if (openRef.current) close();
  }, [close, excluded]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  async function claim() {
    if (!breakId) return;
    if (rewardCents <= 0) {
      close();
      return;
    }
    setPhase('claiming');
    setError(null);
    try {
      const response = await fetch('/api/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'claim', id: breakId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error ?? 'Could not claim the reward.');
      const cents = Number(data.result?.cents ?? 0);
      setPhase('done');
      if (cents > 0) {
        // The daily reward is spent: no more nudges until it resets.
        setAvailableCents(0);
        setOfferVisible(false);
        toast(`${formatCents(cents)} added — thanks for watching.`, 'success', 'Sponsored break', undefined, undefined, false, 'reward');
        void refresh();
        // Re-read the resolved ad state so the card does not offer a second
        // reward the server would refuse today.
        void refreshAds();
      }
      window.setTimeout(closeAnimated, 1_600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim the reward.');
      setPhase('watching');
    }
  }

  // Esc dismisses a break once its five-second minimum has passed, so a
  // keyboard user is never trapped behind the overlay.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (seconds >= CLOSE_AFTER_SECONDS || error)) closeAnimated();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeAnimated, error, open, seconds]);

  if (!mounted || excluded) return null;

  const ready = adReady && seconds >= required;
  const closable = seconds >= CLOSE_AFTER_SECONDS || Boolean(error);
  const left = Math.max(0, required - seconds);
  const progress = Math.min(100, (seconds / required) * 100);
  const paid = rewardCents > 0;

  return (
    <>
      {/* Non-blocking offer: a small corner card, never a full-screen takeover. */}
      {offerVisible && !open && allowed && availableCents > 0 && (
        <div className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 z-[60] w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-mint-400/25 bg-ink-900/95 p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] ring-1 ring-black/40 sm:bottom-6 sm:right-6 ${offerLeaving ? 'animate-pop-out pointer-events-none' : 'animate-pop-in'}`}>
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/15 text-mint-300">
              <Megaphone className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white">A 30s break is ready</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                Bank {formatCents(availableCents)} — one reward per day.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissOffer}
              aria-label="Hide the sponsored break offer"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={() => void openBreak()} className="btn-primary btn-sm flex-1 justify-center">
              Start break
            </button>
            <button type="button" onClick={dismissOffer} className="btn-ghost btn-sm justify-center px-3 text-slate-400">
              Later
            </button>
          </div>
        </div>
      )}

      {open &&
        createPortal(
    <div
      className={`fixed inset-0 z-[90] flex justify-center overflow-y-auto overscroll-contain bg-ink-950/85 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-5 ${closing ? 'animate-fade-out pointer-events-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-title"
      onClick={(event) => {
        // A backdrop tap is the expected way out on a phone. It only counts
        // after the minimum watch time, matching the close button.
        if (event.target === event.currentTarget && closable) closeAnimated();
      }}
    >
      {/* `my-auto` (not `items-end`) keeps a card taller than a short phone
          screen fully reachable instead of clipping its top out of the scroll
          area. The inner scroll handles landscape phones. */}
      <div className="relative my-auto max-h-[min(100dvh_-_1.5rem,46rem)] w-full max-w-md animate-pop-in overflow-y-auto overscroll-contain rounded-[26px] border border-white/10 bg-ink-900 shadow-[0_60px_160px_-60px_rgba(0,0,0,0.98)]">
        {/* Creative band */}
        <div
          className="relative overflow-hidden px-4 pb-5 pt-4 sm:px-5 sm:pb-6 sm:pt-5"
          style={{
            background: `radial-gradient(120% 100% at 0% 0%, ${sponsor.accent}33 0%, transparent 58%), linear-gradient(160deg, rgba(255,255,255,0.06), transparent 60%)`,
          }}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-300">
              <Megaphone className="h-3 w-3" />
              {adSource === 'monetag' ? 'Monetag ad' : adSource === 'checking' ? 'Loading Monetag…' : 'Cashcade sponsor'}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">Sponsored break</span>
              {closable && phase !== 'done' && (
                <button
                  type="button"
                  onClick={closeAnimated}
                  aria-label="Close the sponsored break"
                  className="grid h-9 w-9 place-items-center rounded-xl text-slate-300 transition hover:bg-white/10 hover:text-white active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 sm:mt-5 sm:gap-3.5">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] sm:h-16 sm:w-16 sm:text-2xl"
              style={{ background: `${sponsor.accent}1f`, border: `1px solid ${sponsor.accent}44` }}
              aria-hidden="true"
            >
              {sponsor.glyph}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: sponsor.accent }}>
                {sponsor.brand}
              </p>
              <h2 id="sponsor-title" className="mt-0.5 text-lg font-semibold leading-tight text-white sm:text-xl">
                {sponsor.headline}
              </h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">{sponsor.line}</p>
            </div>
          </div>
        </div>

        {/* Reward + timer */}
        <div className="border-t border-white/[0.06] px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Your reward</p>
              <p className={`num mt-0.5 text-lg font-semibold ${paid ? 'text-mint-300' : 'text-slate-400'}`}>
                {paid ? `+${formatCents(rewardCents)}` : claimedToday ? 'Claimed today' : 'Sponsored'}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                {ready || phase === 'done' ? 'Status' : 'Time left'}
              </p>
              <p className="num mt-0.5 text-lg font-semibold text-white">
                {phase === 'done' ? 'Paid' : ready ? 'Ready' : `${left}s`}
              </p>
            </div>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300 shadow-[0_0_12px_rgba(78,242,192,0.45)] transition-[width] duration-1000 ease-linear"
              style={{ width: `${phase === 'done' ? 100 : progress}%` }}
            />
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-relaxed text-slate-500">
            {paused && phase === 'watching' ? (
              <>
                <EyeOff className="h-3 w-3 text-gold" /> Paused — keep this tab open and visible to earn.
              </>
            ) : (
              <>
                <Clock3 className="h-3 w-3" />{' '}
                {paid ? `Watch all ${required} seconds to unlock the reward.` : 'Next reward resets at midnight UTC.'}
              </>
            )}
          </p>

          {error && (
            <p className="mt-3 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11px] text-coral" role="alert">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Link
              href={sponsor.href}
              onClick={closeAnimated}
              className="btn-ghost btn-xl w-full justify-center px-4 text-[12px] sm:w-auto sm:shrink-0"
            >
              {sponsor.cta}
            </Link>
            <button
              type="button"
              onClick={() => void claim()}
              disabled={!ready || phase === 'claiming' || phase === 'done'}
              className={`btn-xl w-full flex-1 justify-center ${
                ready || phase === 'done' ? 'btn-primary' : 'btn-ghost text-mint-200'
              }`}
            >
              {phase === 'done' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Reward added
                </>
              ) : phase === 'claiming' ? (
                <>Claiming…</>
              ) : paid ? (
                ready ? (
                  <>
                    Claim {formatCents(rewardCents)}
                    <ArrowRight className="h-4 w-4" />
                  </>
                ) : (
                  `Watch ${left}s more`
                )
              ) : (
                <>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-500">
            {adSource === 'monetag'
              ? 'Monetag ad shown · one rewarded break pays out per day.'
              : 'Ads keep Cashcade free. One rewarded break pays out per day.'}
          </p>
        </div>
      </div>
    </div>,
    document.body,
        )}
    </>
  );
}
