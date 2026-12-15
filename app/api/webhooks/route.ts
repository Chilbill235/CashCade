import { handler, ok, HttpError } from '@/lib/api';
import { hmac, safeEqual } from '@/lib/crypto';
import { accountSelect, logAudit, mapAccount } from '@/lib/auth';
import { one } from '@/lib/db';
import { runAdminAction } from '@/lib/admin';
import { assertAccountIdActive } from '@/lib/account-status';
import { awardPostback } from '@/lib/offers/service';
import { findOffer } from '@/lib/offers/catalog';
import { getAppSessionByToken, markAppSessionVerified, recordAppEvent } from '@/lib/apps';
import { submitOffer } from '@/lib/offers/service';
import { publish } from '@/lib/realtime';
import { formatCents } from '@/lib/format';
import type { Account } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const MOD_ACTIONS: Record<string, 'ban' | 'freeze' | 'unban' | 'unfreeze'> = {
  'account.ban': 'ban',
  'account.frozen': 'freeze',
  'account.freeze': 'freeze',
  'account.unfreeze': 'unfreeze',
  'account.unban': 'unban',
  'account.restore': 'unban',
};

const APP_ACCEPTED = new Set(['install', 'installed', 'open', 'first_open', 'approved', 'completed', '1']);

function webhookSecret(): string {
  const secret = (process.env.WEBHOOK_SECRET || process.env.POSTBACK_SECRET || '').trim();
  if (!secret) throw new HttpError(503, 'WEBHOOK_SECRET (or POSTBACK_SECRET) is not configured.', 'webhook_unconfigured');
  return secret;
}

function normalizeSignature(value: string | null): string {
  return (value ?? '').trim().replace(/^sha256=/i, '').toLowerCase();
}

async function resolveAccount(ref: string | null | undefined) {
  if (!ref) return null;
  return one<{ id: string }>(
    `select id from accounts
      where id::text = $1 or referral_code = upper($1) or lower(username) = lower($1) or lower(email) = lower($1)
      limit 1`,
    [ref.trim()],
  );
}

async function ownerActor(): Promise<Account> {
  const row = await one<any>(`select ${accountSelect('a')} from accounts a where a.role = 'owner' order by a.created_at asc limit 1`);
  if (!row) throw new HttpError(503, 'No owner account exists to attribute this webhook action.', 'owner_missing');
  return mapAccount(row);
}

function field(body: Record<string, any>, ...keys: string[]): any {
  for (const key of keys) {
    if (body[key] !== undefined && body[key] !== null && body[key] !== '') return body[key];
  }
  return undefined;
}

/**
 * Signed server-to-server webhook endpoint for partners and automation.
 *
 * Headers:
 *   x-cashcade-signature: hex HMAC-SHA256 of the raw request body with
 *                         WEBHOOK_SECRET (falls back to POSTBACK_SECRET)
 *   content-type: application/json
 *
 * Supported events (`event` or `type`):
 *   offer.postback        → credit an offer with awardPostback (idempotent txid)
 *   app.event             → record an app install/open event and verify the session
 *   account.ban / freeze / unfreeze / unban → moderation via the same engine
 *                            the owner console uses (sessions revoked, pushes, audit)
 *   account.credit        → adjust a balance with an audit reason
 *   tracking.event        → write a signed tracking event to the audit feed
 *   ping                  → health check
 */
export async function POST(req: Request) {
  return handler(async () => {
    const raw = await req.text();
    if (raw.length > 256_000) throw new HttpError(413, 'Webhook body is too large.', 'too_large');
    const secret = webhookSecret();
    const signature = normalizeSignature(
      req.headers.get('x-cashcade-signature') ||
        req.headers.get('x-webhook-signature') ||
        req.headers.get('x-signature'),
    );
    if (!signature) throw new HttpError(401, 'Missing webhook signature.', 'missing_signature');
    if (!safeEqual(hmac(raw, secret), signature)) {
      await logAudit(null, 'webhook_rejected', { reason: 'bad_signature' });
      throw new HttpError(401, 'Invalid webhook signature.', 'bad_signature');
    }

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    } catch {
      throw new HttpError(400, 'Webhook body must be a JSON object.', 'invalid_json');
    }

    const eventName = String(field(parsed, 'event', 'type') ?? '').trim().toLowerCase();
    const data: Record<string, any> =
      parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? { ...parsed, ...parsed.data }
        : parsed;
    const isTest = eventName === 'ping' || eventName === 'test' || eventName === 'webhook.test';

    if (isTest) {
      await logAudit(null, 'webhook_test', { event: eventName });
      return ok({ ok: true, received: eventName || 'ping' });
    }

    if (eventName === 'offer.postback' || eventName === 'postback' || eventName === 'offer.completed') {
      const offer =
        field(data, 'offer', 'offerSlug', 'offer_slug', 'offerId') ??
        (data.offer && typeof data.offer === 'object' ? data.offer.slug : undefined);
      const user = field(data, 'user', 'account', 'accountRef', 'account_ref', 'accountId', 'account_id');
      const txid = field(data, 'txid', 'txnId', 'txn_id', 'transaction_id', 'transactionId');
      if (!offer || !user || !txid) {
        throw new HttpError(400, 'offer, user and txid are required for offer.postback.', 'missing_params');
      }
      const payoutRaw = field(data, 'payoutCents', 'payout_cents', 'payout');
      const payoutCents = payoutRaw !== undefined ? Number(payoutRaw) : undefined;
      if (payoutCents !== undefined && (!Number.isFinite(payoutCents) || payoutCents <= 0)) {
        throw new HttpError(400, 'payout/payoutCents must be a positive number of cents.', 'bad_payout');
      }
      const result = await awardPostback({
        offerSlug: String(offer),
        accountRef: String(user),
        txnId: String(txid),
        payoutCents,
        status: typeof data.status === 'string' ? data.status : undefined,
        device: {
          ip: typeof data.ip === 'string' ? data.ip : null,
          userAgent: typeof data.userAgent === 'string' ? data.userAgent : null,
          id: typeof data.deviceId === 'string' ? data.deviceId : null,
          label: typeof data.device === 'string' ? data.device : null,
        },
      });
      await logAudit(result.accountId ?? null, 'webhook_offer_postback', {
        event: eventName,
        offer: String(offer),
        txid: String(txid),
        credited: result.credited,
        reason: result.reason ?? null,
      });
      return ok({ ok: true, event: eventName, result });
    }

    if (eventName === 'app.event' || eventName === 'app.postback' || eventName === 'app.install') {
      const token = String(field(data, 'token', 'sessionToken', 'session_token') ?? '').trim();
      const installEvent = String(
        field(data, 'installEvent', 'install_event', 'appEvent', 'app_event', 'action') ?? 'install',
      )
        .trim()
        .toLowerCase();
      const txid = String(field(data, 'txid', 'txnId', 'txn_id', 'transaction_id') ?? `webhook-${Date.now()}`).slice(0, 200);
      if (!token) throw new HttpError(400, 'token is required for app.event.', 'missing_params');
      if (eventName === 'app.event' && !APP_ACCEPTED.has(installEvent)) {
        return ok({ ok: true, credited: false, reason: 'ignored_event' });
      }
      const session = await getAppSessionByToken(token);
      if (!session) throw new HttpError(404, 'Unknown install token.', 'session_not_found');
      await assertAccountIdActive(session.account_id);
      if (session.verified_at) {
        return ok({ ok: true, credited: false, reason: 'duplicate', accountId: session.account_id });
      }
      const offer = findOffer(session.offer_id);
      if (!offer || offer.kind !== 'app_store') {
        throw new HttpError(404, 'This token is not for an App Store offer.', 'offer_not_found');
      }
      const required = offer.requiredEvents?.length ? offer.requiredEvents : ['install'];
      const reported =
        installEvent === 'approved' || installEvent === 'completed' || installEvent === '1'
          ? required
          : installEvent === 'installed' || installEvent === 'install'
            ? ['install']
            : ['open'];
      for (const reportedEvent of reported) {
        await recordAppEvent({
          accountId: session.account_id,
          campaign: offer.slug,
          event: reportedEvent,
          trackingId: session.id,
          source: 'postback',
          ip: 'webhook',
        });
      }
      const accountRow = await one<any>(`select ${accountSelect('a')} from accounts a where a.id = $1`, [session.account_id]);
      if (!accountRow) throw new HttpError(404, 'Account not found.', 'account_not_found');
      const account = mapAccount(accountRow);
      const result = await submitOffer({
        account,
        offerSlug: offer.slug,
        answers: {},
        elapsedMs: 0,
        ip: 'webhook',
        userAgent: 'webhook',
        authoritative: true,
      });
      await markAppSessionVerified(session.id, 'partner', { txid, event: installEvent, source: 'webhook' });
      await logAudit(account.id, 'webhook_app_event', {
        offer: offer.slug,
        txid,
        event: installEvent,
        payoutCents: result.payoutCents,
      });
      return ok({
        ok: true,
        event: eventName,
        credited: true,
        accountId: account.id,
        payoutCents: result.payoutCents,
        balanceCents: result.balanceCents,
      });
    }

    const modAction = MOD_ACTIONS[eventName];
    if (modAction) {
      const accountRef = field(data, 'account', 'accountId', 'account_id', 'user', 'userId', 'user_id');
      if (!accountRef) throw new HttpError(400, 'account/accountId is required for account events.', 'missing_params');
      const target = await resolveAccount(String(accountRef));
      if (!target) throw new HttpError(404, 'Unknown account reference.', 'account_not_found');
      const actor = await ownerActor();
      const reason = String(field(data, 'reason', 'note', 'message') ?? `Webhook ${eventName}`).slice(0, 300);
      const hoursRaw = field(data, 'hours', 'durationHours', 'duration_hours');
      const hours = hoursRaw !== undefined ? Math.max(0, Math.trunc(Number(hoursRaw) || 0)) : 0;
      const result = await runAdminAction(actor, {
        action: modAction,
        accountId: target.id,
        reason,
        hours,
      });
      await logAudit(target.id, 'webhook_account_action', {
        event: eventName,
        action: modAction,
        reason,
        hours,
        via: 'webhook',
      });
      await publish(target.id, 'webhook_event', { event: eventName, action: modAction });
      return ok({ ok: true, event: eventName, result });
    }

    if (eventName === 'account.credit' || eventName === 'balance.credit') {
      const accountRef = field(data, 'account', 'accountId', 'account_id', 'user', 'userId');
      const amountRaw = field(data, 'amountCents', 'amount_cents', 'amount');
      const amountCents = Math.trunc(Number(amountRaw));
      if (!accountRef || !Number.isFinite(amountCents) || amountCents === 0) {
        throw new HttpError(400, 'account and a non-zero amountCents are required.', 'missing_params');
      }
      const target = await resolveAccount(String(accountRef));
      if (!target) throw new HttpError(404, 'Unknown account reference.', 'account_not_found');
      const actor = await ownerActor();
      const reason = String(field(data, 'reason', 'note') ?? 'Webhook balance adjustment').slice(0, 300);
      const result = await runAdminAction(actor, {
        action: 'credit',
        accountId: target.id,
        amountCents,
        reason,
      });
      await logAudit(target.id, 'webhook_credit', { amountCents, reason });
      return ok({ ok: true, event: eventName, result });
    }

    if (eventName === 'tracking.event' || eventName === 'tracking' || eventName === 'event.tracked') {
      const accountRef = field(data, 'account', 'accountId', 'account_id', 'user', 'userId');
      const target = accountRef ? await resolveAccount(String(accountRef)) : null;
      const payload = {
        event: field(data, 'name', 'trackingEvent', 'kind') ?? 'unknown',
        offer: field(data, 'offer', 'offerSlug', 'campaign') ?? null,
        source: field(data, 'source') ?? 'webhook',
        meta: data.meta && typeof data.meta === 'object' ? data.meta : undefined,
      };
      await logAudit(target?.id ?? null, 'webhook_tracking', payload as Record<string, unknown>);
      if (target) await publish(target.id, 'tracking_event', payload);
      return ok({ ok: true, event: eventName, tracked: true, accountId: target?.id ?? null });
    }

    throw new HttpError(400, `Unsupported webhook event: ${eventName || '(missing)'}.`, 'unsupported_event');
  });
}

/** Unauthenticated health probe: reveals only whether the endpoint is configured. */
export async function GET() {
  return handler(async () => {
    const configured = Boolean((process.env.WEBHOOK_SECRET || process.env.POSTBACK_SECRET || '').trim());
    return ok({
      ok: true,
      configured,
      signatureHeader: 'x-cashcade-signature',
      events: [
        'ping',
        'offer.postback',
        'app.event',
        'account.ban',
        'account.freeze',
        'account.unfreeze',
        'account.unban',
        'account.credit',
        'tracking.event',
      ],
    });
  });
}
