import { handler, ok, clientIp } from '@/lib/api';
import { normalizeDevice } from '@/lib/device';
import { one } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Public check for the sign-in and blocked screens: "is this browser blocked?"
 *
 * A device ban makes `getSessionAccount()` return null, so an authenticated
 * endpoint cannot answer this and the user would only find out by failing a
 * sign-in. This route takes the same device id + fingerprint the app already
 * sends and answers with the reason and (for temporary bans) the expiry.
 */
export async function GET(req: Request) {
  return handler(async () => {
    await rateLimit(`device-status:${clientIp(req)}`, 90, 60);
    const url = new URL(req.url);
    const device = normalizeDevice({
      id: url.searchParams.get('device') ?? undefined,
      fingerprint: url.searchParams.get('fingerprint') ?? undefined,
    });
    if (!device.id && !device.fingerprint) return ok({ blocked: false, code: null, expiresAt: null });

    const row = await one<{ expires_at: string | Date | null }>(
      `select expires_at from device_bans
        where (expires_at is null or expires_at > now())
          and (($1::text is not null and device_id = $1) or ($2::text is not null and fingerprint = $2))
        limit 1`,
      [device.id, device.fingerprint],
    );

    return ok({
      blocked: Boolean(row),
      code: row ? 'device_banned' : null,
      expiresAt: row?.expires_at ? new Date(row.expires_at).toISOString() : null,
    });
  });
}
