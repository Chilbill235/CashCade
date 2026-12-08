import { handler, ok, readJson, assertSameOrigin, userAgent } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { deviceSchema } from '@/lib/validation';
import { pushConfigured, sendPushToAccount } from '@/lib/push';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<{ count: number }>(
      `select count(*)::float8 as count from push_subscriptions where account_id = $1`,
      [account.id],
    );
    return ok({ configured: pushConfigured(), subscriptions: Number(rows[0]?.count ?? 0) });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = deviceSchema.parse(await readJson(req));
    await query(
      `insert into push_subscriptions (account_id, endpoint, p256dh, auth, user_agent)
       values ($1, $2, $3, $4, $5)
       on conflict (endpoint) do update
         set account_id = excluded.account_id,
             p256dh = excluded.p256dh,
             auth = excluded.auth,
             user_agent = excluded.user_agent`,
      [account.id, body.endpoint, body.keys.p256dh, body.keys.auth, userAgent(req)],
    );
    await query(`update notification_prefs set push_enabled = true, updated_at = now() where account_id = $1`, [
      account.id,
    ]);

    const timezone = req.headers.get('x-timezone');
    if (timezone) {
      await query(
        `update notification_prefs set timezone = $2, updated_at = now() where account_id = $1`,
        [account.id, timezone.slice(0, 64)],
      );
    }

    const result = pushConfigured()
      ? await sendPushToAccount(account.id, {
          title: 'Push notifications armed',
          body: 'Cashout confirmations, offer credits and login alerts will land here, even when the site is closed.',
          url: '/dashboard/notifications',
          tag: 'push-welcome',
          kind: 'system',
          actions: [
            { action: 'open', title: 'Open dashboard' },
            { action: 'dismiss', title: 'Later' },
          ],
        })
      : { delivered: 0, failed: 0 };

    return ok({ ok: true, configured: pushConfigured(), ...result }, { status: 201 });
  });
}

const removeSchema = z.object({ endpoint: z.string().url().optional(), all: z.boolean().optional() });

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = removeSchema.parse(await readJson(req).catch(() => ({})));
    if (body.all || !body.endpoint) {
      await query(`delete from push_subscriptions where account_id = $1`, [account.id]);
    } else {
      await query(`delete from push_subscriptions where account_id = $1 and endpoint = $2`, [
        account.id,
        body.endpoint,
      ]);
    }
    return ok({ ok: true });
  });
}
