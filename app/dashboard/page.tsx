'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Coins,
  Flame,
  Gift,
  Radio,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { EarningsChart } from '@/components/charts/earnings-chart';
import { Badge, Empty, Progress, StatCard } from '@/components/ui';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { OfferSummary } from '@/lib/offer-ui';
import { PushToggle } from '@/components/push-toggle';
import { OnboardingChecklist } from '@/components/dashboard/onboarding';
import { WeeklyGoal } from '@/components/dashboard/weekly-goal';

export default function DashboardOverview() {
  const { snapshot, connected } = useLive();
  const [offers, setOffers] = useState<OfferSummary[]>([]);

  // The catalog only changes for this user when an offer is credited, so reload
  // it then instead of on every wallet refresh.
  useEffect(() => {
    let active = true;
    fetch('/api/offers', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { offers: [] }))
      .then((data) => {
        if (active) setOffers(data.offers ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [snapshot.stats.offersCompleted]);

  const rule = snapshot.cashoutRule;
  const balance = snapshot.balanceCents;
  const ready = rule.ownerBypass ? balance > 0 : balance >= rule.minCents;
  const progress = rule.ownerBypass
    ? balance > 0
      ? 100
      : 0
    : Math.min(100, Math.round((balance / Math.max(1, rule.minCents)) * 100));
  const quick = offers
    .filter((offer) => !offer.completed && !offer.locked)
    .sort((a, b) => b.payoutCents - a.payoutCents)
    .slice(0, 3);
  const level = snapshot.level;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-semibold sm:text-3xl">
            {snapshot.lifetimeEarnedCents > 0 ? 'Welcome back' : 'Welcome to Cashcade'}, {snapshot.account.username}
          </h1>
          {/* The live pill sits with the summary line so it never dangles under
              a wrapped greeting on a narrow phone. */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="pill shrink-0 whitespace-nowrap border-white/10 bg-white/[0.04] text-slate-400">
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
              {connected ? 'live' : 'reconnecting'}
            </span>
            <p className="text-sm text-slate-500">
              {snapshot.stats.offersAvailable} offers available · {snapshot.stats.pendingWithdrawals} payout
              {snapshot.stats.pendingWithdrawals === 1 ? '' : 's'} in flight
            </p>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Link href="/dashboard/offers" className="btn-ghost btn-sm justify-center">
            <Gift className="h-3.5 w-3.5" />
            Browse offers
          </Link>
          <Link href="/dashboard/cashout" className="btn-primary btn-sm justify-center">
            Cash out
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <OnboardingChecklist />

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div data-tour="balance" className="card relative overflow-hidden p-6">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 animate-aurora rounded-full bg-mint-400/10 blur-3xl" />
          <div className="relative">
            <div className="flex items-start justify-between">
              <div>
                <p className="label">Available balance</p>
                <p className="num mt-2 text-4xl font-semibold text-white sm:text-5xl">{formatCents(balance)}</p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {formatCents(snapshot.lifetimeEarnedCents)} earned all-time · {formatCents(snapshot.totalCashedOutCents)} cashed out
                </p>
              </div>
              <span className={`pill ${ready ? 'border-mint-400/30 bg-mint-400/10 text-mint-300' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>
                <Target className="h-3 w-3" />
                {ready
                  ? 'cashout ready'
                  : rule.ownerBypass
                    ? 'no balance yet'
                    : `${formatCents(rule.minCents - balance)} to unlock`}
              </span>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  {rule.ownerBypass
                    ? 'No minimum · owner account'
                    : rule.firstCashout
                      ? 'First cashout minimum'
                      : '5% earnings minimum'}{' '}
                  {!rule.ownerBypass && `· ${formatCents(rule.minCents)}`}
                </span>
                <span className="num text-slate-500">{progress}%</span>
              </div>
              <Progress value={progress} className="mt-2 h-2" />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{rule.detail}</p>
            </div>

            {/* Mobile: one full-width primary action, then two balanced
                secondary actions side by side. Desktop keeps the inline row. */}
            <div className="mt-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Link href="/dashboard/cashout" className="btn-primary btn-sm col-span-2 justify-center sm:col-span-1">
                <Banknote className="h-3.5 w-3.5" />
                {ready ? 'Withdraw in crypto' : 'Preview cashout'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/dashboard/rewards" className="btn-ghost btn-sm justify-center">
                <Coins className="h-3.5 w-3.5" />
                Ledger
              </Link>
              <Link href="/dashboard/withdrawals" className="btn-ghost btn-sm justify-center">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Track payouts
              </Link>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <p className="label">Level {level.level}</p>
            <Badge tone="plum">
              <Sparkles className="h-3 w-3" />
              {level.title}
            </Badge>
          </div>
          <p className="num mt-3 text-3xl font-semibold text-white">{level.xp.toLocaleString()} XP</p>
          <p className="mt-1 text-xs text-slate-500">
            {level.nextXp ? `${level.xpToNext} XP to ${level.nextTitle}` : 'Top tier reached'}
          </p>
          <Progress value={level.progress} tone="plum" className="mt-3 h-2" />

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <Flame className="h-3 w-3 text-gold" /> Streak
              </p>
              <p className="num mt-1 text-lg font-semibold text-white">{snapshot.account.streakDays}d</p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <Radio className="h-3 w-3 text-mint-300" /> Offers live
              </p>
              <p className="num mt-1 text-lg font-semibold text-white">{snapshot.stats.offersAvailable}</p>
            </div>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
            <span className="text-slate-300">{level.perk}.</span> Levels unlock from XP earned on every credit.
          </p>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Today"
          value={formatCents(snapshot.stats.todayCents)}
          hint="credited since midnight"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Last 7 days"
          value={formatCents(snapshot.stats.weekCents)}
          hint="rolling earnings"
          icon={<Coins className="h-4 w-4" />}
          tone="plum"
        />
        <StatCard
          label="Offers completed"
          value={String(snapshot.stats.offersCompleted)}
          hint="verified completions"
          icon={<Gift className="h-4 w-4" />}
        />
        <StatCard
          label="Cashed out"
          value={formatCents(snapshot.totalCashedOutCents)}
          hint={`${snapshot.cashoutCount} withdrawal${snapshot.cashoutCount === 1 ? '' : 's'}`}
          icon={<Banknote className="h-4 w-4" />}
          tone="gold"
        />
      </div>

      <WeeklyGoal />

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="card p-6">
          <EarningsChart data={snapshot.series} />
        </div>

        <div className="card flex flex-col p-6">
          <div className="flex items-center justify-between">
            <p className="label">Recent activity</p>
            <Link href="/dashboard/notifications" className="text-[11px] text-mint-300 hover:underline">
              View all
            </Link>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {snapshot.notifications.length === 0 ? (
              <Empty
                icon={<Sparkles className="h-5 w-5" />}
                title="No activity yet"
                body="Your offers, payouts and login alerts show up here the moment they happen."
              />
            ) : (
              snapshot.notifications.slice(0, 5).map((notification) => (
                <div key={notification.id} className="flex gap-3">
                  <span
                    className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-semibold ${
                      notification.type === 'cashout'
                        ? 'bg-mint-400/15 text-mint-300'
                        : notification.type === 'offer'
                          ? 'bg-sky-400/15 text-sky-300'
                          : notification.type === 'bonus'
                            ? 'bg-gold/15 text-gold'
                            : 'bg-plum-500/15 text-plum-300'
                    }`}
                  >
                    {notification.icon ?? notification.type.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white">{notification.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{notification.body}</p>
                    <p suppressHydrationWarning className="mt-1 text-[10px] text-slate-600">
                      <LiveTime iso={notification.createdAt} />
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 border-t border-white/[0.06] pt-4">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" />
                Stream connected
              </span>
              <span className="font-mono text-[10px] text-slate-600">SSE · 1.8s</span>
            </div>
          </div>
        </div>
      </div>

      <div data-tour="quick-offers">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="h-display text-lg font-semibold">Highest paying right now</h2>
            <p className="mt-1 text-sm text-slate-500">Verified offers with the best payout per minute.</p>
          </div>
          <Link href="/dashboard/offers" className="text-xs text-mint-300 hover:underline">
            See all offers
          </Link>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {quick.map((offer) => (
            <Link
              key={offer.slug}
              href={`/dashboard/offers/${offer.slug}`}
              className="card card-hover group flex flex-col p-4"
            >
              <div className="flex items-start justify-between">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl text-base"
                  style={{ background: `${offer.accent}1f`, color: offer.accent }}
                >
                  {offer.glyph}
                </span>
                <span className="num text-lg font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
              </div>
              <p className="mt-3 text-sm font-medium text-white">{offer.title}</p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{offer.tagline}</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-600">
                <span>
                  {offer.brand} · {offer.minutes} min
                </span>
                <span className="text-mint-300 opacity-0 transition group-hover:opacity-100">Start →</span>
              </div>
            </Link>
          ))}
          {quick.length === 0 && (
            <div className="md:col-span-3">
              <Empty title="You cleared the wall" body="Every offer is completed. Daily offers reset at midnight UTC." />
            </div>
          )}
        </div>
      </div>

      <PushToggle configured={snapshot.providers.push} />
    </div>
  );
}
