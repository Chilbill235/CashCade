import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema, getTotpRow } from '@/lib/security';
import { decryptTotpSecret, verifyBackupCode, verifyTotp } from '@/lib/totp';

export const dynamic = 'force-dynamic';

const schema = z.object({ code: z.string().trim().min(6).max(32) });

/** Turns off authenticator 2FA after checking a current code or backup code. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`totp-disable:${account.id}`, 12, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));
    const row = await getTotpRow(account.id);
    if (!row.enabled) return ok({ enabled: false });
    const secret = decryptTotpSecret(row.secret);
    const totpOk = Boolean(secret && verifyTotp(secret, body.code));
    const backupIndex = totpOk ? -1 : verifyBackupCode(body.code, row.backupCodes);
    if (!totpOk && backupIndex < 0) {
      throw new HttpError(400, 'That authenticator or backup code is not valid.', 'invalid_code');
    }
    await query(
      `update accounts
          set totp_secret = null, totp_enabled = false, totp_confirmed_at = null,
              totp_backup_codes = '[]'::jsonb, updated_at = now()
        where id = $1`,
      [account.id],
    );
    await logAudit(account.id, 'totp_disabled', { ip: clientIp(req), method: totpOk ? 'totp' : 'backup_code' });
    await notify({
      accountId: account.id,
      type: 'login',
      title: 'Authenticator 2FA disabled',
      body: 'Your account now signs in with email and password only.',
      url: '/dashboard/settings?tab=security',
      priority: 'high',
      bypassPrefs: true,
    });
    return ok({ enabled: false });
  });
}
