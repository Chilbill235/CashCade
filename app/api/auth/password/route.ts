import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, changePassword, logAudit, requestAuditContext, setInitialPassword } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { queueSecurityEmail } from '@/lib/account-emails';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  // Optional only for Google-created accounts that have never set a password.
  currentPassword: z.string().max(200).optional(),
  nextPassword: z.string().min(8, 'Use at least 8 characters.').max(200),
  device: clientDeviceSchema,
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`password:${account.id}`, 5, 900);
    const body = schema.parse(await readJson(req));

    // Google sign-ups have no password yet: this is their first one, so there
    // is nothing to verify. Once set, the normal current-password flow applies.
    const audit = requestAuditContext(clientIp(req), userAgent(req), body.device);
    if (!account.password_set) {
      await setInitialPassword(account.id, body.nextPassword);
      await logAudit(account.id, 'password_set', { ...audit });
      void queueSecurityEmail({
        accountId: account.id,
        title: 'A password was added to your Cashcade account',
        message: 'A password was set for your Google-created account so you can sign in with email too.',
        details: [
          { label: 'Device', value: audit.deviceLabel },
          { label: 'Device UUID', value: audit.deviceId ?? 'not provided' },
          { label: 'IP address', value: audit.ip },
        ],
      }).catch(() => undefined);
      return ok({ ok: true, created: true });
    }

    if (!body.currentPassword) {
      throw new HttpError(400, 'Enter your current password to change it.', 'current_password_required');
    }
    await changePassword(account.id, body.currentPassword, body.nextPassword);
    await logAudit(account.id, 'password_changed', { ...audit, sessionsRevoked: true });
    void queueSecurityEmail({
      accountId: account.id,
      title: 'Your Cashcade password was changed',
      message: 'Your password was changed and all sessions were signed out. If this was not you, reset your password immediately and contact support.',
      details: [
        { label: 'Device', value: audit.deviceLabel },
        { label: 'Device UUID', value: audit.deviceId ?? 'not provided' },
        { label: 'IP address', value: audit.ip },
        { label: 'Time', value: new Date().toUTCString() },
      ],
    }).catch(() => undefined);
    return ok({ ok: true });
  });
}
