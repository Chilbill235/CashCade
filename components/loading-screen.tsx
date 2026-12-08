'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * Two purpose-built loading experiences:
 *  - mobile: one-handed, full-bleed, orbiting ring, animated status ticker
 *  - desktop: wide stage, layered rings, terminal-style status log
 *
 * Both are pure CSS/SVG animations with a single progress ticker — no canvas
 * and no rAF loop — so they stay cheap on phones and paint on the first frame.
 */
export function LoadingScreen({
  label = 'Loading Cashcade',
  detail = 'Warming up your dashboard',
}: {
  label?: string;
  detail?: string;
}) {
  // Chosen with CSS, not JS: the correct variant paints on the very first frame
  // (no desktop flash of the phone layout) and the hidden one is display:none.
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
  const [progress, setProgress] = useState(6);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - started;
      // Ease-out: quick to ~70%, then crawls to 96% so the bar never stalls.
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgress(Math.min(96, Math.round(6 + eased * 90)));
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
  'push · channel ready',
  'offers · synced',
  'ledger · balanced',
  'payout rails · live',
];

function BrandMark({ size = 'lg' }: { size?: 'lg' | 'sm' }) {
  const box = size === 'lg' ? 'h-20 w-20 rounded-[26px] text-4xl' : 'h-14 w-14 rounded-[20px] text-2xl';
  return (
    <span
      className={`relative grid ${box} place-items-center bg-gradient-to-br from-mint-300 via-mint-400 to-mint-500 font-display font-bold text-ink-950 shadow-[0_0_80px_-10px_rgba(78,242,192,0.8)]`}
    >
      <span className="absolute inset-0 rounded-[inherit] bg-gradient-to-t from-ink-950/20 to-transparent" />
      <span className="relative">C</span>
      <span className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full border border-ink-950/50 bg-gold font-display text-[11px] font-bold text-ink-950 shadow-lg">
        $
      </span>
    </span>
  );
}

function ProgressBar({ progress, thin = false }: { progress: number; thin?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden rounded-full bg-white/[0.07] ${thin ? 'h-1.5' : 'h-2'}`}>
      <div
        className="relative h-full rounded-full bg-gradient-to-r from-mint-500 via-mint-300 to-plum-300 transition-[width] duration-300 ease-out"
        style={{ width: `${progress}%` }}
      >
        <span className="absolute inset-y-0 right-0 w-8 animate-glow bg-white/70 blur-[6px]" />
      </div>
      {/* Travelling highlight keeps the bar alive between width updates. */}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-bar-indeterminate bg-gradient-to-r from-transparent via-white/25 to-transparent" />
    </div>
  );
}

function MobileLoading({ label, detail }: { label: string; detail: string }) {
  const progress = useProgress(2600);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep((value) => Math.min(MOBILE_STEPS.length - 1, value + 1)), 640);
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-ink-950 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-24 top-[-8%] h-72 w-72 animate-aurora rounded-full bg-mint-400/20 blur-3xl" />
        <div className="absolute -right-20 top-[26%] h-64 w-64 animate-aurora rounded-full bg-plum-500/25 blur-3xl [animation-delay:-5s]" />
        <div className="absolute bottom-[-16%] left-1/3 h-64 w-64 animate-aurora rounded-full bg-mint-500/15 blur-3xl [animation-delay:-9s]" />
      </div>
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-[0.18]" aria-hidden="true" />

      <div className="relative flex w-full max-w-[19rem] flex-col items-center text-center">
        <div className="relative h-44 w-44">
          <span className="absolute inset-0 animate-orbit rounded-full border border-mint-400/15">
            <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint-300 shadow-[0_0_18px_3px_rgba(78,242,192,0.55)]" />
          </span>
          <span className="absolute inset-4 animate-[spin_8s_linear_infinite_reverse] rounded-full border border-plum-400/20">
            <span className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-plum-300/90" />
          </span>
          <span className="absolute inset-9 rounded-full bg-mint-400/15 blur-xl" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="animate-float">
              <BrandMark />
            </span>
          </span>
        </div>

        <p className="mt-8 text-[10px] font-semibold uppercase tracking-[0.3em] text-mint-300/70">Cashcade</p>
        <h1 className="h-display mt-1.5 text-[1.35rem] font-semibold leading-tight text-white">{label}</h1>
        <p className="mt-1 text-[11px] text-slate-500">{detail}</p>

        <div className="mt-7 w-full">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span key={step} className="animate-tick font-medium uppercase tracking-[0.16em] text-mint-300/90">
              {MOBILE_STEPS[step]}
            </span>
            <span className="num text-slate-500">{progress}%</span>
          </div>
          <div className="mt-2.5">
            <ProgressBar progress={progress} thin />
          </div>
        </div>

        <div className="mt-7 flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <span
              key={index}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-mint-400/70"
              style={{ animationDelay: `${index * 110}ms`, animationDuration: '1s' }}
            />
          ))}
        </div>
      </div>

      <p className="relative mt-10 flex items-center gap-1.5 text-[10px] text-slate-600">
        <ShieldCheck className="h-3 w-3 text-mint-400/60" />
        Encrypted session · crypto payouts
      </p>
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
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 animate-aurora rounded-full bg-mint-400/[0.09] blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-[64%] top-[44%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 animate-aurora rounded-full bg-plum-500/[0.14] blur-3xl [animation-delay:-6s]"
        aria-hidden="true"
      />

      <div className="relative flex w-full max-w-3xl items-center gap-14">
        <div className="relative h-48 w-48 shrink-0">
          <span className="absolute inset-0 animate-[spin_4s_linear_infinite] rounded-full border border-mint-400/15 border-t-mint-400/80" />
          <span className="absolute inset-4 animate-[spin_6.4s_linear_infinite_reverse] rounded-full border border-plum-400/20 border-b-plum-400/70" />
          <span className="absolute inset-8 animate-pulse-ring rounded-full" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="animate-bob">
              <BrandMark />
            </span>
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.32em] text-mint-300/80">
            <Sparkles className="h-3 w-3" />
            Cashcade
          </p>
          <h1 className="h-display mt-2.5 text-[2rem] font-semibold leading-tight tracking-tight text-white">
            {label}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">{detail}</p>

          <div className="mt-7">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500">Preparing workspace</span>
              <span className="num text-slate-300">{progress}%</span>
            </div>
            <div className="mt-2.5">
              <ProgressBar progress={progress} />
            </div>
          </div>

          <ul className="mt-6 grid gap-1.5 font-mono text-[11px] text-slate-500">
            {visibleLines.map((item) => (
              <li key={item} className="animate-tick flex items-center gap-2">
                <Check className="h-3 w-3 text-mint-400/80" />
                {item}
              </li>
            ))}
            {line >= DESKTOP_STEPS.length && (
              <li className="animate-tick flex items-center gap-2 text-mint-300">
                <Check className="h-3 w-3" /> ready
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 flex -translate-x-1/2 items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-slate-600">
        <ShieldCheck className="h-3.5 w-3.5 text-mint-400/50" />
        Verified sessions · on-chain tracking
      </div>
    </div>
  );
}
