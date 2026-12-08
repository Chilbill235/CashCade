import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { claimMission, getMissionState } from '@/lib/missions';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot } from '@/lib/wallet';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    return ok({ missions: await getMissionState(account.id) });
  });
}

const claimSchema = z.object({ key: z.string().min(2).max(40) });

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    await rateLimit(`mission:${account.id}`, 12, 300);
    const body = claimSchema.parse(await readJson(req));
    const result = await claimMission(account.id, body.key);
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ result, missions: await getMissionState(account.id), snapshot });
  });
}
