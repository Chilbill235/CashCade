import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, HttpError } from '@/lib/api';
import { logAudit, requestAuditContext, requireAccount } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { query } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { rateLimit } from '@/lib/rate-limit';
import { ensureSecuritySchema } from '@/lib/security';
import { normalizePhone, sendSms, smsConfigStatus } from '@/lib/sms';

export const dynamic = 'force-dynamic';

const schema = z.object({
  phone: z.string().trim().min(6).max(24),
  device: clientDeviceSchema,
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`phone-send:${account.id}`, 6, 600);
    await ensureSecuritySchema();
    const body = schema.parse(await readJson(req));
    const phone = normalizePhone(body.phone);
    if (!phone) {
      throw new HttpError(400, 'Use international format with a country code, for example +15551234567.', 'bad_phone');
    }
    const status = smsConfigStatus();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await query(
      `update phone_verifications set consumed_at = now()
        where account_id = $1 and consumed_at is null`,
      [account.id],
    );
    const rows = await query<{ id: string }>(
      `insert into phone_verifications (account_id, phone, code_hash, expires_at)
       values ($1, $2, $3, now() + interval '10 minutes')
       returning id::text as id`,
      [account.id, phone, sha256(code)],
    );
    const id = rows[0]?.id;
    try {
      const sent = await sendSms(phone, `Cashcade verification code: ${code}. It expires in 10 minutes. Never share it.`);
      const audit = requestAuditContext(clientIp(req), req.headers.get('user-agent') ?? '', body.device);
      await logAudit(account.id, 'phone_code_sent', {
        ...audit,
        phoneSuffix: phone.slice(-4),
        provider: sent.provider,
        smsId: sent.id,
      });
      return ok({
        ok: true,
        phone,
        provider: sent.provider,
        mode: status.mode,
        limited: status.limited,
        expiresInSeconds: 600,
        message:
          status.provider === 'textbee'
            ? 'Code sent by SMS through TextBee. Free plan allows 50 SMS/day and 300/month — if today\'s limit is reached, use another SMS provider or try tomorrow.'
            : status.limited
              ? 'Code sent using the free Textbelt test mode. It allows 1 SMS per day per IP. Add TextBee for 50 free SMS/day.'
              : 'Code sent by SMS.',
      });
    } catch (error) {
      if (id) await query(`delete from phone_verifications where id = $1`, [id]).catch(() => undefined);
      throw error;
    }
  });
}
