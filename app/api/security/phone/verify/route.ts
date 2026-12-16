import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { queueSecurityEmail } from '@/lib/account-emails';
import { one, query } from '@/lib/db';
import { safeEqual, sha256 } from '@/lib/crypto';
import { notify } from '@/lib/notify';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema } from '@/lib/security';
import { resolvePhoneCountry } from '@/lib/phone-country';
import { checkTwilioVerification, normalizePhone } from '@/lib/sms';

export const dynamic = 'force-dynamic';

const schema = z.object({
  phone: z.string().trim().min(4).max(24),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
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

    const row = await one<{ id: string; code_hash: string; provider: string | null; attempts: number; expired: boolean }>(
      `select id::text as id, code_hash, provider, attempts,
              (expires_at <= now()) as expired
         from phone_verifications
        where account_id = $1 and phone = $2 and consumed_at is null
        order by created_at desc limit 1`,
      [account.id, phone],
    );
    if (!row || row.expired) {
      if (row) await query(`update phone_verifications set consumed_at = now() where id = $1`, [row.id]);
      throw new HttpError(400, 'That code expired. Send a new code and try again.', 'code_expired');
    }
    const updated = await query<{ attempts: number }>(
      `update phone_verifications set attempts = attempts + 1 where id = $1 returning attempts`,
      [row.id],
    );
    if (Number(updated[0]?.attempts ?? 0) > 6) {
      await query(`update phone_verifications set consumed_at = now() where id = $1`, [row.id]);
      throw new HttpError(429, 'Too many wrong attempts. Send a new code.', 'too_many_attempts');
    }
    if (row.provider === 'twilio_verify') {
      const approved = await checkTwilioVerification(phone, body.code);
      if (!approved) throw new HttpError(400, 'That code is not correct.', 'invalid_code');
    } else if (!safeEqual(sha256(body.code), row.code_hash)) {
      throw new HttpError(400, 'That code is not correct.', 'invalid_code');
    }

    await query(`update phone_verifications set consumed_at = now() where id = $1`, [row.id]);
    await query(
      `update accounts
          set phone_number = $2, phone_verified = true, phone_verified_at = now(), updated_at = now()
        where id = $1`,
      [account.id, phone],
    );
    const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device);
    await logAudit(account.id, 'phone_verified', { ...audit, phoneSuffix: phone.slice(-4) });
    await notify({
      accountId: account.id,
      type: 'system',
      title: 'Phone number verified',
      body: `${phone} is now linked to your account for security alerts and recovery.`,
      url: '/dashboard/settings?tab=security',
      bypassPrefs: true,
    });
    void queueSecurityEmail({
      accountId: account.id,
      title: 'Phone number verified',
      message: `A phone number ending in ${phone.slice(-4)} was verified for your Cashcade account.`,
      details: [
        { label: 'Device', value: audit.deviceLabel },
        { label: 'Device UUID', value: audit.deviceId ?? 'not provided' },
        { label: 'IP address', value: audit.ip },
      ],
    }).catch(() => undefined);
    return ok({ ok: true, phone, verified: true });
  });
}
