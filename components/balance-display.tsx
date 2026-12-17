'use client';

import { Eye, EyeOff } from '@/components/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatCents } from '@/lib/format';

const STORAGE_KEY = 'cashcade:balance-hidden';
const EVENT = 'cashcade:balance-visibility';
const MASK = '$••••••';

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, hidden ? '1' : '0');
  } catch {
    /* storage blocked */
  }
}

/** Shared privacy preference: every balance on the page hides and shows together. */
export function useHiddenBalance() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(readHidden());
    const sync = () => setHidden(readHidden());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !readHidden();
    writeHidden(next);
    setHidden(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { hidden, toggle };
}

export function BalanceVisibilityToggle({ className = '' }: { className?: string }) {
  const { hidden, toggle } = useHiddenBalance();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Show balance' : 'Hide balance'}
      title={hidden ? 'Show balance' : 'Hide balance'}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-500 transition hover:border-white/20 hover:text-slate-200 ${className}`}
    >
      {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
    </button>
  );
}

/**
 * Money value with a smooth count-up when live updates change it and a shared
 * privacy mask. The server renders the real value; the mask is applied after
 * mount so hydration stays stable.
 */
export function BalanceAmount({
  cents,
  className = '',
  animate = true,
}: {
  cents: number;
  className?: string;
  animate?: boolean;
}) {
  const { hidden } = useHiddenBalance();
  const target = Number.isFinite(cents) ? cents : 0;
  const [shown, setShown] = useState(target);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const current = useRef(target);
  const previousTarget = useRef(target);
  const frame = useRef<number | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Direction-aware pulse: credits flash emerald, withdrawals/holds flash
  // crimson, and reduced-motion users get the number update with no motion.
  useEffect(() => {
    if (previousTarget.current === target) return;
    const direction = target > previousTarget.current ? 'up' : 'down';
    previousTarget.current = target;
    if (!animate) return;
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    setFlash(direction);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 700);
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [target, animate]);

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce || current.current === target) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    const start = performance.now();
    const duration = 420;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = from + (target - from) * eased;
      current.current = value;
      setShown(value);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
      else current.current = target;
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [target, animate]);

  return (
    <span
      className={`${className} ${flash === 'up' ? 'balance-flash-up' : flash === 'down' ? 'balance-flash-down' : ''}`.trim()}
      aria-label={hidden ? 'Balance hidden' : undefined}
    >
      {hidden ? MASK : formatCents(Math.round(shown))}
    </span>
  );
}
