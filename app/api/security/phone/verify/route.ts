import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { queueSecurityEmail } from '@/lib/account-emails';
import { query } from '@/lib/db';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema } from '@/lib/security';
import { resolvePhoneCountry } from '@/lib/phone-country';
import { normalizePhone } from '@/lib/phone-number';
import { getFirebaseAdminAuth } from '@/lib/firebase-admin';
import { supportSiteName } from '@/lib/support';

export const dynamic = 'force-dynamic';

const schema = z.object({
  phone: z.string().trim().min(4).max(24),
  idToken: z.string().trim().min(20).max(8192),
  device: clientDeviceSchema,
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`phone-verify:${account.id}`, 12, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));

    const country = await resolvePhoneCountry(req, account.country);
    const phone = normalizePhone(body.phone, country);
    if (!phone) throw new HttpError(400, 'That phone number is not valid.', 'bad_phone');

    const auth = getFirebaseAdminAuth();
    let decoded: Awaited<ReturnType<typeof auth.verifyIdToken>>;
    try {
      decoded = await auth.verifyIdToken(body.idToken, true);
    } catch (error) {
      const code = typeof (error as { code?: unknown })?.code === 'string' ? String((error as { code: string }).code) : '';
      console.warn('[security] Firebase phone ID token rejected', code || 'unknown');
      if (code === 'auth/id-token-expired' || code === 'auth/user-token-expired') {
        throw new HttpError(
          400,
          'That verification session expired. Send a new code and try again.',
          'token_expired',
        );
      }
      throw new HttpError(
        400,
        'Phone verification could not be confirmed. Send a new code and try again.',
        'invalid_id_token',
      );
    }

    const tokenPhoneRaw = typeof decoded.phone_number === 'string' ? decoded.phone_number.trim() : '';
    if (!tokenPhoneRaw) {
      throw new HttpError(
        400,
        'Firebase did not return a verified phone number for this sign-in.',
        'phone_missing',
      );
    }
    const tokenPhone = normalizePhone(tokenPhoneRaw) ?? tokenPhoneRaw;
    if (tokenPhone !== phone) {
      throw new HttpError(
        400,
        'The verified phone number does not match the number you entered.',
        'phone_mismatch',
      );
    }

    await query(
      `update accounts
          set phone_number = $2, phone_verified = true, phone_verified_at = now(), updated_at = now()
        where id = $1`,
      [account.id, phone],
    );
    // Retire any legacy pending phone challenges for this account.
    await query(`update phone_verifications set consumed_at = now() where account_id = $1 and consumed_at is null`, [
      account.id,
    ]);

    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device);
    await logAudit(account.id, 'phone_verified', {
      ...audit,
      phoneSuffix: phone.slice(-4),
      provider: 'firebase',
      firebaseUid: decoded.uid,
      authTime: decoded.auth_time ?? null,
    });

    const siteName = supportSiteName();
    await notify({
      accountId: account.id,
      type: 'system',
      title: 'Phone number verified',
      body: `${phone} is now linked to your account for security alerts and recovery.`,
      url: '/dashboard/security',
      bypassPrefs: true,
    });
    void queueSecurityEmail({
      accountId: account.id,
      title: 'Phone number verified',
      message: `A phone number ending in ${phone.slice(-4)} was verified for your ${siteName} account.`,
      details: [
        { label: 'Device', value: audit.deviceLabel },
        { label: 'Device UUID', value: audit.deviceId ?? 'not provided' },
        { label: 'IP address', value: audit.ip },
      ],
    }).catch(() => undefined);

    return ok({ ok: true, phone, verified: true, provider: 'firebase' });
  });
}
