'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Sparkles, Trash2 } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { relativeTime } from '@/lib/format';

const TYPE_STYLES: Record<string, string> = {
  login: 'bg-plum-500/15 text-plum-300',
  cashout: 'bg-mint-400/15 text-mint-300',
  offer: 'bg-sky-400/15 text-sky-300',
  bonus: 'bg-gold/15 text-gold',
  system: 'bg-white/[0.06] text-slate-300',
  marketing: 'bg-white/[0.06] text-slate-300',
};

export function NotificationBell() {
  const { snapshot, refresh } = useLive();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const [clearing, setClearing] = useState(false);
  const unread = snapshot.stats.unread;

  useEffect(() => {
    function onClick(event: MouseEvent) {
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

      {open && (
        <button
          type="button"
          className="fixed inset-0 z-[54] bg-ink-950/65 backdrop-blur-sm sm:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close notifications"
        />
      )}
      {open && (
        <div className="fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-[56] mx-auto w-[min(92vw,24rem)] animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)] ring-1 ring-black/40 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:mx-0 sm:w-[min(92vw,22rem)]">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-white">Notifications</p>
              {unread > 0 && (
                <span className="rounded-full bg-mint-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-mint-300">
                  {unread} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={markAll}
                disabled={unread === 0}
                className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-mint-300 disabled:opacity-40"
              >
                <CheckCheck className="h-3 w-3" />
                Mark read
              </button>
              <button
                type="button"
                onClick={clearAll}
                disabled={clearing || snapshot.notifications.length === 0}
                className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-coral disabled:opacity-40"
                aria-label="Clear all notifications"
                title="Delete all notifications"
              >
                <Trash2 className="h-3 w-3" />
                {clearing ? 'Clearing…' : 'Clear'}
              </button>
            </div>
          </div>

          <div className="max-h-[min(64dvh,20rem)] overflow-y-auto overscroll-contain">
            {snapshot.notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Sparkles className="mx-auto h-5 w-5 text-slate-600" />
                <p className="mt-2 text-xs text-slate-400">Nothing yet — complete an offer to start the cascade.</p>
              </div>
            ) : (
              snapshot.notifications.map((notification) => {
                const content = (
                  <div
                    className={`flex gap-3 border-b border-white/[0.05] px-4 py-3 transition last:border-0 hover:bg-white/[0.04] ${
                      notification.readAt ? 'opacity-60' : ''
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs ${
                        TYPE_STYLES[notification.type] ?? TYPE_STYLES.system
                      }`}
                    >
                      {notification.icon ?? notification.type.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">{notification.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">{notification.body}</p>
                      <p suppressHydrationWarning className="mt-1 text-[10px] text-slate-500">
                        {relativeTime(notification.createdAt)}
                      </p>
                    </div>
                    {!notification.readAt && <span className="ml-auto mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" />}
                  </div>
                );
                return notification.url ? (
                  <Link key={notification.id} href={notification.url} onClick={() => setOpen(false)}>
                    {content}
                  </Link>
                ) : (
                  <div key={notification.id}>{content}</div>
                );
              })
            )}
          </div>

          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-white/[0.08] px-4 py-2.5 text-center text-[11px] font-medium text-mint-300 transition hover:bg-white/[0.04]"
          >
            Open notification center
          </Link>
        </div>
      )}
    </div>
  );
}
