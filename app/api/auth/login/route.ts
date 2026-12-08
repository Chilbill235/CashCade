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
    const result = await loginAccount({ email: body.email, password: body.password, ip, userAgent: ua, device: body.device });
    await setSessionCookie(result.token, result.expiresAt);
    const snapshot = await getWalletSnapshot(result.accountId);
    return ok({ snapshot });
  });
}
