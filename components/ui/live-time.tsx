'use client';

import { useSyncExternalStore } from 'react';
import { formatElapsed } from '@/lib/format';

/**
 * One shared one-second clock for the whole app.
 *
 * Every `<LiveTime />` on screen subscribes to the same interval, so a page can
 * render fifty timestamps and still only wake the browser once a second. The
 * clock stops ticking when no component is mounted or the tab is hidden.
 */
let nowMs = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function emit() {
  nowMs = Date.now();
  for (const listener of listeners) listener();
}

function start() {
  if (timer !== null) return;
  nowMs = Date.now();
  timer = setInterval(() => {
    // A background tab has nothing to repaint; resume the moment it is visible.
    if (document.visibilityState === 'hidden') return;
    emit();
  }, 1_000);
}

function stop() {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  const onVisible = () => {
    if (document.visibilityState === 'visible') emit();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    listeners.delete(listener);
    document.removeEventListener('visibilitychange', onVisible);
    if (listeners.size === 0) stop();
  };
}

/** Milliseconds since the epoch, updated once a second. */
export function useNowMs(): number {
  return useSyncExternalStore(
    subscribe,
    () => nowMs,
    () => 0,
  );
}

const two = (value: number) => (value < 10 ? `0${value}` : String(value));

/**
 * Countdown to the next UTC midnight, where daily offers and the check-in
 * ladder reset. Recomputed on every tick, so it rolls over on its own.
 */
export function DailyReset({ prefix = 'resets in', className }: { prefix?: string; className?: string }) {
  const now = useNowMs() || Date.now();
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const remaining = Math.max(0, Math.floor((next.getTime() - now) / 1000));
  const hours = Math.floor(remaining / 3_600);
  const minutes = Math.floor((remaining % 3_600) / 60);
  const seconds = remaining % 60;
  // The reset is midnight UTC, which is rarely midnight where the user is.
  // Spell the local clock time out on hover so "6h 12m" is not a mystery.
  const localTime = next.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <span className={className} suppressHydrationWarning title={`Resets at ${localTime} your time (midnight UTC)`}>
      {prefix} {hours}h {two(minutes)}m {two(seconds)}s
    </span>
  );
}

/**
 * A timestamp that keeps counting: "12s ago", "1m 06s ago", "2h 04m ago",
 * or "in 3m 20s" for a future time — without a page reload.
 */
export function LiveTime({
  iso,
  className,
  prefix,
  suffix,
}: {
  iso: string | Date | null | undefined;
  className?: string;
  prefix?: string;
  suffix?: string;
}) {
  const now = useNowMs();
  const fallback =
    typeof iso === 'string' ? Date.parse(iso) : iso instanceof Date ? iso.getTime() : Date.now();
  const label = formatElapsed(iso, now || fallback);
  return (
    <span className={className} suppressHydrationWarning>
      {prefix}
      {label}
      {suffix}
    </span>
  );
}
