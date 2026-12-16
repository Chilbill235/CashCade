import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireOwner } from '@/lib/auth';
import { query } from '@/lib/db';
import { ensurePrefsSchema } from '@/lib/notify';
import { emailConfigStatus, promoEmailHtml, promoEmailSubject, sendEmail } from '@/lib/email';
import { PROMO_REWARD_TYPES, type PromoRewardType } from '@/lib/promo-shared';
import { createPromoCampaign } from '@/lib/promo';
import { requestBaseUrl } from '@/lib/app-tracking';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    await requireOwner();
    await ensurePrefsSchema();
    const [counts, users] = await Promise.all([
      query<{ opted_in: number; active_users: number; total_users: number }>(
        `select
           count(*) filter (where coalesce(np.promo_emails, false) = true)::int as opted_in,
           count(*)::int as active_users,
           (select count(*)::int from accounts) as total_users
         from accounts a
         left join notification_prefs np on np.account_id = a.id
        where a.status = 'active' and a.role <> 'owner'`,
      ).catch(() => []),
      query<{ id: string; username: string; email: string; promo_emails: boolean; created_at: string }>(
        `select a.id, a.username, a.email, coalesce(np.promo_emails, false) as promo_emails, a.created_at
           from accounts a
           left join notification_prefs np on np.account_id = a.id
          where a.status = 'active' and a.role <> 'owner' and coalesce(a.email, '') <> ''
          order by coalesce(np.promo_emails, false) desc, a.created_at desc
          limit 500`,
      ).catch(() => []),
    ]);
    const status = emailConfigStatus();
    return ok({
      email: status,
      optedIn: Number(counts[0]?.opted_in ?? 0),
      activeUsers: Number(counts[0]?.active_users ?? 0),
      totalUsers: Number(counts[0]?.total_users ?? 0),
      dailyLimit: status.dailyLimit || 300,
      promoTypes: PROMO_REWARD_TYPES,
      users: users.map((user) => ({
        id: user.id,
        username: user.username,
        email: user.email,
        promoEmails: Boolean(user.promo_emails),
        createdAt: new Date(user.created_at).toISOString(),
      })),
    });
  });
}

const promoTypeSchema = z.enum(['credit', 'offer_boost', 'loyalty', 'comeback']);

const schema = z.object({
  subject: z.string().trim().max(120).optional().default(''),
  message: z.string().trim().min(1, 'Add a message.').max(5000),
  includeReward: z.boolean().optional().default(false),
  promoType: promoTypeSchema.optional().default('credit'),
  rewardCents: z.number().int().min(100).max(1000000).optional(),
  testEmail: z.string().trim().email().optional(),
  limit: z.number().int().min(1).max(300).optional(),
  accountIds: z.array(z.string().uuid()).min(1).max(300).optional(),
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
    const promoType = body.promoType as PromoRewardType;
    const includeReward = Boolean(body.includeReward);
    let rewardCents = 0;
    if (includeReward) {
      if (promoType === 'comeback') {
        // A cashout pass has no amount; the DB row keeps a small placeholder.
        rewardCents = 100;
      } else if (promoType === 'loyalty') {
        const xp = Math.round(Number(body.rewardCents ?? 0));
        if (!Number.isFinite(xp) || xp < 100 || xp > 500_000) {
          throw new HttpError(400, 'Enter between 100 and 500,000 XP for a loyalty bonus.', 'bad_reward');
        }
        rewardCents = xp;
      } else {
        if (!body.rewardCents || body.rewardCents < 100 || body.rewardCents > 1_000_000) {
          throw new HttpError(400, 'Enter a reward between $1.00 and $10,000.00.', 'bad_reward');
        }
        rewardCents = Number(body.rewardCents);
      }
    }
    const subject =
      body.subject.trim() ||
      promoEmailSubject({
        type: promoType,
        amountCents: includeReward ? rewardCents : undefined,
        fallback: body.message,
      });
    if (!subject) {
      throw new HttpError(400, 'Add a subject or add a reward so the subject can be generated automatically.', 'subject_required');
    }
    const promoHeaders = {
      Precedence: 'bulk',
      'List-Unsubscribe': `<${baseUrl}/dashboard/settings?tab=notifications>`,
    };

    if (body.testEmail) {
      let rewardLink: string | undefined;
      if (includeReward) {
        const campaign = await createPromoCampaign({
          type: promoType,
          amountCents: rewardCents,
          subject,
          message: body.message,
          maxClaims: 1,
          expiresInDays: 7,
          createdBy: owner.id,
        });
        rewardLink = `${baseUrl}/promo/${campaign.code}`;
      }
      await sendEmail({
        to: body.testEmail,
        toName: 'Test recipient',
        subject,
        priority: 'normal',
        html: promoEmailHtml({
          username: 'there',
          subject,
          message: body.message,
          baseUrl,
          reward: includeReward && rewardLink
            ? { type: promoType, amountCents: rewardCents, claimUrl: rewardLink, expiresInDays: 7 }
            : undefined,
        }),
        text: `${subject}\n\n${body.message}\n\nManage emails: ${baseUrl}/dashboard/settings?tab=notifications`,
        tags: ['promo-test'],
        headers: promoHeaders,
      });
      return ok({ ok: true, test: true, sent: 1, failed: 0, recipient: body.testEmail, rewardLink });
    }

    await ensurePrefsSchema();
    const selected = Boolean(body.accountIds?.length);
    const recipients = selected
      ? await query<{ email: string; username: string }>(
          `select email, username
             from accounts
            where id = any($1::uuid[]) and status = 'active' and role <> 'owner' and coalesce(email, '') <> ''
            order by created_at desc
            limit 300`,
          [body.accountIds],
        )
      : await query<{ email: string; username: string }>(
          `select a.email, a.username
             from notification_prefs np
             join accounts a on a.id = np.account_id
            where np.promo_emails = true and a.status = 'active' and a.role <> 'owner'
            order by a.created_at desc
            limit $1`,
          [body.limit ?? 300],
        );
    if (!recipients.length) {
      return ok({
        ok: true,
        sent: 0,
        failed: 0,
        total: 0,
        target: selected ? 'selected' : 'opted-in',
        message: selected
          ? 'None of the selected accounts are active with an email address.'
          : 'No active accounts have promo emails enabled.',
      });
    }

    let rewardLink: string | undefined;
    if (includeReward) {
      const campaign = await createPromoCampaign({
        type: promoType,
        amountCents: rewardCents,
        subject,
        message: body.message,
        maxClaims: recipients.length,
        expiresInDays: 14,
        createdBy: owner.id,
      });
      rewardLink = `${baseUrl}/promo/${campaign.code}`;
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
            subject,
            priority: 'normal',
            html: promoEmailHtml({
              username: recipient.username,
              subject,
              message: body.message,
              baseUrl,
              reward: includeReward && rewardLink
                ? { type: promoType, amountCents: rewardCents, claimUrl: rewardLink, expiresInDays: 14 }
                : undefined,
            }),
            text: `${subject}\n\n${body.message}\n\nManage emails: ${baseUrl}/dashboard/settings?tab=notifications`,
            tags: ['promo'],
            headers: promoHeaders,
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
      target: selected ? 'selected' : 'opted-in',
      rewardLink,
      errors,
      limited: recipients.length >= 300 ? 'Capped at 300 sends per day on Brevo free plan.' : undefined,
    });
  });
}
