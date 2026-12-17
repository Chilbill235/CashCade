'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeDollarSign,
  Banknote,
  Coins,
  Flame,
  Radio,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  UsersRound,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { EarningsChart } from '@/components/charts/earnings-chart';
import { Badge, Empty, PageHeader, Progress, StatCard } from '@/components/ui';
import { BalanceAmount, BalanceVisibilityToggle } from '@/components/balance-display';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { OfferSummary } from '@/lib/offer-ui';
import { PushToggle } from '@/components/push-toggle';
import { OnboardingChecklist } from '@/components/dashboard/onboarding';
import { WeeklyGoal } from '@/components/dashboard/weekly-goal';
import { ClickAdBlock } from '@/components/ads/click-ad-block';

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
      <PageHeader
        eyebrow={connected ? 'Live account' : 'Reconnecting'}
        title="Welcome"
        titleNode={
          <>
            {snapshot.lifetimeEarnedCents > 0 ? 'Welcome back' : 'Welcome to Cashcade'},{' '}
            <span className="text-gradient">{snapshot.account.username}</span>
          </>
        }
        subtitle={
          <>
            {snapshot.stats.offersAvailable} offers available · {snapshot.stats.pendingWithdrawals} payout
            {snapshot.stats.pendingWithdrawals === 1 ? '' : 's'} in flight
          </>
        }
        badge={
          <Badge tone={connected ? 'mint' : 'slate'}>
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-500'}`} />
            {connected ? 'live' : 'syncing'}
          </Badge>
        }
        actions={
          <>
            <Link href="/dashboard/offers" className="btn-ghost btn-sm h-10 min-h-10 justify-center rounded-xl px-4">
              <BadgeDollarSign className="h-4 w-4" />
              Browse offers
            </Link>
            <Link href="/dashboard/cashout" className="btn-primary btn-sm h-10 min-h-10 justify-center rounded-xl px-4">
              Cash out
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      <OnboardingChecklist />

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        {/* Balance hero: the number first, the unlock progress second, and the
            supporting totals in a divided strip so the card reads in one pass
            on a phone instead of stacking four separate cards. */}
        <section data-tour="balance" aria-label="Balance" className="card relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-5 sm:p-6">
          <span aria-hidden="true" className="corner-glow -right-24 -top-32 h-64 w-64" />
          <span
            aria-hidden="true"
            className="corner-glow -bottom-36 -left-24 h-60 w-60"
            style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.22), transparent 68%)' }}
          />
          <div className="relative flex h-full flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="label text-slate-300">Available balance</p>
                  <BalanceVisibilityToggle />
                </div>
                <p className="num mt-2 whitespace-nowrap bg-gradient-to-br from-white via-white to-mint-200/70 bg-clip-text text-[2.6rem] font-semibold leading-none tracking-tight text-transparent drop-shadow-[0_2px_18px_rgba(78,242,192,0.16)] tabular-nums sm:text-5xl">
                  <BalanceAmount cents={balance} />
                </p>
                <p className="mt-2 text-[11px] text-slate-400 sm:text-xs">
                  {formatCents(snapshot.lifetimeEarnedCents)} earned all-time · {formatCents(snapshot.totalCashedOutCents)} cashed out
                </p>
              </div>
              <span
                className={`pill ${
                  ready
                    ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
                    : 'border-white/10 bg-white/[0.04] text-slate-400'
                }`}
              >
                <Target className="h-3 w-3" />
                {ready
                  ? 'cashout ready'
                  : rule.ownerBypass
                    ? 'no balance yet'
                    : `${formatCents(rule.minCents - balance)} to unlock`}
              </span>
            </div>

            <div className="mt-5 rounded-2xl border border-white/[0.06] bg-ink-950/35 p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="min-w-0 truncate text-slate-300">
                  {rule.ownerBypass
                    ? 'No minimum · owner account'
                    : rule.firstCashout
                      ? 'First cashout minimum'
                      : '5% earnings minimum'}{' '}
                  {!rule.ownerBypass && `· ${formatCents(rule.minCents)}`}
                </span>
                <span className="num shrink-0 font-semibold tabular-nums text-mint-300">{progress}%</span>
              </div>
              <Progress value={progress} className="mt-2" ariaLabel="Cashout readiness" />
              <p className="mt-2 text-[10px] leading-relaxed text-slate-400 sm:text-[11px]">{rule.detail}</p>
            </div>

            <div className="mt-5 grid grid-cols-2 items-stretch gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Link href="/dashboard/cashout" className="btn-primary btn-sm col-span-2 h-10 min-h-10 justify-center rounded-xl px-4 sm:col-span-1">
                <Banknote className="h-3.5 w-3.5" />
                {ready ? 'Withdraw in crypto' : 'Preview cashout'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/dashboard/rewards" className="btn-ghost btn-sm h-10 min-h-10 justify-center rounded-xl px-4">
                <Coins className="h-3.5 w-3.5" />
                Ledger
              </Link>
              <Link href="/dashboard/withdrawals" className="btn-ghost btn-sm h-10 min-h-10 justify-center rounded-xl px-4">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Track payouts
              </Link>
            </div>

            <dl className="mt-auto grid grid-cols-3 divide-x divide-white/[0.06] border-t border-white/[0.08] pt-4" style={{ marginTop: 'auto' }}>
              {[
                ['Today', formatCents(snapshot.stats.todayCents)],
                ['This week', formatCents(snapshot.stats.weekCents)],
                ['Completed', String(snapshot.stats.offersCompleted)],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0 px-3 first:pl-0 last:pr-0">
                  <dt className="truncate text-[10px] uppercase tracking-[0.1em] text-slate-400">{label}</dt>
                  <dd className="num mt-1 truncate text-sm font-semibold tabular-nums text-white sm:text-base">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-label="Level and streak" className="card relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="label text-slate-300">Level {level.level}</p>
              <Badge tone="plum">
                <Sparkles className="h-3 w-3" />
                {level.title}
              </Badge>
            </div>
            <p className="num mt-2.5 text-3xl font-semibold leading-none tabular-nums text-white">{level.xp.toLocaleString()} XP</p>
            <p className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="tabular-nums">
                {level.nextXp ? `${level.xpToNext.toLocaleString()} XP to ${level.nextTitle}` : 'Top tier reached'}
              </span>
              <span className="num shrink-0 font-semibold text-plum-300">{level.progress}%</span>
            </p>
            <Progress value={level.progress} tone="plum" className="mt-3" ariaLabel="Level progress" />

            <div className="mt-4 grid grid-cols-2 items-stretch gap-3">
              <div className="flex h-full flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                  <Flame className="h-3 w-3 shrink-0 text-gold" /> Streak
                </p>
                <p className="num mt-2 text-lg font-semibold leading-none tabular-nums text-white">{snapshot.account.streakDays}d</p>
              </div>
              <div className="flex h-full flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                  <Radio className="h-3 w-3 shrink-0 text-mint-300" /> Live offers
                </p>
                <p className="num mt-2 text-lg font-semibold leading-none tabular-nums text-white">{snapshot.stats.offersAvailable}</p>
              </div>
            </div>
          </div>

          <div>
            <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
              <span className="text-slate-200">{level.perk}.</span> Levels unlock from XP earned on every credit.
            </p>
            <Link
              href="/dashboard/rewards"
              className="mt-3 inline-flex min-h-[36px] items-center gap-1 text-[11px] font-semibold text-mint-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            >
              View tier ladder <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </section>
      </div>

      {/* Quick actions: four thumb-sized routes to the things a member does most
          often, so the phone home screen does not require the More sheet. */}
      <section aria-label="Quick actions" className="stagger grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { href: '/dashboard/offers', label: 'Earn now', hint: 'Offer wall', icon: BadgeDollarSign, tone: 'text-mint-300 bg-mint-400/12 border-mint-400/25' },
          { href: '/dashboard/quests', label: 'Daily bonus', hint: snapshot.stats.dailyAvailable ? 'Ready to claim' : 'Claimed today', icon: Sparkles, tone: 'text-gold bg-gold/12 border-gold/25' },
          { href: '/dashboard/leaderboard', label: 'Leaderboard', hint: 'Top earners', icon: Trophy, tone: 'text-plum-300 bg-plum-500/15 border-plum-400/25' },
          { href: '/dashboard/rewards', label: 'Invite friends', hint: 'Earn $0.50', icon: UsersRound, tone: 'text-sky-300 bg-sky-400/12 border-sky-400/25' },
        ].map((action) => (
          <Link key={action.href} href={action.href} className="quick-tile press">
            <span className={`icon-tile relative grid h-9 w-9 place-items-center rounded-xl border ${action.tone}`}>
              <action.icon className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-white">{action.label}</span>
              <span className="block truncate text-[10px] text-slate-500">{action.hint}</span>
            </span>
          </Link>
        ))}
      </section>

      <div className="grid grid-cols-2 items-stretch gap-3 sm:gap-4 xl:grid-cols-4">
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
          icon={<BadgeDollarSign className="h-4 w-4" />}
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="card p-4 sm:p-6">
          <EarningsChart data={snapshot.series} />
        </div>

        <div className="card flex flex-col overflow-hidden">
          <div className="card-head">
            <p className="card-title">Recent activity</p>
            <Link href="/dashboard/notifications" className="text-[11px] font-medium text-mint-300 hover:underline">
              View all
            </Link>
          </div>

          <div className="flex-1 space-y-1 p-3">
            {snapshot.notifications.length === 0 ? (
              <Empty
                icon={<Sparkles className="h-5 w-5" />}
                title="No activity yet"
                body="Your offers, payouts and login alerts show up here the moment they happen."
              />
            ) : (
              snapshot.notifications.slice(0, 5).map((notification) => (
                <div
                  key={notification.id}
                  className="flex gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.03]"
                >
                  <span
                    className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-semibold ${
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-white">{notification.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">{notification.body}</p>
                    <p suppressHydrationWarning className="mt-1 text-[10px] tabular-nums text-slate-500" title={new Date(notification.createdAt).toLocaleString()}>
                      <LiveTime iso={notification.createdAt} />
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-white/[0.06] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
                {connected ? 'Stream connected' : 'Reconnecting'}
              </span>
              <span className="font-mono text-[10px] text-slate-600">SSE · 1.8s</span>
            </div>
          </div>
        </div>
      </div>

      <section data-tour="quick-offers" aria-label="Highest paying offers">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="h-display text-lg font-semibold">Highest paying right now</h2>
            <p className="mt-1 text-[13px] text-slate-500">Verified offers with the best payout per minute.</p>
          </div>
          <Link href="/dashboard/offers" className="shrink-0 text-xs font-medium text-mint-300 hover:underline">
            See all offers →
          </Link>
        </div>

        <div className="stagger mt-4 grid items-stretch gap-3 md:grid-cols-3">
          {quick.map((offer) => (
            <Link
              key={offer.slug}
              href={`/dashboard/offers/${offer.slug}`}
              className="card card-hover group flex h-full flex-col justify-between overflow-hidden rounded-2xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            >
              <div className="flex items-start justify-between">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl text-base"
                  style={{ background: `${offer.accent}1f`, color: offer.accent }}
                >
                  {offer.glyph}
                </span>
                <span className="num text-lg font-semibold tabular-nums text-mint-300">
                  {offer.variablePayout ? `up to ${formatCents(offer.maxPayoutCents ?? offer.payoutCents)}` : formatCents(offer.payoutCents)}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-white">{offer.title}</p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{offer.tagline}</p>
              <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-slate-400">
                <span>
                  {offer.brand} · {offer.minutes} min
                </span>
                <span className="text-mint-300 transition group-hover:translate-x-0.5">Start →</span>
              </div>
            </Link>
          ))}
          {quick.length === 0 && (
            <div className="md:col-span-3">
              <Empty title="You cleared the wall" body="Every offer is completed. Daily offers reset at midnight UTC." />
            </div>
          )}
        </div>
      </section>

      <div className="space-y-4">
        <ClickAdBlock />
        <PushToggle configured={snapshot.providers.push} />
      </div>
    </div>
  );
}
