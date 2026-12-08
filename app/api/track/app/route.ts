import { handler, ok, readJson, assertSameOrigin, HttpError, clientIp } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { signPayload, readPayload } from '@/lib/crypto';
import { appEventSchema } from '@/lib/validation';
import { notify } from '@/lib/notify';
import { publish } from '@/lib/realtime';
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

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const body = appEventSchema.parse(await readJson(req));

    let accountId: string | null = null;
    if (body.token) {
      const payload = readPayload<{ a: string }>(body.token);
      accountId = payload?.a ?? null;
    }
    if (!accountId) {
      const account = await requireAccount().catch(() => null);
      accountId = account?.id ?? null;
    }
    if (!accountId) throw new HttpError(401, 'A tracking token is required.', 'unauthenticated');

    const account = await query(`select id from accounts where id = $1`, [accountId]);
    if (!account.length) throw new HttpError(404, 'Unknown account for token.', 'account_not_found');

    const existing = await query(
      `select 1 from app_events
        where account_id = $1 and campaign = $2 and event = $3
          and coalesce(level, 0) = coalesce($4, 0)
          and coalesce(tracking_id, '') = coalesce($5, '')
        limit 1`,
      [accountId, body.campaign, body.event, body.level ?? null, body.trackingId ?? null],
    );
    if (existing.length) {
      return ok({ ok: true, duplicate: true });
    }

    await query(
      `insert into app_events (account_id, campaign, platform, event, level, version, tracking_id, meta)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        accountId,
        body.campaign,
        body.event === 'install' ? 'app' : 'app',
        body.event,
        body.level ?? null,
        body.version ?? null,
        body.trackingId ?? null,
        JSON.stringify({ ip: clientIp(req) }),
      ],
    );

    await publish(accountId, 'app_event', {
      campaign: body.campaign,
      event: body.event,
      level: body.level ?? null,
    });

    if (body.event === 'install') {
      await notify({
        accountId,
        type: 'offer',
        title: 'App install tracked',
        body: `${body.campaign} install recorded. Opening the app and finishing levels updates here live.`,
        url: '/dashboard/apps',
        dedupeKey: `app-install:${body.campaign}`,
      });
    }
    if (body.event === 'level_complete') {
      await notify({
        accountId,
        type: 'offer',
        title: `Level ${body.level ?? '?'} complete`,
        body: `Progress from ${body.campaign} was verified and synced to your tracking timeline.`,
        url: '/dashboard/apps',
        dedupeKey: `app-level:${body.campaign}:${body.level}`,
      });
    }

    return ok({ ok: true, recorded: body.event });
  });
}
