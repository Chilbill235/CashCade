import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { addSupportMessage, isSupportStaff } from '@/lib/support';

export const dynamic = 'force-dynamic';

const schema = z.object({
  body: z.string().trim().min(1, 'Write a message first.').max(4000),
  messageType: z.enum(['text', 'internal_note']).default('text'),
  attachments: z
    .array(z.object({ kind: z.string().optional(), id: z.string().optional() }).passthrough())
    .max(4)
    .optional(),
  clientNonce: z.string().min(8).max(80).nullable().optional(),
  setStatus: z.enum(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']).nullable().optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { id } = await ctx.params;
    const staff = isSupportStaff(account);
    await rateLimit(`support-message:${account.id}`, staff ? 300 : 60, 60);
    const body = schema.parse(await readJson(req));
    const result = await addSupportMessage(account, id, {
      ...body,
      attachments: body.attachments as never,
    });
    return ok({ ...result, ticket: result.ticket }, { status: result.duplicate ? 200 : 201 });
  });
}
