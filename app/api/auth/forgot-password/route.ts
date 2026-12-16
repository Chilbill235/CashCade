import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requestBaseUrl } from '@/lib/app-tracking';
import { logAudit } from '@/lib/auth';
import { clientDeviceSchema } from '@/lib/validation';
import { one } from '@/lib/db';
import { emailConfigStatus, passwordResetEmailHtml, passwordResetEmailSubject, passwordResetEmailText, sendEmail } from '@/lib/email';
import { createPasswordReset, ensurePasswordResetSchema, invalidatePasswordResetToken, passwordResetTtlMinutes } from '@/lib/password-reset';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeDevice } from '@/lib/device';
import { sha256 } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(200),
  next: z.string().trim().max(400).optional(),
  device: clientDeviceSchema,
});

function safeNext(value?: string): string {
  if (!value) return '';
  return value.startsWith('/') && !value.startsWith('//') ? value : '';
}

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    const body = schema.parse(await readJson(req));
    const email = body.email.trim().toLowerCase();
    await rateLimit(`forgot-password:${ip}`, 6, 600);
    await rateLimit(`forgot-password-email:${sha256(email).slice(0, 24)}`, 4, 600);

    const status = emailConfigStatus();
    if (!status.configured) {
      throw new HttpError(
        503,
        `Password reset email is not configured. Add ${status.missing.join(' and ')} on the server.`,
        'email_unconfigured',
        { missing: status.missing, docsUrl: status.docsUrl },
      );
    }

    await ensurePasswordResetSchema();
    const account = await one<{ id: string; email: string; username: string }>(
      `select id, email, username from accounts where lower(email) = lower($1) limit 1`,
      [email],
    );

    // Always answer the same way when the address is unknown so this endpoint
    // cannot be used to discover which emails have accounts.
    if (!account?.email) {
      return ok({ ok: true, sent: true, expiresMinutes: passwordResetTtlMinutes() });
    }

    const device = normalizeDevice(body.device);
    const next = safeNext(body.next);
    const expiresMinutes = passwordResetTtlMinutes();
    const reset = await createPasswordReset(account.id, {
      ip,
      userAgent: ua,
      device: {
        id: device.id,
        platform: device.platform,
        timezone: device.timezone,
        language: device.language,
        screen: device.screen,
        touch: device.touch,
      },
    });
    const be = requestBaseUrl(req).replace(/\/$/, '');
    const params = new URLSearchParams();
    if (next) params.set('next', next);
    const queryString = params.toString();
    const resetUrl = `${be}/reset-password/${reset.token}${queryString ? `?${queryString}` : ''}`;
    const deviceText = [device.platform, device.id ? `device ${device.id.slice(0, 8)}` : null].filter(Boolean).join(' · ');
    try {
      await sendEmail({
        to: account.email,
        toName: account.username,
        subject: passwordResetEmailSubject(account.username),
        priority: 'high',
        html: passwordResetEmailHtml({
          username: account.username,
          resetUrl,
          expiresMinutes,
          ip,
          device: deviceText || ua.slice(0, 80),
          baseUrl: be,
        }),
        text: passwordResetEmailText({ username: account.username, resetUrl, expiresMinutes }),
        tags: ['password-reset'],
      });
    } catch (error) {
      await invalidatePasswordResetToken(reset.token).catch(() => undefined);
      console.error('[forgot-password] email send failed', error);
      throw error instanceof HttpError
        ? error
        : new HttpError(502, 'Could not send the reset email right now. Please try again in a moment.', 'email_send_failed');
    }
    await logAudit(account.id, 'password_reset_requested', {
      ip,
      userAgent: ua,
      email: account.email,
      deviceId: device.id,
      deviceFingerprint: device.fingerprint,
      platform: device.platform,
      timezone: device.timezone,
      screen: device.screen,
      expiresMinutes,
    });
    return ok({ ok: true, sent: true, expiresMinutes });
  });
}
