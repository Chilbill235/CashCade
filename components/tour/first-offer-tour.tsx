'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Loader2, Sparkles, X } from '@/components/icons';
import { useLive } from '@/components/live-provider';

// Layout effects warn during SSR; this component only positions once mounted.
const useClientLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type Step = {
  id: string;
  /** Route the step lives on. The tour navigates there for you. */
  path?: string;
  /** `data-tour` anchor to spotlight. Missing targets fall back gracefully. */
  target?: string;
  title: string;
  body: string;
};

type Phase = 'locating' | 'ready' | 'missing';

const CARD_WIDTH = 348;
const GAP = 14;
const SPOT_PAD = 8;
const MOBILE_BREAKPOINT = 640;
const LOCATE_TIMEOUT_MS = 4000;

const STEPS: Step[] = [
  {
    id: 'intro',
    title: 'Thirty seconds, then you are earning',
    body: 'Five quick stops: your balance, the best paying offers right now, the offer wall, and a crypto cashout. Press → or Next, and Escape skips the rest.',
  },
  {
    id: 'balance',
    path: '/dashboard',
    target: '[data-tour="balance"]',
    title: 'Everything lands in this balance',
    body: 'Offer credits show up here the second a partner confirms them. The bar underneath counts down to your first $10 withdrawal — the setup checklist above it shows the fastest route.',
  },
  {
    id: 'quick-offers',
    path: '/dashboard',
    target: '[data-tour="quick-offers"]',
    title: 'Best payout per minute',
    body: 'These are the three offers paying the most right now, each with its payout, time cost and verification rules before you commit to anything.',
  },
  {
    id: 'wall',
    path: '/dashboard/offers',
    target: '[data-tour="offer-card"]',
    title: 'Open a card, answer, get credited',
    body: 'Every card opens the full task: what it pays, how long it takes and exactly what gets verified. Answers are graded server-side, so a rushed submission is rejected rather than paid.',
  },
  {
    id: 'cashout',
    path: '/dashboard/cashout',
    target: '[data-tour="cashout-form"]',
    title: 'Cash out in crypto',
    body: 'Clear the minimum, pick a coin, paste your address. Each payout gets a shareable status page with the transaction hash, updated live as it confirms on-chain.',
  },
];

// The left/top classes are only a first-frame fallback for the centred intro;
// layout() writes exact geometry inline and never lets React reset it.
const CARD_BASE =
  'pointer-events-auto absolute left-1/2 top-1/2 z-[2] w-[348px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 animate-pop-in rounded-2xl border border-white/10 bg-ink-900 p-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)] outline-none ring-1 ring-black/40 max-h-[78dvh] overflow-y-auto overscroll-contain sm:p-5';

const PANEL = 'pointer-events-auto absolute bg-ink-950/80';

/**
 * Guided walkthrough from a new dashboard to a crypto cashout.
 *
 * Positioning is imperative: the spotlight panels and the tooltip are written
 * straight to the DOM on an animation frame, so the highlight tracks the anchor
 * exactly — no React re-render per scroll frame, no transition lag, no jumping
 * while the layout below changes (live balances, notification banners).
 */
export function FirstOfferTour({ accountId }: { accountId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { snapshot } = useLive();

  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');

  const cardRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const signature = useRef('');

  const storageKey = `cashcade:tour:v1:${accountId}`;

  const persist = useCallback(
    (value: string) => {
      try {
        window.localStorage.setItem(storageKey, value);
      } catch {
        /* storage blocked — the tour simply restarts next visit */
      }
    },
    [storageKey],
  );

  const goTo = useCallback(
    (next: number) => {
      setIndex(next);
      persist(JSON.stringify({ step: next }));
    },
    [persist],
  );

  const finish = useCallback(() => {
    setOpen(false);
    setPhase('ready');
    targetRef.current = null;
    persist('done');
  }, [persist]);

  /* ---------------------------------------------------------------- layout */

  const layout = useCallback(() => {
    const card = cardRef.current;
    const ring = ringRef.current;
    if (!card || !ring) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardHeight = card.offsetHeight;
    const target = targetRef.current;
    const rect = target && target.isConnected ? target.getBoundingClientRect() : null;

    // Write only when something actually moved: reading rects is cheap, but
    // touching styles every frame is not.
    const box = rect
      ? `${rect.top.toFixed(1)},${rect.left.toFixed(1)},${rect.width.toFixed(1)},${rect.height.toFixed(1)}`
      : 'none';
    const next = `${box}|${vw}|${vh}|${cardHeight}`;
    if (next === signature.current) return;
    signature.current = next;

    const place = (el: HTMLDivElement | null, top: number, left: number, width: number, height: number) => {
      if (!el) return;
      el.style.top = `${Math.round(top)}px`;
      el.style.left = `${Math.round(left)}px`;
      el.style.width = `${Math.max(0, Math.round(width))}px`;
      el.style.height = `${Math.max(0, Math.round(height))}px`;
    };

    if (!rect) {
      // No anchor (intro step or a target that never mounted): dim everything.
      place(topRef.current, 0, 0, vw, vh);
      place(bottomRef.current, 0, 0, 0, 0);
      place(leftRef.current, 0, 0, 0, 0);
      place(rightRef.current, 0, 0, 0, 0);
      ring.style.display = 'none';

      const width = Math.min(CARD_WIDTH, vw - 24);
      card.style.width = `${width}px`;
      card.style.maxWidth = 'none';
      card.style.left = `${Math.max(12, Math.round(vw / 2 - width / 2))}px`;
      card.style.top = `${Math.max(12, Math.round(vh / 2 - cardHeight / 2))}px`;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      card.style.transform = 'none';
      return;
    }

    const top = rect.top - SPOT_PAD;
    const left = rect.left - SPOT_PAD;
    const right = rect.right + SPOT_PAD;
    const bottom = rect.bottom + SPOT_PAD;
    const bandTop = Math.max(0, top);
    const bandHeight = Math.max(0, Math.min(vh, bottom) - bandTop);

    // Four flat panels instead of one enormous box-shadow: a fixed spotlight
    // with a 9999px shadow repaints the whole screen, which is what made the
    // old highlight stutter on phones.
    place(topRef.current, 0, 0, vw, bandTop);
    place(bottomRef.current, Math.max(0, bottom), 0, vw, Math.max(0, vh - bottom));
    place(leftRef.current, bandTop, 0, Math.max(0, left), bandHeight);
    place(rightRef.current, bandTop, Math.max(0, right), Math.max(0, vw - right), bandHeight);

    ring.style.display = 'block';
    ring.style.top = `${Math.round(top)}px`;
    ring.style.left = `${Math.round(left)}px`;
    ring.style.width = `${Math.round(right - left)}px`;
    ring.style.height = `${Math.round(bottom - top)}px`;

    if (vw < MOBILE_BREAKPOINT) {
      // Phones get a bottom sheet; the spotlight stays where it is, and
      // `reveal` keeps the anchor above the sheet.
      card.style.left = '12px';
      card.style.right = '12px';
      card.style.width = 'auto';
      card.style.maxWidth = 'none';
      card.style.top = 'auto';
      card.style.bottom = 'max(12px, env(safe-area-inset-bottom))';
      card.style.transform = 'none';
      return;
    }

    const width = Math.min(CARD_WIDTH, vw - 24);
    const below = bottom + GAP;
    const above = top - GAP - cardHeight;
    const fitsBelow = below + cardHeight <= vh - 12;
    const fitsAbove = above >= 12;
    const rawTop = fitsBelow ? below : fitsAbove ? above : vh - cardHeight - 12;
    const clampedTop = Math.min(Math.max(12, rawTop), Math.max(12, vh - cardHeight - 12));
    const rawLeft = rect.left + rect.width / 2 - width / 2;
    const clampedLeft = Math.min(Math.max(12, rawLeft), Math.max(12, vw - width - 12));

    card.style.width = `${width}px`;
    card.style.maxWidth = 'none';
    card.style.left = `${Math.round(clampedLeft)}px`;
    card.style.top = `${Math.round(clampedTop)}px`;
    card.style.right = 'auto';
    card.style.bottom = 'auto';
    card.style.transform = 'none';
  }, []);

  // Position before the browser paints the newly opened card.
  useClientLayoutEffect(() => {
    if (!open) return;
    signature.current = '';
    layout();
  });

  // Follow the anchor every frame while open; the signature guard makes this
  // effectively free when nothing moves (but keeps a live balance update from
  // leaving the spotlight behind).
  useEffect(() => {
    if (!open) return;
    let active = true;
    const tick = () => {
      if (!active) return;
      layout();
      frameRef.current = window.requestAnimationFrame(tick);
    };
    frameRef.current = window.requestAnimationFrame(tick);
    const onChange = () => {
      signature.current = '';
    };
    window.addEventListener('resize', onChange);
    window.addEventListener('orientationchange', onChange);
    return () => {
      active = false;
      window.removeEventListener('resize', onChange);
      window.removeEventListener('orientationchange', onChange);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, [open, layout]);

  /* --------------------------------------------------------------- locating */

  const reveal = useCallback((element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const topLimit = 80;
    const bottomLimit = vw < MOBILE_BREAKPOINT ? vh - 300 : vh - 24;
    if (box.top >= topLimit && box.bottom <= bottomLimit) return;
    const desired = vw < MOBILE_BREAKPOINT ? 96 : Math.max(96, vh * 0.3);
    window.scrollBy({ top: box.top - desired, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!open) return;
    const step = STEPS[index];
    if (!step) return;

    setPhase('locating');
    signature.current = '';

    // The previous anchor stays spotlit while the next one is located, so a
    // same-page step change never flashes a centred card before snapping.
    if (!step.target) targetRef.current = null;

    if (step.path && pathname !== step.path) {
      router.push(step.path);
      return;
    }

    if (!step.target) {
      targetRef.current = null;
      setPhase('ready');
      return;
    }

    let stopped = false;
    let observer: MutationObserver | null = null;
    let timeout = 0;

    const find = () => {
      const element = document.querySelector(step.target as string) as HTMLElement | null;
      if (!element) return false;
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      targetRef.current = element;
      setPhase('ready');
      signature.current = '';
      layout();
      window.requestAnimationFrame(() => reveal(element));
      return true;
    };

    if (!find()) {
      // Poll by observation instead of a 120ms timer loop: the anchor appears
      // as soon as the page renders it, not up to a fifth of a second later.
      observer = new MutationObserver(() => {
        if (stopped) return;
        if (find()) {
          observer?.disconnect();
          window.clearTimeout(timeout);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      timeout = window.setTimeout(() => {
        if (stopped) return;
        if (!find()) {
          targetRef.current = null;
          setPhase('missing');
        }
      }, LOCATE_TIMEOUT_MS);
    }

    return () => {
      stopped = true;
      observer?.disconnect();
      window.clearTimeout(timeout);
    };
  }, [open, index, pathname, router, reveal, layout]);

  /* ------------------------------------------------------------- lifecycle */

  useEffect(() => {
    const handler = () => {
      goTo(0);
      setPhase('locating');
      setOpen(true);
    };
    window.addEventListener('cashcade:tour:start', handler);
    return () => window.removeEventListener('cashcade:tour:start', handler);
  }, [goTo]);

  // Auto-open once for genuinely new accounts, resuming mid-way if they
  // navigated away without finishing.
  useEffect(() => {
    if (pathname !== '/dashboard' || open) return;
    if (snapshot.stats.offersCompleted > 0 || snapshot.lifetimeEarnedCents > 0) return;
    if (document.visibilityState !== 'visible') return;

    let saved = 0;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw === 'done') return;
      if (raw) {
        const parsed = JSON.parse(raw) as { step?: number };
        const value = Number(parsed?.step ?? 0);
        if (Number.isFinite(value)) saved = Math.max(0, Math.min(STEPS.length - 1, value));
      }
    } catch {
      saved = 0;
    }

    // Someone already scrolling is exploring — do not interrupt them.
    if (window.scrollY > 80) return;

    // One automatic run per browser session: a tour left unfinished used to
    // re-open (and block the page) on every return to the dashboard.
    const sessionKey = `cashcade:tour:auto:${accountId}`;
    try {
      if (window.sessionStorage.getItem(sessionKey)) return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      if (window.scrollY > 80) return;
      try {
        window.sessionStorage.setItem(sessionKey, '1');
      } catch {
        /* storage blocked: skip rather than loop */
      }
      setIndex(saved);
      setOpen(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [accountId, pathname, open, snapshot.stats.offersCompleted, snapshot.lifetimeEarnedCents, storageKey]);

  // Focus the panel so keyboard users land inside the tour, not on the page.
  useEffect(() => {
    if (!open) return;
    cardRef.current?.focus({ preventScroll: true });
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (index + 1 >= STEPS.length) finish();
        else goTo(index + 1);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(Math.max(0, index - 1));
        return;
      }
      if (event.key !== 'Tab') return;

      const card = cardRef.current;
      if (!card) return;
      const nodes = Array.from(card.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'));
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (active === first || !active || !card.contains(active))) {
        event.preventDefault();
        last.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, finish, goTo]);

  if (!open) return null;

  const step = STEPS[index] ?? STEPS[0];
  const last = index + 1 >= STEPS.length;

  return (
    <div className="pointer-events-none fixed inset-0 z-[95]" role="presentation">
      <div ref={topRef} className={PANEL} aria-hidden="true" />
      <div ref={bottomRef} className={PANEL} aria-hidden="true" />
      <div ref={leftRef} className={PANEL} aria-hidden="true" />
      <div ref={rightRef} className={PANEL} aria-hidden="true" />
      {/* `hidden` only seeds the first frame; layout() owns display from then on.
          No style prop here — React would overwrite the imperative geometry. */}
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none absolute hidden rounded-2xl border-2 border-mint-400/90 shadow-[0_0_36px_-6px_rgba(78,242,192,0.55)]"
      />

      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Guided walkthrough"
        aria-live="polite"
        className={CARD_BASE}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
            {phase === 'locating' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            Step {index + 1} of {STEPS.length}
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label="Close walkthrough"
            className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div key={step.id} className="animate-fade-up">
          <p className="mt-3 text-sm font-semibold text-white">{step.title}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{step.body}</p>
        </div>

        {phase === 'missing' && (
          <p className="mt-2 rounded-lg border border-gold/25 bg-gold/[0.07] px-2.5 py-2 text-[10px] leading-relaxed text-gold">
            That section is not on screen right now — you can carry on with the next step.
          </p>
        )}

        <div className="mt-3 flex items-center gap-1" aria-hidden="true">
          {STEPS.map((item, position) => (
            <span
              key={item.id}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                position <= index ? 'bg-mint-400' : 'bg-white/[0.08]'
              }`}
            />
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2">
          {index > 0 ? (
            <button type="button" onClick={() => goTo(index - 1)} className="btn-ghost btn-sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          ) : (
            <button type="button" onClick={finish} className="btn-ghost btn-sm">
              Skip tour
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (last) finish();
              else goTo(index + 1);
            }}
            className="btn-primary btn-sm ml-auto"
          >
            {last ? 'Finish' : 'Next'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
