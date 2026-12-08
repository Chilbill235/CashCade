import { handler, ok, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { startOffer } from '@/lib/offers/service';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { slug } = await params;
    await rateLimit(`offer-start:${account.id}`, 40, 600);
    const result = await startOffer(account, slug);
    return ok(result);
  });
}
