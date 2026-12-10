'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle2, Clock3, EyeOff, Megaphone, X } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';

/** How long a break must be watched, mirroring the server's requirement. */
const REQUIRED_SECONDS = 30;
/** How often a break is offered, starting five minutes after the first load. */
const INTERVAL_MS = 5 * 60_000;
/** Earliest the close button appears (the reward still needs all 30 seconds). */
const CLOSE_AFTER_SECONDS = 5;
const STORAGE_KEY = 'cashcade:ad-break:next';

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

/**
 * The sponsored break: one full-screen ad every five minutes, starting five
 * minutes after the dashboard first loads.
 *
 * The reward is not a client timer. Starting a break creates a server row, the
 * page heartbeats while the ad is visibly on screen, and the claim is only
 * accepted after Postgres has seen 30 real seconds with a fresh heartbeat — so
 * hiding the tab, closing it or calling the API directly earns nothing. One
 * reward per UTC day; later breaks in the same day still play, unpaid.
 */
export function SponsoredBreak() {
  const pathname = usePathname();
  const { toast, refresh } = useLive();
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
  const [error, setError] = useState<string | null>(null);
  const [adsEnabled, setAdsEnabled] = useState(true);
  const openRef = useRef(false);
  const excluded = EXCLUDED.some((path) => pathname.startsWith(path));

  useEffect(() => setMounted(true), []);

  // `/api/ads` answers both switches at once: the owner's site-wide pause and
  // the user's own preference. Reading it once per mount is enough — either one
  // being off stops the five-minute cadence from the next page load.
  useEffect(() => {
    let active = true;
    fetch('/api/ads', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active && data) setAdsEnabled(Boolean(data.allowed));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const close = useCallback(() => {
    openRef.current = false;
    setOpen(false);
    setPhase('idle');
    setBreakId(null);
    setSeconds(0);
    setError(null);
    setPaused(false);
    writeNextAt(Date.now() + INTERVAL_MS);
  }, []);

  const openBreak = useCallback(async () => {
    if (openRef.current) return;
    openRef.current = true;
    setSponsor(SPONSORS[Math.floor(Math.random() * SPONSORS.length)]);
    setSeconds(0);
    setError(null);
    setPaused(false);
    setBreakId(null);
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
    } catch (err) {
      // A missing table (schema not pushed yet) or an offline blip must not
      // leave an overlay in front of the user — skip this break quietly and try
      // again in five minutes.
      console.warn('[ads] sponsored break skipped', err);
      close();
    }
  }, [close]);

  // Scheduling: five minutes after the first dashboard load, then every five
  // minutes while the tab is visible and no other break is already open.
  useEffect(() => {
    if (excluded || !adsEnabled) return;
    if (!readNextAt()) writeNextAt(Date.now() + INTERVAL_MS);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || openRef.current) return;
      const nextAt = readNextAt();
      if (nextAt && Date.now() >= nextAt) void openBreak();
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [adsEnabled, excluded, openBreak]);

  // Count only visible time: a hidden tab pauses the break instead of banking it.
  useEffect(() => {
    if (!open || phase !== 'watching') return;
    const syncVisibility = () => setPaused(document.visibilityState !== 'visible');
    syncVisibility();
    const tick = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        setPaused(true);
        return;
      }
      setPaused(false);
      setSeconds((value) => value + 1);
    }, 1_000);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [open, phase]);

  // Heartbeat every 10 visible seconds, which is what lets the server trust the
  // claim. Beats stop the moment the tab is hidden, so the server refuses.
  useEffect(() => {
    if (!open || phase !== 'watching' || !breakId) return;
    if (document.visibilityState !== 'visible') return;
    if (seconds % 10 !== 0) return;
    void fetch('/api/ads', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'heartbeat', id: breakId }),
      keepalive: true,
    }).catch(() => undefined);
  }, [breakId, open, phase, seconds]);

  // Navigating into an excluded screen (cashout, withdrawals) dismisses an open
  // break instead of leaving a frozen overlay behind.
  useEffect(() => {
    if (excluded && openRef.current) close();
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
        toast(`${formatCents(cents)} added — thanks for watching.`, 'success', 'Sponsored break');
        void refresh();
      }
      window.setTimeout(close, 1_600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim the reward.');
      setPhase('watching');
    }
  }

  if (!mounted || !open || excluded) return null;

  const ready = seconds >= required;
  const left = Math.max(0, required - seconds);
  const progress = Math.min(100, (seconds / required) * 100);
  const paid = rewardCents > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-ink-950/85 p-3 backdrop-blur-md sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-title"
    >
      <div className="w-full max-w-md animate-pop-in overflow-hidden rounded-[26px] border border-white/10 bg-ink-900 shadow-[0_60px_160px_-60px_rgba(0,0,0,0.98)]">
        {/* Creative band */}
        <div
          className="relative overflow-hidden px-5 pb-6 pt-5"
          style={{
            background: `radial-gradient(120% 100% at 0% 0%, ${sponsor.accent}33 0%, transparent 58%), linear-gradient(160deg, rgba(255,255,255,0.06), transparent 60%)`,
          }}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-300">
              <Megaphone className="h-3 w-3" />
              Ad
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">Sponsored break</span>
              {(seconds >= CLOSE_AFTER_SECONDS || Boolean(error)) && phase !== 'done' && (
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close the sponsored break"
                  className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3.5">
            <span
              className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-2xl shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)]"
              style={{ background: `${sponsor.accent}1f`, border: `1px solid ${sponsor.accent}44` }}
              aria-hidden="true"
            >
              {sponsor.glyph}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: sponsor.accent }}>
                {sponsor.brand}
              </p>
              <h2 id="sponsor-title" className="mt-0.5 text-xl font-semibold leading-tight text-white">
                {sponsor.headline}
              </h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">{sponsor.line}</p>
            </div>
          </div>
        </div>

        {/* Reward + timer */}
        <div className="border-t border-white/[0.06] px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Your reward</p>
              <p className={`num mt-0.5 text-lg font-semibold ${paid ? 'text-mint-300' : 'text-slate-400'}`}>
                {paid ? `+${formatCents(rewardCents)}` : claimedToday ? 'Claimed today' : 'Sponsored'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Time left</p>
              <p className="num mt-0.5 text-lg font-semibold text-white">
                {phase === 'done' ? 'Paid' : ready ? 'Ready' : `${left}s`}
              </p>
            </div>
          </div>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300 transition-[width] duration-1000 ease-linear"
              style={{ width: `${phase === 'done' ? 100 : progress}%` }}
            />
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-600">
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

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void claim()}
              disabled={!ready || phase === 'claiming' || phase === 'done'}
              className={`flex-1 justify-center ${paid ? 'btn-primary' : 'btn-ghost'} btn-xl`}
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
            <Link
              href={sponsor.href}
              onClick={close}
              className="btn-ghost btn-xl shrink-0 justify-center px-4 text-[12px]"
            >
              {sponsor.cta}
            </Link>
          </div>

          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
            Ads keep Cashcade free. One rewarded break pays out per day.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
