import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, userAgent } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import {
  listNativeTokens,
  nativePushConfigured,
  registerNativeToken,
  removeNativeTokens,
} from '@/lib/native-push';

export const dynamic = 'force-dynamic';

const registerSchema = z.object({
  token: z.string().trim().min(16).max(4096),
  platform: z.enum(['ios', 'android']).optional(),
  deviceId: z.string().trim().max(120).optional(),
  deviceLabel: z.string().trim().max(120).optional(),
});

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const tokens = await listNativeTokens(account.id);
    return ok({ configured: nativePushConfigured(), devices: tokens });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`push-native:${account.id}`, 30, 600);
    const body = registerSchema.parse(await readJson(req));
    await registerNativeToken({
      accountId: account.id,
      token: body.token,
      platform: body.platform ?? 'ios',
      deviceId: body.deviceId,
      deviceLabel: body.deviceLabel,
      userAgent: userAgent(req),
    });
    return ok({ ok: true, configured: nativePushConfigured() });
  });
}

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const raw = await readJson<{ token?: string; deviceId?: string; id?: string }>(req).catch(() => null);
    const body: { token?: string; deviceId?: string; id?: string } = raw ?? {};
    await removeNativeTokens(account.id, {
      token: typeof body.token === 'string' ? body.token : undefined,
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
      id: typeof body.id === 'string' ? body.id : undefined,
    });
    return ok({ ok: true });
  });
}
