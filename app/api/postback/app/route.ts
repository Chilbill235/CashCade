import { z } from 'zod';
import { handler, ok, readJson, HttpError } from '@/lib/api';
import { hmac, safeEqual } from '@/lib/crypto';
import { accountSelect, mapAccount } from '@/lib/auth';
import { one } from '@/lib/db';
import { getAppSessionByToken, markAppSessionVerified, recordAppEvent } from '@/lib/apps';
import { assertAccountIdActive } from '@/lib/account-status';
import { findOffer } from '@/lib/offers/catalog';
import { submitOffer } from '@/lib/offers/service';
import { raiseOwnerAlert } from '@/lib/alerts';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';

const ACCEPTED_EVENTS = new Set(['install', 'installed', 'open', 'first_open', 'approved', 'completed', '1']);

function signatureFor(token: string, event: string, txnId: string): string {
  const secret = process.env.APP_POSTBACK_SECRET;
  if (!secret) throw new HttpError(503, 'APP_POSTBACK_SECRET is not configured.', 'postback_unconfigured');
  return hmac(`${token}:${event}:${txnId}`, secret);
}

async function handle(input: {
  token?: string | null;
  event?: string | null;
  txid?: string | null;
  sig?: string | null;
}) {
  const token = input.token?.trim();
  const event = (input.event ?? 'install').trim().toLowerCase();
  const txid = input.txid?.trim();
  if (!token || !txid) throw new HttpError(400, 'token and txid are required.', 'missing_params');
  if (!input.sig) throw new HttpError(401, 'Missing signature.', 'missing_signature');
  if (token.length > 200 || txid.length > 200) throw new HttpError(400, 'Parameter too long.', 'bad_params');

  const expected = signatureFor(token, event, txid);
  if (!safeEqual(expected, input.sig)) {
    throw new HttpError(401, 'Invalid postback signature.', 'bad_signature');
  }

  if (!ACCEPTED_EVENTS.has(event)) {
    return { ok: true, credited: false, reason: 'ignored_event' as const };
  }

  const session = await getAppSessionByToken(token);
  if (!session) throw new HttpError(404, 'Unknown install token.', 'session_not_found');
  // Status comes before any write: a banned/frozen account must not have events
  // mirrored or money credited, and the partner gets the account-state JSON.
  await assertAccountIdActive(session.account_id);
  if (session.verified_at) {
    return { ok: true, credited: false, reason: 'duplicate' as const };
  }

  const offer = findOffer(session.offer_id);
  if (!offer || offer.kind !== 'app_store') {
    throw new HttpError(404, 'This token is not for an App Store offer.', 'offer_not_found');
  }

  // Mirror the partner's event into app_events so the offer checklist and the
  // apps page show the real evidence, not just a paid status.
  const required = offer.requiredEvents?.length ? offer.requiredEvents : ['install'];
  const reported =
    event === 'approved' || event === 'completed' || event === '1'
      ? required
      : event === 'installed' || event === 'install'
        ? ['install']
        : ['open'];
  for (const reportedEvent of reported) {
    await recordAppEvent({
      accountId: session.account_id,
      campaign: offer.slug,
      event: reportedEvent,
      trackingId: session.id,
      source: 'postback',
      ip: 'partner-postback',
    });
  }

  const row = await one<any>(`select ${accountSelect('a')} from accounts a where a.id = $1`, [
    session.account_id,
  ]);
  if (!row) throw new HttpError(404, 'Account not found.', 'account_not_found');
  const account = mapAccount(row);

  const result = await submitOffer({
    account,
    offerSlug: offer.slug,
    answers: {},
    elapsedMs: 0,
    ip: 'partner-postback',
    userAgent: 'partner-postback',
    authoritative: true,
  });

  await markAppSessionVerified(session.id, 'partner', { txid, event, source: 'postback' });
  await raiseOwnerAlert({
    kind: 'app_install',
    severity: 'success',
    title: `App install confirmed · ${offer.brand}`,
    body: `${account.username} was confirmed by a partner postback for ${formatCents(offer.payoutCents)}.`,
    url: '/dashboard/admin/users',
    accountId: account.id,
    meta: {
      actor: account.username,
      actorId: account.id,
      action: 'app_install_postback',
      offer: offer.brand,
      payoutCents: offer.payoutCents,
      txid,
    },
    dedupeKey: `app-postback:${session.id}`,
  });

  return {
    ok: true,
    credited: !result.pendingReview,
    pendingReview: Boolean(result.pendingReview),
    accountId: account.id,
    payoutCents: result.payoutCents,
    balanceCents: result.balanceCents,
  };
}

const jsonSchema = z.object({
  token: z.string().trim().min(10).max(200),
  event: z.string().trim().max(30).optional(),
  txid: z.string().trim().min(1).max(200).optional(),
  txn_id: z.string().trim().min(1).max(200).optional(),
  sig: z.string().trim().optional(),
  signature: z.string().trim().optional(),
});

export async function GET(req: Request) {
  return handler(async () => {
    const url = new URL(req.url);
    const result = await handle({
      token: url.searchParams.get('token'),
      event: url.searchParams.get('event'),
      txid: url.searchParams.get('txid') ?? url.searchParams.get('txn_id'),
      sig: url.searchParams.get('sig') ?? url.searchParams.get('signature'),
    });
    return ok(result);
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    const contentType = req.headers.get('content-type') ?? '';
    let body: z.infer<typeof jsonSchema>;
    if (contentType.includes('application/json')) {
      body = jsonSchema.parse(await readJson(req));
    } else {
      const form = await req.formData();
      body = jsonSchema.parse({
        token: form.get('token'),
        event: form.get('event') ?? undefined,
        txid: form.get('txid') ?? form.get('txn_id') ?? undefined,
        sig: form.get('sig') ?? form.get('signature') ?? undefined,
      });
    }

    const result = await handle({
      token: body.token,
      event: body.event,
      txid: body.txid ?? body.txn_id,
      sig: body.sig ?? body.signature,
    });
    return ok(result);
  });
}
