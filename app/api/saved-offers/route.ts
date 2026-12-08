import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { findOffer } from '@/lib/offers/catalog';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const schema = z.object({ slug: z.string().min(2).max(60) });

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<{ offer_id: string }>(`select offer_id from saved_offers where account_id = $1`, [
      account.id,
    ]);
    return ok({ saved: rows.map((row) => row.offer_id) });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = schema.parse(await readJson(req));
    if (!findOffer(body.slug)) throw new HttpError(404, 'Offer not found.', 'offer_not_found');
    await query(
      `insert into saved_offers (account_id, offer_id) values ($1, $2) on conflict do nothing`,
      [account.id, body.slug],
    );
    return ok({ saved: true, slug: body.slug });
  });
}

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const url = new URL(req.url);
    const body = url.searchParams.get('slug')
      ? { slug: url.searchParams.get('slug')! }
      : schema.parse(await readJson(req).catch(() => ({})));
    await query(`delete from saved_offers where account_id = $1 and offer_id = $2`, [account.id, body.slug]);
    return ok({ saved: false, slug: body.slug });
  });
}
