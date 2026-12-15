import { createHash } from 'node:crypto';
import { handler, ok, readJson, assertSameOrigin, userAgent } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { one, query } from '@/lib/db';
import { deviceSchema } from '@/lib/validation';
import { pushConfigured, sendPushToAccount } from '@/lib/push';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<{
      endpoint: string;
      device_id: string | null;
      device_label: string | null;
      platform: string | null;
      user_agent: string | null;
      last_used_at: string | null;
      created_at: string;
    }>(
      `select endpoint, device_id, device_label, platform, user_agent, last_used_at, created_at
         from push_subscriptions where account_id = $1
        order by coalesce(last_used_at, created_at) desc limit 10`,
      [account.id],
    );

    // The endpoint is a capability URL: never send it to the client. The owner
    // only needs to recognise the device and be able to drop it.
    const devices = rows.map((row) => ({
      key: createHash('sha256').update(row.endpoint).digest('hex').slice(0, 16),
      deviceId: row.device_id,
      label: row.device_label || row.user_agent?.slice(0, 60) || 'Unknown device',
      platform: row.platform,
      lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
    }));

    return ok({ configured: pushConfigured(), subscriptions: devices.length, devices });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = deviceSchema.parse(await readJson(req));
    const silent = body.silent === true;
    // Re-registering an existing endpoint is how a device picks up a stored
    // device id; it must not fire a fresh "push armed" welcome each time.
    const existing = await one(
      `select 1 from push_subscriptions where endpoint = $1`,
      [body.endpoint],
    ).catch(() => null);
    await query(
      `insert into push_subscriptions (account_id, endpoint, p256dh, auth, user_agent, device_id, device_label, platform)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (endpoint) do update
         set account_id = excluded.account_id,
             p256dh = excluded.p256dh,
             auth = excluded.auth,
             user_agent = excluded.user_agent,
             device_id = coalesce(excluded.device_id, push_subscriptions.device_id),
             device_label = coalesce(excluded.device_label, push_subscriptions.device_label),
             platform = coalesce(excluded.platform, push_subscriptions.platform)`,
      [
        account.id,
        body.endpoint,
        body.keys.p256dh,
        body.keys.auth,
        userAgent(req),
        body.deviceId ?? null,
        body.deviceLabel ?? null,
        body.platform ?? null,
      ],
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

    const result = pushConfigured() && !existing && !silent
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

const removeSchema = z.object({
  endpoint: z.string().url().optional(),
  all: z.boolean().optional(),
  /** Drop every subscription belonging to one browser identity. */
  deviceId: z.string().trim().max(80).optional(),
});

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = removeSchema.parse(await readJson(req).catch(() => ({})));
    if (body.deviceId) {
      await query(`delete from push_subscriptions where account_id = $1 and device_id = $2`, [
        account.id,
        body.deviceId,
      ]);
    } else if (body.all || !body.endpoint) {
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
