import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema, getTotpRow } from '@/lib/security';
import { decryptTotpSecret, generateBackupCodes, hashBackupCode, verifyTotp } from '@/lib/totp';

export const dynamic = 'force-dynamic';

const schema = z.object({ code: z.string().trim().min(6).max(16) });

/** Replaces all backup codes. Requires a current authenticator code. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`totp-backup:${account.id}`, 10, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));
    const row = await getTotpRow(account.id);
    if (!row.enabled) throw new HttpError(400, 'Enable authenticator 2FA first.', 'totp_not_enabled');
    const secret = decryptTotpSecret(row.secret);
    if (!secret || !verifyTotp(secret, body.code)) {
      throw new HttpError(400, 'Enter a valid 6-digit code from your authenticator app.', 'invalid_code');
    }
    const backupCodes = generateBackupCodes(8);
    await query(`update accounts set totp_backup_codes = $2::jsonb, updated_at = now() where id = $1`, [
      account.id,
      JSON.stringify(backupCodes.map(hashBackupCode)),
    ]);
    await logAudit(account.id, 'totp_backup_regenerated', { ip: clientIp(req) });
    return ok({ backupCodes });
  });
}
