import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { pushConfigured, sendPushToAccount, type PushPayload } from '@/lib/push';
import { rateLimit } from '@/lib/rate-limit';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';

const SAMPLES: Record<string, PushPayload> = {
  offer: {
    title: '+$5.20 credited',
    body: 'QuickBite trial order was approved by QuickBite.',
    url: '/dashboard/rewards',
    kind: 'offer',
    tag: 'test-offer',
    actions: [
      { action: 'open', title: 'View credit' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  },
  cashout: {
    title: 'Cashout confirmed on-chain',
    body: 'Your USDT (TRC20) payout reached the wallet. Tap for the transaction hash.',
    url: '/dashboard/withdrawals',
    kind: 'cashout',
    tag: 'test-cashout',
    requireInteraction: true,
    actions: [
      { action: 'open', title: 'Track payout' },
      { action: 'mark_read', title: 'Got it' },
    ],
  },
  login: {
    title: 'New device signed in',
    body: 'Chrome on Windows · 203.0.113.24. If this was not you, revoke the session.',
    url: '/dashboard/settings?tab=sessions',
    kind: 'login',
    tag: 'test-login',
    requireInteraction: true,
    actions: [
      { action: 'open', title: 'Review' },
      { action: 'mark_read', title: 'That was me' },
    ],
  },
  digest: {
    title: 'Your Cashcade digest',
    body: '3 offer credits and 1 payout update are waiting.',
    url: '/dashboard/notifications',
    kind: 'digest',
    tag: 'test-digest',
  },
};

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`push-test:${account.id}`, 12, 300);
    if (!pushConfigured()) {
      throw new HttpError(503, 'Add VAPID keys to enable web push on this deployment.', 'push_unconfigured');
    }

    const body = await readJson<{ kind?: string; amountCents?: number }>(req).catch(
      () => ({}) as { kind?: string; amountCents?: number },
    );
    const kind = body.kind && SAMPLES[body.kind] ? body.kind : 'offer';
    const base = SAMPLES[kind];
    const payload: PushPayload = {
      ...base,
      body:
        kind === 'offer' && body.amountCents
          ? `${formatCents(body.amountCents)} was credited to your balance.`
          : base.body,
      tag: `${base.tag}-${Date.now()}`.slice(0, 32),
    };

    const result = await sendPushToAccount(account.id, payload, { priority: kind === 'login' ? 'high' : 'normal' });
    return ok({ ...result, kind });
  });
}
