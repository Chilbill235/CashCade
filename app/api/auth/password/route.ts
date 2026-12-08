import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent } from '@/lib/api';
import { requireAccount, changePassword, logAudit } from '@/lib/auth';
import { passwordSchema } from '@/lib/validation';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`password:${account.id}`, 5, 900);
    const body = passwordSchema.parse(await readJson(req));
    await changePassword(account.id, body.currentPassword, body.nextPassword);
    await logAudit(account.id, 'password_changed', { ip: clientIp(req), userAgent: userAgent(req) });
    return ok({ ok: true });
  });
}
