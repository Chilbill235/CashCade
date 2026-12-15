import { readPayload } from '@/lib/crypto';
import { blockedResponse } from '@/lib/account-status';
import { one, query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { publish } from '@/lib/realtime';
import { platformForCampaign, platformLabel } from '@/lib/app-tracking';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

function pixel(extraHeaders?: Record<string, string>) {
  return new Response(PIXEL, {
    status: 200,
    headers: {
      'content-type': 'image/gif',
      'cache-control': 'no-store, no-cache, must-revalidate, private',
      'content-length': String(PIXEL.length),
      'cross-origin-resource-policy': 'cross-origin',
      ...extraHeaders,
    },
  });
}

/** Preflight/HEAD probes return the same image headers without recording an open. */
export async function HEAD() {
  return new Response(null, {
    status: 200,
    headers: {
      'content-type': 'image/gif',
      'cache-control': 'no-store, no-cache, must-revalidate, private',
      'cross-origin-resource-policy': 'cross-origin',
    },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  if (!token) return pixel({ 'x-cashcade-open': 'missing-token' });

  const payload = readPayload<{ a: string; c: string; t?: string }>(token);
  if (!payload?.a) return pixel({ 'x-cashcade-open': 'invalid-token' });

  const campaign = payload.c ?? 'app-web';
  const account = await one<{ id: string; status: string; status_reason: string | null }>(
    `select id, status, status_reason from accounts where id = $1`,
    [payload.a],
  ).catch(() => null);
  if (!account) return pixel({ 'x-cashcade-open': 'unknown-account' });
  // A banned/frozen account's pixel answers with the account-state JSON instead
  // of silently recording an open.
  if (account.status !== 'active') return blockedResponse(account.status, account.status_reason);

  const trackingId = payload.t ?? null;
  const existing = await query(
    `select 1 from app_events
      where account_id = $1 and campaign = $2 and event = 'open'
        and coalesce(tracking_id, '') = coalesce($3, '')
      limit 1`,
    [account.id, campaign, trackingId ?? ''],
  ).catch(() => []);

  if (existing.length) return pixel({ 'x-cashcade-open': 'duplicate' });

  const platform = platformForCampaign(campaign);
  await query(
    `insert into app_events (account_id, campaign, platform, event, tracking_id, meta, source)
     values ($1, $2, $3, 'open', $4, $5::jsonb, 'client')`,
    [
      account.id,
      campaign,
      platform,
      trackingId,
      JSON.stringify({
        userAgent: req.headers.get('user-agent') ?? null,
        referrer: req.headers.get('referer') ?? null,
        ingress: 'pixel',
      }),
    ],
  ).catch(() => undefined);

  await publish(account.id, 'app_event', { campaign, event: 'open' });
  await notify({
    accountId: account.id,
    type: 'offer',
    title: `${platformLabel(platform)} build opened from your tracked link`,
    body: `We recorded the ${platformLabel(platform)} open for ${campaign}. Install and level events appear on your timeline.`,
    url: '/dashboard/apps',
    dedupeKey: `app-open:${campaign}:${trackingId ?? 'app'}`,
    push: false,
  });

  return pixel({ 'x-cashcade-open': 'recorded' });
}
