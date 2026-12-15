import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { hmac, safeEqual } from '@/lib/crypto';
import { assertNotFrozen, deviceLabel, requireAccount } from '@/lib/auth';
import { awardPostback } from '@/lib/offers/service';
import { assertAccountIdActive } from '@/lib/account-status';
import { one, query } from '@/lib/db';
import { publish } from '@/lib/realtime';
import { rateLimit } from '@/lib/rate-limit';
import { requestBaseUrl } from '@/lib/app-tracking';

export const dynamic = 'force-dynamic';

type DeviceInfo = {
  ip?: string | null;
  userAgent?: string | null;
  id?: string | null;
  label?: string | null;
};

/**
 * Partner signatures keep the documented four-part format. Browser-generated
 * test links add the signer account id, so the link is bound to that account
 * and can be revoked by freezing it.
 */
function signatureFor(offer: string, user: string, txnId: string, payout: string, signer?: string | null): string {
  const secret = process.env.POSTBACK_SECRET;
  if (!secret) throw new HttpError(503, 'POSTBACK_SECRET is not configured.', 'postback_unconfigured');
  const material = signer ? `${offer}:${user}:${txnId}:${payout}:${signer}` : `${offer}:${user}:${txnId}:${payout}`;
  return hmac(material, secret);
}

async function resolveAccount(ref: string) {
  return one<{ id: string }>(
    `select id from accounts
      where id::text = $1 or referral_code = upper($1) or lower(username) = lower($1)
      limit 1`,
    [ref],
  );
}

async function handlePostback(
  input: {
    offer?: string | null;
    user?: string | null;
    txid?: string | null;
    payout?: string | null;
    status?: string | null;
    sig?: string | null;
    signer?: string | null;
  },
  device: DeviceInfo,
) {
  const { offer, user, txid } = input;
  if (!offer || !user || !txid) {
    throw new HttpError(400, 'offer, user and txid are required.', 'missing_params');
  }
  if (!input.sig) throw new HttpError(401, 'Missing signature.', 'missing_signature');

  const payout = input.payout ?? '';
  const signer = input.signer?.trim() || null;
  const expected = signatureFor(offer, user, txid, payout, signer);
  if (!safeEqual(expected, input.sig)) {
    await query(
      `insert into audit_log (action, ip, user_agent, meta) values ('postback_rejected', $1, $2, $3::jsonb)`,
      [device.ip ?? null, device.userAgent ?? null, JSON.stringify({ offer, user, txid, signer })],
    ).catch(() => undefined);
    throw new HttpError(401, 'Invalid postback signature.', 'bad_signature');
  }

  // A browser-signed link is only as good as the account that signed it. Freeze
  // or ban that account and its outstanding test links stop working immediately,
  // and it can never credit somebody else's account.
  if (signer) {
    await assertAccountIdActive(signer);
    const target = await resolveAccount(user);
    if (!target || target.id !== signer) {
      throw new HttpError(
        403,
        'This signed link can only credit the account that created it.',
        'signer_mismatch',
      );
    }
  }

  const result = await awardPostback({
    offerSlug: offer,
    accountRef: user,
    txnId: txid,
    payoutCents: input.payout ? Number(input.payout) : undefined,
    status: input.status ?? undefined,
    device,
  });

  return { ok: true, ...result };
}

function deviceFromRequest(req: Request, body?: Record<string, string | null>): DeviceInfo {
  const ua = userAgent(req);
  return {
    ip: clientIp(req),
    userAgent: ua,
    id: body?.deviceId ?? body?.device_id ?? null,
    label: body?.device ?? body?.device_label ?? (ua && ua !== 'unknown' ? deviceLabel(ua) : null),
  };
}

export async function GET(req: Request) {
  return handler(async () => {
    const url = new URL(req.url);
    const device = deviceFromRequest(req, {
      deviceId: url.searchParams.get('device_id'),
      device: url.searchParams.get('device'),
    });
    const result = await handlePostback(
      {
        offer: url.searchParams.get('offer'),
        user: url.searchParams.get('user'),
        txid: url.searchParams.get('txid'),
        payout: url.searchParams.get('payout'),
        status: url.searchParams.get('status'),
        sig: url.searchParams.get('sig'),
        signer: url.searchParams.get('signer'),
      },
      device,
    );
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

    const result = await handlePostback(
      {
        offer: body.offer ?? null,
        user: body.user ?? null,
        txid: body.txid ?? body.transaction_id ?? null,
        payout: body.payout ?? null,
        status: body.status ?? null,
        sig: body.sig ?? body.signature ?? null,
        signer: body.signer ?? null,
      },
      deviceFromRequest(req, body),
    );
    return ok(result);
  });
}

/**
 * Signs a test conversion. This used to be unauthenticated — a signing oracle
 * for any account — so it now requires an active session and can only sign for
 * the caller's own account.
 */
export async function PUT(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    await rateLimit(`postback-sign:${account.id}`, 20, 300);

    const body = await readJson<{ offer?: string; user?: string; txid?: string; payout?: string }>(req).catch(
      () => ({}) as { offer?: string; user?: string; txid?: string; payout?: string },
    );
    const offer = (body.offer ?? 'daily-pulse').slice(0, 80);
    const requestedUser = (body.user ?? '').trim();
    if (requestedUser) {
      const self = await resolveAccount(requestedUser);
      if (!self || self.id !== account.id) {
        throw new HttpError(
          403,
          'A signed test postback can only credit your own account. Partner traffic uses APP_POSTBACK_SECRET directly.',
          'signer_mismatch',
        );
      }
    }

    const user = account.id;
    const signer = account.id;
    const txid = (body.txid ?? `test-${Date.now()}`).slice(0, 200);
    const payout = body.payout ?? '';
    const sig = signatureFor(offer, user, txid, payout, signer);
    const base = requestBaseUrl(req);
    return ok({
      url: `${base}/api/postback?offer=${encodeURIComponent(offer)}&user=${encodeURIComponent(user)}&txid=${encodeURIComponent(txid)}&payout=${encodeURIComponent(payout)}&signer=${encodeURIComponent(signer)}&sig=${sig}`,
      signature: sig,
      signer,
      device: deviceFromRequest(req),
    });
  });
}

export async function HEAD() {
  await publish(null, 'postback_probe', {});
  return new Response(null, { status: 204 });
}
