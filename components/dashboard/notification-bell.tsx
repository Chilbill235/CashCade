'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, ChevronRight, Sparkles, Trash2, X } from '@/components/icons';
import { Loader2, Share, Smartphone } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { enablePush } from '@/lib/push-client';
import { NotificationRow } from '@/components/dashboard/notification-row';
import type { NotificationView } from '@/lib/types';

type Filter = 'all' | 'payouts' | 'alerts' | 'support';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'payouts', label: 'Payouts' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'support', label: 'Support' },
];

function categoryFor(notification: NotificationView): Filter {
  const text = `${notification.type} ${notification.title}`.toLowerCase();
  if (/cashout|payout|withdraw|payment/.test(text)) return 'payouts';
  if (/support|ticket|reply|message/.test(text)) return 'support';
  if (/alert|security|login|warning|system|freeze|ban/.test(text)) return 'alerts';
  return 'alerts';
}

export function NotificationBell() {
  const { snapshot, refresh, toast } = useLive();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [permission, setPermission] = useState<string | null>(null);
  const [pwaTip, setPwaTip] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [clearing, setClearing] = useState(false);
  const notifications = snapshot.notifications ?? [];
  // Single source of truth: the bell badge, the sheet subtitle and every
  // filter pill all count from the same fetched list, so the numbers match.
  const unread = useMemo(() => notifications.filter((item) => !item.readAt).length, [notifications]);
  const totalUnread = snapshot.stats.unread;
  const hasMoreUnread = totalUnread > unread;

  useEffect(() => {
    setMounted(true);
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setPwaTip(ios && !standalone);
    const onSynced = () => {
      if (typeof Notification !== 'undefined') setPermission(Notification.permission);
    };
    window.addEventListener('cashcade:push-synced', onSynced);
    return () => window.removeEventListener('cashcade:push-synced', onSynced);
  }, []);

  useEffect(() => {
    if (open && typeof Notification !== 'undefined') setPermission(Notification.permission);
    if (open) panelRef.current?.focus();
  }, [open]);

  async function requestPush() {
    setPushBusy(true);
    try {
      const result = await enablePush();
      if (typeof Notification !== 'undefined') setPermission(Notification.permission);
      toast(result.message, result.ok ? 'success' : 'error');
      if (result.ok) await refresh();
    } finally {
      setPushBusy(false);
    }
  }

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

  // Do not lock body scroll here: setting overflow hidden on body resets the
  // scroll position and un-sticks the header on iOS Safari when the panel
  // opens. The panel handles its own scroll with overscroll-contain instead.

  const visible = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((item) => categoryFor(item) === filter)),
    [filter, notifications],
  );

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: notifications.length, payouts: 0, alerts: 0, support: 0 };
    for (const item of notifications) out[categoryFor(item)] += 1;
    return out;
  }, [notifications]);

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
              className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-md sm:hidden"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
            />
            <div
              ref={panelRef}
              tabIndex={-1}
              data-notification-panel
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
              className="fixed inset-x-0 bottom-0 z-[72] flex max-h-[min(84dvh,36rem)] flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#0B0E14]/98 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-30px_80px_-30px_rgba(0,0,0,1)] outline-none backdrop-blur-2xl animate-sheet-up sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[calc(env(safe-area-inset-top)_+_4.5rem)] sm:max-h-[min(84vh,34rem)] sm:w-[min(94vw,430px)] sm:animate-pop-in sm:rounded-2xl sm:border sm:border-white/[0.11] sm:pb-0 sm:shadow-[0_28px_72px_rgba(0,0,0,0.92)]"
            >
              <div className="sheet-handle mx-auto mt-2 shrink-0 sm:hidden" />
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
                    <Bell className="h-4 w-4" />
                    {unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Notification center</p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      {unread > 0 ? `${unread} unread · updates live` : 'You are all caught up'}
                      {hasMoreUnread ? ` · ${totalUnread} total, latest ${notifications.length} shown` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={markAll}
                    disabled={unread === 0}
                    className="inline-flex h-9 min-h-[36px] items-center justify-center gap-1 rounded-lg px-2.5 text-[10px] font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] disabled:opacity-40"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Mark all read
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    disabled={clearing || notifications.length === 0}
                    className="inline-flex h-9 min-h-[36px] items-center justify-center gap-1 rounded-lg px-2.5 text-[10px] font-medium text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] disabled:opacity-40"
                    aria-label="Clear all notifications"
                    title="Delete all notifications"
                  >
                    <Trash2 className="h-3 w-3" />
                    {clearing ? 'Clearing…' : 'Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="grid h-9 min-h-[36px] w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] sm:hidden"
                    aria-label="Close notifications"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2 no-scrollbar">
                {FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    aria-pressed={filter === item.key}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                      filter === item.key
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                        : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {item.label}
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] tabular-nums">{counts[item.key]}</span>
                  </button>
                ))}
              </div>

              {(pwaTip || permission === 'default' || permission === 'denied') && (
                <div className="shrink-0 border-b border-white/[0.06] px-3.5 py-2.5">
                  {pwaTip ? (
                    <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-slate-400">
                      <Share className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span>
                        <span className="font-semibold text-slate-200">Using iPhone or iPad?</span> Tap Share → Add to
                        Home Screen to unlock instant lock-screen push alerts &amp; 1-tap login approvals.
                      </span>
                    </p>
                  ) : permission === 'default' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                        <Smartphone className="h-3.5 w-3.5 text-emerald-300" /> Push alerts are not enabled on this device yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => void requestPush()}
                        disabled={pushBusy}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-[11px] font-extrabold text-[#04130D] transition hover:brightness-110 disabled:opacity-60"
                      >
                        {pushBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                        Enable Push Notifications
                      </button>
                    </div>
                  ) : (
                    <p className="text-[10.5px] leading-relaxed text-amber-300/90">
                      Push is blocked in your browser or iOS Settings → Notifications. Allow notifications for this app
                      to receive lock-screen alerts.
                    </p>
                  )}
                </div>
              )}

              <div className="min-h-0 flex-1 divide-y divide-white/[0.05] overflow-y-auto overscroll-contain">
                {notifications.length === 0 ? (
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
                ) : visible.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[11px] text-slate-500">No notifications in this category.</p>
                ) : (
                  visible.map((notification) => (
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
                className="flex shrink-0 items-center justify-center gap-1 border-t border-white/[0.07] px-4 py-3 text-[11px] font-semibold text-emerald-300 transition hover:bg-white/[0.04]"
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
        className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0E1117] text-slate-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition-all duration-150 hover:border-white/[0.16] hover:bg-[#151A24] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.97]"
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none tabular-nums text-white shadow-[0_0_10px_rgba(244,63,94,0.6)] ring-2 ring-[#07080C]"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {panel}
    </div>
  );
}
