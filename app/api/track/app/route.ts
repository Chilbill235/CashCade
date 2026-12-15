import { handler, ok, readJson, assertSameOrigin, HttpError, clientIp } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { readPayload } from '@/lib/crypto';
import { appEventSchema } from '@/lib/validation';
import { notify } from '@/lib/notify';
import { assertAccountActive, assertAccountIdActive } from '@/lib/account-status';
import { getAppSessionByToken, recordAppEvent } from '@/lib/apps';
import { getDeveloperLinks, requestBaseUrl } from '@/lib/app-tracking';
import { rateLimit } from '@/lib/rate-limit';
import { getNotifications } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    // Creating a tracking link is an earning action: banned/frozen accounts get
    // the account-state JSON instead of fresh links.
    assertAccountActive(account);
    const links = await getDeveloperLinks(account, requestBaseUrl(req));
    const events = await query<any>(
      `select id::float8 as id, campaign, platform, event, level, version, source, created_at
         from app_events where account_id = $1
         order by created_at desc limit 20`,
      [account.id],
    ).catch(() => []);

    return ok({
      links,
      events: events.map((row) => ({
        id: Number(row.id),
        campaign: row.campaign,
        platform: row.platform,
        event: row.event,
        level: row.level ?? null,
        version: row.version ?? null,
        source: row.source ?? 'client',
        createdAt: new Date(row.created_at).toISOString(),
      })),
      notifications: await getNotifications(account.id, 5),
    });
  });
}

/**
 * Ingest endpoint for native builds: install, open, level completions.
 *
 * A signed tracking token (issued by the dashboard for app-android, app-ios or
 * app-desktop) or an App Store install token authenticates the request. Native
 * apps do not send an Origin header, so origin checking is only applied to the
 * cookie-session fallback.
 */
export async function POST(req: Request) {
  return handler(async () => {
    const body = appEventSchema.parse(await readJson(req));

    let accountId: string | null = null;
    let campaign = body.campaign ?? '';
    let trackingId = body.trackingId ?? null;
    let signedToken = false;
    let tokenRejected = false;

    if (body.token) {
      const install = await getAppSessionByToken(body.token).catch(() => null);
      if (install) {
        accountId = install.account_id as string;
        campaign = install.offer_id as string;
        trackingId = body.trackingId ?? (install.id as string);
      } else {
        const payload = readPayload<{ a: string; c?: string; t?: string }>(body.token);
        if (payload?.a) {
          accountId = payload.a;
          campaign = payload.c ?? campaign;
          trackingId = body.trackingId ?? payload.t ?? null;
          signedToken = true;
        } else {
          tokenRejected = true;
        }
      }
    }

    if (tokenRejected) {
      throw new HttpError(401, 'This tracking token is invalid or expired. Generate a new link.', 'invalid_token');
    }

    if (!accountId) {
      assertSameOrigin(req);
      const account = await requireAccount().catch(() => null);
      accountId = account?.id ?? null;
    }
    if (!accountId) throw new HttpError(401, 'A tracking token is required.', 'unauthenticated');
    if (!campaign) throw new HttpError(422, 'campaign is required when no signed token is used.', 'campaign_required');
    if (body.event === 'level_complete' && (body.level === undefined || body.level === null)) {
      throw new HttpError(422, 'level is required for level_complete events.', 'level_required');
    }

    // Same gate as the link creator: a banned or frozen owner of a still-valid
    // token gets the account-state JSON, even if the token was issued earlier.
    await assertAccountIdActive(accountId);
    await rateLimit(`track-app:${accountId}`, 180, 60);

    const { duplicate } = await recordAppEvent({
      accountId,
      campaign,
      event: body.event,
      level: body.level ?? null,
      version: body.version ?? null,
      trackingId,
      source: 'client',
      ip: clientIp(req),
    });

    if (body.event === 'install' && !duplicate) {
      // Mark the newest matching install-link click as converted.
      await query(
        `update link_clicks set converted_at = now()
          where id = (
            select id from link_clicks
             where account_id = $1 and code = $2 and converted_at is null
             order by created_at desc limit 1
          )`,
        [accountId, campaign],
      ).catch(() => undefined);
    }

    if (duplicate) {
      return ok({ ok: true, duplicate: true, campaign, event: body.event, trackingId, signed: signedToken });
    }

    if (body.event === 'install') {
      await notify({
        accountId,
        type: 'offer',
        title: 'App install reported',
        body: `${campaign} sent an install signal for ${trackingId ?? 'your build'}. Check the timeline to confirm the full flow.`,
        url: '/dashboard/apps',
        dedupeKey: `app-install:${campaign}:${trackingId ?? 'app'}`,
      });
    }
    if (body.event === 'open') {
      await notify({
        accountId,
        type: 'offer',
        title: 'App opened from your tracked build',
        body: `We recorded the open for ${campaign}. Install and level events appear on your timeline.`,
        url: '/dashboard/apps',
        dedupeKey: `app-open:${campaign}:${trackingId ?? 'app'}`,
      });
    }
    if (body.event === 'level_complete') {
      await notify({
        accountId,
        type: 'offer',
        title: `Level ${body.level ?? '?'} complete`,
        body: `Progress from ${campaign} was recorded and synced to your tracking timeline.`,
        url: '/dashboard/apps',
        dedupeKey: `app-level:${campaign}:${body.level}`,
      });
    }

    return ok({
      ok: true,
      recorded: body.event,
      campaign,
      trackingId,
      level: body.level ?? null,
      signed: signedToken,
      source: 'client',
    });
  });
}
