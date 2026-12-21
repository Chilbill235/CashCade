'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Send,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  XCircle,
} from '@/components/icons';
import { Share } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge } from '@/components/ui';
import { NotificationRow } from '@/components/dashboard/notification-row';
import { NotificationSheet } from '@/components/dashboard/notification-sheet';
import { PushToggle } from '@/components/push-toggle';
import { formatDate } from '@/lib/format';
import { LiveTime, useNowMs } from '@/components/ui/live-time';
import { notificationCategory } from '@/lib/notification-ui';
import type { NotificationView } from '@/lib/types';

type FilterId = 'all' | 'unread' | 'payouts' | 'security' | 'support';

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'security', label: 'Security' },
  { id: 'support', label: 'Support' },
];

function matchesFilter(notification: NotificationView, filter: FilterId) {
  if (filter === 'all') return true;
  if (filter === 'unread') return !notification.readAt;
  const category = notificationCategory({
    type: notification.type,
    title: notification.title,
    url: notification.url,
    approvalId: notification.approvalId,
  });
  if (filter === 'payouts') return category === 'payout' || category === 'offer' || category === 'quest';
  if (filter === 'security') return category === 'security';
  return category === 'support' || category === 'staff';
}

export default function NotificationsPage() {
  const { snapshot, refresh, toast } = useLive();
  const [notifications, setNotifications] = useState<NotificationView[] | null>(null);
  const [filter, setFilter] = useState<FilterId>('all');
  const [pushData, setPushData] = useState<{
    deliveries: Array<{
      id: number;
      title: string;
      status: string;
      statusCode: number | null;
      error: string | null;
      createdAt: string;
    }>;
    stats: { delivered: number; failed: number; devices: number };
    configured: boolean;
  } | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [marking, setMarking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sheetFor, setSheetFor] = useState<NotificationView | null>(null);
  const openedFromPush = useRef(false);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const now = useNowMs();

  const loadNotifications = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const response = await fetch('/api/notifications?limit=100', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json().catch(() => null);
      const list: unknown = data?.notifications;
      if (Array.isArray(list)) {
        setNotifications(list as NotificationView[]);
        setSyncedAt(new Date().toISOString());
      }
    } catch {
      /* keep the last list on network errors */
    } finally {
      if (!quiet) setRefreshing(false);
    }
  }, []);

  // Initial load + live updates: refresh on every unread change from the
  // event stream, on tab focus, and on a short poll while the tab is visible.
  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, snapshot.stats.unread]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadNotifications(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadNotifications(true);
    }, 15_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(timer);
    };
  }, [loadNotifications]);

  // Safari on iPhone ignores OS notification action buttons. The service worker
  // sends taps here with ?open=<id>, so the same two actions open in-app.
  useEffect(() => {
    if (openedFromPush.current || !notifications) return;
    const id = new URLSearchParams(window.location.search).get('open');
    if (!id) return;
    openedFromPush.current = true;
    const match = notifications.find((item) => item.id === id);
    if (match) setSheetFor(match);
    const url = new URL(window.location.href);
    url.searchParams.delete('open');
    window.history.replaceState(null, '', url.toString());
  }, [notifications]);

  const loadPush = useCallback(async () => {
    const response = await fetch('/api/push/deliveries', { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (data) setPushData(data);
  }, []);

  useEffect(() => {
    void loadPush();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadPush();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadPush]);

  async function sendTest(kind: string) {
    setSending(kind);
    setPushMessage(null);
    try {
      const response = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setPushMessage(data?.error ?? 'Test push failed.');
        toast(data?.error ?? 'Test push failed.', 'error');
        return;
      }
      setPushMessage(`Sent to ${data.delivered} device${data.delivered === 1 ? '' : 's'}${data.failed ? `, ${data.failed} failed` : ''}.`);
      toast('Test push queued.', 'success');
      await loadPush();
    } finally {
      setSending(null);
    }
  }

  async function markAll() {
    if (marking) return;
    setMarking(true);
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) {
        toast('Could not mark notifications read.', 'error');
        return;
      }
      setNotifications((prev) =>
        prev ? prev.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })) : prev,
      );
      await Promise.all([refresh(), loadNotifications(true)]);
      toast('All notifications marked read.', 'success');
    } finally {
      setMarking(false);
    }
  }

  async function clearAll() {
    if (clearing) return;
    setClearing(true);
    try {
      const response = await fetch('/api/notifications', { method: 'DELETE' });
      if (!response.ok) {
        toast('Could not clear notifications.', 'error');
        return;
      }
      setNotifications([]);
      await Promise.all([refresh(), loadNotifications(true)]);
      toast('Notifications cleared.', 'info');
    } finally {
      setClearing(false);
    }
  }

  // Row actions (read, delete, approve) mutate one notification, so refresh the
  // list locally instead of waiting for the unread counter to change.
  const reload = useCallback(async () => {
    await Promise.all([loadNotifications(true), refresh()]);
  }, [loadNotifications, refresh]);

  const list = notifications ?? [];
  const unreadCount = list.filter((item) => !item.readAt).length;
  const serverUnread = snapshot.stats.unread ?? 0;
  const unreadLabel = Math.max(unreadCount, serverUnread);

  const counts = useMemo(() => {
    const out: Record<FilterId, number> = { all: list.length, unread: unreadCount, payouts: 0, security: 0, support: 0 };
    for (const item of list) {
      for (const id of ['payouts', 'security', 'support'] as const) {
        if (matchesFilter(item, id)) out[id] += 1;
      }
    }
    return out;
  }, [list, unreadCount]);

  const visible = useMemo(() => list.filter((item) => matchesFilter(item, filter)), [list, filter]);

  // Day headings make a long history scannable; the buckets follow the
  // viewer's local calendar rather than UTC.
  const grouped = useMemo(() => {
    const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const today = new Date(now || Date.now());
    const todayKey = dayKey(today);
    const yesterdayKey = dayKey(new Date(today.getTime() - 86_400_000));
    const buckets = new Map<string, NotificationView[]>();
    for (const notification of visible) {
      const created = new Date(notification.createdAt);
      const key = dayKey(created);
      const label = key === todayKey ? 'Today' : key === yesterdayKey ? 'Yesterday' : formatDate(created);
      const bucket = buckets.get(label);
      if (bucket) bucket.push(notification);
      else buckets.set(label, [notification]);
    }
    return Array.from(buckets, ([label, items]) => ({ label, items }));
  }, [visible, now]);

  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];

  return (
    <div className="space-y-5 pb-2">
      {/* Hero header */}
      <section className="relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-gradient-to-br from-emerald-400/[0.09] via-[#0b1118] to-[#0b0f17] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_26px_60px_-46px_rgba(0,0,0,0.95)] sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.12] text-emerald-300">
              <Bell className="h-5 w-5" />
              {unreadLabel > 0 && (
                <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-[#0b1118]">
                  {unreadLabel > 99 ? '99+' : unreadLabel}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300/80">Inbox</p>
                <Badge tone={unreadLabel > 0 ? 'mint' : 'slate'}>{unreadLabel} unread</Badge>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${refreshing ? 'animate-pulse bg-emerald-400' : 'bg-emerald-400/70'}`}
                  />
                  Live
                </span>
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">Notifications</h1>
              <p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-slate-400 sm:text-xs">
                Offer credits, payout stages and security alerts — in-app, plus browser push when enabled.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 lg:flex lg:shrink-0 lg:items-center">
            <Link
              href="/dashboard/settings?tab=notifications"
              className="btn-ghost btn-sm h-10 justify-center px-3.5"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Preferences
            </Link>
            <button
              type="button"
              onClick={() => void markAll()}
              disabled={unreadLabel === 0 || marking}
              className="btn-primary btn-sm h-10 justify-center px-3.5"
            >
              {marking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
              Mark all read
            </button>
            <button
              type="button"
              onClick={() => void clearAll()}
              disabled={clearing || list.length === 0}
              className="btn-ghost btn-sm h-10 justify-center px-3.5 text-slate-300 hover:border-rose-500/35 hover:text-rose-300"
              title="Delete all notifications"
            >
              {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              {clearing ? 'Clearing…' : 'Clear all'}
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        {/* List */}
        <section className="card min-w-0 overflow-hidden rounded-[22px]">
          <div className="border-b border-white/[0.06] p-3 sm:p-3.5">
            <div
              role="tablist"
              aria-label="Filter notifications"
              className="grid grid-cols-3 gap-1 rounded-2xl border border-white/[0.06] bg-black/25 p-1 sm:grid-cols-5"
            >
              {FILTERS.map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(item.id)}
                    className={`flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[11.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${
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
                          : item.id === 'unread' && counts.unread > 0
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {counts[item.id]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 px-1 text-[10.5px] text-slate-500">
              <span>
                {counts[filter]} {filter === 'all' ? 'total' : activeFilter.label.toLowerCase()}
              </span>
              <span suppressHydrationWarning className="tabular-nums">
                {syncedAt ? (
                  <>
                    Updated <LiveTime iso={syncedAt} />
                  </>
                ) : (
                  'Syncing…'
                )}
              </span>
            </div>
          </div>

          {notifications === null ? (
            <div className="divide-y divide-white/[0.05]">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-start gap-3 px-4 py-4">
                  <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-white/[0.06]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-2/3 animate-pulse rounded bg-white/[0.06]" />
                    <div className="h-2.5 w-full animate-pulse rounded bg-white/[0.04]" />
                    <div className="h-2.5 w-4/5 animate-pulse rounded bg-white/[0.04]" />
                  </div>
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                <Bell className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[13px] font-semibold text-slate-200">
                {filter === 'all' ? 'Nothing here yet' : `No ${activeFilter.label.toLowerCase()} notifications`}
              </p>
              <p className="mx-auto mt-1 max-w-[19rem] text-[11.5px] leading-relaxed text-slate-500">
                {filter === 'all'
                  ? 'Offer credits, payout stages and new-device logins will show up in this list.'
                  : 'New ones appear here automatically as soon as they arrive.'}
              </p>
              {filter !== 'all' && (
                <button type="button" onClick={() => setFilter('all')} className="btn-ghost btn-sm mt-3.5">
                  View all notifications
                </button>
              )}
            </div>
          ) : (
            <div>
              {grouped.map((group) => (
                <div key={group.label}>
                  <p className="sticky top-0 z-[1] flex items-center gap-2 border-b border-white/[0.05] bg-[#090c13]/95 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 backdrop-blur-sm">
                    {group.label}
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-bold normal-case tracking-normal tabular-nums text-slate-400">
                      {group.items.length}
                    </span>
                  </p>
                  <div className="divide-y divide-white/[0.05]">
                    {group.items.map((notification) => (
                      <NotificationRow
                        key={notification.id}
                        notification={notification}
                        onChanged={() => void reload()}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Side column */}
        <aside className="min-w-0 space-y-4" aria-label="Notification settings and diagnostics">
          <div className="card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                <Share className="h-3.5 w-3.5" />
              </span>
              <p className="text-[13px] font-semibold text-white">iPhone &amp; iPad lock-screen push</p>
            </div>
            <ol className="mt-3 space-y-2.5 text-[11.5px] leading-relaxed text-slate-400">
              {[
                'Tap the Share button in Safari.',
                'Choose Add to Home Screen.',
                'Open the installed app, then tap Enable Push Notifications.',
                'Tap a sign-in notification to open the 1-tap Approve / Deny sheet.',
              ].map((line, index) => (
                <li key={line} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-[10px] font-bold text-emerald-300">
                    {index + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <PushToggle configured={snapshot.providers.push} />

          <div className="card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
                  <Smartphone className="h-3.5 w-3.5" />
                </span>
                <p className="text-[13px] font-semibold text-white">Push diagnostics</p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-400">
                {pushData?.stats.devices ?? 0} devices
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">Delivered</p>
                <p className="num mt-0.5 text-lg font-bold tabular-nums text-mint-300">{pushData?.stats.delivered ?? 0}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">Failed</p>
                <p className="num mt-0.5 text-lg font-bold tabular-nums text-coral">{pushData?.stats.failed ?? 0}</p>
              </div>
            </div>

            <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Fire a real test</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 min-[420px]:grid-cols-3">
              {['offer', 'cashout', 'login', 'digest', 'approval'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => void sendTest(kind)}
                  disabled={sending !== null}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-[11px] font-medium capitalize text-slate-300 transition hover:border-mint-400/40 hover:text-mint-300 disabled:opacity-50"
                >
                  {sending === kind ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                  {kind}
                </button>
              ))}
            </div>
            {pushMessage && <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{pushMessage}</p>}

            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Recent deliveries</p>
              <div className="mt-2 space-y-2">
                {!pushData ? (
                  <p className="text-[11px] text-slate-500">Loading…</p>
                ) : pushData.deliveries.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No deliveries logged yet.</p>
                ) : (
                  pushData.deliveries.slice(0, 5).map((delivery) => (
                    <div key={delivery.id} className="flex items-center gap-2">
                      {delivery.status === 'delivered' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mint-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-coral" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-300">{delivery.title}</span>
                      {delivery.status !== 'delivered' && (
                        <span
                          className="shrink-0 text-[10px] text-coral/80"
                          title={delivery.error ?? 'The push service rejected this device.'}
                        >
                          {delivery.statusCode ? `HTTP ${delivery.statusCode}` : 'failed'}
                        </span>
                      )}
                      <span className="shrink-0 text-[10px] tabular-nums text-slate-500">
                        <LiveTime iso={delivery.createdAt} />
                      </span>
                    </div>
                  ))
                )}
                {pushData?.deliveries.some((delivery) => delivery.status !== 'delivered') && (
                  <p className="pt-1 text-[10.5px] leading-relaxed text-slate-500">
                    A 404 or 410 means the browser dropped this device&apos;s subscription — switch alerts off and
                    back on below to re-register it.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-violet-400/25 bg-violet-400/10 text-violet-300">
                <BellRing className="h-3.5 w-3.5" />
              </span>
              <p className="text-[13px] font-semibold text-white">What triggers a push</p>
            </div>
            <div className="mt-3 space-y-2 text-[11.5px]">
              {[
                ['Offer approved', 'Instantly, with the payout amount'],
                ['Payout broadcast + confirmed', 'At each blockchain stage'],
                ['New device sign-in', 'High priority — approve or deny from the notification'],
                ['Streak + referral bonuses', 'When the bonus credits'],
              ].map(([label, body]) => (
                <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                  <p className="font-semibold text-slate-200">{label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <p className="text-[13px] font-semibold text-white">Tracking URLs</p>
            </div>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-slate-400">
              Every notification carries a deep link like{' '}
              <code className="rounded bg-white/[0.06] px-1 py-0.5 text-[10.5px] text-slate-300">
                /dashboard/withdrawals/&lt;id&gt;
              </code>{' '}
              so a push tap lands exactly on the payout status page.
            </p>
            <Link href="/dashboard/partners" className="mt-3 inline-flex text-[11.5px] font-semibold text-mint-300 hover:underline">
              See partner + tracking endpoints →
            </Link>
          </div>
        </aside>
      </div>

      {sheetFor && (
        <NotificationSheet
          notification={sheetFor}
          onClose={() => setSheetFor(null)}
          onChanged={() => void reload()}
        />
      )}
    </div>
  );
}
