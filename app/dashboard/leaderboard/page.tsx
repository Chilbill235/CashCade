'use client';

import { useEffect, useState } from 'react';
import { Crown, Flame, Loader2, Medal, Trophy, Users } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty, Progress } from '@/components/ui';
import { formatCents } from '@/lib/format';

type Result = {
  range: 'week' | 'all';
  entries: Array<{ rank: number; username: string; cents: number; isYou: boolean }>;
  you: { rank: number | null; cents: number };
  totalEarners: number;
};

const PODIUM = ['order-2 sm:order-1', 'order-1 sm:order-2', 'order-3 sm:order-3'];

export default function LeaderboardPage() {
  const { tick } = useLive();
  const [range, setRange] = useState<'week' | 'all'>('week');
  const [data, setData] = useState<Result | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    fetch(`/api/leaderboard?range=${range}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [range, tick]);

  const top = data?.entries.slice(0, 3) ?? [];
  const rest = data?.entries.slice(3) ?? [];
  const max = Math.max(1, ...(data?.entries.map((entry) => entry.cents) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-semibold sm:text-3xl">Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Top earners across the wall. Usernames are partially masked — only totals are public.
          </p>
        </div>
        <div className="tab-row">
          {(['week', 'all'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setRange(option)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-[11px] font-medium transition ${
                range === option ? 'bg-mint-400 text-ink-950' : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
              }`}
            >
              {option === 'week' ? 'This week' : 'All time'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card p-5">
          {!data ? (
            <div className="flex items-center gap-2 py-16 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Calculating ranks…
            </div>
          ) : data.entries.length === 0 ? (
            <Empty
              icon={<Trophy className="h-5 w-5" />}
              title="No earnings in this window"
              body="Finish an offer to put yourself on the board."
            />
          ) : (
            <>
              <div className="grid grid-cols-3 items-end gap-2">
                {top.map((entry, index) => (
                  <div key={entry.rank} className={`${PODIUM[index]} flex flex-col items-center`}>
                    <div className="relative">
                      <span
                        className={`grid place-items-center rounded-2xl font-display font-semibold ${
                          entry.rank === 1
                            ? 'h-16 w-16 bg-gradient-to-br from-gold/30 to-gold/5 text-xl text-gold ring-1 ring-gold/40'
                            : entry.rank === 2
                              ? 'h-14 w-14 bg-white/[0.06] text-lg text-slate-200 ring-1 ring-white/15'
                              : 'h-12 w-12 bg-plum-500/15 text-base text-plum-200 ring-1 ring-plum-500/30'
                        } ${entry.isYou ? 'ring-2 ring-mint-400/70' : ''}`}
                      >
                        {entry.username.slice(0, 1).toUpperCase()}
                      </span>
                      {entry.rank === 1 && <Crown className="absolute -top-5 left-1/2 h-4 w-4 -translate-x-1/2 text-gold" />}
                    </div>
                    <p className={`mt-2 max-w-full truncate text-[10px] ${entry.isYou ? 'text-mint-300' : 'text-slate-400'}`}>
                      {entry.isYou ? 'You' : entry.username}
                    </p>
                    <p className="num text-xs font-semibold text-white">{formatCents(entry.cents)}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 space-y-1.5">
                {rest.map((entry) => (
                  <div
                    key={entry.rank}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 ${entry.isYou ? 'bg-mint-400/[0.07]' : 'hover:bg-white/[0.03]'}`}
                  >
                    <span className="num w-6 text-center text-[11px] text-slate-600">{entry.rank}</span>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-[10px] font-semibold text-slate-400">
                      {entry.username.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[11px] ${entry.isYou ? 'font-semibold text-mint-300' : 'text-slate-300'}`}>
                        {entry.isYou ? 'You' : entry.username}
                      </p>
                      <Progress value={(entry.cents / max) * 100} className="mt-1 h-1" tone={entry.isYou ? 'mint' : 'plum'} />
                    </div>
                    <span className="num text-[11px] font-medium text-white">{formatCents(entry.cents)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <p className="label">Your rank</p>
            <div className="mt-2 flex items-end gap-2">
              <p className="num text-4xl font-semibold text-white">{data?.you.rank ?? '—'}</p>
              <span className="pb-1 text-[11px] text-slate-500">
                {data?.you.rank ? `of ${data.totalEarners} earners` : 'not ranked yet'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {formatCents(data?.you.cents ?? 0)} earned {range === 'week' ? 'this week' : 'all time'}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <Badge tone="plum">
                <Flame className="h-3 w-3" />
                {range === 'week' ? 'weekly' : 'all time'}
              </Badge>
              <Badge tone="slate">
                <Users className="h-3 w-3" />
                {data?.totalEarners ?? 0} earners
              </Badge>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Medal className="h-4 w-4 text-gold" />
              <p className="text-sm font-semibold text-white">How ranking works</p>
            </div>
            <ul className="mt-3 space-y-2 text-[11px] text-slate-500">
              {[
                'Positive ledger entries only — cashouts and refunds do not count.',
                'Weekly window starts Monday 00:00 UTC.',
                'Bonuses, missions and check-ins count toward your total.',
                'Usernames are masked to three characters for privacy.',
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-mint-400/70" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
