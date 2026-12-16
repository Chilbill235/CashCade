import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { assertNotFrozen, requireAccount } from '@/lib/auth';
import { claimPromoReward } from '@/lib/promo';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  code: z.string().trim().min(8).max(120),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    await rateLimit(`promo-claim:${account.id}`, 10, 300);
    const body = schema.parse(await readJson(req));
    const result = await claimPromoReward(body.code, account.id);
    return ok({
      ok: true,
      amountCents: result.amountCents,
      balanceCents: result.balanceCents,
      balanceChanged: result.balanceChanged,
      rewardType: result.campaign.type,
      label: result.label,
      display: result.display,
      message: result.message,
    });
  });
}
