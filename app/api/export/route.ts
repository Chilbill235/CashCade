import { handler, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { csvResponse, toCsv } from '@/lib/export';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const type = new URL(req.url).searchParams.get('type') ?? 'ledger';
    const stamp = new Date().toISOString().slice(0, 10);

    if (type === 'ledger') {
      const rows = await query<any>(
        `select id, created_at, kind, amount_cents::float8 as amount_cents,
                balance_after_cents::float8 as balance_after_cents, description, ref_id
           from ledger where account_id = $1 order by id desc`,
        [account.id],
      );
      const csv = toCsv(
        ['id', 'date', 'type', 'amount_usd', 'balance_after_usd', 'description', 'reference'],
        rows.map((row) => [
          Number(row.id),
          new Date(row.created_at).toISOString(),
          row.kind,
          (Number(row.amount_cents) / 100).toFixed(2),
          (Number(row.balance_after_cents) / 100).toFixed(2),
          row.description,
          row.ref_id ?? '',
        ]),
      );
      return csvResponse(`cashcade-ledger-${stamp}.csv`, csv);
    }

    if (type === 'withdrawals') {
      const rows = await query<any>(
        `select id, created_at, amount_cents::float8 as amount_cents, currency, network, address,
                status, tx_hash, crypto_amount
           from withdrawals where account_id = $1 order by created_at desc`,
        [account.id],
      );
      const csv = toCsv(
        ['id', 'requested_at', 'amount_usd', 'currency', 'network', 'address', 'status', 'tx_hash', 'crypto_amount'],
        rows.map((row) => [
          row.id,
          new Date(row.created_at).toISOString(),
          (Number(row.amount_cents) / 100).toFixed(2),
          row.currency,
          row.network,
          row.address,
          row.status,
          row.tx_hash ?? '',
          row.crypto_amount ?? '',
        ]),
      );
      return csvResponse(`cashcade-withdrawals-${stamp}.csv`, csv);
    }

    throw new HttpError(400, 'Unknown export type. Use ledger or withdrawals.', 'bad_export');
  });
}
