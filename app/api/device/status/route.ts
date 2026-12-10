import { handler, ok, clientIp } from '@/lib/api';
import { normalizeDevice } from '@/lib/device';
import { one } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const iso = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

/**
 * Public check for the sign-in and blocked screens: "is this browser blocked?"
 *
 * A device ban makes `getSessionAccount()` return null, so an authenticated
 * endpoint cannot answer this and the user would only find out by failing a
 * sign-in. This route runs the same three gates the earning routes run — device
 * ban, IP ban and VPN/proxy — because checking only device bans made an
 * IP-banned or VPN-blocked network report "not blocked" while every real request
 * was still refused.
 */
export async function GET(req: Request) {
  return handler(async () => {
    const ip = clientIp(req);
    await rateLimit(`device-status:${ip}`, 90, 60);
    const url = new URL(req.url);
    const device = normalizeDevice({
      id: url.searchParams.get('device') ?? undefined,
      fingerprint: url.searchParams.get('fingerprint') ?? undefined,
    });

    const deviceBan =
      device.id || device.fingerprint
        ? await one<{ expires_at: string | Date | null }>(
            `select expires_at from device_bans
              where (expires_at is null or expires_at > now())
                and (($1::text is not null and device_id = $1) or ($2::text is not null and fingerprint = $2))
              limit 1`,
            [device.id, device.fingerprint],
          ).catch(() => null)
        : null;

    const ipBan = await one<{ expires_at: string | Date | null }>(
      `select expires_at from ip_bans
        where ip = $1 and (expires_at is null or expires_at > now())
        limit 1`,
      [ip],
    ).catch(() => null);

    // Cached intelligence only: a status poll must never wait on a third-party
    // lookup, and the dashboard already refreshes this row on every heartbeat.
    const vpn =
      process.env.BLOCK_VPN === 'false'
        ? null
        : await one<{ vpn: boolean }>(`select vpn from ip_intel where ip = $1 limit 1`, [ip]).catch(
            () => null,
          );

    if (deviceBan) {
      return ok({ blocked: true, code: 'device_banned', expiresAt: iso(deviceBan.expires_at) });
    }
    if (ipBan) {
      return ok({ blocked: true, code: 'ip_banned', expiresAt: iso(ipBan.expires_at) });
    }
    if (vpn?.vpn) {
      return ok({ blocked: true, code: 'vpn_blocked', expiresAt: null });
    }
    return ok({ blocked: false, code: null, expiresAt: null });
  });
}
