import { handler, ok, readJson, assertSameOrigin } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { publish } from '@/lib/realtime';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const schema = z.object({
  subject: z.string().trim().min(4, 'Add a short subject.').max(120),
  message: z.string().trim().min(20, 'Give us at least a sentence of detail.').max(4000),
  category: z.enum(['payout', 'offer', 'account', 'bug', 'other']).default('other'),
});

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<any>(
      `select id, subject, message, category, status, created_at, updated_at
         from support_tickets where account_id = $1 order by created_at desc limit 30`,
      [account.id],
    );
    return ok({
      tickets: rows.map((row) => ({
        id: row.id,
        subject: row.subject,
        message: row.message,
        category: row.category,
        status: row.status,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      })),
    });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`support:${account.id}`, 5, 3600);
    const body = schema.parse(await readJson(req));

    const rows = await query<{ id: string }>(
      `insert into support_tickets (account_id, subject, message, category)
       values ($1, $2, $3, $4) returning id`,
      [account.id, body.subject, body.message, body.category],
    );

    await publish(account.id, 'support_ticket', { id: rows[0].id, category: body.category });
    return ok({ ok: true, id: rows[0].id, ticket: rows[0].id.slice(0, 8).toUpperCase() }, { status: 201 });
  });
}
