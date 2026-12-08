import { handler, ok, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { startOffer } from '@/lib/offers/service';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';

export const dynamic = 'force-dynamic';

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
    const result = await startOffer(account, slug, 'web', { ip, userAgent: userAgent(req) });
    return ok(result);
  });
}
