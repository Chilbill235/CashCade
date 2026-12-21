import { awardWeeklyLeaderboard } from '@/lib/leaderboard';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Weekly leaderboard payout. Runs Monday 00:05 UTC and pays the top three
 * earners of the week that just ended. Safe to run again: the award table is
 * unique per (week, account), so a retry never pays twice.
 *
 * Auth: `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  const key = new URL(req.url).searchParams.get('key');
  if (!secret || (auth !== `Bearer ${secret}` && key !== secret)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const summary = { ...(await awardWeeklyLeaderboard()), at: new Date().toISOString() };

  await query(`insert into audit_log (action, meta) values ('cron_leaderboard', $1::jsonb)`, [
    JSON.stringify(summary),
  ]).catch(() => undefined);

  return Response.json({ ok: true, ...summary });
}
