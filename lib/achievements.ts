import { query } from './db';
import { levelFromXp } from './levels';
import { notify } from './notify';
import { publish } from './realtime';

export type AchievementMetric =
  | 'offers'
  | 'earned'
  | 'streak'
  | 'cashouts'
  | 'level'
  | 'referrals'
  | 'checkins'
  | 'maxCashout';

export type Achievement = {
  key: string;
  title: string;
  description: string;
  metric: AchievementMetric;
  target: number;
  glyph: string;
  tone: 'mint' | 'plum' | 'gold' | 'blue';
};

export const ACHIEVEMENTS: Achievement[] = [
  { key: 'first_offer', title: 'First credit', description: 'Complete your first offer', metric: 'offers', target: 1, glyph: '✦', tone: 'mint' },
  { key: 'five_offers', title: 'On a roll', description: 'Complete 5 offers', metric: 'offers', target: 5, glyph: '◈', tone: 'plum' },
  { key: 'earned_10', title: 'Ten spot', description: 'Earn $10 lifetime', metric: 'earned', target: 1000, glyph: '◎', tone: 'gold' },
  { key: 'earned_100', title: 'Century club', description: 'Earn $100 lifetime', metric: 'earned', target: 10_000, glyph: '♛', tone: 'gold' },
  { key: 'streak_7', title: 'Week warrior', description: 'Hold a 7-day streak', metric: 'streak', target: 7, glyph: '▲', tone: 'mint' },
  { key: 'first_cashout', title: 'Paid out', description: 'Request your first crypto payout', metric: 'cashouts', target: 1, glyph: '⇪', tone: 'mint' },
  { key: 'level_3', title: 'Hustler', description: 'Reach level 3', metric: 'level', target: 3, glyph: '⚡', tone: 'plum' },
  { key: 'referrer', title: 'Recruiter', description: 'Invite someone who earns', metric: 'referrals', target: 1, glyph: '☺', tone: 'blue' },
  { key: 'checkin_7', title: 'Ritual', description: 'Check in 7 times', metric: 'checkins', target: 7, glyph: '✓', tone: 'gold' },
  { key: 'cashout_1000', title: 'High roller', description: 'Cash out $10+ in one payout', metric: 'maxCashout', target: 1000, glyph: '◆', tone: 'plum' },
];

async function metrics(accountId: string): Promise<Record<AchievementMetric, number>> {
  const rows = await query<any>(
    `select
       (select count(*) from offer_progress where account_id = $1 and status = 'completed')::float8 as offers,
       (select lifetime_earned_cents::float8 from accounts where id = $1) as earned,
       (select streak_days from accounts where id = $1) as streak,
       (select cashout_count from accounts where id = $1) as cashouts,
       (select xp from accounts where id = $1) as xp,
       (select count(*) from accounts where referred_by = $1)::float8 as referrals,
       (select count(*) from daily_checkins where account_id = $1)::float8 as checkins,
       (select coalesce(max(amount_cents), 0)::float8 from withdrawals
          where account_id = $1 and status = 'completed') as max_cashout`,
    [accountId],
  );
  const row = rows[0] ?? {};
  return {
    offers: Number(row.offers ?? 0),
    earned: Number(row.earned ?? 0),
    streak: Number(row.streak ?? 0),
    cashouts: Number(row.cashouts ?? 0),
    level: levelFromXp(Number(row.xp ?? 0)).level,
    referrals: Number(row.referrals ?? 0),
    checkins: Number(row.checkins ?? 0),
    maxCashout: Number(row.max_cashout ?? 0),
  };
}

export async function getAchievements(accountId: string) {
  const [values, unlocked] = await Promise.all([
    metrics(accountId),
    query<{ achievement_key: string; unlocked_at: string }>(
      `select achievement_key, unlocked_at from achievement_unlocks where account_id = $1`,
      [accountId],
    ),
  ]);
  const unlockedMap = new Map(unlocked.map((row) => [row.achievement_key, row.unlocked_at]));

  return ACHIEVEMENTS.map((achievement) => ({
    ...achievement,
    progress: Math.min(values[achievement.metric], achievement.target),
    percent: Math.round((Math.min(values[achievement.metric], achievement.target) / achievement.target) * 100),
    unlocked: unlockedMap.has(achievement.key),
    unlockedAt: unlockedMap.get(achievement.key) ?? null,
  }));
}

/** Persists newly earned badges and pings the user once per badge. */
export async function syncAchievements(accountId: string): Promise<string[]> {
  try {
    const values = await metrics(accountId);
    const earned = ACHIEVEMENTS.filter((achievement) => values[achievement.metric] >= achievement.target);
    if (!earned.length) return [];

    const fresh: Achievement[] = [];
    for (const achievement of earned) {
      const inserted = await query(
        `insert into achievement_unlocks (account_id, achievement_key)
         values ($1, $2)
         on conflict do nothing
         returning achievement_key`,
        [accountId, achievement.key],
      );
      if (inserted.length) fresh.push(achievement);
    }

    for (const achievement of fresh) {
      await notify({
        accountId,
        type: 'bonus',
        title: `Badge unlocked · ${achievement.title}`,
        body: achievement.description,
        url: '/dashboard/quests',
        icon: achievement.glyph,
      });
    }
    if (fresh.length) {
      await publish(accountId, 'achievement_unlocked', {
        keys: fresh.map((achievement) => achievement.key),
      });
    }
    return fresh.map((achievement) => achievement.key);
  } catch (error) {
    console.warn('[achievements] sync failed', error);
    return [];
  }
}
