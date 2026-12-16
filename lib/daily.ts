import { one, query, tx } from './db';
import { HttpError } from './api';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { publish } from './realtime';
import { formatCents } from './format';
import { syncAchievements } from './achievements';

export const DAILY_CYCLE_CENTS = [5, 5, 10, 10, 15, 15, 25];

export type DailyState = {
  claimedToday: boolean;
  cycleDay: number;
  rewardCents: number;
  cycle: number[];
  history: Array<{ date: string; cycleDay: number; cents: number }>;
  streak: number;
};

export async function getDailyState(accountId: string): Promise<DailyState> {
  const [today, yesterday, history, week] = await Promise.all([
    one<any>(`select cycle_day, amount_cents::float8 as amount_cents from daily_checkins where account_id = $1 and checkin_date = current_date`, [accountId]),
    one<any>(`select cycle_day from daily_checkins where account_id = $1 and checkin_date = current_date - 1`, [accountId]),
    query<any>(
      `select checkin_date::text as date, cycle_day, amount_cents::float8 as amount_cents
         from daily_checkins where account_id = $1 order by checkin_date desc limit 7`,
      [accountId],
    ),
    one<{ count: number }>(
      `select count(*)::float8 as count from daily_checkins where account_id = $1 and checkin_date > current_date - 7`,
      [accountId],
    ),
  ]);

  const cycleDay = today
    ? Number(today.cycle_day)
    : yesterday
      ? (Number(yesterday.cycle_day) % 7) + 1
      : 1;

  return {
    claimedToday: Boolean(today),
    cycleDay,
    rewardCents: DAILY_CYCLE_CENTS[cycleDay - 1] ?? 5,
    cycle: DAILY_CYCLE_CENTS,
    history: history.map((row) => ({
      date: row.date,
      cycleDay: Number(row.cycle_day),
      cents: Number(row.amount_cents),
    })),
    streak: Number(week?.count ?? 0),
  };
}

export async function claimDaily(accountId: string) {
  const state = await getDailyState(accountId);
  if (state.claimedToday) {
    throw new HttpError(429, 'Today’s check-in is already claimed. Come back after midnight UTC.', 'already_claimed');
  }

  const result = await tx(async (client) => {
    const yesterday = await client.query(
      `select cycle_day from daily_checkins where account_id = $1 and checkin_date = current_date - 1`,
      [accountId],
    );
    const cycleDay = yesterday.rows[0] ? (Number(yesterday.rows[0].cycle_day) % 7) + 1 : 1;
    const cents = DAILY_CYCLE_CENTS[cycleDay - 1] ?? 5;

    const inserted = await client.query(
      `insert into daily_checkins (account_id, cycle_day, amount_cents)
       values ($1, $2, $3)
       on conflict do nothing
       returning id`,
      [accountId, cycleDay, cents],
    );
    if (!inserted.rows.length) {
      throw new HttpError(429, 'Today’s check-in is already claimed.', 'already_claimed');
    }

    const balance = await creditAccount(
      client,
      accountId,
      cents,
      'bonus',
      `Daily check-in · day ${cycleDay} of 7`,
      `checkin-${new Date().toISOString().slice(0, 10)}`,
    );
    return { cycleDay, cents, balance };
  });

  await notify({
    accountId,
    type: 'bonus',
    title: `Daily check-in +${formatCents(result.cents)}`,
    body: `Day ${result.cycleDay} of 7 claimed. Day 7 pays ${formatCents(DAILY_CYCLE_CENTS[6])}.`,
    url: '/dashboard/quests',
    icon: '✓',
    toastKey: 'daily-claim',
  });
  await publish(accountId, 'daily_claimed', {
    cents: result.cents,
    cycleDay: result.cycleDay,
    balanceCents: result.balance,
  });
  await syncAchievements(accountId);

  return { ...result, balanceCents: result.balance };
}
