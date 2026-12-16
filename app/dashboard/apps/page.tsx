'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Apple,
  ArrowRight,
  CheckCircle2,
  Code2,
  Download,
  FlaskConical,
  Loader2,
  MousePointerClick,
  PlayCircle,
  Radio,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { Badge, CopyField, Empty, PageHeader } from '@/components/ui';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';

type PwaDevice = {
  installId: string;
  platform: string;
  installedAt: string | null;
  firstOpenAt: string | null;
  lastOpenAt: string | null;
  awardedCents: number;
};

type AppOffer = {
  slug: string;
  title: string;
  brand: string;
  glyph: string;
  accent: string;
  category: string;
  payoutCents: number;
  minutes: number;
  difficulty: string;
  tagline: string;
  platform: string;
  kind: 'app_store' | 'video' | 'game';
  storeName: string | null;
  storeUrl: string | null;
  verifySeconds: number | null;
  videoSeconds: number | null;
  repeatable: string | null;
  requiredEvents: string[];
  events: Array<{ event: string; level: number | null; at: string }>;
  missingEvents: string[];
  progress: { status: string; completedAt: string | null } | null;
};

type TrackingStatus = { postbackConfigured: boolean; sdkConfigured: boolean; returnVerification: boolean };

type AppEvent = {
  id: number;
  campaign: string;
  platform: string;
  event: string;
  level: number | null;
  source: string;
  createdAt: string;
};

type TrackLink = {
  campaign: string;
  platform: string;
  label: string;
  url: string;
  openPixel: string;
  eventsUrl: string;
  token: string;
  expiresAt: string;
  stats: {
    clicks: number;
    opens: number;
    installs: number;
    levels: number;
    events: number;
    lastEventAt: string | null;
    lastClickAt: string | null;
  };
};

const EVENT_LABEL: Record<string, string> = {
  install: 'Install',
  open: 'Open',
  store_click: 'Store click',
  level_complete: 'Level complete',
  uninstall: 'Uninstall',
  purchase: 'Purchase',
};

export default function AppsPage() {
  const { tick, toast } = useLive();
  const [pwa, setPwa] = useState<PwaDevice[]>([]);
  const [offers, setOffers] = useState<AppOffer[]>([]);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [links, setLinks] = useState<TrackLink[]>([]);
  const [tracking, setTracking] = useState<TrackingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [standalone, setStandalone] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [testing, setTesting] = useState<string | null>(null);

  useEffect(() => {
    setStandalone(
      window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/apps/overview', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setPwa(data.pwa ?? []);
        setOffers(data.offers ?? []);
        setEvents(data.events ?? []);
        setLinks(data.links ?? []);
        setTracking(data.tracking ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tick, reloadKey]);

  async function testOpenPixel(link: TrackLink) {
    const key = `${link.campaign}:pixel`;
    setTesting(key);
    try {
      const response = await fetch(link.openPixel, { cache: 'no-store' });
      if (!response.ok) {
        toast(`Open pixel returned ${response.status}. Check the link.`, 'error');
        return;
      }
      const state = response.headers.get('x-cashcade-open');
      if (state === 'duplicate') {
        toast(`Open pixel works. An open for ${link.label} was already recorded.`, 'info', 'Pixel verified');
      } else if (state === 'recorded') {
        toast(`Open pixel works. ${link.label} open recorded.`, 'success', 'Pixel verified');
      } else {
        toast(`Open pixel answered (${state ?? 'ok'}).`, 'info', 'Pixel verified');
      }
      setReloadKey((value) => value + 1);
    } catch {
      toast('Could not reach the open pixel.', 'error');
    } finally {
      setTesting(null);
    }
  }

  async function testEvent(link: TrackLink, event: 'install' | 'open' | 'level_complete', level?: number) {
    const key = `${link.campaign}:${event}`;
    setTesting(key);
    try {
      const response = await fetch(link.eventsUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: link.token,
          campaign: link.campaign,
          event,
          ...(level !== undefined ? { level } : {}),
          version: 'dashboard-test',
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? `Track API returned ${response.status}.`, 'error');
        return;
      }
      if (data?.duplicate) {
        toast(`${link.label} already has this ${event.replace('_', ' ')} event.`, 'info', 'Already recorded');
      } else {
        toast(
          `${link.label} ${event.replace('_', ' ')}${level !== undefined ? ` ${level}` : ''} recorded from the signed token.`,
          'success',
          'Tracking works',
        );
      }
      setReloadKey((value) => value + 1);
    } catch {
      toast('Could not reach the tracking API.', 'error');
    } finally {
      setTesting(null);
    }
  }

  const installBonus = pwa.reduce((sum, device) => sum + device.awardedCents, 0);
  const appOffers = offers.filter((offer) => offer.kind === 'app_store');
  const gameOffers = offers.filter((offer) => offer.kind === 'game');
  const videoOffer = offers.find((offer) => offer.kind === 'video');
  const todayUtc = new Date().toISOString().slice(0, 10);
  const videoDoneToday =
    videoOffer?.progress?.status === 'completed' &&
    videoOffer.progress.completedAt?.slice(0, 10) === todayUtc;
  const lastOpen = pwa
    .map((device) => device.lastOpenAt ?? device.installedAt)
    .filter(Boolean)
    .sort()
    .at(-1);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Tracking"
        title="App tracking"
        icon={<Smartphone className="h-5 w-5" />}
        badge={
          <Badge tone={standalone ? 'mint' : 'slate'}>
            <Radio className="h-3 w-3" />
            {standalone ? 'installed app' : 'browser'}
          </Badge>
        }
        subtitle="Real App Store installs through tracked Cashcade redirects, plus install and open tracking for the Cashcade PWA itself."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="card relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-mint-400/[0.09] blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-mint-400/15 text-mint-300">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Cashcade app</p>
                  <p className="text-[11px] text-slate-500">
                    {standalone
                      ? 'Running installed · opens are being logged'
                      : 'Install to unlock push and a full-screen app'}
                  </p>
                </div>
              </div>
              <Badge tone={standalone ? 'mint' : 'gold'}>{standalone ? 'installed' : 'not installed here'}</Badge>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                <p className="text-[9px] uppercase tracking-[0.12em] text-slate-600">Install bonus</p>
                <p className="num mt-0.5 text-sm font-semibold text-mint-300">{formatCents(installBonus)}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                <p className="text-[9px] uppercase tracking-[0.12em] text-slate-600">Devices</p>
                <p className="num mt-0.5 text-sm font-semibold text-white">{pwa.length}</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
                <p className="text-[9px] uppercase tracking-[0.12em] text-slate-600">Last open</p>
                <p className="num mt-0.5 truncate text-xs font-semibold text-white">
                  {lastOpen ? <LiveTime iso={lastOpen} /> : '—'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/install" className="btn-primary btn-sm">
                <Download className="h-3.5 w-3.5" /> {standalone ? 'Install on another device' : 'Install the app'}
              </Link>
              <Link href="/dashboard/settings?tab=notifications" className="btn-ghost btn-sm">
                Enable push
              </Link>
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
              Installs are detected when the app launches in standalone mode, so an install followed by a login still
              credits correctly. One $0.50 bonus per account; every device and open is recorded.
            </p>
          </div>
        </div>

        <div className="card p-5">
          <p className="text-sm font-semibold text-white">Tracked devices</p>
          {pwa.length === 0 ? (
            <Empty
              icon={<Smartphone className="h-5 w-5" />}
              title="No installed devices yet"
              body="Install Cashcade, open it from your Home Screen, and this list fills in automatically."
            />
          ) : (
            <div className="mt-3 space-y-2.5">
              {pwa.slice(0, 4).map((device) => (
                <div key={device.installId} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-2">
                    <span className="pill border-white/10 bg-white/[0.04] capitalize text-slate-300">
                      {device.platform}
                    </span>
                    {device.awardedCents > 0 && (
                      <span className="pill border-gold/25 bg-gold/10 text-gold">
                        +{formatCents(device.awardedCents)}
                      </span>
                    )}
                    <span className="ml-auto text-[10px] text-slate-600">
                      {device.lastOpenAt ? <LiveTime iso={device.lastOpenAt} /> : 'installed'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[9px] text-slate-600">{device.installId.slice(0, 18)}…</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-white">Live provider events</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Filled in by the app or its attribution partner. Signed reports always count; with no integration
              connected, a tracked store click and your return visit verify the install instead.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className={`pill ${tracking?.sdkConfigured ? 'border-mint-400/25 bg-mint-400/10 text-mint-300' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>
              SDK signing {tracking?.sdkConfigured ? 'on' : 'off'}
            </span>
            <span className={`pill ${tracking?.postbackConfigured ? 'border-mint-400/25 bg-mint-400/10 text-mint-300' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>
              Partner postback {tracking?.postbackConfigured ? 'on' : 'off'}
            </span>
            <span className={`pill ${tracking?.returnVerification ? 'border-mint-400/25 bg-mint-400/10 text-mint-300' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>
              Return verify {tracking?.returnVerification ? 'on' : 'standby'}
            </span>
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {appOffers.length === 0 ? (
            <p className="text-[11px] text-slate-500">No App Store offers are configured.</p>
          ) : (
            appOffers.map((offer) => (
              <div key={offer.slug} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[11px] font-semibold text-white">{offer.title}</p>
                  <span className="ml-auto shrink-0 text-[9px] uppercase tracking-[0.1em] text-slate-600">
                    {offer.progress?.status === 'completed'
                      ? 'paid'
                      : offer.missingEvents.length === 0
                        ? 'ready'
                        : `${offer.missingEvents.length} waiting`}
                  </span>
                </div>
                <ul className="mt-1.5 space-y-1">
                  {offer.requiredEvents.map((event) => {
                    const got = !offer.missingEvents.includes(event);
                    return (
                      <li key={event} className="flex items-center gap-1.5 text-[10px]">
                        <CheckCircle2 className={`h-3 w-3 shrink-0 ${got ? 'text-mint-300' : 'text-slate-600'}`} />
                        <span className={got ? 'text-slate-300' : 'text-slate-500'}>
                          {EVENT_LABEL[event] ?? event}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <div className="flex items-end justify-between">
          <div>
            <h2 className="h-display text-lg font-semibold">Tracked offers</h2>
            <p className="mt-1 text-sm text-slate-500">
              App Store listings use a tracked store click plus your confirmed return visit. Built-in games are verified
              by Cashcade&apos;s own server — no store or SDK required.
            </p>
          </div>
          <Link href="/dashboard/offers" className="text-xs text-mint-300 hover:underline">
            All offers
          </Link>
        </div>

        {loading ? (
          <div className="card mt-4 flex items-center gap-2 p-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tracked apps…
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {appOffers.map((offer) => {
              const done = offer.progress?.status === 'completed';
              return (
                <div key={offer.slug} className="card card-hover flex flex-col p-4">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-lg"
                      style={{ background: `${offer.accent}1f`, color: offer.accent }}
                    >
                      {offer.glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-white">{offer.title}</p>
                        {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mint-300" />}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">{offer.brand}</p>
                    </div>
                    <span className="num text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{offer.tagline}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-semibold text-slate-300">
                      <Apple className="h-2.5 w-2.5" /> {offer.storeName ?? 'App Store'}
                    </span>
                    <span className="text-[9px] text-slate-600">
event-verified payout
                    </span>
                    {offer.progress && !done && (
                      <span className="pill border-sky-400/25 bg-sky-400/10 text-sky-300">in progress</span>
                    )}
                  </div>

                  <Link
                    href={`/dashboard/offers/${offer.slug}`}
                    className="btn-ghost btn-sm mt-3 w-full justify-center"
                  >
                    {done ? 'View credit' : offer.progress ? 'Continue install' : 'Start tracked install'}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              );
            })}

            {gameOffers.map((offer) => {
              const done = offer.progress?.status === 'completed';
              return (
                <div key={offer.slug} className="card card-hover flex flex-col border-plum-500/20 p-4">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-lg"
                      style={{ background: `${offer.accent}1f`, color: offer.accent }}
                    >
                      {offer.glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-white">{offer.title}</p>
                        {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mint-300" />}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">{offer.brand}</p>
                    </div>
                    <span className="num text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{offer.tagline}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-plum-500/25 bg-plum-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-plum-200">
                      <PlayCircle className="h-2.5 w-2.5" /> Built-in game
                    </span>
                    <span className="text-[9px] text-slate-600">no store · server-tracked</span>
                  </div>
                  <Link href={`/dashboard/offers/${offer.slug}`} className="btn-ghost btn-sm mt-3 w-full justify-center">
                    {done ? 'View credit' : offer.progress ? 'Continue game' : 'Play & earn'}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              );
            })}

            {videoOffer && (
              <div className="card flex flex-col p-4 sm:col-span-2">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-coral/15 text-coral">
                    <PlayCircle className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">{videoOffer.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {videoOffer.tagline} · resets daily
                    </p>
                  </div>
                  <span className="num text-sm font-semibold text-mint-300">{formatCents(videoOffer.payoutCents)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {videoDoneToday ? (
                    <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
                      <CheckCircle2 className="h-3 w-3" /> credited today · resets tomorrow
                    </span>
                  ) : (
                    <Link href={`/dashboard/offers/${videoOffer.slug}`} className="btn-primary btn-sm">
                      <PlayCircle className="h-3.5 w-3.5" /> Start tracked watch
                    </Link>
                  )}
                  <span className="text-[10px] text-slate-600">
                    {videoOffer.videoSeconds ?? 90}s watched · server-timed · own /watch URL
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-gold" /> App event timeline
          </p>
          <span className="text-[10px] text-slate-600">{events.length} events</span>
        </div>
        {events.length === 0 ? (
          <p className="px-4 py-8 text-sm text-slate-500">
            Install events appear here after your first tracked app journey.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {events.slice(0, 8).map((event) => (
              <div key={event.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs">
                <span className="pill border-white/10 bg-white/[0.04] text-slate-300">
                  {EVENT_LABEL[event.event] ?? event.event}
                  {event.level ? ` · L${event.level}` : ''}
                </span>
                <span className="text-slate-500">{event.campaign}</span>
                <span
                  className={`text-[9px] uppercase tracking-[0.1em] ${
                    event.source === 'sdk' || event.source === 'postback' || event.source === 'store'
                      ? 'text-mint-300/70'
                      : 'text-slate-600'
                  }`}
                >
                  {event.source}
                </span>
                <span className="ml-auto text-[10px] text-slate-600"><LiveTime iso={event.createdAt} /></span>
              </div>
            ))}
          </div>
        )}
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <Code2 className="h-4 w-4 text-mint-300" /> Developer tracking links
              <span className="pill border-mint-400/20 bg-mint-400/10 text-[9px] text-mint-300">SDK / postback</span>
            </p>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-500">
              Signed links for Android, iOS and desktop builds. They log clicks, open pixels and native events through{' '}
              <code className="font-mono text-slate-400">/api/track/app</code>. App Store offers use their own per-install
              sessions instead.
            </p>
          </div>
          <span className="pill border-white/10 bg-white/[0.04] text-[9px] text-slate-400">90-day signed tokens</span>
        </div>

        {links.length === 0 ? (
          <p className="px-4 py-6 text-xs text-slate-500">Loading developer links…</p>
        ) : (
          <div className="space-y-4 p-4">
            <CopyField
              label="Native events endpoint (POST JSON)"
              value={links[0].eventsUrl}
              hint="Body: { token, event: 'install' | 'open' | 'level_complete', campaign, level?, version? }. Token authenticates the build, so native requests do not need a browser cookie or Origin header."
            />

            <div className="grid gap-3 xl:grid-cols-3">
              {links.map((link) => {
                const curl = `curl -X POST "${link.eventsUrl}" \\\n  -H "content-type: application/json" \\\n  -d '${JSON.stringify({
                    token: link.token,
                    campaign: link.campaign,
                    event: 'install',
                    version: '1.4.2',
                  })}'`;
                return (
                  <div key={link.campaign} className="flex flex-col rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">{link.label}</p>
                      <span className="pill border-white/10 bg-white/[0.04] text-[9px] uppercase tracking-[0.08em] text-slate-400">
                        {link.platform}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
                      {[
                        ['Clicks', link.stats.clicks],
                        ['Opens', link.stats.opens],
                        ['Installs', link.stats.installs],
                        ['Levels', link.stats.levels],
                      ].map(([label, value]) => (
                        <div key={String(label)} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-1 py-1.5">
                          <p className="num text-xs font-semibold text-white">{value}</p>
                          <p className="text-[8px] uppercase tracking-[0.08em] text-slate-600">{label}</p>
                        </div>
                      ))}
                    </div>
                    <p className="mt-1.5 truncate text-[9px] text-slate-600">
                      {link.stats.lastEventAt ? (
                        <>
                          Last event <LiveTime iso={link.stats.lastEventAt} />
                        </>
                      ) : (
                        'No events yet — use a test button below'
                      )}
                    </p>

                    <div className="mt-3 space-y-2.5">
                      <CopyField
                        label="Install link"
                        value={link.url}
                        hint="Logs a click, then redirects to the right /download platform."
                      />
                      <CopyField
                        label="Open pixel"
                        value={link.openPixel}
                        hint="Load at native app launch. Answers with a 1×1 GIF and records one open per campaign."
                      />
                      <CopyField
                        label="Signed event token"
                        value={link.token}
                        hint={`Expires ${link.expiresAt.slice(0, 10)} · send as token to ${link.eventsUrl}`}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void testOpenPixel(link)}
                        disabled={testing !== null}
                        className="btn-ghost btn-sm"
                      >
                        {testing === `${link.campaign}:pixel` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <MousePointerClick className="h-3 w-3" />
                        )}
                        Test pixel
                      </button>
                      <button
                        type="button"
                        onClick={() => void testEvent(link, 'install')}
                        disabled={testing !== null}
                        className="btn-ghost btn-sm"
                      >
                        {testing === `${link.campaign}:install` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        Send install
                      </button>
                      <button
                        type="button"
                        onClick={() => void testEvent(link, 'level_complete', 5)}
                        disabled={testing !== null}
                        className="btn-ghost btn-sm"
                      >
                        {testing === `${link.campaign}:level_complete` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <FlaskConical className="h-3 w-3" />
                        )}
                        Level 5
                      </button>
                    </div>

                    <details className="mt-3 rounded-lg border border-white/[0.06] bg-ink-950/40">
                      <summary className="cursor-pointer px-3 py-2 text-[10px] font-medium text-slate-400">
                        SDK / cURL request example
                      </summary>
                      <div className="border-t border-white/[0.06] p-2.5">
                        <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-[9px] leading-relaxed text-slate-400">
                          {curl}
                        </pre>
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
