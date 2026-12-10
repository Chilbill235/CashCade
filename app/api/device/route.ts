import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { getCurrentSessionId, requireAccount } from '@/lib/auth';
import {
  assertDeviceAllowed,
  assertNetworkAllowed,
  assertSessionDeviceAllowed,
  recordDevice,
} from '@/lib/device';
import { assertIpAllowed } from '@/lib/moderation';

export const dynamic = 'force-dynamic';

const schema = z.object({
  id: z.string().min(8).max(80),
  fingerprint: z.string().max(500).optional(),
  platform: z.string().max(80).optional(),
  timezone: z.string().max(80).optional(),
  language: z.string().max(40).optional(),
  screen: z.string().max(40).optional(),
  touch: z.boolean().optional(),
  memory: z.number().optional(),
});

/**
 * Read-only access check for the blocked/suspended page: answers "can this
 * session earn right now?" without recording a new device sighting. A 200 means
 * the IP ban, device ban or VPN block is gone, so the page can restore access
 * live; a 403 carries the `code` of whatever is still blocking.
 */
export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const ip = clientIp(req);
    // The client reports the same device id it sends on POST. Checking only the
    // session's device here made the blocked page say "unblocked" while the
    // dashboard check still blocked, which looped the two screens forever.
    const url = new URL(req.url);
    const id = (url.searchParams.get('device') ?? url.searchParams.get('id') ?? '').trim().slice(0, 80);
    const fingerprint = (url.searchParams.get('fingerprint') ?? '').trim().slice(0, 500);
    await assertIpAllowed(ip);
    if (id || fingerprint) {
      await assertDeviceAllowed({ id: id || undefined, fingerprint: fingerprint || undefined });
    }
    await assertSessionDeviceAllowed(account.id, await getCurrentSessionId());
    await assertNetworkAllowed(ip);
    return ok({ ok: true, checkedAt: new Date().toISOString() });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const device = schema.parse(await readJson(req));
    await assertDeviceAllowed(device);
    const ip = clientIp(req);
    // Record first so a VPN attempt is still attributable to a device/account
    // (and can raise an owner alert) even though the request is then blocked.
    const result = await recordDevice(account.id, device, {
      ip,
      userAgent: userAgent(req),
      strict: true,
      sessionId: await getCurrentSessionId(),
    });
    await assertNetworkAllowed(ip);
    return ok({ ok: true, vpn: Boolean(result?.intel?.vpn), country: result?.intel?.country ?? null });
  });
}
