import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { setPresence } from '@/lib/presence';

export const dynamic = 'force-dynamic';

const schema = z.object({
  tabId: z.string().min(8).max(80),
  visible: z.boolean(),
  focused: z.boolean(),
  path: z.string().max(300).optional().nullable(),
});

/** Heartbeat from a signed-in tab. Drives push vs in-page toast routing. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = schema.parse(await readJson(req));
    await setPresence({ accountId: account.id, ...body });
    return ok({ ok: true });
  });
}
