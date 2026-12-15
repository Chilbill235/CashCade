import QRCode from 'qrcode';
import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema, getTotpRow } from '@/lib/security';
import { encryptTotpSecret, generateTotpSecret, otpauthUri } from '@/lib/totp';

export const dynamic = 'force-dynamic';

/** Starts authenticator-app setup. Returns a secret, QR image and otpauth URI. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = z.object({ device: clientDeviceSchema }).parse(await readJson(req).catch(() => ({})));
    await rateLimit(`totp-setup:${account.id}`, 10, 600);
    await ensureSecuritySchema();
    const existing = await getTotpRow(account.id);
    if (existing.enabled) {
      throw new HttpError(409, 'Authenticator is already enabled. Disable it before setting up a new device.', 'totp_already_enabled');
    }
    const secret = generateTotpSecret();
    await query(
      `update accounts
          set totp_secret = $2, totp_enabled = false, totp_confirmed_at = null,
              totp_backup_codes = '[]'::jsonb, updated_at = now()
        where id = $1`,
      [account.id, encryptTotpSecret(secret)],
    );
    const uri = otpauthUri(secret, account.email);
    const qrDataUrl = await QRCode.toDataURL(uri, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 260,
      color: { dark: '#04050a', light: '#ffffff' },
    });
    await logAudit(
      account.id,
      'totp_setup_started',
      requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device),
    );
    return ok({ secret, otpauthUri: uri, qrDataUrl });
  });
}
