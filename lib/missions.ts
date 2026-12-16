import { one, query, tx } from './db';
import { HttpError } from './api';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { publish } from './realtime';
import { formatCents } from './format';

export type Mission = {
  key: string;
  title: string;
  description: string;
  metric: 'earned' | 'offers' | 'streak';
  target: number;
  rewardCents: number;
  glyph: string;
};

export const MISSIONS: Mission[] = [
  {
    key: 'earn_500',
    title: 'Earn $5.00 this week',
    description: 'Any combination of offers, bonuses and daily check-ins counts.',
    metric: 'earned',
    target: 500,
    rewardCents: 50,
    glyph: '◆',
  },
  {
    key: 'offers_3',
    title: 'Complete 3 offers',
    description: 'Verified completions only — rejected submissions do not count.',
    metric: 'offers',
    target: 3,
    rewardCents: 40,
    glyph: '◎',
  },
  {
    key: 'streak_3',
    title: 'Reach a 3-day streak',
    description: 'Finish at least one offer or check-in on three days in a row.',
    metric: 'streak',
    target: 3,
    rewardCents: 30,
    glyph: '◈',
  },
];

export type MissionState = Mission & {
  progress: number;
  percent: number;
  claimed: boolean;
  complete: boolean;
};

export async function getMissionState(accountId: string): Promise<MissionState[]> {
  const [earned, offers, account, claims] = await Promise.all([
    one<{ cents: number }>(
      `select coalesce(sum(amount_cents), 0)::float8 as cents from ledger
        where account_id = $1 and amount_cents > 0 and created_at >= date_trunc('week', now())`,
      [accountId],
    ),
    one<{ count: number }>(
      `select count(*)::float8 as count from offer_progress
        where account_id = $1 and status = 'completed' and completed_at >= date_trunc('week', now())`,
      [accountId],
    ),
    one<{ streak_days: number }>(`select streak_days from accounts where id = $1`, [accountId]),
    query<{ mission_key: string }>(
      `select mission_key from mission_claims where account_id = $1 and period_start = date_trunc('week', now())::date`,
      [accountId],
    ),
  ]);

  const values: Record<Mission['metric'], number> = {
    earned: Number(earned?.cents ?? 0),
    offers: Number(offers?.count ?? 0),
    streak: Number(account?.streak_days ?? 0),
  };
  const claimed = new Set(claims.map((row) => row.mission_key));

  return MISSIONS.map((mission) => {
    const progress = Math.min(values[mission.metric], mission.target);
    return {
      ...mission,
      progress,
      percent: Math.round((progress / mission.target) * 100),
      claimed: claimed.has(mission.key),
      complete: progress >= mission.target,
    };
  });
}

export async function claimMission(accountId: string, key: string) {
  const mission = MISSIONS.find((item) => item.key === key);
  if (!mission) throw new HttpError(404, 'Unknown mission.', 'mission_not_found');

  const state = await getMissionState(accountId);
  const current = state.find((item) => item.key === key)!;
  if (!current.complete) {
    throw new HttpError(400, 'Finish the mission before claiming it.', 'mission_incomplete');
  }
  if (current.claimed) {
    throw new HttpError(409, 'That mission bonus is already claimed this week.', 'already_claimed');
  }

  const balance = await tx(async (client) => {
    const inserted = await client.query(
      `insert into mission_claims (account_id, mission_key, period_start, amount_cents)
       values ($1, $2, date_trunc('week', now())::date, $3)
       on conflict do nothing
       returning id`,
      [accountId, key, mission.rewardCents],
    );
    if (!inserted.rows.length) {
      throw new HttpError(409, 'That mission bonus is already claimed this week.', 'already_claimed');
    }
    return creditAccount(
      client,
      accountId,
      mission.rewardCents,
      'bonus',
      `Mission bonus · ${mission.title}`,
      `mission-${key}`,
    );
  });

  await notify({
    accountId,
    type: 'bonus',
    title: `Mission complete +${formatCents(mission.rewardCents)}`,
    body: `${mission.title} — weekly bonus credited.`,
    url: '/dashboard/quests',
    icon: '★',
    toastKey: `mission-claim:${key}`,
  });
  await publish(accountId, 'mission_claimed', { key, cents: mission.rewardCents, balanceCents: balance });

  return { balanceCents: balance, cents: mission.rewardCents };
}

export async function countClaimableMissions(accountId: string): Promise<number> {
  const state = await getMissionState(accountId);
  return state.filter((item) => item.complete && !item.claimed).length;
}
