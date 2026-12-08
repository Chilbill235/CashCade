import { z } from 'zod';
import { handler, ok, readJson, clientIp, HttpError } from '@/lib/api';
import { hmac, safeEqual } from '@/lib/crypto';
import { appSdkSecret, getAppSessionByToken, recordAppEvent } from '@/lib/apps';
import { assertAccountIdActive } from '@/lib/account-status';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Server-side ingest for an installed app's own SDK.
 *
 * Auth is an HMAC over `token:event:level:ts` with APP_SDK_SECRET (falling back
 * to APP_POSTBACK_SECRET), so the request does not need a browser session or an
 * Origin header — native apps never send one. The timestamp has to be within
 * five minutes, which makes a captured request useless after that.
 */
const MAX_SKEW_SECONDS = 300;

const schema = z.object({
  token: z.string().trim().min(10).max(200),
  event: z.enum(['install', 'open', 'level_complete', 'uninstall', 'purchase']),
  level: z.number().int().min(0).max(999).optional(),
  version: z.string().trim().max(40).optional(),
  ts: z.number().int(),
  sig: z.string().trim().min(16).max(200),
});

export async function POST(req: Request) {
  return handler(async () => {
    const secret = appSdkSecret();
    if (!secret) {
      throw new HttpError(
        503,
        'APP_SDK_SECRET (or APP_POSTBACK_SECRET) is not configured, so signed app events cannot be accepted.',
        'sdk_unconfigured',
      );
    }

    const body = schema.parse(await readJson(req));
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - body.ts) > MAX_SKEW_SECONDS) {
      throw new HttpError(401, 'That event signature has expired.', 'stale_signature');
    }

    const level = body.level ?? 0;
    const expected = hmac(`${body.token}:${body.event}:${level}:${body.ts}`, secret);
    if (!safeEqual(expected, body.sig)) {
      throw new HttpError(401, 'Invalid SDK signature.', 'bad_signature');
    }

    const session = await getAppSessionByToken(body.token);
    if (!session) throw new HttpError(404, 'Unknown install token.', 'session_not_found');
    await assertAccountIdActive(session.account_id);
    await rateLimit(`sdk:${session.id}`, 60, 60);

    const { duplicate } = await recordAppEvent({
      accountId: session.account_id,
      campaign: session.offer_id,
      event: body.event,
      level: body.level ?? null,
      version: body.version ?? null,
      trackingId: session.id,
      source: 'sdk',
      ip: clientIp(req),
    });

    if (!duplicate && (body.event === 'install' || body.event === 'open')) {
      await notify({
        accountId: session.account_id,
        type: 'offer',
        title: body.event === 'install' ? 'App install reported' : 'App first open reported',
        body: `${session.offer_id} posted the ${body.event} event. Your offer checklist updates live.`,
        url: '/dashboard/apps',
        dedupeKey: `sdk-${body.event}:${session.id}`,
      });
    }

    return ok({
      ok: true,
      duplicate,
      campaign: session.offer_id,
      event: body.event,
      level: body.level ?? null,
    });
  });
}
