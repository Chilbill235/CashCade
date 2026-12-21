'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Clock, RefreshCw, ShieldHalf, Wrench } from '@/components/icons';
import type { MaintenanceSettings } from '@/lib/maintenance';
import { formatDateTime } from '@/lib/format';
import { BrandMark } from '@/components/brand-mark';

type MaintenanceStatus = MaintenanceSettings & {
  bypass: boolean;
  canManage: boolean;
  authenticated: boolean;
};

function remainingParts(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function TimeBox({ value, label, accent = false }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className="time-box">
      <p
        suppressHydrationWarning
        className={`num text-[1.65rem] font-semibold leading-none tabular-nums sm:text-3xl ${
          accent ? 'text-mint-300' : 'text-white'
        }`}
      >
        {String(value).padStart(2, '0')}
      </p>
      <p className="mt-1.5 text-[8.5px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:text-[9px]">
        {label}
      </p>
    </div>
  );
}

function StatusBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="mx-aurora absolute -left-28 top-[-8rem] h-96 w-96 rounded-full bg-mint-400/[0.14] blur-3xl" />
      <span className="mx-aurora-rev absolute -right-24 bottom-[-8rem] h-[26rem] w-[26rem] rounded-full bg-plum-500/[0.18] blur-3xl" />
      <span className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2">
        <span className="mx-ring-outer absolute inset-0 rounded-full border border-dashed border-white/[0.045]" />
      </span>
      <span className="absolute left-1/2 top-1/2 h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2">
        <span className="mx-ring-inner absolute inset-0 rounded-full border border-white/[0.025]" />
      </span>
      <span className="absolute inset-0 bg-[radial-gradient(55%_40%_at_50%_0%,rgba(255,255,255,0.045),transparent_70%)]" />
    </div>
  );
}

/** Branded boot loader shown only while the first status check is slow. */
export function MaintenanceLoading({ label = 'Checking site status' }: { label?: string }) {
  return (
    <div className="mx-boot" role="status" aria-live="polite">
      <div className="mx-boot-ring">
        <i />
        <i />
        <span className="grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/15 to-plum-500/15 text-mint-300 shadow-[0_0_50px_-14px_rgba(78,242,192,0.7)]">
          <BrandMark className="h-8 w-8" />
        </span>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="mt-1 text-[11px] text-slate-500">Connecting to Cashcade — this only takes a moment.</p>
      </div>
      <div className="mx-boot-bar">
        <span />
      </div>
    </div>
  );
}

export function MaintenanceScreen({
  settings,
  staff = false,
  onExpire,
}: {
  settings: MaintenanceSettings;
  staff?: boolean;
  onExpire?: () => void;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    // One timer drives both the countdown and the seconds float, so the page
    // never drifts and the numbers change every second.
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining =
    settings.endsAt && now !== null ? Math.max(0, new Date(settings.endsAt).getTime() - now) : null;
  const parts = remaining !== null ? remainingParts(remaining) : null;

  // When the countdown reaches zero the server lifts maintenance on the next
  // status read. Ask the gate to re-check and drop the overlay in place — no
  // page reload and no lost scroll/forms on the page underneath.
  useEffect(() => {
    if (!settings.enabled || !settings.endsAt || remaining !== 0) return;
    const timer = window.setTimeout(() => {
      if (onExpire) onExpire();
      else window.location.reload();
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [remaining, settings.endsAt, settings.enabled, onExpire]);

  if (!settings.enabled) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
        <StatusBackdrop />
        <div className="mx-card-in relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-mint-400/20 bg-ink-900/92 p-6 text-center shadow-[0_40px_120px_-40px_rgba(0,0,0,1)] backdrop-blur-xl sm:p-8">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-mint-400 via-emerald-400 to-plum-400" />
          <span className="mx-ping-ring relative mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
            <ShieldHalf className="h-7 w-7" />
          </span>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-mint-300">All systems online</p>
          <h1 className="h-display mt-2 text-2xl font-semibold text-white sm:text-3xl">Cashcade is running normally</h1>
          <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-slate-400">
            Maintenance mode is off. Offers, rewards and payouts are available again.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={staff ? '/dashboard' : '/login'} className="btn-primary btn-sm">
              {staff ? 'Open dashboard' : 'Sign in'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/" className="btn-ghost btn-sm">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <StatusBackdrop />

      <div
        className={`mx-card-in relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-white/[0.09] bg-ink-900/95 shadow-[0_40px_120px_-40px_rgba(0,0,0,1)] backdrop-blur-xl ${
          remaining === 0 ? 'mx-fade-out' : ''
        }`}
      >
        <div aria-hidden="true" className="h-1 w-full bg-gradient-to-r from-mint-400 via-gold to-plum-400" />
        <div className="p-5 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-gold sm:text-[10px]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold/60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-gold" />
              </span>
              Maintenance in progress
            </span>
            <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <BrandMark className="h-6 w-6" />
              Cashcade
            </span>
          </div>

          <div className="mt-7 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <span className="mx-ping-ring relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.18] to-plum-500/[0.15] text-mint-300 shadow-[0_0_50px_-16px_rgba(78,242,192,0.8)]">
              <Wrench className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <h1 className="h-display text-[1.7rem] font-semibold leading-tight text-white sm:text-4xl">
                {settings.title}
              </h1>
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-400">{settings.message}</p>
            </div>
          </div>

          {parts ? (
            <div className="mt-7 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-mint-300" />
                  We plan to be back in
                </p>
                <span className="inline-flex items-center gap-1.5 text-[9.5px] font-medium uppercase tracking-[0.14em] text-mint-300/80">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400/60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
                  </span>
                  Live
                </span>
              </div>
              <div className="mt-3 flex gap-1.5 sm:gap-2.5">
                {parts.days > 0 && <TimeBox value={parts.days} label={parts.days === 1 ? 'Day' : 'Days'} />}
                <TimeBox value={parts.hours} label="Hours" />
                <TimeBox value={parts.minutes} label="Minutes" />
                <TimeBox value={parts.seconds} label="Seconds" accent />
              </div>
              {remaining !== null && settings.endsAt && (
                <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="mx-scan h-full w-full rounded-full bg-gradient-to-r from-mint-400/70 via-gold/70 to-plum-400/70" />
                </div>
              )}
              <p suppressHydrationWarning className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
                {remaining === 0
                  ? 'The maintenance window has ended. Reopening the site automatically…'
                  : `Ends at ${formatDateTime(settings.endsAt!)}. This page checks every few seconds and reopens the site by itself when the timer finishes.`}
              </p>
            </div>
          ) : (
            <div className="mt-7 flex items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-slate-500 sm:p-4">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              We are still working on the upgrade and do not have an exact end time yet. Keep this page open — it
              checks automatically and reopens the moment the site is ready.
            </div>
          )}

          <div className="mx-scan mt-6 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-mint-400/50 via-plum-400/50 to-gold/50" />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
            <p className="max-w-xs text-[11px] leading-relaxed text-slate-600">
              {settings.allowStaff
                ? 'Owners and senior moderators can still sign in while maintenance is on.'
                : 'Only the site owner can sign in while maintenance is on.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {onExpire && (
                <button type="button" onClick={onExpire} className="btn-ghost btn-sm">
                  <RefreshCw className="h-3.5 w-3.5" /> Check now
                </button>
              )}
              {staff ? (
                <Link href="/dashboard" className="btn-ghost btn-sm">
                  Back to dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link href="/login?next=/dashboard" className="btn-ghost btn-sm">
                  <ShieldHalf className="h-3.5 w-3.5" /> Staff sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);
  const [slow, setSlow] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/maintenance', { cache: 'no-store' });
      if (!response.ok) return;
      const data = (await response.json()) as MaintenanceStatus;
      setStatus(data);
    } catch {
      /* offline: keep the last known state */
    }
  }, []);

  useEffect(() => {
    let stopped = false;
    const run = async () => {
      try {
        const response = await fetch('/api/maintenance', { cache: 'no-store' });
        if (!response.ok || stopped) return;
        const data = (await response.json()) as MaintenanceStatus;
        if (!stopped) setStatus(data);
      } catch {
        /* offline: keep the last known state */
      }
    };
    void run();
    // Live for everyone, including signed-out visitors who have no SSE stream.
    // A 3s status read is tiny and makes an admin toggle land almost at once;
    // signed-in tabs also get the instant SSE push through live-provider.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void run();
    }, 3_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    const onChanged = () => void run();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);
    window.addEventListener('cashcade:maintenance-changed', onChanged);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
      window.removeEventListener('cashcade:maintenance-changed', onChanged);
    };
  }, []);

  // Only show the boot loader when the first status read is slow. Fast loads
  // never flash a loader on top of the site.
  useEffect(() => {
    if (status) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 180);
    return () => window.clearTimeout(timer);
  }, [status]);

  // Keep the sign-in and approval pages reachable during maintenance so staff
  // can actually sign in.
  const publicPath =
    pathname === '/maintenance' ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/approve');
  const covered = Boolean(status?.enabled && !status.bypass && !publicPath);
  const staffPill = Boolean(status?.enabled && status.bypass && status.canManage && !publicPath);

  // Re-check the exact moment a scheduled window ends, in place. No reload:
  // the server lifts the flag on read and the overlay disappears on its own.
  useEffect(() => {
    if (!status?.enabled || !status.endsAt) return;
    const end = Date.parse(status.endsAt);
    if (!Number.isFinite(end)) return;
    const delay = Math.max(0, end - Date.now());
    const timer = window.setTimeout(() => void load(), delay + 600);
    return () => window.clearTimeout(timer);
  }, [status?.enabled, status?.endsAt, load]);

  useEffect(() => {
    if (!covered) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [covered]);

  return (
    <>
      {children}
      {!status && slow && <MaintenanceLoading />}
      {covered && status && (
        <div className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain bg-ink-950">
          <MaintenanceScreen settings={status} onExpire={() => void load()} />
        </div>
      )}
      {staffPill && (
        <Link
          href="/dashboard/admin/maintenance"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] right-4 z-[130] inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-ink-900/95 px-3 py-1.5 text-[10px] font-semibold text-gold shadow-[0_16px_40px_-18px_rgba(0,0,0,0.95)] transition hover:border-gold/50 hover:bg-gold/10 lg:bottom-5"
        >
          <Wrench className="h-3.5 w-3.5" /> Maintenance ON
        </Link>
      )}
    </>
  );
}
