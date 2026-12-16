import { z } from 'zod';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { one } from '@/lib/db';
import { readPayload } from '@/lib/crypto';
import { GOOGLE_2FA_COOKIE } from '@/lib/google';
import { createEmailCode, EMAIL_CODE_TTL_MINUTES, maskEmail } from '@/lib/two-factor-email';
import {
  emailConfigStatus,
  sendEmail,
  twoFactorCodeEmailHtml,
  twoFactorCodeEmailSubject,
  twoFactorCodeEmailText,
} from '@/lib/email';
import { rateLimit } from '@/lib/rate-limit';
import { logAudit } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().email().max(200).optional(),
  password: z.string().max(200).optional(),
});

type GoogleChallenge = { kind?: string; accountId?: string; email?: string };

/**
 * Sends a one-time sign-in code to the email linked to the account.
 *
 * Works for both sign-in paths:
 *  - email + password: the password is checked again here so nobody can make
 *    the server spam codes to another account.
 *  - Google sign-in: the signed 2FA challenge cookie identifies the account.
 */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await rateLimit(`two-factor-email-ip:${ip}`, 12, 600);

    const store = await cookies();
    const challenge = readPayload<GoogleChallenge>(store.get(GOOGLE_2FA_COOKIE)?.value ?? '');
    let accountId: string | null = null;

    if (challenge?.kind === 'google_2fa' && challenge.accountId) {
      accountId = challenge.accountId;
    } else {
      const body = schema.parse(await readJson(req));
      const email = (body.email ?? '').trim().toLowerCase();
      const password = body.password ?? '';
      if (!email || !password) {
        throw new HttpError(
          401,
          'Your sign-in expired. Go back and enter your password again.',
          'two_factor_expired',
        );
      }
      const row = await one<{ id: string; password_hash: string; totp_enabled: boolean | null }>(
        `select id, password_hash,
                coalesce((to_jsonb(accounts)->>'totp_enabled')::boolean, false) as totp_enabled
           from accounts where lower(email) = lower($1) limit 1`,
        [email],
      );
      const valid = row ? await bcrypt.compare(password, row.password_hash) : false;
      if (!row || !valid) {
        throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
      }
      if (!row.totp_enabled) {
        throw new HttpError(400, 'Two-step verification is not enabled on this account.', 'totp_not_enabled');
      }
      accountId = row.id;
    }

    await rateLimit(`two-factor-email:${accountId}`, 5, 600);
    const account = await one<{ id: string; email: string; username: string }>(
      `select id, email, username from accounts where id = $1 limit 1`,
      [accountId],
    );
    if (!account?.email) {
      throw new HttpError(404, 'This account has no linked email address.', 'no_email');
    }

    const status = emailConfigStatus();
    if (!status.configured) {
      throw new HttpError(
        503,
        `Email codes are not available right now. Add ${status.missing.join(' and ')} on the server, or use your authenticator app.`,
        'email_unconfigured',
      );
    }

    const { code } = await createEmailCode(account.id);
    try {
      await sendEmail({
        to: account.email,
        toName: account.username,
        subject: twoFactorCodeEmailSubject(),
        priority: 'high',
        html: twoFactorCodeEmailHtml({
          username: account.username,
          code,
          expiresMinutes: EMAIL_CODE_TTL_MINUTES,
        }),
        text: twoFactorCodeEmailText({
          username: account.username,
          code,
          expiresMinutes: EMAIL_CODE_TTL_MINUTES,
        }),
        tags: ['two-factor-code'],
      });
    } catch (error) {
      throw error instanceof HttpError
        ? error
        : new HttpError(502, 'Could not send the email code right now. Try again or use your authenticator app.', 'email_send_failed');
    }

    await logAudit(account.id, 'login_email_code_sent', { ip, userAgent: ua.slice(0, 400) }).catch(() => undefined);
    return ok({
      ok: true,
      sent: true,
      maskedEmail: maskEmail(account.email),
      expiresInMinutes: EMAIL_CODE_TTL_MINUTES,
    });
  });
}
