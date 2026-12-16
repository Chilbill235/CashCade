'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, ChevronRight, Sparkles, Trash2, X } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { NotificationRow } from '@/components/dashboard/notification-row';

export function NotificationBell() {
  const { snapshot, refresh } = useLive();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const [clearing, setClearing] = useState(false);
  const unread = snapshot.stats.unread;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      // The panel is portalled to the body (Safari positions fixed elements
      // inside the blurred sticky header incorrectly), so it is outside this
      // container. Ignore clicks inside the panel itself.
      if (target?.closest('[data-notification-panel]')) return;
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Keep the page behind the open sheet still on phones.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  async function markAll() {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ all: true }),
    }).catch(() => undefined);
    await refresh();
  }

  async function clearAll() {
    setClearing(true);
    try {
      await fetch('/api/notifications', { method: 'DELETE' }).catch(() => undefined);
      await refresh();
    } finally {
      setClearing(false);
    }
  }

  const panel =
    open && mounted
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-[70] bg-ink-950/65 backdrop-blur-sm sm:hidden"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
            />
            <div
              data-notification-panel
              role="dialog"
              aria-label="Notifications"
              className="fixed inset-x-0 bottom-0 z-[72] flex max-h-[min(82dvh,34rem)] flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-ink-900 pb-[env(safe-area-inset-bottom)] shadow-[0_-30px_80px_-30px_rgba(0,0,0,1)] animate-sheet-up sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[4.5rem] sm:max-h-[min(70vh,26rem)] sm:w-[min(92vw,24rem)] sm:animate-pop-in sm:rounded-2xl sm:border sm:pb-0 sm:shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)] sm:ring-1 sm:ring-black/40"
            >
              <div className="sheet-handle mx-auto mt-2 shrink-0 sm:hidden" />
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Notifications</p>
                    <p className="text-[10px] text-slate-500">
                      {unread > 0 ? `${unread} unread · updates live` : 'You are all caught up'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={markAll}
                    disabled={unread === 0}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-mint-300 disabled:opacity-40"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Read
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    disabled={clearing || snapshot.notifications.length === 0}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium text-slate-400 transition hover:bg-coral/10 hover:text-coral disabled:opacity-40"
                    aria-label="Clear all notifications"
                    title="Delete all notifications"
                  >
                    <Trash2 className="h-3 w-3" />
                    {clearing ? 'Clearing…' : 'Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white sm:hidden"
                    aria-label="Close notifications"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 divide-y divide-white/[0.05] overflow-y-auto overscroll-contain">
                {snapshot.notifications.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <span className="mx-auto grid h-10 w-10 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <p className="mt-2 text-xs font-medium text-slate-300">No notifications yet</p>
                    <p className="mx-auto mt-1 max-w-[16rem] text-[11px] leading-relaxed text-slate-600">
                      Offer credits, payouts and security alerts appear here automatically.
                    </p>
                    <Link href="/dashboard/offers" onClick={() => setOpen(false)} className="btn-ghost btn-sm mt-3">
                      Browse offers
                    </Link>
                  </div>
                ) : (
                  snapshot.notifications.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      compact
                      onOpen={() => setOpen(false)}
                    />
                  ))
                )}
              </div>

              <Link
                href="/dashboard/notifications"
                onClick={() => setOpen(false)}
                className="flex shrink-0 items-center justify-center gap-1 border-t border-white/[0.08] px-4 py-3 text-[11px] font-semibold text-mint-300 transition hover:bg-white/[0.04]"
              >
                Open notification center
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="relative" ref={container}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-white/20 hover:text-white"
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-mint-400 px-1 text-[10px] font-bold text-ink-950">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {panel}
    </div>
  );
}
