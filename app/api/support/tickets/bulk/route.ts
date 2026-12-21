import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { bulkUpdateTickets } from '@/lib/support';

export const dynamic = 'force-dynamic';

const schema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(50),
  action: z.enum(['resolve', 'close', 'assign', 'priority', 'delete']),
  agentId: z.string().uuid().nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`support-bulk:${account.id}`, 60, 60);
    const body = schema.parse(await readJson(req));
    const result = await bulkUpdateTickets(account, body);
    return ok(result);
  });
}
