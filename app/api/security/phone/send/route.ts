import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { query } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema } from '@/lib/security';
import { resolvePhoneCountry } from '@/lib/phone-country';
import { normalizePhone, sendSmsCode, smsConfigStatus, twilioVerifyConfigured } from '@/lib/sms';

export const dynamic = 'force-dynamic';

const schema = z.object({
  phone: z.string().trim().min(4).max(24),
  device: clientDeviceSchema,
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`phone-send:${account.id}`, 6, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));
    const country = await resolvePhoneCountry(req, account.country);
    const phone = normalizePhone(body.phone, country);
    if (!phone) {
      throw new HttpError(
        400,
        `Enter your mobile number without the country code. The +${country.dial} code for ${country.name} is added for you.`,
        'bad_phone',
      );
    }
    const status = smsConfigStatus();
    const useVerify = status.provider === 'twilio' && twilioVerifyConfigured();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await query(
      `update phone_verifications set consumed_at = now()
        where account_id = $1 and consumed_at is null`,
      [account.id],
    );
    const rows = await query<{ id: string }>(
      `insert into phone_verifications (account_id, phone, code_hash, provider, expires_at)
       values ($1, $2, $3, $4, now() + interval '10 minutes')
       returning id::text as id`,
      [account.id, phone, useVerify ? '' : sha256(code), useVerify ? 'twilio_verify' : 'code'],
    );
    const id = rows[0]?.id;
    try {
      const sent = await sendSmsCode(phone, code);
      const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device);
      await logAudit(account.id, 'phone_code_sent', {
        ...audit,
        phoneSuffix: phone.slice(-4),
        provider: sent.provider,
        managed: sent.managed,
        fallback: sent.provider !== status.provider,
        smsId: sent.id,
      });
      return ok({
        ok: true,
        phone,
        provider: sent.provider,
        managed: sent.managed,
        mode: status.mode,
        limited: status.limited,
        expiresInSeconds: 600,
        message:
          sent.note ??
          (status.provider === 'textbee'
            ? 'Code sent by SMS through TextBee. Free plan allows 50 SMS/day and 300/month.'
            : status.limited
              ? 'Code sent using the free Textbelt test mode. It allows 1 SMS per day per IP.'
              : 'Code sent by SMS.'),
      });
    } catch (error) {
      if (id) await query(`delete from phone_verifications where id = $1`, [id]).catch(() => undefined);
      throw error;
    }
  });
}
