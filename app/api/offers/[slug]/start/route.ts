import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { startOffer } from '@/lib/offers/service';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';

export const dynamic = 'force-dynamic';

const bodySchema = z
  .object({
    qualify: z.record(z.string(), z.number().int().min(0).max(20)).optional(),
  })
  .optional();

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    await assertSessionDeviceAllowed(account.id);
    await assertNetworkAllowed(ip);
    const { slug } = await params;
    await rateLimit(`offer-start:${account.id}`, 40, 600);
    const body = bodySchema.parse(await readJson(req).catch(() => undefined));
    const result = await startOffer(
      account,
      slug,
      'web',
      { ip, userAgent: userAgent(req) },
      body?.qualify,
    );
    return ok(result);
  });
}
