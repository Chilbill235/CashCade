import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { assertDeviceAllowed, assertNetworkAllowed, recordDevice } from '@/lib/device';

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
    });
    await assertNetworkAllowed(ip);
    return ok({ ok: true, vpn: Boolean(result?.intel?.vpn), country: result?.intel?.country ?? null });
  });
}
