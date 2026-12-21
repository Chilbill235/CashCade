import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { signupSchema } from '@/lib/validation';
import { createAccount, createSession, requestAuditContext, setSessionCookie, logAudit } from '@/lib/auth';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { assertDeviceAllowed, assertNetworkAllowed, recordDevice } from '@/lib/device';
import { getWalletSnapshot } from '@/lib/wallet';
import { raiseOwnerAlert } from '@/lib/alerts';
import { queueWelcomeEmail } from '@/lib/account-emails';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await assertIpAllowed(ip);
    await rateLimit(`signup:${ip}`, 6, 600);

    const body = signupSchema.parse(await readJson(req));
    await assertDeviceAllowed(body.device);
    await assertNetworkAllowed(ip);
    const accountId = await createAccount({
      email: body.email,
      username: body.username,
      password: body.password,
      country: body.country || null,
      referral: body.referral || null,
    });

    const session = await createSession(accountId, { ip, userAgent: ua, device: body.device });
    await setSessionCookie(session.token, session.expiresAt);
    await recordDevice(accountId, body.device, {
      ip,
      userAgent: ua,
      strict: true,
      sessionId: session.sessionId,
    });
    await logAudit(accountId, 'signup', requestAuditContext(ip, ua, body.device));
    await raiseOwnerAlert({
      kind: 'signup',
      severity: 'info',
      title: `New signup · ${body.username}`,
      body: `${body.email} joined${body.country ? ` from ${body.country}` : ''} · IP ${ip}`,
      url: `/dashboard/admin/users?q=${encodeURIComponent(body.email)}`,
      accountId,
      meta: {
        actor: body.username,
        actorId: accountId,
        action: 'signup',
        email: body.email,
        ip,
        country: body.country ?? null,
      },
    });

    await notify({
      accountId,
      type: 'system',
      title: 'Welcome to Cashcade',
      body: 'Your offer wall is live. Complete your first offer to unlock your $10 cashout.',
      url: '/dashboard/offers',
    });

    // Fire-and-forget: a slow or unavailable mail provider never blocks signup.
    void queueWelcomeEmail({ accountId, username: body.username, email: body.email }).catch(() => undefined);

    const snapshot = await getWalletSnapshot(accountId);
    return ok({ snapshot }, { status: 201 });
  });
}
