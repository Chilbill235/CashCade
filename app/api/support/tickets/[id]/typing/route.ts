import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { setSupportTyping } from '@/lib/support';

export const dynamic = 'force-dynamic';

const schema = z.object({
  isTyping: z.boolean().optional(),
  mode: z.enum(['reply', 'internal_note']).optional(),
  heartbeat: z.boolean().optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { id } = await ctx.params;
    const body = schema.parse(await readJson(req).catch(() => ({})));
    const result = await setSupportTyping(account, id, body);
    return ok(result);
  });
}
