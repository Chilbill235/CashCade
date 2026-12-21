import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { checkOfferQualification } from '@/lib/offers/service';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  qualify: z.record(z.string(), z.number().int().min(0).max(20)),
});

/** Pre-qualification check used before any kind-specific offer start. */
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
    await rateLimit(`offer-qualify:${account.id}`, 40, 600);
    const body = bodySchema.parse(await readJson(req));
    const result = await checkOfferQualification(
      account,
      slug,
      body.qualify,
      { ip, userAgent: userAgent(req) },
      'web',
    );
    if (result.qualified === false && 'message' in result) {
      return ok(result);
    }
    if (!result.qualified) {
      throw new HttpError(422, 'Answer the screening questions before starting.', 'qualification_required');
    }
    return ok({ qualified: true });
  });
}
