import { handler, ok, readJson, HttpError } from '@/lib/api';
import { hmac, safeEqual } from '@/lib/crypto';
import { awardPostback } from '@/lib/offers/service';
import { query } from '@/lib/db';
import { publish } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

function signatureFor(offer: string, user: string, txnId: string, payout: string): string {
  const secret = process.env.POSTBACK_SECRET;
  if (!secret) throw new HttpError(503, 'POSTBACK_SECRET is not configured.', 'postback_unconfigured');
  return hmac(`${offer}:${user}:${txnId}:${payout}`, secret);
}

async function handlePostback(input: {
  offer?: string | null;
  user?: string | null;
  txid?: string | null;
  payout?: string | null;
  status?: string | null;
  sig?: string | null;
}) {
  const { offer, user, txid } = input;
  if (!offer || !user || !txid) {
    throw new HttpError(400, 'offer, user and txid are required.', 'missing_params');
  }
  if (!input.sig) throw new HttpError(401, 'Missing signature.', 'missing_signature');

  const payout = input.payout ?? '';
  const expected = signatureFor(offer, user, txid, payout);
  if (!safeEqual(expected, input.sig)) {
    await query(
      `insert into audit_log (action, meta) values ('postback_rejected', $1::jsonb)`,
      [JSON.stringify({ offer, user, txid })],
    ).catch(() => undefined);
    throw new HttpError(401, 'Invalid postback signature.', 'bad_signature');
  }

  const result = await awardPostback({
    offerSlug: offer,
    accountRef: user,
    txnId: txid,
    payoutCents: input.payout ? Number(input.payout) : undefined,
    status: input.status ?? undefined,
  });

  return { ok: true, ...result };
}

export async function GET(req: Request) {
  return handler(async () => {
    const url = new URL(req.url);
    const result = await handlePostback({
      offer: url.searchParams.get('offer'),
      user: url.searchParams.get('user'),
      txid: url.searchParams.get('txid'),
      payout: url.searchParams.get('payout'),
      status: url.searchParams.get('status'),
      sig: url.searchParams.get('sig'),
    });
    return ok(result);
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    const contentType = req.headers.get('content-type') ?? '';
    let body: Record<string, string | null> = {};
    if (contentType.includes('application/json')) {
      body = (await readJson<Record<string, string>>(req)) ?? {};
    } else {
      const form = await req.formData();
      for (const [key, value] of form.entries()) body[key] = String(value);
    }

    const result = await handlePostback({
      offer: body.offer ?? null,
      user: body.user ?? null,
      txid: body.txid ?? body.transaction_id ?? null,
      payout: body.payout ?? null,
      status: body.status ?? null,
      sig: body.sig ?? body.signature ?? null,
    });
    return ok(result);
  });
}

/** Helper for partners: shows the exact signed URL for a test conversion. */
export async function PUT(req: Request) {
  return handler(async () => {
    const body = await readJson<{ offer?: string; user?: string; txid?: string; payout?: string }>(req);
    const offer = body.offer ?? 'daily-pulse';
    const user = body.user ?? 'demo-user';
    const txid = body.txid ?? `test-${Date.now()}`;
    const payout = body.payout ?? '';
    const sig = signatureFor(offer, user, txid, payout);
    const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    return ok({
      url: `${base}/api/postback?offer=${encodeURIComponent(offer)}&user=${encodeURIComponent(user)}&txid=${encodeURIComponent(txid)}&payout=${encodeURIComponent(payout)}&sig=${sig}`,
      signature: sig,
    });
  });
}

export async function HEAD() {
  await publish(null, 'postback_probe', {});
  return new Response(null, { status: 204 });
}
