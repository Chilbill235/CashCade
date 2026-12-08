'use client';

import { useEffect, useMemo, useState } from 'react';

/**
 * Two purpose-built loading experiences:
 *  - mobile: one-handed, full-bleed, orbital coins, animated balance + status ticker
 *  - desktop: wide grid, larger mark, sweep ring and a terminal-style status log
 *
 * Both are pure CSS/SVG animations (no canvas, no rAF loops beyond a progress
 * ticker) so they stay cheap on phones and render instantly on first paint.
 */
export function LoadingScreen({
  label = 'Loading Cashcade',
  detail = 'Warming up your dashboard',
}: {
  label?: string;
  detail?: string;
}) {
  // Chosen with CSS, not JS: the correct variant paints on the very first frame
  // (no desktop flash of the phone layout) and the hidden one is display:none,
  // so it costs no rendering work.
  return (
    <>
      <div className="md:hidden">
        <MobileLoading label={label} detail={detail} />
      </div>
      <div className="hidden md:block">
        <DesktopLoading label={label} detail={detail} />
      </div>
    </>
  );
}

function useProgress(durationMs: number) {
  const [progress, setProgress] = useState(4);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - started;
      // Ease-out: quick to 70%, then crawls to 97% so the bar never sits still.
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgress(Math.min(97, Math.round(4 + eased * 93)));
      if (elapsed > durationMs) clearInterval(timer);
    }, 90);
    return () => clearInterval(timer);
  }, [durationMs]);

  return progress;
}

const MOBILE_STEPS = [
  'Securing your session',
  'Syncing live payouts',
  'Loading today’s offers',
  'Warming the payout rail',
];

const DESKTOP_STEPS = [
  'session · verified',
  'stream · connecting',
  'offers · 17 live',
  'ledger · synced',
  'payout rails · ready',
];

function MobileLoading({ label, detail }: { label: string; detail: string }) {
  const progress = useProgress(2600);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep((value) => Math.min(MOBILE_STEPS.length - 1, value + 1)), 620);
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-ink-950 px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {/* Aurora */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-20 top-[-10%] h-72 w-72 animate-aurora rounded-full bg-mint-400/25 blur-3xl" />
        <div className="absolute -right-16 top-[22%] h-64 w-64 animate-aurora rounded-full bg-plum-500/30 blur-3xl [animation-delay:-5s]" />
        <div className="absolute bottom-[-14%] left-1/3 h-64 w-64 animate-aurora rounded-full bg-mint-500/15 blur-3xl [animation-delay:-9s]" />
      </div>
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" />

      <div className="relative flex w-full max-w-[19rem] flex-col items-center text-center">
        {/* Orbiting coins around the mark */}
        <div className="relative h-40 w-40">
          <span className="absolute inset-0 animate-orbit rounded-full border border-mint-400/10">
            <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint-300 shadow-[0_0_16px_2px_rgba(78,242,192,0.65)]" />
            <span className="absolute bottom-2 right-3 h-1.5 w-1.5 rounded-full bg-gold/90 shadow-[0_0_12px_1px_rgba(247,201,72,0.5)]" />
          </span>
          <span className="absolute inset-3 animate-[spin_7s_linear_infinite_reverse] rounded-full border border-plum-400/15">
            <span className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-plum-300" />
          </span>
          <span className="absolute inset-6 rounded-full bg-mint-400/10 blur-md" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="relative grid h-20 w-20 animate-float place-items-center rounded-[26px] bg-gradient-to-br from-mint-300 to-mint-500 font-display text-4xl font-bold text-ink-950 shadow-[0_0_70px_-8px_rgba(78,242,192,0.85)]">
              C
              <span className="absolute -right-1.5 -bottom-1.5 grid h-6 w-6 place-items-center rounded-full border border-ink-950/40 bg-gold font-display text-[10px] font-bold text-ink-950">
                $
              </span>
            </span>
          </span>
        </div>

        <h1 className="mt-8 h-display text-xl font-semibold tracking-tight text-white">{label}</h1>
        <p className="mt-1 text-[11px] text-slate-500">{detail}</p>

        {/* Progress */}
        <div className="mt-7 w-full">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-slate-600">
            <span key={step} className="animate-fade-up text-mint-300/90">
              {MOBILE_STEPS[step]}
            </span>
            <span className="num">{progress}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-mint-500 via-mint-400 to-mint-300 transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <span
              key={index}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-mint-400/80"
              style={{ animationDelay: `${index * 110}ms`, animationDuration: '950ms' }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function DesktopLoading({ label, detail }: { label: string; detail: string }) {
  const progress = useProgress(2300);
  const [line, setLine] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setLine((value) => Math.min(DESKTOP_STEPS.length, value + 1)), 380);
    return () => clearInterval(timer);
  }, []);

  const visibleLines = useMemo(() => DESKTOP_STEPS.slice(0, line), [line]);

  return (
    <div
      className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-ink-950 px-10"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-25" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 animate-aurora rounded-full bg-mint-400/[0.10] blur-3xl" />
      <div className="pointer-events-none absolute left-[62%] top-[42%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 animate-aurora rounded-full bg-plum-500/[0.16] blur-3xl [animation-delay:-6s]" />

      <div className="relative flex w-full max-w-2xl items-center gap-12">
        <div className="relative h-44 w-44 shrink-0">
          <span className="absolute inset-0 animate-[spin_3.4s_linear_infinite] rounded-full border border-mint-400/15 border-t-mint-400" />
          <span className="absolute inset-3 animate-[spin_5.2s_linear_infinite_reverse] rounded-full border border-plum-400/20 border-b-plum-400" />
          <span className="absolute inset-6 animate-pulse-ring rounded-full" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-20 w-20 place-items-center rounded-[26px] bg-gradient-to-br from-mint-300 to-mint-500 font-display text-4xl font-bold text-ink-950 shadow-[0_0_70px_-8px_rgba(78,242,192,0.85)]">
              C
            </span>
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-mint-300/80">Cashcade</p>
          <h1 className="h-display mt-2 text-3xl font-semibold tracking-tight text-white">{label}</h1>
          <p className="mt-1 text-sm text-slate-500">{detail}</p>

          <div className="mt-6">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Preparing workspace</span>
              <span className="num text-slate-300">{progress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-mint-500 via-mint-400 to-plum-300 transition-[width] duration-200 ease-out"
                style={{ width: `${progress}%` }}
              >
                <span className="absolute inset-y-0 right-0 w-10 animate-glow bg-white/40 blur-[6px]" />
              </div>
            </div>
          </div>

          <ul className="mt-5 space-y-1.5 font-mono text-[11px] text-slate-600">
            {visibleLines.map((item) => (
              <li key={item} className="animate-rise">
                <span className="text-mint-400/70">›</span> {item}
              </li>
            ))}
            {line >= DESKTOP_STEPS.length && (
              <li className="animate-rise text-mint-300">
                <span>›</span> ready
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
