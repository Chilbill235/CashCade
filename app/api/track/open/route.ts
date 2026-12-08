import { readPayload } from '@/lib/crypto';
import { blockedResponse } from '@/lib/account-status';
import { one, query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { publish } from '@/lib/realtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

function pixel() {
  return new Response(PIXEL, {
    status: 200,
    headers: {
      'content-type': 'image/gif',
      'cache-control': 'no-store, no-cache, must-revalidate, private',
      'content-length': String(PIXEL.length),
    },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  if (!token) return pixel();

  const payload = readPayload<{ a: string; c: string; t?: string }>(token);
  if (!payload?.a) return pixel();

  const campaign = payload.c ?? 'app-web';
  const account = await one<{ id: string; status: string; status_reason: string | null }>(
    `select id, status, status_reason from accounts where id = $1`,
    [payload.a],
  ).catch(() => null);
  if (!account) return pixel();
  // A banned/frozen account's pixel answers with the account-state JSON instead
  // of silently recording an open.
  if (account.status !== 'active') return blockedResponse(account.status, account.status_reason);

  const existing = await query(
    `select 1 from app_events
      where account_id = $1 and campaign = $2 and event = 'open'
        and coalesce(tracking_id, '') = coalesce($3, '')
      limit 1`,
    [account.id, campaign, payload.t ?? ''],
  ).catch(() => []);

  if (!existing.length) {
    await query(
      `insert into app_events (account_id, campaign, platform, event, tracking_id, meta)
       values ($1, $2, $3, 'open', $4, $5::jsonb)`,
      [
        account.id,
        campaign,
        /iphone|ipad|ios/i.test(req.headers.get('user-agent') ?? '') ? 'ios' : 'web',
        payload.t ?? null,
        JSON.stringify({ userAgent: req.headers.get('user-agent') ?? null, referrer: req.headers.get('referer') ?? null }),
      ],
    ).catch(() => undefined);

    await publish(account.id, 'app_event', { campaign, event: 'open' });
    await notify({
      accountId: account.id,
      type: 'offer',
      title: 'App opened from your tracked link',
      body: `We recorded the open for ${campaign}. Install and level events will follow automatically.`,
      url: '/dashboard/apps',
      dedupeKey: `app-open:${campaign}`,
      push: false,
    });
  }

  return pixel();
}
