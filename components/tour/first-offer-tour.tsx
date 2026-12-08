'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import { useLive } from '@/components/live-provider';

type Step = {
  path: string;
  target: string;
  title: string;
  body: string;
};

type Rect = { top: number; left: number; width: number; height: number };

const TOOLTIP_WIDTH = 340;

/**
 * A short guided walkthrough from an empty dashboard to a submitted offer.
 * Steps target `data-tour` anchors across routes; the tour navigates for you
 * when you press Next, waits for the anchor to mount, then highlights it.
 * New accounts see it once automatically; everyone else can launch it from
 * the setup checklist or the command palette.
 */
export function FirstOfferTour({ accountId }: { accountId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { snapshot } = useLive();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [slug, setSlug] = useState('');
  const [rect, setRect] = useState<Rect | null>(null);
  const [mobile, setMobile] = useState(false);
  const [starting, setStarting] = useState(false);

  const storageKey = `cashcade:tour:v1:${accountId}`;

  const steps = useMemo<Step[]>(() => {
    const list: Step[] = [
      {
        path: '/dashboard',
        target: '[data-tour="setup"]',
        title: 'Your fastest route to a payout',
        body: 'This checklist tracks the exact steps a new account needs. Complete them in any order — every tick is backed by real account state, not a click.',
      },
      {
        path: '/dashboard',
        target: '[data-tour="balance"]',
        title: 'Balance and the cashout minimum',
        body: 'Everything you earn lands here instantly. The bar shows how close you are to the first withdrawal minimum ($10, then 5% of lifetime earnings).',
      },
      {
        path: '/dashboard',
        target: '[data-tour="quick-offers"]',
        title: 'Best payout per minute',
        body: 'These three offers pay the most right now. Each card shows the exact payout, time cost and verification rules before you commit.',
      },
      {
        path: '/dashboard/offers',
        target: '[data-tour="offers-toolbar"]',
        title: 'Filter the whole wall',
        body: 'Search, sort by payout or speed, and save offers for later. Filters stay in the URL, so a refresh or a shared link keeps the same view.',
      },
      {
        path: '/dashboard/offers',
        target: '[data-tour="offer-card"]',
        title: 'Pick a task',
        body: 'Daily offers reset at midnight UTC. Regular offers credit once per account. Open any card to see the requirements and start.',
      },
    ];

    if (slug) {
      list.push({
        path: `/dashboard/offers/${slug}`,
        target: '[data-tour="offer-start"]',
        title: 'Start, answer, submit',
        body: 'Press Start task and answer honestly — answers are graded server-side and rushed submissions get rejected. The payout is credited the moment verification passes.',
      });
    }

    list.push({
      path: '/dashboard/cashout',
      target: '[data-tour="cashout-form"]',
      title: 'Cash out in crypto',
      body: 'Once you clear the minimum, pick a coin, paste your address and send. Every payout gets a live status page and a shareable receipt with the transaction hash.',
    });

    return list;
  }, [slug]);

  const start = useCallback(async () => {
    setStarting(true);
    try {
      const response = await fetch('/api/offers', { cache: 'no-store' });
      const data = response.ok ? await response.json() : { offers: [] };
      const first = (data.offers ?? []).find((offer: { completed?: boolean; locked?: boolean; slug?: string }) => !offer.completed && !offer.locked);
      setSlug(typeof first?.slug === 'string' ? first.slug : '');
    } catch {
      setSlug('');
    }
    setStarting(false);
    setIndex(0);
    setRect(null);
    setOpen(true);
  }, []);

  const finish = useCallback(() => {
    setOpen(false);
    setRect(null);
    setIndex(0);
    try {
      window.localStorage.setItem(storageKey, 'done');
    } catch {
      /* storage blocked — the tour can simply reappear next visit */
    }
  }, [storageKey]);

  // Auto-open for genuinely new accounts, once, on the dashboard.
  useEffect(() => {
    if (pathname !== '/dashboard' || open) return;
    if (snapshot.stats.offersCompleted > 0 || snapshot.lifetimeEarnedCents > 0) return;
    try {
      if (window.localStorage.getItem(storageKey)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => void start(), 1400);
    return () => window.clearTimeout(timer);
  }, [pathname, open, snapshot.stats.offersCompleted, snapshot.lifetimeEarnedCents, start, storageKey]);

  // Manual launch from the command palette or the setup checklist.
  useEffect(() => {
    const handler = () => void start();
    window.addEventListener('cashcade:tour:start', handler);
    return () => window.removeEventListener('cashcade:tour:start', handler);
  }, [start]);

  const step = steps[index];

  // Navigate to the step's route when it does not match the current page.
  useEffect(() => {
    if (!open || !step) return;
    if (pathname !== step.path) router.push(step.path);
  }, [open, step, pathname, router]);

  // Find and highlight the anchor once it exists on the page.
  useEffect(() => {
    if (!open || !step || pathname !== step.path) return;
    let timer: number | undefined;
    let attempts = 0;

    const locate = () => {
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (!element) {
        if (attempts++ < 120) timer = window.setTimeout(locate, 120);
        else setRect(null);
        return;
      }
      const value = element.getBoundingClientRect();
      if ((!value.width || !value.height) && attempts++ < 120) {
        timer = window.setTimeout(locate, 120);
        return;
      }
      setRect({ top: value.top, left: value.left, width: value.width, height: value.height });
    };

    const sync = () => {
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (!element) return;
      const value = element.getBoundingClientRect();
      if (value.width && value.height) {
        setRect({ top: value.top, left: value.left, width: value.width, height: value.height });
      }
    };

    setMobile(window.innerWidth < 640);
    setRect(null);
    const initial = document.querySelector(step.target) as HTMLElement | null;
    initial?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    timer = window.setTimeout(locate, initial ? 320 : 0);

    const onResize = () => {
      setMobile(window.innerWidth < 640);
      sync();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', sync, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', sync, true);
    };
  }, [open, step, pathname]);

  // Keyboard control.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish();
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (index + 1 >= steps.length) finish();
        else setIndex((value) => value + 1);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setIndex((value) => Math.max(0, value - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, steps.length, finish]);

  if (!open || !step) return null;

  const last = index === steps.length - 1;
  const showHighlight = Boolean(rect);
  let style: React.CSSProperties | undefined;
  if (rect && !mobile) {
    const below = rect.top + rect.height + 16;
    const top = below + 230 < window.innerHeight ? below : Math.max(16, rect.top - 246);
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2), window.innerWidth - TOOLTIP_WIDTH - 16);
    style = { top, left, width: TOOLTIP_WIDTH };
  }

  return (
    <div className="fixed inset-0 z-[95]" role="dialog" aria-modal="true" aria-label="First offer walkthrough">
      {showHighlight && rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl border-2 border-mint-400/80 transition-all duration-200"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.78)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-ink-950/80" />
      )}
      <div className="absolute inset-0" aria-hidden />

      <div
        style={style}
        className={`fixed animate-pop-in rounded-2xl border border-white/10 bg-ink-900 p-4 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)] ring-1 ring-black/40 ${
          style
            ? ''
            : 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-auto sm:left-[calc(50%-170px)] sm:top-[calc(50%-140px)] sm:w-[340px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
            <Sparkles className="h-3 w-3" /> Step {index + 1} of {steps.length}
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

        <p className="mt-3 text-sm font-semibold text-white">{step.title}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{step.body}</p>

        <div className="mt-3 flex items-center gap-1">
          {steps.map((item, position) => (
            <span
              key={`${item.path}-${position}`}
              className={`h-1 flex-1 rounded-full ${position <= index ? 'bg-mint-400' : 'bg-white/[0.08]'}`}
            />
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2">
          {index > 0 ? (
            <button type="button" onClick={() => setIndex((value) => Math.max(0, value - 1))} className="btn-ghost btn-sm">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          ) : (
            <button type="button" onClick={finish} className="btn-ghost btn-sm">
              Skip
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (last) finish();
              else setIndex((value) => value + 1);
            }}
            className="btn-primary btn-sm ml-auto"
          >
            {last ? 'Finish' : starting ? 'Preparing…' : 'Next'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
