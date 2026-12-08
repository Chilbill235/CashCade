import { verifyIpnSignature } from '@/lib/nowpayments';
import { applyIpnUpdate } from '@/lib/withdrawals';
import { query } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const asId = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  return String(value);
};

/**
 * Payout status callback. NOWPayments posts a single withdrawal object:
 *
 *   { "id": "<withdrawal id>", "batch_withdrawal_id": "<payout id>",
 *     "status": "FINISHED", "hash": "<tx hash>", "error": null,
 *     "unique_external_id": "<our withdrawal uuid>", ... }
 *
 * `batch_withdrawal_id` is what `POST /payout` returned and is what we store as
 * `nowpayments_payout_id`; `id` is stored as `nowpayments_withdrawal_id`. Newer
 * bodies may wrap the same shape in `withdrawals[]`, so both are accepted.
 *
 * Updates flow through `applyIpnUpdate`, which publishes a `withdrawal_updated`
 * event — that is what moves the open tracker (status, tx hash, explorer link)
 * without a refresh.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get('x-nowpayments-sig');

  if (!verifyIpnSignature(raw, signature)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'Unexpected payload' }, { status: 400 });
  }

  const wrapped = Array.isArray(body.withdrawals);
  const items: any[] = wrapped ? body.withdrawals : [body];

  const payoutId = asId(
    body.batch_withdrawal_id ?? body.batch_id ?? body.payout_id ?? (wrapped ? body.id : null),
  );
  const externalId = asId(body.unique_external_id ?? body.external_id);

  const results = [];
  for (const item of items) {
    const withdrawalId = asId(item?.id ?? body.withdrawal_id);
    const rawStatus = asId(item?.status ?? body.status ?? body.payout_status);
    const failureReason = asId(item?.error ?? body.error);
    const txHash = asId(item?.hash ?? body.hash ?? body.payout_hash);

    const result = await applyIpnUpdate({
      payoutId,
      withdrawalId,
      externalId,
      status: rawStatus,
      txHash,
      failureReason,
    });
    results.push({ npWithdrawalId: withdrawalId, rawStatus, ...result });
  }

  const matched = results.filter((result) => result.found).length;
  const applied = results.some((result) => result.applied);
  const summary = {
    payoutId,
    externalId,
    statuses: results.map((result) => result.rawStatus),
    matched,
    applied,
  };

  await query(`insert into audit_log (action, meta) values ('nowpayments_ipn', $1::jsonb)`, [
    JSON.stringify(summary),
  ]).catch(() => undefined);

  if (!matched) {
    // The row may not have its payout id stored yet (the IPN can beat our own
    // update after POST /payout). A 404 makes NOWPayments retry, which is how
    // the callback gets applied instead of being lost.
    console.warn('[ipn] no withdrawal matched', summary);
    return Response.json({ ok: false, reason: 'unknown_withdrawal', ...summary }, { status: 404 });
  }

  return Response.json({ ok: true, ...summary });
}
