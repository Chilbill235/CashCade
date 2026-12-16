'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ShieldCheck, X } from '@/components/icons';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { LiveTime } from '@/components/ui/live-time';

type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
};

function secondsLeft(expiresAt: string, now: number): number {
  const ms = Date.parse(expiresAt) - now;
  return Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 1000) : 0;
}

function clock(total: number): string {
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
}

/**
 * A sign-in on another device is the one event that has to interrupt whatever
 * the signed-in user is doing. It shows up as a centred dialog (not a strip
 * swallowed by the page), refreshes on the live `cashcade:approval` event, and
 * polls slowly as a fallback. Dismissing it leaves a compact banner behind.
 */
export function ApprovalBanner() {
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);
  // Starts at 0 so server and client render the same countdown state.
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/approvals', { cache: 'no-store' });
      const data = response.ok ? await response.json() : null;
      if (data) setApprovals(data.approvals ?? []);
    } catch {
      /* keep the last known state */
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      if (!active) return;
      await load();
      if (active) timer = setTimeout(tick, 8_000);
    }

    const onApproval = () => void load();
    // Another device already decided this request: drop it here on the spot (the
    // event carries the id) and refetch so nothing decided lingers.
    const onResolved = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (id) setApprovals((prev) => prev.filter((item) => item.id !== id));
      void load();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };

    void tick();
    window.addEventListener('cashcade:approval', onApproval);
    window.addEventListener('cashcade:approval-resolved', onResolved);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('cashcade:approval', onApproval);
      window.removeEventListener('cashcade:approval-resolved', onResolved);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);

  const newest = approvals[0];
  const modalOpen = Boolean(newest) && !dismissed.includes(newest.id);

  // Countdown + scroll lock only while the dialog is up.
  useEffect(() => {
    if (!modalOpen) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDismissed((prev) => [...prev, newest!.id]);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
    // `newest.id` is the identity that matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, newest?.id]);

  const resolved = (id: string) => {
    // The decision is already stored server-side, so the prompt goes away now
    // instead of lingering until the next 20s poll (which is what made a decided
    // request look like it was still waiting). The approval sheet keeps its own
    // confirmation, so nothing "disappears" without feedback.
    setApprovals((prev) => prev.filter((item) => item.id !== id));
    setDismissed((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(() => void load(), 1_200);
  };

  // An expired request can never be approved; take it off the screen on its own
  // rather than leaving a dead Approve button up for the poll interval.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setApprovals((prev) => prev.filter((item) => Date.parse(item.expiresAt) > Date.now()));
    }, 5_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!approvals.length) return null;

  const total = newest ? Math.max(1, Math.round((Date.parse(newest.expiresAt) - Date.parse(newest.createdAt)) / 1000)) : 600;
  const left = newest ? secondsLeft(newest.expiresAt, now) : 0;
  const percent = Math.max(0, Math.min(100, (left / total) * 100));

  const dialog =
    mounted && modalOpen && newest
      ? createPortal(
          // `mt-auto` keeps the phone sheet bottom-aligned, but collapses to 0
          // when the card is taller than the screen, so the top of a tall card
          // is never clipped above the scroll area.
          <div className="fixed inset-0 z-[95] flex justify-center overflow-y-auto overscroll-contain bg-ink-950/80 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="approval-title"
              className="mt-auto w-full max-w-md animate-pop-in rounded-[26px] border border-gold/25 bg-ink-900/95 p-5 text-center shadow-[0_50px_140px_-50px_rgba(0,0,0,0.95)] sm:my-auto sm:p-6"
            >
              <div className="flex items-start justify-between">
                <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-gold/10 text-gold">
                  <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-2xl border border-gold/30" />
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <button
                  type="button"
                  onClick={() => setDismissed((prev) => [...prev, newest.id])}
                  aria-label="Remind me later"
                  className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200 active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/80">
                Sign-in approval
              </p>
              <h2 id="approval-title" className="mt-1 text-xl font-semibold text-white">
                Approve this sign-in?
              </h2>
              <p className="mt-2 text-[12.5px] leading-relaxed text-slate-400">
                <span className="font-medium text-slate-200">{newest.label}</span> wants to sign in as you from your
                network. Approve only if that is your device.
              </p>

              <dl className="mt-4 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.02] text-left text-[11px]">
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 text-slate-500">Device</dt>
                  <dd className="truncate text-right text-slate-200">{newest.label}</dd>
                </div>
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 text-slate-500">Network</dt>
                  <dd className="truncate text-right font-mono text-[10px] text-slate-200">
                    {newest.ip ?? 'unknown'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 text-slate-500">Requested</dt>
                  <dd className="text-right text-slate-200">
                    <LiveTime iso={newest.createdAt} />
                  </dd>
                </div>
              </dl>

              <div className="mt-4">
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-gold/80 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-1 flex items-center justify-between text-[10px] text-slate-600">
                  <span>Expires in {clock(left)}</span>
                  <span>{approvals.length > 1 ? `${approvals.length} requests waiting` : 'Locked until you decide'}</span>
                </p>
              </div>

              <div className="mt-4">
                <ApprovalActions approvalId={newest.id} onResolved={() => resolved(newest.id)} />
              </div>

              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setDismissed((prev) => [...prev, newest.id])}
                  className="text-[11px] text-slate-500 transition hover:text-slate-300"
                >
                  Remind me later
                </button>
                <Link
                  href="/dashboard/security"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-gold/90 transition hover:text-gold"
                >
                  Security center
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {dialog}
      {newest && (
        <div className="flex flex-col gap-3 rounded-2xl border border-gold/25 bg-gold/[0.07] px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gold">
                {approvals.length === 1 ? 'Sign-in waiting for approval' : `${approvals.length} sign-ins waiting`}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {newest.label} · {newest.ip ?? 'unknown ip'} · requested <LiveTime iso={newest.createdAt} />
              </p>
            </div>
          </div>
          <div className="sm:ml-auto">
            <ApprovalActions approvalId={newest.id} compact onResolved={() => resolved(newest.id)} />
          </div>
          <button
            type="button"
            onClick={() => setDismissed((prev) => prev.filter((id) => id !== newest.id))}
            className="text-[11px] font-medium text-gold/90 hover:underline"
          >
            Open
          </button>
        </div>
      )}
    </>
  );
}
