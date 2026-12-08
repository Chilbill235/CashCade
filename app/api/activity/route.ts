import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const limit = Math.min(120, Math.max(10, Number(new URL(req.url).searchParams.get('limit') ?? 60)));
    const rows = await query<any>(
      `select id::float8 as id, type, payload, created_at
         from events where account_id = $1 order by id desc limit $2`,
      [account.id, limit],
    );
    return ok({
      events: rows.map((row) => ({
        id: Number(row.id),
        type: row.type as string,
        payload: row.payload ?? {},
        createdAt: new Date(row.created_at).toISOString(),
      })),
    });
  });
}
