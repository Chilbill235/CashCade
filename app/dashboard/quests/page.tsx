'use client';

import { useEffect, useState } from 'react';
import { CalendarCheck, Check, Clock, Flame, Loader2, Lock, Sparkles, Star, Target, Trophy } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { Badge, Empty, PageHeader, Progress, SectionTitle } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { formatCents } from '@/lib/format';

type Daily = {
  claimedToday: boolean;
  cycleDay: number;
  rewardCents: number;
  cycle: number[];
  history: Array<{ date: string; cycleDay: number; cents: number }>;
  streak: number;
};

type Mission = {
  key: string;
  title: string;
  description: string;
  glyph: string;
  target: number;
  rewardCents: number;
  progress: number;
  percent: number;
  claimed: boolean;
  complete: boolean;
};

type Achievement = {
  key: string;
  title: string;
  description: string;
  glyph: string;
  tone: 'mint' | 'plum' | 'gold' | 'blue';
  progress: number;
  percent: number;
  unlocked: boolean;
  unlockedAt: string | null;
};

const TONE_CLASS: Record<string, string> = {
  mint: 'border-mint-400/30 bg-mint-400/[0.08] text-mint-300',
  plum: 'border-plum-500/30 bg-plum-500/[0.08] text-plum-300',
  gold: 'border-gold/30 bg-gold/[0.08] text-gold',
  blue: 'border-sky-400/25 bg-sky-400/[0.08] text-sky-300',
};

export default function QuestsPage() {
  const { snapshot, tick, refresh, toast } = useLive();
  const [daily, setDaily] = useState<Daily | null>(null);
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [achievements, setAchievements] = useState<Achievement[] | null>(null);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const [resetIn, setResetIn] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/rewards/daily', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/missions', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/achievements', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([dailyData, missionData, achievementData]) => {
        if (!active) return;
        setDaily(dailyData?.daily ?? null);
        setMissions(missionData?.missions ?? []);
        setAchievements(achievementData?.achievements ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [tick]);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      const diff = Math.max(0, next - now.getTime());
      const hours = Math.floor(diff / 3_600_000);
      const minutes = Math.floor((diff % 3_600_000) / 60_000);
      const seconds = Math.floor((diff % 60_000) / 1000);
      setResetIn(`${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  async function claimDaily() {
    setClaiming('daily');
    try {
      const response = await fetch('/api/rewards/daily', { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not claim today.', 'error');
        return;
      }
      setDaily(data.daily);
      setCelebrate(Date.now());
      toast(`+${formatCents(data.result.cents)} daily bonus`, 'success', `Day ${data.result.cycleDay} of 7`, undefined, 'daily-claim');
      await refresh();
    } finally {
      setClaiming(null);
    }
  }

  async function claimMission(key: string) {
    setClaiming(key);
    try {
      const response = await fetch('/api/missions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not claim that mission.', 'error');
        return;
      }
      setMissions(data.missions);
      setCelebrate(Date.now());
      toast(`+${formatCents(data.result.cents)} mission bonus`, 'success', 'Weekly mission', undefined, `mission-claim:${key}`);
      await refresh();
    } finally {
      setClaiming(null);
    }
  }

  const unlocked = achievements?.filter((item) => item.unlocked).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Streaks · missions · badges"
        title="Quests"
        badge={
          <Badge tone="gold">
            <Flame className="h-3 w-3" />
            {snapshot.account.streakDays}-day streak
          </Badge>
        }
        subtitle="Daily check-ins, weekly missions and permanent badges. Every claim lands in your ledger instantly."
      />

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="card relative overflow-hidden p-5">
          {celebrate > 0 && <Confetti key={celebrate} />}
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                  <CalendarCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Daily check-in</p>
                  <p className="text-[11px] text-slate-500">A 7-day reward ladder that resets if you miss a day.</p>
                </div>
              </div>
              <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
                <Clock className="h-3 w-3" />
                resets in {resetIn}
              </span>
            </div>

            {!daily ? (
              <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading daily ladder…
              </div>
            ) : (
              <>
                <div className="no-scrollbar -mx-1 mt-5 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0 sm:pb-0">
                  {daily.cycle.map((cents, index) => {
                    const day = index + 1;
                    const claimed = daily.claimedToday ? day <= daily.cycleDay : day < daily.cycleDay;
                    const current = day === daily.cycleDay;
                    return (
                      <div
                        key={day}
                        className={`relative w-[4.6rem] shrink-0 snap-start rounded-xl border px-2 py-3 text-center transition sm:w-auto ${
                          current
                            ? 'border-mint-400/50 bg-mint-400/[0.08]'
                            : claimed
                              ? 'border-white/[0.08] bg-white/[0.03]'
                              : 'border-white/[0.06] bg-transparent'
                        }`}
                      >
                        <p className="text-[9px] uppercase tracking-[0.1em] text-slate-600">D{day}</p>
                        <p className={`num mt-1 text-xs font-semibold ${current ? 'text-mint-300' : claimed ? 'text-slate-300' : 'text-slate-600'}`}>
                          {formatCents(cents)}
                        </p>
                        {claimed && (
                          <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-mint-400 text-ink-950">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                        {day === 7 && !claimed && <span className="absolute inset-x-0 -bottom-2 text-[9px] text-gold">bonus</span>}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      {daily.claimedToday
                        ? `Claimed today. Tomorrow pays ${formatCents(daily.cycle[daily.cycleDay % 7])}.`
                        : `Day ${daily.cycleDay} pays ${formatCents(daily.rewardCents)}.`}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      {daily.history.length} check-in{daily.history.length === 1 ? '' : 's'} in the last week
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={claimDaily}
                    disabled={daily.claimedToday || claiming === 'daily'}
                    className={daily.claimedToday ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}
                  >
                    {claiming === 'daily' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {daily.claimedToday ? 'Claimed today' : `Claim ${formatCents(daily.rewardCents)}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="card p-5">
          <SectionTitle title="Badges" subtitle={`${unlocked} of ${achievements?.length ?? 0} unlocked`} />
          <div className="mt-3">
            {!achievements ? (
              <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading badges…
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {achievements.slice(0, 6).map((achievement) => (
                  <div
                    key={achievement.key}
                    className={`rounded-xl border p-2.5 ${achievement.unlocked ? TONE_CLASS[achievement.tone] : 'border-white/[0.06] bg-white/[0.02] text-slate-500'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm">{achievement.glyph}</span>
                      {achievement.unlocked ? <Check className="h-3 w-3" /> : <Lock className="h-3 w-3 opacity-50" />}
                    </div>
                    <p className="mt-1 truncate text-[11px] font-medium">{achievement.title}</p>
                    <p className="truncate text-[9px] opacity-70">{achievement.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <SectionTitle
          title="Weekly missions"
          subtitle="Reset every Monday at 00:00 UTC. Claim each bonus once per week."
          action={<Badge tone="plum"><Target className="h-3 w-3" /> {snapshot.level.title}</Badge>}
        />

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {!missions
            ? Array.from({ length: 3 }).map((_, index) => <div key={index} className="card h-36 animate-pulse p-5" />)
            : missions.map((mission) => (
                <div key={mission.key} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-plum-500/10 text-plum-300">{mission.glyph}</span>
                    <span className="num text-sm font-semibold text-mint-300">+{formatCents(mission.rewardCents)}</span>
                  </div>
                  <p className="mt-3 text-sm font-medium text-white">{mission.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{mission.description}</p>
                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between text-[10px] text-slate-600">
                      <span>{mission.progress} / {mission.target}</span>
                      <span>{mission.percent}%</span>
                    </div>
                    <Progress value={mission.percent} tone="plum" className="mt-1.5" />
                    <button
                      type="button"
                      onClick={() => claimMission(mission.key)}
                      disabled={!mission.complete || mission.claimed || claiming === mission.key}
                      className={`mt-3 w-full ${mission.complete && !mission.claimed ? 'btn-primary' : 'btn-ghost'} btn-sm justify-center`}
                    >
                      {claiming === mission.key ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : mission.claimed ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Star className="h-3.5 w-3.5" />
                      )}
                      {mission.claimed ? 'Claimed this week' : mission.complete ? 'Claim bonus' : 'In progress'}
                    </button>
                  </div>
                </div>
              ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-white">All achievements</p>
            <p className="mt-1 text-[11px] text-slate-500">Permanent milestones. Unlocks trigger a push and in-app notification.</p>
          </div>
          <Badge tone="mint">
            <Trophy className="h-3 w-3" />
            {unlocked}/{achievements?.length ?? 0}
          </Badge>
        </div>

        {!achievements ? (
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
          </div>
        ) : achievements.length === 0 ? (
          <div className="mt-4">
            <Empty title="No badges yet" body="Complete an offer to unlock your first badge." />
          </div>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((achievement) => (
              <div
                key={achievement.key}
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  achievement.unlocked ? TONE_CLASS[achievement.tone] : 'border-white/[0.06] bg-white/[0.02]'
                }`}
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm ${achievement.unlocked ? 'bg-white/[0.08]' : 'bg-white/[0.03] text-slate-600'}`}>
                  {achievement.unlocked ? achievement.glyph : <Lock className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-medium ${achievement.unlocked ? 'text-white' : 'text-slate-400'}`}>{achievement.title}</p>
                  <p className="truncate text-[10px] text-slate-500">{achievement.description}</p>
                  {!achievement.unlocked && <Progress value={achievement.percent} className="mt-2 h-1" />}
                  {achievement.unlocked && <p className="mt-1 text-[10px] opacity-70">Unlocked</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
