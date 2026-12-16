'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, CheckCircle2, Loader2, Send, Settings2, Smartphone, Sparkles, Trash2, XCircle } from '@/components/icons';
import { Share } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty, PageHeader, Segmented } from '@/components/ui';
import { NotificationRow } from '@/components/dashboard/notification-row';
import { NotificationSheet } from '@/components/dashboard/notification-sheet';
import { PushToggle } from '@/components/push-toggle';
import { formatDate } from '@/lib/format';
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
  const [sheetFor, setSheetFor] = useState<NotificationView | null>(null);
  const openedFromPush = useRef(false);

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

  // Row actions (read, delete, approve) mutate one notification, so refresh the
  // list locally instead of waiting for the unread counter to change.
  const reload = useCallback(async () => {
    const response = await fetch('/api/notifications?limit=50', { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (data) setNotifications(data.notifications ?? []);
  }, []);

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
        icon={<Bell className="h-5 w-5" />}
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
          <div className="card-head">
            <Segmented
              ariaLabel="Filter notifications"
              value={filter}
              onChange={setFilter}
              items={FILTERS.map((item) => ({
                id: item.id,
                label: item.label,
                count:
                  item.id === 'unread'
                    ? (notifications ?? []).filter((row) => !row.readAt).length
                    : undefined,
              }))}
              className="min-w-0 flex-1 border-0 bg-transparent p-0"
            />
            <span className="hidden shrink-0 text-[10px] text-slate-600 sm:inline">
              {(notifications ?? []).length} total
            </span>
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
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Share className="h-4 w-4 text-emerald-300" />
              <p className="text-sm font-semibold text-white">iPhone &amp; iPad lock-screen push</p>
            </div>
            <ol className="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-400">
              <li className="flex gap-2"><span className="font-semibold text-emerald-300">1.</span> Tap the Share button in Safari.</li>
              <li className="flex gap-2"><span className="font-semibold text-emerald-300">2.</span> Choose <span className="text-slate-200">Add to Home Screen</span>.</li>
              <li className="flex gap-2"><span className="font-semibold text-emerald-300">3.</span> Open the installed app, then tap Enable Push Notifications.</li>
              <li className="flex gap-2"><span className="font-semibold text-emerald-300">4.</span> Tap a sign-in notification to open the 1-tap Approve / Deny sheet.</li>
            </ol>
          </div>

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
                      {delivery.status !== 'delivered' && (
                        <span
                          className="shrink-0 text-[9px] text-coral/80"
                          title={delivery.error ?? 'The push service rejected this device.'}
                        >
                          {delivery.statusCode ? `HTTP ${delivery.statusCode}` : 'failed'}
                        </span>
                      )}
                      <span className="text-[9px] text-slate-600"><LiveTime iso={delivery.createdAt} /></span>
                    </div>
                  ))
                )}
                {pushData?.deliveries.some((delivery) => delivery.status !== 'delivered') && (
                  <p className="pt-1 text-[10px] leading-relaxed text-slate-600">
                    A 404 or 410 means the browser dropped this device&apos;s subscription — switch alerts off and
                    back on below to re-register it.
                  </p>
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
