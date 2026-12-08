import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { submitOffer } from '@/lib/offers/service';
import { completeOfferSchema } from '@/lib/validation';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { slug } = await params;
    await rateLimit(`offer-complete:${account.id}`, 30, 600);
    const body = completeOfferSchema.parse(await readJson(req));

    const result = await submitOffer({
      account,
      offerSlug: slug,
      answers: body.answers,
      elapsedMs: body.elapsedMs,
      ip: clientIp(req),
      userAgent: userAgent(req),
    });
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ result, snapshot });
  });
}
