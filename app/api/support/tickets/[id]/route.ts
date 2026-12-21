import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { deleteSupportTicket, getTicketDetail, patchTicket } from '@/lib/support';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  action: z.enum(['claim', 'join', 'transfer', 'status', 'priority', 'tags', 'csat', 'reopen']),
  status: z.enum(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  agentId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().max(24)).max(12).optional(),
  score: z.number().int().min(1).max(5).optional(),
  comment: z.string().max(500).optional(),
});

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    const { id } = await ctx.params;
    const ticket = await getTicketDetail(account, id);
    return ok({ ticket });
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { id } = await ctx.params;
    await rateLimit(`support-delete:${account.id}`, 60, 60);
    const result = await deleteSupportTicket(account, id);
    return ok(result);
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const { id } = await ctx.params;
    await rateLimit(`support-patch:${account.id}`, 120, 60);
    const body = patchSchema.parse(await readJson(req));
    const ticket = await patchTicket(account, id, body);
    return ok({ ticket });
  });
}
