import { query, one } from '@/lib/db';
import { getPrefs } from '@/lib/notify';
import { pushConfigured, sendPushToAccount, withinQuietHours } from '@/lib/push';
import { notify } from '@/lib/notify';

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

  if (!pushConfigured()) {
    return Response.json({
      skipped: 'push_unconfigured',
      sent: 0,
      approvalsExpired,
      approvalsDeleted,
    });
  }

  const candidates = await query<any>(
    `select a.id, a.username, a.streak_days, a.last_reward_at,
            (select count(*) from notifications n where n.account_id = a.id and n.read_at is null)::float8 as unread,
            (select count(*) from offer_progress p where p.account_id = a.id and p.completed_at >= date_trunc('day', now()))::float8 as today_offers,
            (select count(*) from daily_checkins d where d.account_id = a.id and d.checkin_date = current_date)::float8 as today_checkin
       from accounts a
      where a.status = 'active'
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
    at: new Date().toISOString(),
  };

  await query(`insert into audit_log (action, meta) values ('cron_push', $1::jsonb)`, [JSON.stringify(summary)]).catch(
    () => undefined,
  );

  return Response.json({ ok: true, ...summary });
}

export async function POST() {
  const total = await one<{ count: number }>(`select count(*)::float8 as count from push_subscriptions`);
  return Response.json({ subscriptions: Number(total?.count ?? 0) });
}
