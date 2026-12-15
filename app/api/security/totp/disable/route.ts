import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { queueSecurityEmail } from '@/lib/account-emails';
import { query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema, getTotpRow } from '@/lib/security';
import { decryptTotpSecret, verifyBackupCode, verifyTotp } from '@/lib/totp';

export const dynamic = 'force-dynamic';

const schema = z.object({
  code: z.string().trim().min(6).max(32),
  device: clientDeviceSchema,
});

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
    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device);
    await logAudit(account.id, 'totp_disabled', { ...audit, method: totpOk ? 'totp' : 'backup_code' });
    await notify({
      accountId: account.id,
      type: 'login',
      title: 'Authenticator 2FA disabled',
      body: 'Your account now signs in with email and password only.',
      url: '/dashboard/settings?tab=security',
      priority: 'high',
      bypassPrefs: true,
    });
    void queueSecurityEmail({
      accountId: account.id,
      title: 'Authenticator 2FA disabled',
      message: 'Authenticator 2FA was turned off for your Cashcade account. Sign-ins now use your password only. If this was not you, turn 2FA back on and reset your password.',
      details: [
        { label: 'Device', value: audit.deviceLabel },
        { label: 'Device UUID', value: audit.deviceId ?? 'not provided' },
        { label: 'IP address', value: audit.ip },
      ],
    }).catch(() => undefined);
    return ok({ enabled: false });
  });
}
