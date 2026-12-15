import { handler, ok, assertSameOrigin, clientIp } from '@/lib/api';
import { logAudit, requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { ensureSecuritySchema } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await ensureSecuritySchema();
    await query(
      `update accounts
          set phone_number = null, phone_verified = false, phone_verified_at = null, updated_at = now()
        where id = $1`,
      [account.id],
    );
    await query(`update phone_verifications set consumed_at = now() where account_id = $1 and consumed_at is null`, [
      account.id,
    ]);
    await logAudit(account.id, 'phone_removed', { ip: clientIp(req) });
    return ok({ ok: true, removed: true });
  });
}
