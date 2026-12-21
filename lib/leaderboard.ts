import { one, query, tx } from './db';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { publish } from './realtime';
import { syncAchievements } from './achievements';
import { formatCents } from './format';

export type LeaderboardRow = {
  rank: number;
  username: string;
  cents: number;
  isYou: boolean;
};

export type LeaderboardResult = {
  range: 'week' | 'all';
  entries: LeaderboardRow[];
  you: { rank: number | null; cents: number };
  totalEarners: number;
};

/** Weekly prizes for the top three earners (Monday 00:00 UTC to Sunday 23:59 UTC). */
export const WEEKLY_PRIZES = [500, 300, 200] as const;

const mask = (username: string) => {
  const clean = username.replace(/\s+/g, '');
  if (clean.length <= 3) return `${clean.slice(0, 1)}•••`;
  return `${clean.slice(0, 3)}•••${clean.slice(-1)}`;
};

/**
 * Start of the current week in UTC, as a timestamptz expression.
 * `date_trunc('week', now())` follows the database session timezone, which can
 * differ from UTC; the leaderboard promises Monday 00:00 UTC, so it is pinned.
 */
const WEEK_START_UTC = `(date_trunc('week', (now() at time zone 'utc')) at time zone 'utc')`;

export async function getLeaderboard(accountId: string, range: 'week' | 'all'): Promise<LeaderboardResult> {
  const filter = range === 'week' ? `and l.created_at >= ${WEEK_START_UTC}` : '';

  const rows = await query<any>(
    `select a.id, a.username, a.avatar_seed, coalesce(sum(l.amount_cents), 0)::float8 as cents
       from ledger l
       join accounts a on a.id = l.account_id
      where l.amount_cents > 0 ${filter}
      group by a.id, a.username, a.avatar_seed
      having coalesce(sum(l.amount_cents), 0) > 0
      order by cents desc, a.id asc
      limit 20`,
  );

  const you = await one<any>(
    `with totals as (
       select l.account_id, sum(l.amount_cents)::float8 as cents
         from ledger l where l.amount_cents > 0 ${filter}
        group by l.account_id
     )
     select rank::float8 as rank, cents::float8 as cents
       from (
         select account_id, cents, rank() over (order by cents desc) as rank
           from totals
       ) ranked
      where account_id = $1`,
    [accountId],
  );

  const total = await one<{ count: number }>(
    `select count(distinct l.account_id)::float8 as count from ledger l where l.amount_cents > 0 ${filter}`,
  );

  return {
    range,
    entries: rows.map((row, index) => ({
      rank: index + 1,
      username: mask(row.username as string),
      cents: Number(row.cents ?? 0),
      isYou: row.id === accountId,
    })),
    you: { rank: you?.rank != null ? Number(you.rank) : null, cents: Number(you?.cents ?? 0) },
    totalEarners: Number(total?.count ?? 0),
  };
}

let awardsReady: Promise<void> | null = null;

async function ensureAwardsTable(): Promise<void> {
  if (!awardsReady) {
    awardsReady = query(
      `create table if not exists leaderboard_awards (
         id bigserial primary key,
         period_start date not null,
         account_id text not null,
         rank integer not null,
         amount_cents integer not null,
         created_at timestamptz not null default now(),
         unique (period_start, account_id)
       )`,
    )
      .then(() => undefined)
      .catch((error) => {
        awardsReady = null;
        throw error;
      });
  }
  await awardsReady;
}

export type LeaderboardAwardResult = {
  periodStart: string;
  periodEnd: string;
  awarded: Array<{ rank: number; accountId: string; username: string; cents: number; prizeCents: number }>;
};

/** Monday 00:00 UTC of the current week (exclusive end of the week that just ended). */
export function currentWeekStartUtc(now = new Date()): Date {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  return new Date(today - daysSinceMonday * 86_400_000);
}

/**
 * Awards last week's top three earners. Idempotent: rerunning for the same
 * period never pays twice, because each (period, account) is unique and the
 * ledger credit commits in the same transaction as the award row.
 */
export async function awardWeeklyLeaderboard(now = new Date()): Promise<LeaderboardAwardResult> {
  await ensureAwardsTable();
  const periodEnd = currentWeekStartUtc(now);
  const periodStart = new Date(periodEnd.getTime() - 7 * 86_400_000);
  const periodDate = periodStart.toISOString().slice(0, 10);

  const rows = await query<any>(
    `select a.id, a.username, coalesce(sum(l.amount_cents), 0)::float8 as cents
       from ledger l
       join accounts a on a.id = l.account_id
      where l.amount_cents > 0
        and l.created_at >= $1
        and l.created_at < $2
        and a.role = 'user'
      group by a.id, a.username
      having coalesce(sum(l.amount_cents), 0) > 0
      order by cents desc, a.id asc
      limit 3`,
    [periodStart.toISOString(), periodEnd.toISOString()],
  );

  const awarded: LeaderboardAwardResult['awarded'] = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const prizeCents = Number(WEEKLY_PRIZES[index] ?? 0);
    if (prizeCents <= 0) continue;
    const rank = index + 1;
    const cents = Number(row.cents ?? 0);

    const balance = await tx(async (client) => {
      const inserted = await client.query(
        `insert into leaderboard_awards (period_start, account_id, rank, amount_cents)
         values ($1::date, $2, $3, $4)
         on conflict (period_start, account_id) do nothing
         returning id`,
        [periodDate, String(row.id), rank, prizeCents],
      );
      if (!inserted.rows.length) return null;
      return creditAccount(
        client,
        String(row.id),
        prizeCents,
        'bonus',
        `Weekly leaderboard prize · #${rank} for ${periodDate}`,
        `leaderboard-${periodDate}-${rank}`,
        { periodStart: periodDate, rank, cents },
      );
    });
    if (balance === null) continue;

    const username = String(row.username ?? '');
    await notify({
      accountId: String(row.id),
      type: 'bonus',
      title: `Leaderboard prize +${formatCents(prizeCents)}`,
      body: `You finished #${rank} on the weekly leaderboard with ${formatCents(cents)} earned. The prize is in your balance.`,
      url: '/dashboard/leaderboard',
      icon: '★',
      toastKey: `leaderboard-prize:${periodDate}:${rank}`,
    }).catch(() => undefined);
    await publish(String(row.id), 'leaderboard_awarded', {
      rank,
      cents,
      prizeCents,
      balanceCents: balance,
    }).catch(() => undefined);
    await syncAchievements(String(row.id)).catch(() => undefined);

    awarded.push({ rank, accountId: String(row.id), username, cents, prizeCents });
  }

  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    awarded,
  };
}
