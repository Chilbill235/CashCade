import { z } from 'zod';
import { assertSameOrigin, handler, ok, readJson } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { createTicket, isSupportStaff, listTickets } from '@/lib/support';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  subject: z.string().trim().min(4, 'Add a short subject.').max(160),
  message: z.string().trim().min(10, 'Give us a little more detail.').max(4000),
  category: z
    .enum(['payout', 'offer_dispute', 'account_security', 'bug_report', 'general', 'offer', 'account', 'bug', 'other'])
    .default('bug_report'),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  linkedWithdrawalId: z.string().uuid().nullable().optional(),
  linkedOfferId: z.string().nullable().optional(),
});

const LEGACY_CATEGORY: Record<string, string> = {
  offer: 'offer_dispute',
  account: 'account_security',
  bug: 'bug_report',
  other: 'bug_report',
};

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const url = new URL(req.url);
    const tickets = await listTickets(account, {
      status: url.searchParams.get('status') ?? undefined,
      assignedTo: url.searchParams.get('assignedTo') ?? undefined,
      category: url.searchParams.get('category') ?? undefined,
      priority: url.searchParams.get('priority') ?? undefined,
      search: url.searchParams.get('search') ?? undefined,
      limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
    });
    return ok({ tickets, isStaff: isSupportStaff(account) });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`support-create:${account.id}`, 12, 3600);
    const body = createSchema.parse(await readJson(req));
    const category = LEGACY_CATEGORY[body.category] ?? body.category;
    const { ticket } = await createTicket(account, {
      subject: body.subject,
      message: body.message,
      category,
      priority: body.priority,
      linkedWithdrawalId: body.linkedWithdrawalId ?? null,
      linkedOfferId: body.linkedOfferId ?? null,
    });
    return ok({ ticket }, { status: 201 });
  });
}
