'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Coins, Gift, Loader2, Sparkles, Star, TrendingUp } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { EarningsChart } from '@/components/charts/earnings-chart';
import { Badge, CopyField, Empty, PageHeader, Progress, SectionTitle, StatCard } from '@/components/ui';
import { TIERS } from '@/lib/levels';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import { ClickAdBlock } from '@/components/ads/click-ad-block';

type LedgerEntry = {
  id: number;
  kind: string;
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  refId: string | null;
  createdAt: string;
};

const KIND_STYLE: Record<string, { tone: string; label: string }> = {
  earning: { tone: 'mint', label: 'Offer' },
  bonus: { tone: 'gold', label: 'Bonus' },
  referral: { tone: 'plum', label: 'Referral' },
  cashout: { tone: 'blue', label: 'Cashout' },
  adjustment: { tone: 'amber', label: 'Adjustment' },
};

export default function RewardsPage() {
  const { snapshot, tick } = useLive();
  const [ledger, setLedger] = useState<LedgerEntry[] | null>(null);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/wallet?ledger=1', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { ledger: [] }))
      .then((data) => {
        if (active) setLedger(data.ledger ?? []);
      })
      .catch(() => {
        if (active) setLedger([]);
      });
    return () => {
      active = false;
    };
  }, [tick]);

  const level = snapshot.level;
  const referralUrl = origin ? `${origin}/signup?ref=${snapshot.account.referralCode}` : '';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Balance"
        title="Rewards"
        icon={<Coins className="h-5 w-5" />}
        subtitle="Every credit, bonus and cashout is written to an append-only ledger with a running balance."
        actions={
          <Link href="/dashboard/cashout" className="btn-primary btn-sm justify-center">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Cash out
          </Link>
        }
      />

      <div className="grid gap-3 grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Balance" value={formatCents(snapshot.balanceCents)} hint="available now" icon={<Coins className="h-4 w-4" />} />
        <StatCard
          label="Lifetime earned"
          value={formatCents(snapshot.lifetimeEarnedCents)}
          hint="all approved rewards"
          icon={<TrendingUp className="h-4 w-4" />}
          tone="plum"
        />
        <StatCard
          label="Streak"
          value={`${snapshot.account.streakDays} days`}
          hint="3 · 7 · 14 · 30 pay bonuses"
          icon={<Star className="h-4 w-4" />}
          tone="gold"
        />
        <StatCard
          label="Completed"
          value={String(snapshot.stats.offersCompleted)}
          hint="verified tasks"
          icon={<Gift className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card p-6">
          <EarningsChart data={snapshot.series} />
        </div>

        <div className="space-y-4">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <p className="label">Tier ladder</p>
            <Badge tone="plum">Lv {level.level}</Badge>
          </div>
          <p className="num mt-2 text-2xl font-semibold text-white">
            {level.xp.toLocaleString()} <span className="text-sm font-normal text-slate-500">XP</span>
          </p>
          <Progress value={level.progress} tone="plum" className="mt-3" />
          <p className="mt-1.5 text-[11px] text-slate-500">
            {level.nextXp ? `${level.xpToNext} XP to ${level.nextTitle}` : 'Top tier reached'}
          </p>

          <div className="mt-5 space-y-1.5">
            {TIERS.map((tier) => {
              const active = tier.level === level.level;
              const reached = level.xp >= tier.xp;
              return (
                <div
                  key={tier.level}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[11px] ${
                    active ? 'bg-white/[0.05]' : ''
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-md text-[10px] font-semibold ${
                      reached ? 'bg-mint-400/15 text-mint-300' : 'bg-white/[0.04] text-slate-600'
                    }`}
                  >
                    {tier.level}
                  </span>
                  <span className={reached ? 'text-slate-300' : 'text-slate-600'}>{tier.title}</span>
                  <span className="ml-auto text-slate-600">{tier.xp.toLocaleString()} XP</span>
                </div>
              );
            })}
          </div>
        </div>
        <ClickAdBlock />
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden">
          <div className="card-head">
            <SectionTitle title="Ledger" subtitle="Newest first · immutable entries" />
          </div>

          {ledger === null ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading ledger…
            </div>
          ) : ledger.length === 0 ? (
            <div className="p-5">
              <Empty
                icon={<Sparkles className="h-5 w-5" />}
                title="Your ledger is empty"
                body="Complete your first offer to create the first credit."
                action={
                  <Link href="/dashboard/offers" className="btn-primary btn-sm">
                    Browse offers
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {ledger.map((entry) => {
                const style = KIND_STYLE[entry.kind] ?? KIND_STYLE.earning;
                const positive = entry.amountCents >= 0;
                return (
                  <div key={entry.id} className="flex items-center gap-2.5 px-4 py-3 sm:gap-3 sm:px-5">
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                        positive ? 'bg-mint-400/10 text-mint-300' : 'bg-white/[0.05] text-slate-400'
                      }`}
                    >
                      {positive ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white">{entry.description}</p>
                      <p className="mt-0.5 text-[10px] text-slate-600">
                        <LiveTime iso={entry.createdAt} /> · balance {formatCents(entry.balanceAfterCents)}
                      </p>
                    </div>
                    <span className="hidden sm:inline-flex">
                      <Badge tone={style.tone}>{style.label}</Badge>
                    </span>
                    <p className={`num shrink-0 text-right text-sm font-semibold ${positive ? 'text-mint-300' : 'text-slate-300'}`}>
                      {positive ? '+' : '-'}
                      {formatCents(Math.abs(entry.amountCents))}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <p className="label">Invite & earn</p>
            <p className="mt-2 text-sm text-slate-400">
              You get <span className="text-mint-300">$0.50</span> when someone you invite completes their first offer.
            </p>
            <div className="mt-3">
              <CopyField value={referralUrl} hint={`Code: ${snapshot.account.referralCode}`} />
            </div>
          </div>

          <div className="card p-5">
            <p className="label">Cashout rule</p>
            <p className="num mt-2 text-xl font-semibold text-white">
              {snapshot.cashoutRule.ownerBypass ? 'No minimum' : `${formatCents(snapshot.cashoutRule.minCents)} minimum`}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{snapshot.cashoutRule.detail}</p>
            <div className="mt-3">
              <Progress
                value={
                  snapshot.cashoutRule.ownerBypass
                    ? snapshot.balanceCents > 0
                      ? 100
                      : 0
                    : Math.min(
                        100,
                        Math.round((snapshot.balanceCents / Math.max(1, snapshot.cashoutRule.minCents)) * 100),
                      )
                }
              />
            </div>
          </div>

          <div className="card p-5">
            <p className="label">Streak bonuses</p>
            <div className="mt-2 space-y-1.5 text-[11px]">
              {[
                ['3 days', '+$0.50'],
                ['7 days', '+$1.50'],
                ['14 days', '+$3.00'],
                ['30 days', '+$7.50'],
              ].map(([day, bonus]) => (
                <div key={day} className="flex items-center justify-between">
                  <span className="text-slate-500">{day}</span>
                  <span className="num font-medium text-gold">{bonus}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
              Bonuses fire automatically on the day your streak hits the milestone.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
