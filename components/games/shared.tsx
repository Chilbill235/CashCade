'use client';

import { useEffect, useRef, useState } from 'react';

export type GameComponentProps = {
  /** Current level, starting at 1. */
  level: number;
  /** Active play time for this level in seconds. */
  duration: number;
  /** False while paused, hidden or finishing — timers must stop. */
  active: boolean;
  /** Called exactly once when the level timer ends with whether the target was met. */
  onFinish: (success: boolean) => void;
};

/**
 * Shared level clock. Counts down only while `active` is true, keeps the
 * remaining time across a pause, and fires `onExpire` once at zero.
 */
export function useRoundTimer(duration: number, active: boolean, onExpire: () => void) {
  const [remaining, setRemaining] = useState(duration);
  const remainingRef = useRef(duration);
  const firedRef = useRef(false);
  const callbackRef = useRef(onExpire);
  callbackRef.current = onExpire;

  useEffect(() => {
    remainingRef.current = duration;
    firedRef.current = false;
    setRemaining(duration);
  }, [duration]);

  useEffect(() => {
    if (!active || firedRef.current) return;
    const deadline = Date.now() + remainingRef.current * 1000;
    const interval = window.setInterval(() => {
      const left = Math.max(0, (deadline - Date.now()) / 1000);
      remainingRef.current = left;
      setRemaining(left);
      if (left <= 0) {
        window.clearInterval(interval);
        if (!firedRef.current) {
          firedRef.current = true;
          callbackRef.current();
        }
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [active]);

  return {
    remaining,
    secondsLeft: Math.ceil(remaining),
    fraction: duration > 0 ? Math.max(0, Math.min(1, remaining / duration)) : 0,
  };
}

export function RoundBar({
  fraction,
  tone = 'mint',
}: {
  fraction: number;
  tone?: 'mint' | 'gold' | 'plum';
}) {
  const bar =
    tone === 'gold'
      ? 'from-gold via-gold to-gold/60'
      : tone === 'plum'
        ? 'from-plum-500 via-plum-400 to-plum-300'
        : 'from-mint-500 via-mint-300 to-plum-300';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
      <div
        className={`h-full rounded-full bg-gradient-to-r ${bar} transition-[width] duration-100 ease-linear`}
        style={{ width: `${Math.max(0, Math.min(100, fraction * 100))}%` }}
      />
    </div>
  );
}

export function GameObjective({
  label,
  value,
  target,
}: {
  label: string;
  value: number;
  target: number;
}) {
  const done = value >= target;
  return (
    <div className="flex items-center justify-between gap-2 text-[10px]">
      <span className="text-slate-500">{label}</span>
      <span className={`num font-semibold ${done ? 'text-mint-300' : 'text-white'}`}>
        {Math.min(value, target)} / {target}
      </span>
    </div>
  );
}

/** Tiny helper for level-scaled integer targets. */
export function scaledTarget(base: number, level: number, step = 1, max = 40): number {
  return Math.min(max, Math.round(base + (level - 1) * step));
}
