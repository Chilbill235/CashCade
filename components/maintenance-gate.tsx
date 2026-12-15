'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Clock, ShieldHalf, Wrench } from 'lucide-react';
import type { MaintenanceSettings } from '@/lib/maintenance';
import { formatDateTime } from '@/lib/format';

type MaintenanceStatus = MaintenanceSettings & {
  bypass: boolean;
  canManage: boolean;
  authenticated: boolean;
};

function remainingParts(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function TimeBox({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-[4.2rem] rounded-2xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
      <p className="num text-2xl font-semibold leading-none text-white">{String(value).padStart(2, '0')}</p>
      <p className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
    </div>
  );
}

export function MaintenanceScreen({
  settings,
  staff = false,
}: {
  settings: MaintenanceSettings;
  staff?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    if (!settings.endsAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [settings.endsAt]);

  const remaining =
    settings.endsAt && now !== null ? Math.max(0, new Date(settings.endsAt).getTime() - now) : null;
  const parts = remaining !== null ? remainingParts(remaining) : null;

  // When the countdown reaches zero the server flips maintenance off. Reload
  // shortly after so the visitor lands on the live site instead of a dead 00:00.
  useEffect(() => {
    if (!settings.endsAt || remaining !== 0) return;
    const timer = window.setTimeout(() => window.location.reload(), 1800);
    return () => window.clearTimeout(timer);
  }, [remaining, settings.endsAt]);

  if (!settings.enabled) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute -left-24 top-[-6rem] h-72 w-72 rounded-full bg-mint-400/15 blur-3xl" />
          <span className="absolute -right-24 bottom-[-8rem] h-80 w-80 rounded-full bg-plum-500/15 blur-3xl" />
        </div>
        <div className="relative w-full max-w-lg rounded-3xl border border-mint-400/20 bg-ink-900/90 p-6 text-center shadow-[0_30px_90px_-32px_rgba(0,0,0,0.95)] sm:p-8">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
            <ShieldHalf className="h-7 w-7" />
          </span>
          <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-mint-300">All systems online</p>
          <h1 className="h-display mt-2 text-2xl font-semibold text-white sm:text-3xl">Cashcade is running normally</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
            Maintenance mode is off. Offers, rewards and payouts are available.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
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
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute -left-28 top-[-8rem] h-96 w-96 rounded-full bg-mint-400/[0.14] blur-3xl" />
        <span className="absolute -right-24 bottom-[-8rem] h-[26rem] w-[26rem] rounded-full bg-plum-500/[0.18] blur-3xl" />
        <span className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.025]" />
        <span className="absolute left-1/2 top-1/2 h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.018]" />
      </div>

      <div className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-white/[0.09] bg-ink-900/95 shadow-[0_40px_120px_-40px_rgba(0,0,0,1)]">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-mint-400 via-gold to-plum-400"
        />
        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold/60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-gold" />
              </span>
              Maintenance in progress
            </span>
            <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
              <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-mint-300 to-mint-500 font-display text-[11px] font-bold text-ink-950">
                C
              </span>
              Cashcade
            </span>
          </div>

          <div className="mt-7 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-mint-400/25 bg-gradient-to-br from-mint-400/[0.18] to-plum-500/[0.15] text-mint-300 shadow-[0_0_50px_-16px_rgba(78,242,192,0.8)]">
              <span className="absolute inset-0 animate-pulse rounded-2xl border border-mint-400/20" aria-hidden="true" />
              <Wrench className="relative h-7 w-7" />
            </span>
            <div className="min-w-0">
              <h1 className="h-display text-2xl font-semibold leading-tight text-white sm:text-4xl">
                {settings.title}
              </h1>
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-400">{settings.message}</p>
            </div>
          </div>

          {parts ? (
            <div className="mt-7 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 sm:p-4">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                <Clock className="h-3.5 w-3.5 text-mint-300" />
                We plan to be back in
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <TimeBox value={parts.hours} label="Hours" />
                <TimeBox value={parts.minutes} label="Minutes" />
                <TimeBox value={parts.seconds} label="Seconds" />
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500">
                {remaining === 0
                  ? 'The maintenance window has ended. Refreshing to check the live site…'
                  : `Ends at ${formatDateTime(settings.endsAt)}. This page checks automatically and reopens the site when the timer finishes.`}
              </p>
            </div>
          ) : (
            <div className="mt-7 flex items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-slate-500 sm:p-4">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              We are still working on the upgrade. No exact end time is set yet. Keep this page open — it checks
              automatically and returns the moment the site is ready.
            </div>
          )}

          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="shimmer h-full w-full rounded-full opacity-80" />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
            <p className="max-w-xs text-[11px] leading-relaxed text-slate-600">
              {settings.allowStaff
                ? 'Owners and senior moderators can still sign in while maintenance is on.'
                : 'Only the site owner can sign in while maintenance is on.'}
            </p>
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
  );
}

export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);

  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const response = await fetch('/api/maintenance', { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json()) as MaintenanceStatus;
        if (!stopped) setStatus(data);
      } catch {
        /* offline: keep the last known state */
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const onChanged = () => void load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('cashcade:maintenance-changed', onChanged);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('cashcade:maintenance-changed', onChanged);
    };
  }, []);

  // Keep the sign-in and approval pages reachable during maintenance so staff
  // can actually sign in. Covering /login was why "Staff sign in" only ever
  // bounced back to the maintenance screen.
  const publicPath =
    pathname === '/maintenance' ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/approve');
  const covered = Boolean(status?.enabled && !status.bypass && !publicPath);
  const staffPill = Boolean(status?.enabled && status.bypass && status.canManage && !publicPath);

  // Re-check the exact moment a scheduled window ends, without waiting for the
  // 15s poll or a manual refresh.
  useEffect(() => {
    if (!status?.enabled || !status.endsAt) return;
    const end = Date.parse(status.endsAt);
    if (!Number.isFinite(end)) return;
    const delay = end - Date.now();
    if (delay <= 0) {
      window.location.reload();
      return;
    }
    const timer = window.setTimeout(() => window.location.reload(), delay + 700);
    return () => window.clearTimeout(timer);
  }, [status?.enabled, status?.endsAt]);

  useEffect(() => {
    if (!covered) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [covered]);

  return (
    <>
      {children}
      {covered && status && (
        <div className="fixed inset-0 z-[200] overflow-y-auto bg-ink-950">
          <MaintenanceScreen settings={status} />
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
