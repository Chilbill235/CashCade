import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { loginSchema } from '@/lib/validation';
import { loginAccount, setSessionCookie } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { assertIpAllowed } from '@/lib/moderation';
import { getWalletSnapshot } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await assertIpAllowed(ip);
    await rateLimit(`login:${ip}`, 10, 600);

    const body = loginSchema.parse(await readJson(req));
    await rateLimit(`login-account:${body.email.trim().toLowerCase()}`, 20, 600);
    const result = await loginAccount({
      email: body.email,
      password: body.password,
      totp: body.totp,
      ip,
      userAgent: ua,
      device: body.device,
    });

    // A new device waits for an already signed-in device to confirm. 202 means
    // "accepted, not signed in yet" and the client polls the approval token.
    if (result.approvalRequired) {
      return ok(
        {
          approvalRequired: true,
          approvalToken: result.approval.token,
          expiresAt: result.approval.expiresAt.toISOString(),
          deviceLabel: result.deviceLabel,
          approverLabel: result.approverLabel,
          ip: result.ip,
          message: 'Confirm this sign-in on a device that is already signed in.',
        },
        { status: 202 },
      );
    }

    await setSessionCookie(result.token, result.expiresAt);
    const snapshot = await getWalletSnapshot(result.accountId);
    return ok({ snapshot });
  });
}
