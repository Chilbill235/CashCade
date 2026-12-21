import { one, query, type Runner } from './db';
import { HttpError } from './api';
import { accountSelect, mapAccount, type Account } from './auth';
import { formatCents } from './format';
import { levelFromXp, xpForCents } from './levels';
import { pushConfigured } from './push';
import { paymentsConfigured, demoPayoutsEnabled } from './nowpayments';
import { OFFERS } from './offers/catalog';
import { getOwnerAlertCount } from './alerts';
import type { CashoutRuleView, NotificationView, WalletSnapshot } from './types';

export const FIRST_CASHOUT_MIN_CENTS = 1_000;
export const LATER_CASHOUT_PERCENT = 5;
export const LATER_CASHOUT_FLOOR_CENTS = 500;
/** The 5% rule never pushes the minimum above $10. */
export const LATER_CASHOUT_CAP_CENTS = 1_000;

export function computeCashoutRule(account: {
  cashout_count: number;
  lifetime_earned_cents: number;
  role?: string | null;
  cashout_waiver_until?: string | null;
}): CashoutRuleView {
  // The owner account has no withdrawal minimum and no cashout-count gate: it
  // can send any available balance at any time.
  if (account.role === 'owner') {
    return {
      minCents: 1,
      firstCashout: false,
      ownerBypass: true,
      percent: 0,
      percentMinCents: 0,
      label: 'No minimum · owner account',
      detail: 'Owner accounts skip the $10 / 5% rule. Any available balance can be withdrawn at any time.',
    };
  }

  // A comeback promo pass waives the minimum until it expires.
  if (account.cashout_waiver_until && Date.parse(account.cashout_waiver_until) > Date.now()) {
    return {
      minCents: 1,
      firstCashout: false,
      ownerBypass: false,
      percent: 0,
      percentMinCents: 0,
      label: 'Cashout pass active · no minimum',
      detail: `A promo cashout pass waives the cashout minimum until ${new Date(account.cashout_waiver_until).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. Any available balance can be withdrawn while it lasts.`,
    };
  }

  const first = Number(account.cashout_count) === 0;
  const lifetime = Number(account.lifetime_earned_cents ?? 0);
  const percentMin = Math.round((lifetime * LATER_CASHOUT_PERCENT) / 100);
  const minCents = first
    ? FIRST_CASHOUT_MIN_CENTS
    : Math.min(LATER_CASHOUT_CAP_CENTS, Math.max(LATER_CASHOUT_FLOOR_CENTS, percentMin));
  return {
    minCents,
    firstCashout: first,
    ownerBypass: false,
    percent: LATER_CASHOUT_PERCENT,
    percentMinCents: percentMin,
    label: first ? '$10.00 minimum for your first cashout' : '$5–$10 minimum (5% of lifetime, capped)',
    detail: first
      ? 'New accounts unlock crypto cashouts at $10.00. Your minimum drops to the 5% rule once you have completed a payout.'
      : `After your first payout the minimum is ${LATER_CASHOUT_PERCENT}% of lifetime earnings, with a $5.00 floor and a $10.00 cap. Your minimum is ${formatCents(minCents)}. You have earned ${formatCents(lifetime)} so far.`,
  };
}

const APPROVAL_DEDUPE = 'login-approval:';

export function notificationView(row: any): NotificationView {
  // Sign-in approvals store their id in the dedupe key, which lets the inbox
  // offer Approve/Deny without a second lookup or a schema change.
  const dedupe = typeof row.dedupe_key === 'string' ? row.dedupe_key : '';
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    url: row.url ?? null,
    icon: row.icon ?? null,
    priority: row.priority ?? 'normal',
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    approvalId: dedupe.startsWith(APPROVAL_DEDUPE) ? dedupe.slice(APPROVAL_DEDUPE.length) : null,
  };
}

export async function getNotifications(accountId: string, limit = 8): Promise<NotificationView[]> {
  const rows = await query<any>(
    `select id, type, title, body, url, icon, priority, dedupe_key, read_at, created_at
       from notifications
      where account_id = $1
        -- Sign-in approvals are dialogs/pushes, never inbox items. Older rows
        -- created before that rule are hidden rather than shown as decided
        -- prompts that cannot be answered.
        and coalesce(dedupe_key, '') not like 'login-approval:%'
      order by created_at desc
      limit $2`,
    [accountId, limit],
  );
  return rows.map(notificationView);
}

export async function getUnreadCount(accountId: string): Promise<number> {
  const row = await one<{ count: number }>(
    `select count(*)::float8 as count from notifications
      where account_id = $1
        and read_at is null
        and coalesce(dedupe_key, '') not like 'login-approval:%'`,
    [accountId],
  );
  return Number(row?.count ?? 0);
}

export function publicAccount(account: Account) {
  return {
    id: account.id,
    username: account.username,
    email: account.email,
    avatarSeed: account.avatar_seed,
    country: account.country,
    referralCode: account.referral_code,
    streakDays: account.streak_days,
    memberSince: account.created_at,
    status: account.status,
    statusReason: account.status_reason,
    statusUntil: account.status_until,
    role: account.role,
    passwordSet: account.password_set,
  };
}

export async function getWalletSnapshot(accountId: string): Promise<WalletSnapshot> {
  // This runs in the dashboard layout on every navigation, so it is kept to a
  // single round trip: the account row plus every scalar the shell renders as
  // correlated subqueries. Previously this was 11 statements, which queued into
  // three waves on a small pool and dominated page TTFB.
  const accountRow = await one<any>(
    `select ${accountSelect('a')},
            (select coalesce(sum(l.amount_cents), 0)::float8
               from ledger l
              where l.account_id = a.id and l.amount_cents > 0
                and l.created_at >= date_trunc('day', now())) as today_cents,
            (select coalesce(sum(l.amount_cents), 0)::float8
               from ledger l
              where l.account_id = a.id and l.amount_cents > 0
                and l.created_at >= now() - interval '7 days') as week_cents,
            (select count(*)::float8 from offer_progress p
              where p.account_id = a.id and p.status = 'completed') as offers_completed,
            (select count(*)::float8 from withdrawals w
              where w.account_id = a.id and w.status in ('queued', 'processing', 'sent')) as pending_withdrawals,
            (select count(*)::float8 from notifications n
              where n.account_id = a.id and n.read_at is null) as unread,
            (select coalesce(np.weekly_goal_cents, 0)::float8 from notification_prefs np
              where np.account_id = a.id) as weekly_goal_cents,
            exists(select 1 from daily_checkins d
                    where d.account_id = a.id and d.checkin_date = current_date) as checked_in_today,
            (select coalesce(json_agg(json_build_object('offer_id', p.offer_id, 'status', p.status)), '[]'::json)
               from offer_progress p where p.account_id = a.id) as progress,
            (select coalesce(json_agg(json_build_object(
                      'id', n.id, 'type', n.type, 'title', n.title, 'body', n.body, 'url', n.url,
                      'icon', n.icon, 'priority', n.priority, 'dedupe_key', n.dedupe_key,
                      'read_at', n.read_at, 'created_at', n.created_at
                    ) order by n.created_at desc), '[]'::json)
               from (select * from notifications
                      where account_id = a.id
                      order by created_at desc
                      limit 8) n) as notifications,
            (select coalesce(json_agg(json_build_object('date', s.date, 'cents', s.cents) order by s.date), '[]'::json)
               from (select to_char(d.day, 'YYYY-MM-DD') as date,
                            coalesce(sum(l.amount_cents), 0)::float8 as cents
                       from generate_series(current_date - interval '13 days', current_date, interval '1 day') as d(day)
                       left join ledger l
                         on l.account_id = a.id
                        and l.amount_cents > 0
                        and l.created_at >= d.day
                        and l.created_at < d.day + interval '1 day'
                      group by d.day) s) as series
       from accounts a
      where a.id = $1`,
    [accountId],
  );
  if (!accountRow) throw new HttpError(404, 'Account not found.', 'not_found');
  const account = mapAccount(accountRow);

  const notifications: NotificationView[] = (accountRow.notifications ?? []).map(notificationView);
  const seriesRows = (accountRow.series ?? []) as Array<{ date: string; cents: number }>;

  const progress: Array<{ offer_id: string; status: string }> = accountRow.progress ?? [];
  const completed = new Set(progress.filter((row) => row.status === 'completed').map((row) => row.offer_id));
  const available = OFFERS.filter((offer) => offer.repeatable || !completed.has(offer.slug)).length;

  const rule = computeCashoutRule(account);
  // One tiny extra query, and only for staff, so the sidebar and header can
  // show the alert badge without loading the whole admin console.
  const isStaff = account.role === 'owner' || account.role === 'admin' || account.role === 'mod';
  const adminUnread = isStaff ? (await getOwnerAlertCount().catch(() => ({ unread: 0 }))).unread : 0;
  // Support-reply badge for the sidebar. The support tables are created lazily,
  // so a fresh database without them must never block the dashboard snapshot.
  const supportUnreadRow = await one<{ count: number }>(
    `select coalesce(sum(t.unread_by_user), 0)::float8 as count
       from support_tickets t
      where t.user_id = $1 and t.status <> 'closed'`,
    [accountId],
  ).catch(() => null);

  return {
    account: publicAccount(account),
    balanceCents: account.balance_cents,
    lifetimeEarnedCents: account.lifetime_earned_cents,
    totalCashedOutCents: account.total_cashed_out_cents,
    cashoutCount: account.cashout_count,
    weeklyGoalCents: Number(accountRow.weekly_goal_cents ?? 0),
    level: levelFromXp(account.xp),
    cashoutRule: rule,
    adminUnread,
    supportUnread: Number(supportUnreadRow?.count ?? 0),
    stats: {
      todayCents: Number(accountRow.today_cents ?? 0),
      weekCents: Number(accountRow.week_cents ?? 0),
      offersCompleted: Number(accountRow.offers_completed ?? 0),
      pendingWithdrawals: Number(accountRow.pending_withdrawals ?? 0),
      unread: Number(accountRow.unread ?? 0),
      offersAvailable: available,
      dailyAvailable: !accountRow.checked_in_today,
    },
    series: seriesRows.map((row) => ({ date: row.date, cents: Number(row.cents ?? 0) })),
    notifications,
    serverTime: new Date().toISOString(),
    providers: {
      nowpayments: paymentsConfigured(),
      push: pushConfigured(),
      demoPayouts: demoPayoutsEnabled(),
      database: Boolean(process.env.DATABASE_URL),
    },
  };
}

/** Credits an account inside an existing transaction and writes the ledger row. */
export async function creditAccount(
  client: Runner,
  accountId: string,
  cents: number,
  kind: 'earning' | 'bonus' | 'referral' | 'adjustment',
  description: string,
  refId?: string | null,
  meta: Record<string, unknown> = {},
): Promise<number> {
  const updated = await client.query(
    `update accounts
        set balance_cents = balance_cents + $2::bigint,
            lifetime_earned_cents = lifetime_earned_cents + greatest($2::bigint, 0),
            xp = xp + $3,
            updated_at = now()
      where id = $1
      returning balance_cents::float8 as balance_cents`,
    [accountId, cents, cents > 0 ? xpForCents(cents) : 0],
  );
  if (!updated.rows[0]) throw new HttpError(404, 'Account not found.', 'not_found');
  const balance = Number(updated.rows[0].balance_cents);

  await client.query(
    `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description, ref_id, meta)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [accountId, kind, cents, balance, description, refId ?? null, JSON.stringify(meta)],
  );
  return balance;
}

export async function touchStreak(client: Runner, accountId: string): Promise<number> {
  const rows = await client.query(
    `update accounts
        set streak_days = case
              when last_reward_at is null then 1
              when last_reward_at::date = current_date then streak_days
              when last_reward_at::date = current_date - 1 then streak_days + 1
              else 1
            end,
            last_reward_at = now()
      where id = $1
      returning streak_days`,
    [accountId],
  );
  return Number(rows.rows[0]?.streak_days ?? 1);
}

export async function getLedger(accountId: string, limit = 40) {
  const rows = await query<any>(
    `select id::float8 as id, kind, amount_cents::float8 as amount_cents,
            balance_after_cents::float8 as balance_after_cents, description, ref_id, meta, created_at
       from ledger
      where account_id = $1
      order by id desc
      limit $2`,
    [accountId, limit],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    kind: row.kind as string,
    amountCents: Number(row.amount_cents),
    balanceAfterCents: Number(row.balance_after_cents),
    description: row.description as string,
    refId: (row.ref_id as string | null) ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export type LedgerEntry = Awaited<ReturnType<typeof getLedger>>[number];
