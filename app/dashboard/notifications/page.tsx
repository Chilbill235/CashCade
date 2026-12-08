'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CheckCheck, CheckCircle2, ExternalLink, Loader2, Send, Settings2, Smartphone, Sparkles, Trash2, XCircle } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { PushToggle } from '@/components/push-toggle';
import { formatDate, formatDateTime } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { NotificationView } from '@/lib/types';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'cashout', label: 'Payouts' },
  { id: 'login', label: 'Security' },
] as const;

export default function NotificationsPage() {
  const { snapshot, refresh, toast } = useLive();
  const [notifications, setNotifications] = useState<NotificationView[] | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [pushData, setPushData] = useState<{
    deliveries: Array<{ id: number; title: string; status: string; statusCode: number | null; createdAt: string }>;
    stats: { delivered: number; failed: number; devices: number };
    configured: boolean;
  } | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/notifications?limit=50', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { notifications: [] }))
      .then((data) => {
        if (active) setNotifications(data.notifications ?? []);
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [snapshot.stats.unread]);

  useEffect(() => {
    let active = true;
    fetch('/api/push/deliveries', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active) setPushData(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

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
      const refreshed = await fetch('/api/push/deliveries', { cache: 'no-store' });
      if (refreshed.ok) setPushData(await refreshed.json());
    } finally {
      setSending(null);
    }
  }

  async function markAll() {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    await refresh();
    toast('All notifications marked read.', 'success');
  }

  async function clearAll() {
    setClearing(true);
    try {
      await fetch('/api/notifications', { method: 'DELETE' });
      setNotifications([]);
      await refresh();
      toast('Notifications cleared.', 'info');
    } finally {
      setClearing(false);
    }
  }

  async function markOne(id: string) {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [id] }),
    });
    setNotifications((prev) => prev?.map((item) => (item.id === id ? { ...item, readAt: new Date().toISOString() } : item)) ?? prev);
    await refresh();
  }

  const visible = (notifications ?? []).filter((notification) => {
    if (filter === 'unread') return !notification.readAt;
    if (filter === 'cashout') return notification.type === 'cashout' || notification.type === 'offer';
    if (filter === 'login') return notification.type === 'login';
    return true;
  });

  // Day headings make a long history scannable; the buckets follow the
  // viewer's local calendar rather than UTC.
  const grouped = useMemo(() => {
    const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const today = new Date();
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
  }, [visible]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        badge={<Badge tone={snapshot.stats.unread > 0 ? 'mint' : 'slate'}>{snapshot.stats.unread} unread</Badge>}
        subtitle="Offer credits, payout stages and security alerts — in-app, plus browser push when enabled."
        actions={
          <>
            <Link href="/dashboard/settings?tab=notifications" className="btn-ghost btn-sm justify-center">
              <Settings2 className="h-3.5 w-3.5" />
              Preferences
            </Link>
            <button
              type="button"
              onClick={clearAll}
              disabled={clearing || (notifications?.length ?? 0) === 0}
              className="btn-ghost btn-sm justify-center"
              title="Delete all notifications"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {clearing ? 'Clearing…' : 'Clear all'}
            </button>
            <button type="button" onClick={markAll} className="btn-primary btn-sm justify-center">
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          </>
        }
      />

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden">
          <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                  filter === item.id
                    ? 'bg-mint-400 text-ink-950'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="ml-auto text-[10px] text-slate-600">{(notifications ?? []).length} total</span>
          </div>

          {notifications === null ? (
            <div className="flex items-center gap-2 px-5 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading notifications…
            </div>
          ) : visible.length === 0 ? (
            <div className="p-5">
              <Empty
                icon={<Bell className="h-5 w-5" />}
                title="Nothing here"
                body="Offer credits, payout stages and new-device logins will show up in this list."
              />
            </div>
          ) : (
            <div>
              {grouped.map((group) => (
                <div key={group.label}>
                  <p className="border-b border-white/[0.04] bg-white/[0.02] px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                    {group.label}
                  </p>
                  <div className="divide-y divide-white/[0.05]">
                    {group.items.map((notification) => (
                      <div
                        key={notification.id}
                        className={`group flex gap-3 px-5 py-4 transition hover:bg-white/[0.02] ${
                          notification.readAt ? 'opacity-70' : ''
                        }`}
                      >
                        <span
                          className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-semibold ${
                            notification.type === 'cashout'
                              ? 'bg-mint-400/15 text-mint-300'
                              : notification.type === 'login'
                                ? 'bg-plum-500/15 text-plum-300'
                                : notification.type === 'bonus'
                                  ? 'bg-gold/15 text-gold'
                                  : 'bg-sky-400/15 text-sky-300'
                          }`}
                        >
                          {notification.icon ?? notification.type.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium text-white">{notification.title}</p>
                            {!notification.readAt && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" />}
                            {notification.priority === 'high' && <Badge tone="coral">priority</Badge>}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">{notification.body}</p>
                          <div className="mt-1.5 flex items-center gap-3 text-[10px] text-slate-600">
                            <span>
                              {formatDateTime(notification.createdAt)} · <LiveTime iso={notification.createdAt} />
                            </span>
                            {notification.url && (
                              <Link
                                href={notification.url}
                                onClick={() => void markOne(notification.id)}
                                className="inline-flex items-center gap-1 text-mint-300/80 hover:text-mint-300"
                              >
                                Open <ExternalLink className="h-2.5 w-2.5" />
                              </Link>
                            )}
                            {!notification.readAt && (
                              <button
                                type="button"
                                onClick={() => void markOne(notification.id)}
                                /* Always visible on touch screens — there is no hover to reveal it. */
                                className="text-slate-500 transition hover:text-mint-300 sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <PushToggle configured={snapshot.providers.push} />

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-mint-300" />
                <p className="text-sm font-semibold text-white">Push diagnostics</p>
              </div>
              <span className="pill border-white/10 bg-white/[0.04] text-slate-400">{pushData?.stats.devices ?? 0} devices</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <p className="text-[10px] uppercase tracking-[0.1em] text-slate-600">Delivered</p>
                <p className="num mt-0.5 text-lg font-semibold text-mint-300">{pushData?.stats.delivered ?? 0}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <p className="text-[10px] uppercase tracking-[0.1em] text-slate-600">Failed</p>
                <p className="num mt-0.5 text-lg font-semibold text-coral">{pushData?.stats.failed ?? 0}</p>
              </div>
            </div>

            <p className="mt-3 text-[10px] uppercase tracking-[0.12em] text-slate-600">Fire a real test</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {['offer', 'cashout', 'login', 'digest', 'approval'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => void sendTest(kind)}
                  disabled={sending !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] capitalize text-slate-300 transition hover:border-mint-400/40 hover:text-mint-300 disabled:opacity-50"
                >
                  {sending === kind ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                  {kind}
                </button>
              ))}
            </div>
            {pushMessage && <p className="mt-2 text-[10px] text-slate-500">{pushMessage}</p>}

            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <p className="text-[10px] uppercase tracking-[0.12em] text-slate-600">Recent deliveries</p>
              <div className="mt-1.5 space-y-1.5">
                {!pushData ? (
                  <p className="text-[10px] text-slate-600">Loading…</p>
                ) : pushData.deliveries.length === 0 ? (
                  <p className="text-[10px] text-slate-600">No deliveries logged yet.</p>
                ) : (
                  pushData.deliveries.slice(0, 5).map((delivery) => (
                    <div key={delivery.id} className="flex items-center gap-2">
                      {delivery.status === 'delivered' ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-mint-400" />
                      ) : (
                        <XCircle className="h-3 w-3 shrink-0 text-coral" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{delivery.title}</span>
                      <span className="text-[9px] text-slate-600"><LiveTime iso={delivery.createdAt} /></span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-plum-300" />
              <p className="text-sm font-semibold text-white">What triggers a push</p>
            </div>
            <div className="mt-3 space-y-2 text-[11px]">
              {[
                ['Offer approved', 'Instantly, with the payout amount'],
                ['Payout broadcast + confirmed', 'At each blockchain stage'],
                ['New device sign-in', 'High priority — approve or deny from the notification'],
                ['Streak + referral bonuses', 'When the bonus credits'],
              ].map(([label, body]) => (
                <div key={label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                  <p className="font-medium text-slate-300">{label}</p>
                  <p className="text-slate-600">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold" />
              <p className="text-sm font-semibold text-white">Tracking URLs</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Every notification carries a deep link like{' '}
              <code className="rounded bg-white/[0.06] px-1 py-0.5 text-[10px] text-slate-300">
                /dashboard/withdrawals/&lt;id&gt;
              </code>{' '}
              so a push tap lands exactly on the payout status page.
            </p>
            <Link href="/dashboard/partners" className="mt-3 inline-flex text-[11px] text-mint-300 hover:underline">
              See partner + tracking endpoints →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
