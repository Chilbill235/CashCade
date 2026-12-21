import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { assertIpAllowed } from '@/lib/moderation';
import { rateLimit } from '@/lib/rate-limit';
import { completeTelegramLogin, ensureTelegramLoginSchema } from '@/lib/telegram-login';
import type { DeviceInput } from '@/lib/device';

export const dynamic = 'force-dynamic';

const schema = z.object({
  token: z.string().trim().regex(/^[a-f0-9]{32}$/i, 'Invalid Telegram sign-in token.'),
  device: z.unknown().optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    const ua = userAgent(req);
    await rateLimit(`telegram-login-status:${ip}`, 600, 600);
    await ensureTelegramLoginSchema();

    const body = schema.parse(await readJson(req));
    const result = await completeTelegramLogin(body.token, {
      ip,
      userAgent: ua,
      device: (body.device ?? null) as DeviceInput | null,
    });

    if (result.status === 'pending') {
      return ok({ ok: true, status: 'pending' });
    }
    return ok({
      ok: true,
      status: 'completed',
      snapshot: result.snapshot,
    });
  });
}
