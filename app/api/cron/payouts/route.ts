import { reconcileWithdrawals } from '@/lib/withdrawals';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Payout reconciliation. The NOWPayments IPN is the primary path, but callbacks
 * can be lost (firewall/Cloudflare blocks, dashboard IPN URL still pointing at
 * localhost, secret rotation). This re-reads every live payout that has not
 * settled, so status and tx hashes still reach the tracker on their own.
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

  const summary = { ...(await reconcileWithdrawals(25)), at: new Date().toISOString() };

  await query(`insert into audit_log (action, meta) values ('cron_payouts', $1::jsonb)`, [
    JSON.stringify(summary),
  ]).catch(() => undefined);

  return Response.json({ ok: true, ...summary });
}
