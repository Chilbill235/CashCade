'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Loader2, Radio, Sparkles } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty } from '@/components/ui';
import { formatCents, relativeTime } from '@/lib/format';

type Event = { id: number; type: string; payload: Record<string, any>; createdAt: string };

const FILTERS = [
  { id: 'all', label: 'Everything' },
  { id: 'offers', label: 'Offers' },
  { id: 'money', label: 'Money' },
  { id: 'account', label: 'Account' },
] as const;

const META: Record<string, { label: string; tone: string; group: string; glyph: string }> = {
  offer_started: { label: 'Task started', tone: 'blue', group: 'offers', glyph: '▶' },
  offer_completed: { label: 'Offer credited', tone: 'mint', group: 'offers', glyph: '+' },
  offer_rejected: { label: 'Submission rejected', tone: 'coral', group: 'offers', glyph: '✕' },
  withdrawal_created: { label: 'Withdrawal requested', tone: 'plum', group: 'money', glyph: '↑' },
  withdrawal_updated: { label: 'Payout status changed', tone: 'mint', group: 'money', glyph: '◉' },
  withdrawal_failed: { label: 'Payout failed', tone: 'coral', group: 'money', glyph: '!' },
  daily_claimed: { label: 'Daily check-in', tone: 'gold', group: 'money', glyph: '✓' },
  mission_claimed: { label: 'Mission bonus', tone: 'gold', group: 'money', glyph: '★' },
  achievement_unlocked: { label: 'Badge unlocked', tone: 'gold', group: 'account', glyph: '✦' },
  notification: { label: 'Notification sent', tone: 'slate', group: 'account', glyph: '•' },
  app_event: { label: 'App event', tone: 'blue', group: 'offers', glyph: '▣' },
  support_ticket: { label: 'Support ticket created', tone: 'slate', group: 'account', glyph: '?' },
  postback_probe: { label: 'Partner probe', tone: 'slate', group: 'account', glyph: '⟳' },
  login: { label: 'Login', tone: 'plum', group: 'account', glyph: '⎔' },
};

const TONE: Record<string, string> = {
  mint: 'bg-mint-400/15 text-mint-300',
  plum: 'bg-plum-500/15 text-plum-300',
  gold: 'bg-gold/15 text-gold',
  blue: 'bg-sky-400/15 text-sky-300',
  coral: 'bg-coral/15 text-coral',
  slate: 'bg-white/[0.06] text-slate-400',
};

function detail(event: Event): string | null {
  const p = event.payload ?? {};
  if (event.type === 'offer_completed') return `${p.title ?? p.slug ?? 'Offer'} · +${formatCents(Number(p.payoutCents ?? 0))}`;
  if (event.type === 'offer_rejected') return String(p.reason ?? 'Verification failed');
  if (event.type === 'withdrawal_created' || event.type === 'withdrawal_updated')
    return `${formatCents(Number(p.amountCents ?? 0))}${p.status ? ` · ${p.status}` : ''}`;
  if (event.type === 'daily_claimed') return `Day ${p.cycleDay ?? '?'} · +${formatCents(Number(p.cents ?? 0))}`;
  if (event.type === 'mission_claimed') return `${p.key ?? 'Mission'} · +${formatCents(Number(p.cents ?? 0))}`;
  if (event.type === 'app_event') return `${p.campaign ?? 'app'} · ${p.event ?? ''}`;
  if (event.type === 'achievement_unlocked') return Array.isArray(p.keys) ? p.keys.join(', ') : null;
  return null;
}

export default function ActivityPage() {
  const { tick, connected } = useLive();
  const [events, setEvents] = useState<Event[] | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');

  useEffect(() => {
    let active = true;
    fetch('/api/activity?limit=100', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { events: [] }))
      .then((data) => {
        if (active) setEvents(data.events ?? []);
      })
      .catch(() => {
        if (active) setEvents([]);
      });
    return () => {
      active = false;
    };
  }, [tick]);

  const visible = (events ?? []).filter((event) => {
    if (filter === 'all') return true;
    return (META[event.type]?.group ?? 'account') === filter;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-semibold sm:text-3xl">Activity</h1>
          <p className="mt-1 text-sm text-slate-500">
            Every event the system emitted for your account, newest first. Updates stream in live.
          </p>
        </div>
        <Badge tone={connected ? 'mint' : 'slate'}>
          <Radio className="h-3 w-3" />
          {connected ? 'streaming' : 'polling'}
        </Badge>
      </div>

      <div className="tab-row">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-[11px] font-medium transition ${
              filter === item.id ? 'bg-mint-400 text-ink-950' : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <p className="text-sm font-semibold text-white">Event stream</p>
          <span className="text-[10px] text-slate-600">{visible.length} events</span>
        </div>

        {events === null ? (
          <div className="flex items-center gap-2 px-5 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading activity…
          </div>
        ) : visible.length === 0 ? (
          <div className="p-5">
            <Empty
              icon={<Activity className="h-5 w-5" />}
              title="Nothing recorded yet"
              body="Start an offer or claim a daily check-in and events will appear here instantly."
              action={
                <Link href="/dashboard/offers" className="btn-primary btn-sm">
                  Browse offers
                </Link>
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {visible.map((event) => {
              const meta = META[event.type] ?? { label: event.type.replace(/_/g, ' '), tone: 'slate', group: 'account', glyph: '•' };
              return (
                <div key={event.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-semibold ${TONE[meta.tone] ?? TONE.slate}`}>
                    {meta.glyph}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-medium text-white">{meta.label}</p>
                      <span className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-slate-500">{event.type}</span>
                    </div>
                    {detail(event) && <p className="mt-0.5 text-[11px] text-slate-400">{detail(event)}</p>}
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-600">{relativeTime(event.createdAt)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="flex items-center gap-1.5 text-[10px] text-slate-600">
        <Sparkles className="h-3 w-3" />
        Events are pruned after 48 hours to keep the stream fast.
      </p>
    </div>
  );
}
