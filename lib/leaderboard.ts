import { one, query } from './db';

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

const mask = (username: string) => {
  const clean = username.replace(/\s+/g, '');
  if (clean.length <= 3) return `${clean.slice(0, 1)}•••`;
  return `${clean.slice(0, 3)}•••${clean.slice(-1)}`;
};

export async function getLeaderboard(accountId: string, range: 'week' | 'all'): Promise<LeaderboardResult> {
  const filter = range === 'week' ? 'and l.created_at >= date_trunc(\'week\', now())' : '';

  const rows = await query<any>(
    `select a.id, a.username, a.avatar_seed, coalesce(sum(l.amount_cents), 0)::float8 as cents
       from ledger l
       join accounts a on a.id = l.account_id
      where l.amount_cents > 0 ${filter}
      group by a.id, a.username, a.avatar_seed
      having coalesce(sum(l.amount_cents), 0) > 0
      order by cents desc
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
