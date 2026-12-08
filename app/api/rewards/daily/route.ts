import { handler, ok, assertSameOrigin } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { claimDaily, getDailyState } from '@/lib/daily';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    return ok({ daily: await getDailyState(account.id), balanceCents: account.balance_cents });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    await rateLimit(`daily:${account.id}`, 6, 300);
    const result = await claimDaily(account.id);
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ result, daily: await getDailyState(account.id), snapshot });
  });
}
