import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, changePassword, logAudit, setInitialPassword } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  // Optional only for Google-created accounts that have never set a password.
  currentPassword: z.string().max(200).optional(),
  nextPassword: z.string().min(8, 'Use at least 8 characters.').max(200),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`password:${account.id}`, 5, 900);
    const body = schema.parse(await readJson(req));

    // Google sign-ups have no password yet: this is their first one, so there
    // is nothing to verify. Once set, the normal current-password flow applies.
    if (!account.password_set) {
      await setInitialPassword(account.id, body.nextPassword);
      await logAudit(account.id, 'password_set', { ip: clientIp(req), userAgent: userAgent(req) });
      return ok({ ok: true, created: true });
    }

    if (!body.currentPassword) {
      throw new HttpError(400, 'Enter your current password to change it.', 'current_password_required');
    }
    await changePassword(account.id, body.currentPassword, body.nextPassword);
    await logAudit(account.id, 'password_changed', { ip: clientIp(req), userAgent: userAgent(req) });
    return ok({ ok: true });
  });
}
