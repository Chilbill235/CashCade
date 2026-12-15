import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireOwner } from '@/lib/auth';
import { query } from '@/lib/db';
import { ensurePrefsSchema } from '@/lib/notify';
import { emailConfigStatus, promoEmailHtml, sendEmail } from '@/lib/email';
import { requestBaseUrl } from '@/lib/app-tracking';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    await requireOwner();
    await ensurePrefsSchema();
    const row = await query<{ opted_in: number }>(
      `select count(*)::int as opted_in
         from notification_prefs np
         join accounts a on a.id = np.account_id
        where np.promo_emails = true and a.status = 'active'`,
    ).catch(() => []);
    return ok({
      email: emailConfigStatus(),
      optedIn: Number(row[0]?.opted_in ?? 0),
      dailyLimit: 300,
    });
  });
}

const schema = z.object({
  subject: z.string().trim().min(2).max(120),
  message: z.string().trim().min(5).max(5000),
  testEmail: z.string().trim().email().optional(),
  limit: z.number().int().min(1).max(300).optional(),
});

/** Owner-only promo email send. Uses the user's promoEmails preference. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const owner = await requireOwner();
    await rateLimit(`admin-email:${owner.id}`, 12, 600);
    const status = emailConfigStatus();
    if (!status.configured) {
      throw new HttpError(
        503,
        `Email is not configured. Add ${status.missing.join(' and ')} on the server.`,
        'email_unconfigured',
        { missing: status.missing, docsUrl: status.docsUrl },
      );
    }
    const body = schema.parse(await readJson(req));
    const baseUrl = requestBaseUrl(req);

    if (body.testEmail) {
      await sendEmail({
        to: body.testEmail,
        toName: 'Test recipient',
        subject: body.subject,
        html: promoEmailHtml({ username: 'there', subject: body.subject, message: body.message, baseUrl }),
        text: `${body.subject}\n\n${body.message}\n\nManage emails: ${baseUrl}/dashboard/settings?tab=notifications`,
        tags: ['promo-test'],
      });
      return ok({ ok: true, test: true, sent: 1, failed: 0, recipient: body.testEmail });
    }

    await ensurePrefsSchema();
    const recipients = await query<{ email: string; username: string }>(
      `select a.email, a.username
         from notification_prefs np
         join accounts a on a.id = np.account_id
        where np.promo_emails = true and a.status = 'active'
        order by a.created_at desc
        limit $1`,
      [body.limit ?? 300],
    );
    if (!recipients.length) {
      return ok({ ok: true, sent: 0, failed: 0, total: 0, message: 'No active accounts have promo emails enabled.' });
    }

    let sent = 0;
    let failed = 0;
    const errors: string[] = [];
    for (let index = 0; index < recipients.length; index += 8) {
      const chunk = recipients.slice(index, index + 8);
      const results = await Promise.allSettled(
        chunk.map((recipient) =>
          sendEmail({
            to: recipient.email,
            toName: recipient.username,
            subject: body.subject,
            html: promoEmailHtml({
              username: recipient.username,
              subject: body.subject,
              message: body.message,
              baseUrl,
            }),
            text: `${body.subject}\n\n${body.message}\n\nManage emails: ${baseUrl}/dashboard/settings?tab=notifications`,
            tags: ['promo'],
          }),
        ),
      );
      for (const result of results) {
        if (result.status === 'fulfilled') sent += 1;
        else {
          failed += 1;
          if (errors.length < 4) {
            const reason = result.reason;
            errors.push(reason instanceof Error ? reason.message : 'Send failed');
          }
        }
      }
    }

    return ok({
      ok: true,
      sent,
      failed,
      total: recipients.length,
      errors,
      limited: recipients.length >= 300 ? 'Capped at 300 sends per day on Brevo free plan.' : undefined,
    });
  });
}
