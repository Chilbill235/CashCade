import { query, one } from '@/lib/db';
import { getPrefs, notify } from '@/lib/notify';
import { pushConfigured, sendPushToAccount, withinQuietHours } from '@/lib/push';
import { getAdsSettings } from '@/lib/settings';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Server-scheduled pushes. Runs on Vercel Cron even when nobody has the site
 * open, which is what makes streak reminders and digests genuinely background.
 * Auth: `Authorization: Bearer $CRON_SECRET` (Vercel adds this automatically).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  const key = new URL(req.url).searchParams.get('key');
  if (!secret || (auth !== `Bearer ${secret}` && key !== secret)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // Housekeeping runs even when push is off, so expired sign-in approvals never
  // linger in the security centre and the table cannot grow without bound.
  const expiredApprovals = await query<{ id: string }>(
    `update login_approvals set status = 'expired', resolved_at = now()
      where status = 'pending' and expires_at <= now()
      returning id`,
  ).catch(() => [] as { id: string }[]);
  const deletedApprovals = await query<{ id: string }>(
    `delete from login_approvals
      where coalesce(resolved_at, created_at) < now() - interval '7 days'
      returning id`,
  ).catch(() => [] as { id: string }[]);
  const approvalsExpired = expiredApprovals.length;
  const approvalsDeleted = deletedApprovals.length;

  // Signed-out and expired sessions are pruned so `sessions` does not grow
  // forever in Neon. Logout deletes the current row immediately; this clears
  // the rest (revoked devices, abandoned logins) after a grace period.
  const prunedSessions = await query<{ id: string }>(
    `delete from sessions
      where expires_at < now() - interval '7 days'
         or (revoked_at is not null and revoked_at < now() - interval '7 days')
      returning id`,
  ).catch(() => [] as { id: string }[]);
  const sessionsPruned = prunedSessions.length;

  // The inbox is read constantly; keeping years of rows makes every bell and
  // notification page slower. Read items go after two weeks, everything after
  // two months. Completed ad breaks are kept for the owner report, then dropped.
  const prunedNotifications = await query<{ id: string }>(
    `delete from notifications
      where (read_at is not null and created_at < now() - interval '14 days')
         or created_at < now() - interval '60 days'
      returning id`,
  ).catch(() => [] as { id: string }[]);
  const notificationsPruned = prunedNotifications.length;

  const prunedAdBreaks = await query<{ id: string }>(
    `delete from ad_break_sessions where created_at < now() - interval '30 days' returning id`,
  ).catch(() => [] as { id: string }[]);
  const adBreaksPruned = prunedAdBreaks.length;

  // Weekly owner report. The cron fires daily at 18:00 UTC; this only sends on
  // Mondays, and the per-week dedupe key makes a retried run a no-op.
  const weeklyReport = await sendWeeklyReport().catch((error) => ({
    error: error instanceof Error ? error.message : 'weekly report failed',
  }));

  if (!pushConfigured()) {
    return Response.json({
      skipped: 'push_unconfigured',
      sent: 0,
      approvalsExpired,
      approvalsDeleted,
      sessionsPruned,
      notificationsPruned,
      adBreaksPruned,
      weeklyReport,
    });
  }

  const candidates = await query<any>(
    `select a.id, a.username, a.streak_days, a.last_reward_at,
            (select count(*) from notifications n where n.account_id = a.id and n.read_at is null)::float8 as unread,
            (select count(*) from offer_progress p where p.account_id = a.id and p.completed_at >= date_trunc('day', now()))::float8 as today_offers,
            (select count(*) from daily_checkins d where d.account_id = a.id and d.checkin_date = current_date)::float8 as today_checkin
       from accounts a
      where (a.status = 'active'
             -- A temporary ban that has run out counts as active even before
             -- the account's next read releases it.
             or (a.status_until is not null and a.status_until <= now()))
        and exists (select 1 from push_subscriptions ps where ps.account_id = a.id)
      order by a.last_reward_at nulls first
      limit 200`,
  );

  let streakSent = 0;
  let digestSent = 0;
  let quietSkipped = 0;

  for (const row of candidates) {
    const prefs = await getPrefs(row.id);
    if (withinQuietHours(prefs)) {
      quietSkipped += 1;
      continue;
    }

    const activeToday = Number(row.today_offers) > 0 || Number(row.today_checkin) > 0;
    if (!activeToday && Number(row.streak_days) > 0) {
      const result = await sendPushToAccount(
        row.id,
        {
          title: `Keep your ${row.streak_days}-day streak`,
          body: 'One quick check-in keeps the bonus ladder alive. It takes about 10 seconds.',
          url: '/dashboard/quests',
          tag: 'streak-reminder',
          kind: 'streak',
          actions: [
            { action: 'open', title: 'Check in now' },
            { action: 'dismiss', title: 'Skip today' },
          ],
        },
        { priority: 'normal' },
      );
      if (result.delivered > 0) streakSent += 1;
      continue;
    }

    if (Number(row.unread) > 2) {
      await notify({
        accountId: row.id,
        type: 'system',
        title: `${Number(row.unread)} updates waiting`,
        body: 'Payout stages, offer credits and security alerts are in your notification center.',
        url: '/dashboard/notifications',
        dedupeKey: `digest-${new Date().toISOString().slice(0, 10)}`,
        push: false,
      });
      const result = await sendPushToAccount(row.id, {
        title: 'Your Cashcade digest',
        body: `${Number(row.unread)} updates since your last visit. Tap to catch up.`,
        url: '/dashboard/notifications',
        tag: 'daily-digest',
        kind: 'digest',
      });
      if (result.delivered > 0) digestSent += 1;
    }
  }

  const summary = {
    candidates: candidates.length,
    streakSent,
    digestSent,
    quietSkipped,
    approvalsExpired,
    approvalsDeleted,
    sessionsPruned,
    notificationsPruned,
    adBreaksPruned,
    weeklyReport,
    at: new Date().toISOString(),
  };

  await query(`insert into audit_log (action, meta) values ('cron_push', $1::jsonb)`, [JSON.stringify(summary)]).catch(
    () => undefined,
  );

  return Response.json({ ok: true, ...summary });
}

function isoWeekKey(input: Date): string {
  const date = new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  const dayNumber = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dayNumber + 3); // Thursday of this week
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((date.getTime() - yearStart.getTime()) / 86_400_000 - 3 + ((yearStart.getUTCDay() + 6) % 7)) / 7,
    );
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * One report a week to every owner: what the sponsored breaks cost, what they
 * are estimated to earn, and the top-of-funnel numbers that explain the gap.
 * Revenue is an estimate from `AD_REVENUE_PER_BREAK_CENTS` (or the owner's own
 * figure from the console) because the ad network exposes no revenue API.
 */
async function sendWeeklyReport() {
  const now = new Date();
  if (now.getUTCDay() !== 1) return { skipped: 'not_monday' as const };
  const week = isoWeekKey(now);
  const [row, settings, owners] = await Promise.all([
    one<any>(
      `select
         (select count(*) from ad_break_sessions
           where started_at >= now() - interval '7 days')::int as breaks,
         (select coalesce(sum(reward_cents), 0)::float8 from ad_break_sessions
           where claimed_at >= now() - interval '7 days')::float8 as rewards,
         (select count(*) from accounts
           where created_at >= now() - interval '7 days')::int as signups,
         (select count(*) from offer_progress
           where completed_at >= now() - interval '7 days')::int as offers,
         (select count(*) from withdrawals
           where created_at >= now() - interval '7 days')::int as payouts`,
    ).catch(() => null),
    getAdsSettings().catch(() => ({ enabled: true, revenuePerBreakCents: 1 })),
    query<{ id: string }>(`select id from accounts where role = 'owner' and status = 'active'`).catch(
      () => [] as { id: string }[],
    ),
  ]);

  const breaks = Number(row?.breaks ?? 0);
  const rewards = Number(row?.rewards ?? 0);
  const signups = Number(row?.signups ?? 0);
  const offers = Number(row?.offers ?? 0);
  const payouts = Number(row?.payouts ?? 0);
  const estRevenueCents = Math.round(breaks * settings.revenuePerBreakCents);
  const netCents = estRevenueCents - rewards;
  const body = `${breaks} breaks · ${formatCents(rewards)} rewards · est ${formatCents(
    estRevenueCents,
  )} ads · ${signups} signups · ${offers} offers`;

  let sent = 0;
  for (const owner of owners) {
    const id = await notify({
      accountId: owner.id,
      type: 'system',
      title: `Weekly report: net ${netCents < 0 ? '−' : '+'}${formatCents(Math.abs(netCents))}`,
      body,
      url: '/dashboard/admin',
      dedupeKey: `owner-weekly-${week}`,
    }).catch(() => null);
    if (id) sent += 1;
  }

  return { week, sent, breaks, rewards, estRevenueCents, netCents, signups, offers, payouts };
}

export async function POST() {
  const total = await one<{ count: number }>(`select count(*)::float8 as count from push_subscriptions`);
  return Response.json({ subscriptions: Number(total?.count ?? 0) });
}
