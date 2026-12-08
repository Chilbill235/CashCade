import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { currencyByCode } from '@/lib/currencies';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  currency: z.string().min(2).max(20),
  address: z.string().trim().min(10).max(200),
  label: z.string().trim().max(40).optional(),
  makeDefault: z.boolean().optional(),
});

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const rows = await query<any>(
      `select id, currency, address, label, is_default, created_at
         from wallet_addresses where account_id = $1 order by is_default desc, created_at desc`,
      [account.id],
    );
    return ok({
      addresses: rows.map((row) => ({
        id: row.id,
        currency: row.currency,
        address: row.address,
        label: row.label,
        isDefault: Boolean(row.is_default),
        createdAt: new Date(row.created_at).toISOString(),
      })),
    });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = createSchema.parse(await readJson(req));
    const currency = currencyByCode(body.currency);
    if (!currency) throw new HttpError(400, 'Unsupported currency.', 'unsupported_currency');
    if (!currency.addressPattern.test(body.address)) {
      throw new HttpError(422, `That is not a valid ${currency.ticker} (${currency.network}) address.`, 'bad_address');
    }

    if (body.makeDefault) {
      await query(`update wallet_addresses set is_default = false where account_id = $1 and currency = $2`, [
        account.id,
        currency.code,
      ]);
    }

    const rows = await query<any>(
      `insert into wallet_addresses (account_id, currency, address, label, is_default)
       values ($1, $2, $3, $4, $5)
       on conflict (account_id, currency, address)
       do update set label = excluded.label, is_default = excluded.is_default
       returning id`,
      [account.id, currency.code, body.address, body.label ?? null, Boolean(body.makeDefault)],
    );

    return ok({ ok: true, id: rows[0]?.id }, { status: 201 });
  });
}

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const id = new URL(req.url).searchParams.get('id');
    if (!id) throw new HttpError(400, 'Missing address id.', 'missing_id');
    await query(`delete from wallet_addresses where id = $1 and account_id = $2`, [id, account.id]);
    return ok({ ok: true });
  });
}
