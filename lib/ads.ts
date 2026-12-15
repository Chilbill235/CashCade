import { one, query, tx } from './db';
import { HttpError } from './api';
import { creditAccount } from './wallet';

function envInt(name: string, fallback: number, min: number, max: number): number {
  const value = Math.round(Number(process.env[name]));
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

/**
 * How long a sponsored break has to stay on screen before it can pay. The value
 * is stamped on each break row, so changing it never breaks an open one.
 */
export const AD_BREAK_SECONDS = envInt('AD_BREAK_SECONDS', 30, 10, 120);
/** Reward for one completed break. Resets once per UTC day. */
export const AD_BREAK_REWARD_CENTS = envInt('AD_BREAK_REWARD_CENTS', 20, 1, 100);
/**
 * Minimum gap between rewarded break offers. The client only offers one while
 * today's reward is unclaimed and caps a session at two cards, so this is a
 * floor rather than a fixed cadence — ads should never feel like a paywall.
 */
export const AD_BREAK_INTERVAL_MS = envInt('AD_BREAK_INTERVAL_MINUTES', 25, 10, 180) * 60_000;
/**
 * A break only counts while the page keeps beating. If the tab is hidden or
 * closed the last beat goes stale and the claim is refused, so starting a break
 * and walking away cannot earn anything.
 */
const HEARTBEAT_GRACE_SECONDS = 20;

const claimedToday = `(claimed_at at time zone 'utc')::date = (now() at time zone 'utc')::date`;

export type AdBreakState = {
  requiredSeconds: number;
  /** 0 once today's reward is banked; the break still plays, just unpaid. */
  rewardCents: number;
  claimedToday: boolean;
  intervalMs: number;
};

export async function getAdBreakState(accountId: string): Promise<AdBreakState> {
  const row = await one<{ claimed: boolean }>(
    `select exists(
       select 1 from ad_break_sessions
        where account_id = $1 and claimed_at is not null and ${claimedToday}
     ) as claimed`,
    [accountId],
  );
  const claimed = Boolean(row?.claimed);
  return {
    requiredSeconds: AD_BREAK_SECONDS,
    rewardCents: claimed ? 0 : AD_BREAK_REWARD_CENTS,
    claimedToday: claimed,
    intervalMs: AD_BREAK_INTERVAL_MS,
  };
}

export async function startAdBreak(accountId: string) {
  const state = await getAdBreakState(accountId);
  const rows = await query<{ id: string }>(
    `insert into ad_break_sessions (account_id, required_seconds, reward_cents)
     values ($1, $2, $3)
     returning id`,
    [accountId, AD_BREAK_SECONDS, state.rewardCents],
  );
  return { id: rows[0].id, ...state };
}

/** Keeps an open break alive while it is visibly on screen. */
export async function touchAdBreak(accountId: string, id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `update ad_break_sessions set last_seen_at = now()
      where id = $1 and account_id = $2 and claimed_at is null
      returning id`,
    [id, accountId],
  );
  return rows.length > 0;
}

/**
 * Pay for a completed break. The duration is measured by Postgres from the
 * stored start time — never by the client — and one reward per UTC day is
 * enforced by both the query and a unique index, so a race cannot double-pay.
 */
export async function claimAdBreak(accountId: string, id: string) {
  return tx(async (client) => {
    const updated = await client.query(
      `update ad_break_sessions
          set status = 'claimed', claimed_at = now()
        where id = $1 and account_id = $2 and claimed_at is null
          and started_at <= now() - (required_seconds * interval '1 second')
          and last_seen_at > now() - ($3::int * interval '1 second')
          and not exists (
            select 1 from ad_break_sessions t
             where t.account_id = $2
               and t.claimed_at is not null
               and (t.claimed_at at time zone 'utc')::date = (now() at time zone 'utc')::date
          )
        returning reward_cents`,
      [id, accountId, HEARTBEAT_GRACE_SECONDS],
    );

    if (!updated.rows.length) {
      const existing = await client.query(
        `select claimed_at, last_seen_at, started_at, required_seconds
           from ad_break_sessions where id = $1 and account_id = $2`,
        [id, accountId],
      );
      const row = existing.rows[0];
      if (!row) {
        throw new HttpError(404, 'That ad break expired. The next one starts automatically.', 'ad_break_missing');
      }
      if (row.claimed_at) {
        throw new HttpError(
          429,
          'Today’s sponsored reward is already claimed. It resets at midnight UTC.',
          'ad_already_claimed',
        );
      }
      const requiredSeconds = Math.max(1, Number(row.required_seconds ?? 30));
      throw new HttpError(
        409,
        `Keep the ad on screen for the full ${requiredSeconds} seconds to claim.`,
        'ad_not_finished',
      );
    }

    const cents = Number(updated.rows[0].reward_cents);
    if (cents <= 0) return { cents: 0, balanceCents: null as number | null };

    const balanceCents = await creditAccount(
      client,
      accountId,
      cents,
      'bonus',
      'Sponsored break · 30s watched',
      `ad-break-${id.slice(0, 8)}`,
      { source: 'ad_break' },
    );
    return { cents, balanceCents };
  }).catch((error: any) => {
    if (error?.code === '23505') {
      throw new HttpError(
        429,
        'Today’s sponsored reward is already claimed. It resets at midnight UTC.',
        'ad_already_claimed',
      );
    }
    throw error;
  });
}
