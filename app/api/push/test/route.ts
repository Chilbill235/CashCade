import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { deviceLabel, requireAccount } from '@/lib/auth';
import { createLoginApproval } from '@/lib/approvals';
import { pushConfigured, sendPushToAccount, type PushPayload } from '@/lib/push';
import { rateLimit } from '@/lib/rate-limit';
import { formatCents } from '@/lib/format';
import { publish } from '@/lib/realtime';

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
      { action: 'mark_read', title: 'Got it' },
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
    actions: [
      { action: 'open', title: 'Open updates' },
      { action: 'mark_read', title: 'Got it' },
    ],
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
    const requested = typeof body.kind === 'string' ? body.kind : '';
    const kind = requested === 'approval' || SAMPLES[requested] ? requested : 'offer';

    // A real, resolvable sign-in request: the Approve/Deny buttons hit the same
    // endpoint a genuine new-device login would.
    if (kind === 'approval') {
      const ip = clientIp(req);
      const ua = userAgent(req);
      const approval = await createLoginApproval({
        accountId: account.id,
        ip,
        userAgent: ua,
        label: `${deviceLabel(ua)} (test)`,
      });
      const url = `/approve/${approval.token}`;
      const result = await sendPushToAccount(
        account.id,
        {
          title: 'Approve sign-in?',
          body: `${deviceLabel(ua)} · ${ip} wants to sign in.`,
          url,
          tag: `approval-${approval.id}`.slice(0, 32),
          kind: 'login',
          requireInteraction: true,
          renotify: true,
          approvalId: approval.id,
          // A test must draw the notification even while this tab is focused,
          // otherwise the user cannot check that Approve/Deny buttons exist.
          forceShow: true,
          actions: [
            { action: 'approve', title: 'Approve' },
            { action: 'deny', title: 'Deny' },
          ],
        },
        { priority: 'high' },
      );
      // Also raise the in-app dialog immediately, so the test covers both paths.
      await publish(account.id, 'approval_requested', {
        id: approval.id,
        label: `${deviceLabel(ua)} (test)`,
      });
      return ok({ ...result, kind, approvalId: approval.id, approvalUrl: url });
    }

    const base = SAMPLES[kind];
    const payload: PushPayload = {
      ...base,
      body:
        kind === 'offer' && body.amountCents
          ? `${formatCents(body.amountCents)} was credited to your balance.`
          : base.body,
      tag: `${base.tag}-${Date.now()}`.slice(0, 32),
      forceShow: true,
    };

    const result = await sendPushToAccount(account.id, payload, { priority: kind === 'login' ? 'high' : 'normal' });
    return ok({ ...result, kind });
  });
}
