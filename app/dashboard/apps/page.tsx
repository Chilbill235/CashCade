'use client';

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  PlayCircle,
  Radio,
  Rocket,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, CopyField, Empty } from '@/components/ui';
import { formatDateTime, relativeTime } from '@/lib/format';
import type { NotificationView } from '@/lib/types';

type TrackLink = {
  campaign: string;
  platform: string;
  label: string;
  url: string;
  openPixel: string;
  token: string;
};

type AppEvent = {
  id: number;
  campaign: string;
  platform: string;
  event: string;
  level: number | null;
  version: string | null;
  createdAt: string;
};

const EVENT_META: Record<string, { label: string; tone: string }> = {
  install: { label: 'Install', tone: 'mint' },
  open: { label: 'Open', tone: 'blue' },
  level_complete: { label: 'Level complete', tone: 'plum' },
  uninstall: { label: 'Uninstall', tone: 'coral' },
  purchase: { label: 'Purchase', tone: 'gold' },
};

export default function AppsPage() {
  const { tick, toast } = useLive();
  const [links, setLinks] = useState<TrackLink[]>([]);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    try {
      const response = await fetch('/api/track/app', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      setLinks(data.links ?? []);
      setEvents(data.events ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [tick]);

  async function track(campaign: string, event: string, level?: number) {
    setBusy(`${campaign}:${event}:${level ?? 0}`);
    try {
      const response = await fetch('/api/track/app', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ campaign, event, level, version: '1.4.2', trackingId: `demo-${campaign}` }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not record that event.', 'error');
        return;
      }
      toast(
        data.duplicate ? 'That event was already recorded.' : `${EVENT_META[event]?.label ?? event} tracked.`,
        data.duplicate ? 'info' : 'success',
      );
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function runFullDemo(campaign: string) {
    await track(campaign, 'install');
    await track(campaign, 'open');
    for (let level = 1; level <= 5; level += 1) {
      await track(campaign, 'level_complete', level);
    }
    toast('Full install → level 5 journey recorded.', 'success', 'Demo complete');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-semibold sm:text-3xl">App tracking</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Signed campaign links, open pixels and SDK-style events. The same endpoints a real iOS/Android build would
            call, wired to your live notification stream.
          </p>
        </div>
        <Badge tone="mint">
          <Radio className="h-3 w-3" />
          realtime
        </Badge>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {loading ? (
            <div className="card flex items-center gap-2 p-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading campaign links…
            </div>
          ) : (
            links.map((link) => (
              <div key={link.campaign} className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{link.label}</p>
                      <p className="font-mono text-[10px] text-slate-600">{link.campaign}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void track(link.campaign, 'install')}
                      disabled={busy !== null}
                      className="btn-ghost btn-sm"
                    >
                      <Download className="h-3.5 w-3.5" /> Install
                    </button>
                    <button
                      type="button"
                      onClick={() => void track(link.campaign, 'open')}
                      disabled={busy !== null}
                      className="btn-ghost btn-sm"
                    >
                      <PlayCircle className="h-3.5 w-3.5" /> Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void track(link.campaign, 'level_complete', 5)}
                      disabled={busy !== null}
                      className="btn-ghost btn-sm"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Level 5
                    </button>
                    <button
                      type="button"
                      onClick={() => void runFullDemo(link.campaign)}
                      disabled={busy !== null}
                      className="btn-primary btn-sm"
                    >
                      <Rocket className="h-3.5 w-3.5" /> Full journey
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <CopyField label="Tracked install link" value={link.url} hint="Logs a click, then redirects to /download" />
                  <CopyField label="Open pixel" value={link.openPixel} hint="Load once at app launch to record an open" />
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-slate-600">
                  <span className="rounded bg-white/[0.04] px-2 py-1 font-mono">POST /api/track/app</span>
                  <span className="rounded bg-white/[0.04] px-2 py-1 font-mono">event: install | open | level_complete</span>
                  <a
                    href={link.url}
                    className="inline-flex items-center gap-1 text-mint-300 hover:underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Test link <ArrowRight className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))
          )}

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold" />
              <p className="text-sm font-semibold text-white">How the SDK flow works</p>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                ['1 · Click', 'The tracked link records click id, device, referrer and the referring account.'],
                ['2 · Install', 'The app posts install + open to /api/track/app with its signed tracking token.'],
                ['3 · Levels', 'Each level completion is deduped and pushes a notification to your dashboard.'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-[11px] font-semibold text-mint-300">{title}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-white">Event timeline</p>
            <span className="text-[10px] text-slate-600">{events.length} events</span>
          </div>

          <div className="mt-4 flex-1">
            {events.length === 0 ? (
              <Empty
                icon={<Smartphone className="h-5 w-5" />}
                title="No app events yet"
                body="Open a tracked link, then record an install or level to see the timeline populate live."
              />
            ) : (
              <div className="space-y-3">
                {events.map((event) => {
                  const meta = EVENT_META[event.event] ?? { label: event.event, tone: 'slate' };
                  return (
                    <div key={event.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span
                          className={`mt-0.5 grid h-6 w-6 place-items-center rounded-lg text-[10px] font-semibold ${
                            meta.tone === 'mint'
                              ? 'bg-mint-400/15 text-mint-300'
                              : meta.tone === 'plum'
                                ? 'bg-plum-500/15 text-plum-300'
                                : meta.tone === 'blue'
                                  ? 'bg-sky-400/15 text-sky-300'
                                  : 'bg-gold/15 text-gold'
                          }`}
                        >
                          {event.event === 'install' ? '↓' : event.event === 'open' ? '▶' : '✓'}
                        </span>
                        <span className="mt-1 h-full w-px bg-white/[0.07]" />
                      </div>
                      <div className="pb-2">
                        <p className="text-[11px] font-medium text-white">
                          {meta.label}
                          {event.level ? ` · L${event.level}` : ''}
                        </p>
                        <p className="text-[10px] text-slate-600">
                          {event.campaign} · {relativeTime(event.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-white/[0.06] pt-3 text-[10px] text-slate-600">
            Latest event: {events[0] ? formatDateTime(events[0].createdAt) : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}
