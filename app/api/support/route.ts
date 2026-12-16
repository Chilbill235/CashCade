import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { createTicket, listTickets } from '@/lib/support';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const schema = z.object({
  subject: z.string().trim().min(4, 'Add a short subject.').max(160),
  message: z.string().trim().min(10, 'Give us a little more detail.').max(4000),
  category: z.enum(['payout', 'offer_dispute', 'account_security', 'bug_report', 'general', 'offer', 'account', 'bug', 'other']).default('bug_report'),
});

const LEGACY_CATEGORY: Record<string, string> = {
  offer: 'offer_dispute',
  account: 'account_security',
  bug: 'bug_report',
  other: 'bug_report',
};

/** Legacy alias kept so older clients reach the upgraded live ticket system. */
export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const tickets = await listTickets(account, { status: 'all', limit: 30 });
    return ok({ tickets });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`support:${account.id}`, 12, 3600);
    const body = schema.parse(await readJson(req));
    const { ticket } = await createTicket(account, {
      subject: body.subject,
      message: body.message,
      category: LEGACY_CATEGORY[body.category] ?? body.category,
    });
    return ok({ ok: true, id: ticket.id, ticket: ticket.id.slice(0, 8).toUpperCase(), thread: ticket }, { status: 201 });
  });
}
