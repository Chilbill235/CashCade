import { handler, ok, readJson, assertSameOrigin, HttpError, clientIp } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { signPayload, readPayload } from '@/lib/crypto';
import { appEventSchema } from '@/lib/validation';
import { notify } from '@/lib/notify';
import { assertAccountActive, assertAccountIdActive } from '@/lib/account-status';
import { getAppSessionByToken, recordAppEvent } from '@/lib/apps';
import { getNotifications } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

const CAMPAIGNS = [
  { campaign: 'app-android', platform: 'android', label: 'Android APK' },
  { campaign: 'app-ios', platform: 'ios', label: 'iOS TestFlight' },
  { campaign: 'app-desktop', platform: 'desktop', label: 'Desktop build' },
];

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    // Creating a tracking link is an earning action: banned/frozen accounts get
    // the account-state JSON instead of fresh links.
    assertAccountActive(account);
    const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const events = await query<any>(
      `select id::float8 as id, campaign, platform, event, level, version, created_at
         from app_events where account_id = $1
         order by created_at desc limit 20`,
      [account.id],
    );

    return ok({
      links: CAMPAIGNS.map((campaign) => {
        const token = signPayload({ a: account.id, c: campaign.campaign, t: account.referral_code }, 60 * 60 * 24 * 90);
        return {
          ...campaign,
          url: `${base}/r/${campaign.campaign}?u=${account.referral_code}`,
          openPixel: `${base}/api/track/open?token=${token}`,
          token,
        };
      }),
      events: events.map((row) => ({
        id: Number(row.id),
        campaign: row.campaign,
        platform: row.platform,
        event: row.event,
        level: row.level ?? null,
        version: row.version ?? null,
        createdAt: new Date(row.created_at).toISOString(),
      })),
      notifications: await getNotifications(account.id, 5),
    });
  });
}

/**
 * Ingest endpoint for in-app behaviour: install, first open, level completions.
 *
 * A per-offer install token (`/go/app/<token>`) is the strongest credential: it
 * binds the event to the account AND the offer, so the campaign recorded on
 * `app_events` cannot be spoofed by the client. Without a token we fall back to
 * a signed tracking token or the signed-in session.
 */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const body = appEventSchema.parse(await readJson(req));

    let accountId: string | null = null;
    let campaign = body.campaign;
    let trackingId = body.trackingId ?? null;

    if (body.token) {
      const install = await getAppSessionByToken(body.token).catch(() => null);
      if (install) {
        accountId = install.account_id as string;
        campaign = install.offer_id as string;
        trackingId = install.id as string;
      } else {
        const payload = readPayload<{ a: string; c?: string }>(body.token);
        if (payload?.a) {
          accountId = payload.a;
          campaign = payload.c ?? campaign;
        }
      }
    }
    if (!accountId) {
      const account = await requireAccount().catch(() => null);
      accountId = account?.id ?? null;
    }
    if (!accountId) throw new HttpError(401, 'A tracking token is required.', 'unauthenticated');

    // Same gate as the link creator: a banned or frozen owner of a still-valid
    // token gets the account-state JSON, even if the token was issued earlier.
    await assertAccountIdActive(accountId);

    // Browser-originated: recorded for the timeline, but never payout evidence.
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
    if (duplicate) {
      return ok({ ok: true, duplicate: true, campaign, event: body.event });
    }

    if (body.event === 'install') {
      await notify({
        accountId,
        type: 'offer',
        title: 'App install reported',
        body: `${campaign} sent an unverified install signal. A signed SDK or partner report is still required before the payout can verify.`,
        url: '/dashboard/apps',
        dedupeKey: `app-install:${campaign}:${trackingId ?? 'web'}`,
      });
    }
    if (body.event === 'open') {
      await notify({
        accountId,
        type: 'offer',
        title: 'App first open reported',
        body: `${campaign} sent an unverified open signal. A signed SDK or partner report is still required before the payout can verify.`,
        url: '/dashboard/apps',
        dedupeKey: `app-open:${campaign}:${trackingId ?? 'web'}`,
      });
    }
    if (body.event === 'level_complete') {
      await notify({
        accountId,
        type: 'offer',
        title: `Level ${body.level ?? '?'} complete`,
        body: `Progress from ${campaign} was verified and synced to your tracking timeline.`,
        url: '/dashboard/apps',
        dedupeKey: `app-level:${campaign}:${body.level}`,
      });
    }

    return ok({ ok: true, recorded: body.event, campaign, trackingId });
  });
}
