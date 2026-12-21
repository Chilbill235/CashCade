'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, ChevronRight, Sparkles, Trash2, X } from '@/components/icons';
import { Inbox, Loader2, Share, Smartphone } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { enablePush } from '@/lib/push-client';
import { NotificationRow } from '@/components/dashboard/notification-row';
import { notificationCategory } from '@/lib/notification-ui';
import type { NotificationView } from '@/lib/types';

type Filter = 'all' | 'payouts' | 'alerts' | 'support';

const FILTERS: Array<{ key: Filter; label: string; emptyLabel: string }> = [
  { key: 'all', label: 'All', emptyLabel: 'notifications' },
  { key: 'payouts', label: 'Payouts', emptyLabel: 'payout notifications' },
  { key: 'alerts', label: 'Alerts', emptyLabel: 'alerts' },
  { key: 'support', label: 'Support', emptyLabel: 'support notifications' },
];

/** Maps the shared notification category onto one of the four inbox tabs. */
function bucketFor(notification: NotificationView): Exclude<Filter, 'all'> {
  const category = notificationCategory({
    type: notification.type,
    title: notification.title,
    url: notification.url,
    approvalId: notification.approvalId,
  });
  if (category === 'payout') return 'payouts';
  if (category === 'support') return 'support';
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
  const [marking, setMarking] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  // The live snapshot carries only the newest few rows. While the panel is
  // open we fetch the fuller list directly so counts, filters and actions are
  // always accurate and updated in real time.
  const [liveList, setLiveList] = useState<NotificationView[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const notifications = liveList ?? snapshot.notifications ?? [];

  const loadList = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/notifications?limit=30', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json().catch(() => null);
      if (data && Array.isArray(data.notifications)) setLiveList(data.notifications as NotificationView[]);
    } catch {
      /* keep the last list on network errors */
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Single derived selector: the bell badge, the sheet subtitle, bulk action
  // states and every filter pill all read from the same numbers, so they can
  // never contradict each other.
  const derivedUnread = useMemo(() => notifications.filter((item) => !item.readAt).length, [notifications]);
  const totalUnread = snapshot.stats.unread ?? 0;
  const unreadCount = Math.max(derivedUnread, totalUnread);
  const hasMoreUnread = totalUnread > derivedUnread;
  const totalCount = notifications.length;

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: totalCount, payouts: 0, alerts: 0, support: 0 };
    for (const item of notifications) out[bucketFor(item)] += 1;
    return out;
  }, [notifications, totalCount]);

  const countsUnread = useMemo(() => {
    const out: Record<Filter, number> = { all: 0, payouts: 0, alerts: 0, support: 0 };
    for (const item of notifications) {
      if (item.readAt) continue;
      out.all += 1;
      out[bucketFor(item)] += 1;
    }
    return out;
  }, [notifications]);

  const visible = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((item) => bucketFor(item) === filter)),
    [filter, notifications],
  );

  const subtitle =
    unreadCount > 0
      ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}${
          hasMoreUnread ? ` · latest ${totalCount} shown` : ''
        }`
      : totalCount === 0
        ? 'No notifications yet'
        : 'You are all caught up';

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
    if (open) {
      setDragY(0);
      panelRef.current?.focus();
    }
  }, [open]);

  // Refresh whenever the panel opens, when the live unread count changes (a new
  // notification arrived over the event stream), when the tab becomes visible
  // again, and on a short poll while the panel stays open.
  useEffect(() => {
    if (!open) return;
    void loadList();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadList();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadList();
    }, 15_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [open, loadList, snapshot.stats.unread]);

  // Keep the local list in step with the live snapshot even when the panel is
  // closed (so re-opening never flashes stale rows).
  useEffect(() => {
    if (!open) setLiveList(null);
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
      if (target?.closest('[data-notification-sheet]')) return;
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

  // Lock the page behind the mobile sheet using the fixed-body pattern so iOS
  // Safari cannot rubber-band scroll the background while keeping the scroll
  // position intact when the sheet closes.
  useEffect(() => {
    if (!open) return;
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 639px)').matches) return;
    const scrollY = window.scrollY;
    const { body } = document;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  async function markAll() {
    if (unreadCount === 0 || marking) return;
    setMarking(true);
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) {
        toast('Could not mark notifications as read.', 'error');
        return;
      }
      setLiveList((prev) =>
        prev ? prev.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })) : prev,
      );
      await Promise.all([refresh(), loadList()]);
      toast('All notifications marked read.', 'success');
    } catch {
      toast('Network error — could not mark notifications read.', 'error');
    } finally {
      setMarking(false);
    }
  }

  async function clearAll() {
    if (totalCount === 0 || clearing) return;
    setClearing(true);
    try {
      const response = await fetch('/api/notifications', { method: 'DELETE' });
      if (!response.ok) {
        toast('Could not clear notifications.', 'error');
        return;
      }
      setLiveList([]);
      await Promise.all([refresh(), loadList()]);
      toast('Notifications cleared.', 'info');
    } catch {
      toast('Network error — could not clear notifications.', 'error');
    } finally {
      setClearing(false);
    }
  }

  // Mobile sheet: drag the grab handle down to dismiss.
  function onHandlePointerDown(event: React.PointerEvent) {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches) return;
    dragStart.current = event.clientY;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function onHandlePointerMove(event: React.PointerEvent) {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, event.clientY - dragStart.current));
  }
  function onHandlePointerUp() {
    if (dragStart.current === null) return;
    const shouldClose = dragY > 90;
    dragStart.current = null;
    setDragY(0);
    if (shouldClose) setOpen(false);
  }

  const activeFilter = FILTERS.find((item) => item.key === filter) ?? FILTERS[0];

  const panel =
    open && mounted
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-[var(--z-overlay-backdrop)] bg-black/70 backdrop-blur-sm sm:hidden"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
              tabIndex={-1}
            />
            <div
              ref={panelRef}
              tabIndex={-1}
              data-notification-panel
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
              style={dragY > 0 ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
              className="fixed inset-x-0 bottom-0 z-[var(--z-modal)] flex max-h-[min(90dvh,44rem)] flex-col overflow-hidden rounded-t-[28px] border-t border-white/[0.12] bg-[#080b12] shadow-[0_-32px_100px_-24px_rgba(0,0,0,1)] outline-none backdrop-blur-2xl animate-sheet-up sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[calc(env(safe-area-inset-top,0px)+4rem)] sm:max-h-[min(84vh,40rem)] sm:w-[min(93vw,468px)] sm:animate-pop-in sm:rounded-[26px] sm:border sm:border-white/[0.11] sm:shadow-[0_34px_100px_-24px_rgba(0,0,0,0.98)]"
            >
              <div
                data-no-drag
                onPointerDown={onHandlePointerDown}
                onPointerMove={onHandlePointerMove}
                onPointerUp={onHandlePointerUp}
                onPointerCancel={onHandlePointerUp}
                className="flex shrink-0 touch-none justify-center pb-1 pt-2.5 sm:hidden"
                aria-hidden="true"
              >
                <span className="sheet-handle" />
              </div>

              {/* Header: icon + title on the left, close on the right. */}
              <div className="relative flex shrink-0 items-center gap-3 border-b border-white/[0.055] bg-gradient-to-r from-emerald-400/[0.09] via-transparent to-violet-500/[0.05] px-4 pb-3.5 pt-2 sm:px-5 sm:pt-4">
                <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-400/25 to-teal-500/5 text-emerald-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_26px_-18px_rgba(78,242,192,0.8)]">
                  <Bell className="h-[19px] w-[19px]" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none tabular-nums text-white ring-2 ring-[#0A0D14]">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-bold tracking-tight text-white">Notifications</p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] tabular-nums text-slate-400">
                    <span
                      aria-hidden="true"
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        refreshing ? 'animate-pulse bg-emerald-400' : 'bg-emerald-400/70'
                      }`}
                    />
                    {subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Tabs: four equal columns that never wrap or clip on phones. */}
              <div className="shrink-0 px-4 pt-3.5">
                <div
                  role="tablist"
                  aria-label="Notification categories"
                  className="grid grid-cols-4 gap-1 rounded-2xl border border-white/[0.06] bg-black/25 p-1"
                >
                  {FILTERS.map((item) => {
                    const active = filter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(item.key)}
                        className={`flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-1.5 text-[11.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${
                          active
                            ? 'bg-emerald-400/[0.14] text-emerald-200 shadow-[inset_0_0_0_1px_rgba(78,242,192,0.3)]'
                            : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span
                          className={`grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ${
                            active
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : item.key === 'all' && countsUnread.all > 0
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {counts[item.key]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toolbar: bulk actions on their own row so buttons never crowd the title. */}
              <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-3">
                <span className="truncate text-[10.5px] font-medium uppercase tracking-[0.12em] text-slate-500">
                  {filter === 'all' ? `${totalCount} total` : `${counts[filter]} in ${activeFilter.label.toLowerCase()}`}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void markAll()}
                    disabled={unreadCount === 0 || marking}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-300 transition hover:border-emerald-400/35 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {marking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                    Mark all read
                  </button>
                  <button
                    type="button"
                    onClick={() => void clearAll()}
                    disabled={clearing || totalCount === 0}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-semibold text-slate-300 transition hover:border-rose-500/35 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Clear
                  </button>
                </div>
              </div>

              {(pwaTip || permission === 'default' || permission === 'denied') && (
                <div className="mx-4 mb-2.5 shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                  {pwaTip ? (
                    <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
                      <Share className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span>
                        <span className="font-semibold text-slate-200">Using iPhone or iPad?</span> Tap Share → Add to
                        Home Screen to unlock lock-screen alerts and 1-tap login approvals.
                      </span>
                    </p>
                  ) : permission === 'default' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-slate-400">
                        <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-300" /> Push alerts are off on this
                        device.
                      </p>
                      <button
                        type="button"
                        onClick={() => void requestPush()}
                        disabled={pushBusy}
                        className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-[11px] font-bold text-[#04130D] transition hover:brightness-110 disabled:opacity-60"
                      >
                        {pushBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                        Enable push
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-amber-300/90">
                      Push is blocked in your browser or OS settings. Allow notifications for this app to get lock-screen
                      alerts.
                    </p>
                  )}
                </div>
              )}

              <div className="notification-scroll min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain border-t border-white/[0.055] bg-black/20">
                {totalCount === 0 ? (
                  <div className="px-5 py-12 text-center">
                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-[13px] font-semibold text-slate-200">No notifications yet</p>
                    <p className="mx-auto mt-1 max-w-[17rem] text-[11.5px] leading-relaxed text-slate-500">
                      Offer credits, payouts and security alerts appear here automatically.
                    </p>
                    <Link href="/dashboard/offers" onClick={() => setOpen(false)} className="btn-ghost btn-sm mt-3.5">
                      Browse offers
                    </Link>
                  </div>
                ) : visible.length === 0 ? (
                  <div className="px-5 py-12 text-center" role="tabpanel">
                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                      <Inbox className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-[13px] font-semibold text-slate-200">No {activeFilter.emptyLabel}</p>
                    <p className="mx-auto mt-1 max-w-[17rem] text-[11.5px] leading-relaxed text-slate-500">
                      New {activeFilter.emptyLabel} will show up here as soon as they arrive.
                    </p>
                    <button type="button" onClick={() => setFilter('all')} className="btn-ghost btn-sm mt-3.5">
                      View all notifications
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 p-3">
                    {visible.map((notification) => (
                      <NotificationRow
                        key={notification.id}
                        notification={notification}
                        compact
                        onOpen={() => setOpen(false)}
                        onChanged={() => void loadList()}
                      />
                    ))}
                  </div>
                )}
              </div>

              <Link
                href="/dashboard/notifications"
                onClick={() => setOpen(false)}
                className="mx-3 mb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] mt-1 flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 py-3 text-[12.5px] font-semibold text-emerald-200 transition hover:border-emerald-400/40 hover:bg-emerald-400/[0.14] hover:text-white sm:mb-3"
              >
                Open notification center
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="relative flex shrink-0 items-center" ref={container}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.97] ${
          open
            ? 'border-emerald-400/45 bg-emerald-400/[0.12] text-emerald-200'
            : 'border-white/[0.08] bg-[#0E1117] text-slate-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] hover:border-white/[0.16] hover:bg-[#151A24] hover:text-white'
        }`}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="h-[17px] w-[17px]" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none tabular-nums text-white shadow-[0_0_10px_rgba(244,63,94,0.6)] ring-2 ring-[#07080C]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {panel}
    </div>
  );
}
