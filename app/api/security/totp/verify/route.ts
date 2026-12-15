import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema, getTotpRow } from '@/lib/security';
import {
  decryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  verifyTotp,
} from '@/lib/totp';

export const dynamic = 'force-dynamic';

const schema = z.object({ code: z.string().trim().min(6).max(16) });

/** Confirms the first authenticator code and turns on 2FA. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`totp-verify:${account.id}`, 12, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));
    const row = await getTotpRow(account.id);
    if (row.enabled) throw new HttpError(409, 'Authenticator is already enabled.', 'totp_already_enabled');
    const secret = decryptTotpSecret(row.secret);
    if (!secret) throw new HttpError(400, 'Start authenticator setup again.', 'totp_not_started');
    if (!verifyTotp(secret, body.code)) {
      throw new HttpError(400, 'That code is not valid. Check the time on your phone and try again.', 'invalid_code');
    }
    const backupCodes = generateBackupCodes(8);
    await query(
      `update accounts
          set totp_enabled = true, totp_confirmed_at = now(), totp_backup_codes = $2::jsonb, updated_at = now()
        where id = $1`,
      [account.id, JSON.stringify(backupCodes.map(hashBackupCode))],
    );
    await logAudit(account.id, 'totp_enabled', { ip: clientIp(req) });
    await notify({
      accountId: account.id,
      type: 'login',
      title: 'Authenticator 2FA enabled',
      body: 'Future sign-ins need a 6-digit code from your authenticator app or a backup code.',
      url: '/dashboard/settings?tab=security',
      priority: 'high',
      bypassPrefs: true,
    });
    return ok({ enabled: true, backupCodes });
  });
}
