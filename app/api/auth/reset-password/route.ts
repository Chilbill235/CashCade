import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { logAudit } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { resetPasswordWithToken } from '@/lib/password-reset';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeDevice } from '@/lib/device';
import { notify } from '@/lib/notify';
import { queueSecurityEmail } from '@/lib/account-emails';

export const dynamic = 'force-dynamic';

const schema = z.object({
  token: z.string().trim().min(10).max(200),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
  device: clientDeviceSchema,
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await rateLimit(`reset-password:${ip}`, 10, 600);
    const body = schema.parse(await readJson(req));
    const result = await resetPasswordWithToken(body.token, body.password);
    const device = normalizeDevice(body.device);

    await logAudit(result.accountId, 'password_reset', {
      ip,
      userAgent: ua,
      email: result.email,
      deviceId: device.id,
      deviceFingerprint: device.fingerprint,
      platform: device.platform,
      timezone: device.timezone,
      screen: device.screen,
      sessionsRevoked: true,
    });
    await notify({
      accountId: result.accountId,
      type: 'login',
      title: 'Password reset',
      body: 'Your password was reset and all sessions were signed out. If this was not you, reset it again and contact support.',
      url: '/dashboard/security',
      priority: 'high',
      bypassPrefs: true,
    }).catch(() => undefined);
    void queueSecurityEmail({
      accountId: result.accountId,
      title: 'Your Cashcade password was reset',
      message:
        'Your password was changed with a reset link. Every existing session was signed out. If you did not do this, reset your password again immediately and contact support.',
      details: [
        { label: 'IP address', value: ip },
        { label: 'Device', value: [device.platform, device.id].filter(Boolean).join(' · ') || ua.slice(0, 100) },
        ...(device.timezone ? [{ label: 'Timezone', value: device.timezone }] : []),
      ],
    }).catch(() => undefined);

    return ok({ ok: true, email: result.email, username: result.username });
  });
}
