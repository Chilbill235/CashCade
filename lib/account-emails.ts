import { one, query } from './db';
import { appBaseUrl } from './apps';
import {
  emailConfigStatus,
  promoEmailHtml,
  securityAlertEmailHtml,
  securityAlertEmailText,
  securityEmailSubject,
  sendEmail,
  sendEmailSafely,
  welcomeEmailHtml,
  welcomeEmailSubject,
  welcomeEmailText,
  withdrawalEmailHtml,
  withdrawalEmailSubject,
} from './email';

function baseUrl(): string {
  return appBaseUrl().replace(/\/$/, '');
}

let emailEventsReady: Promise<void> | null = null;

/**
 * Send a given account email at most once (for the same key). Withdrawal
 * callbacks can arrive from both the IPN and the status poll, and without
 * this guard the same "payout completed" email went out twice.
 */
async function claimEmailOnce(key: string): Promise<boolean> {
  try {
    if (!emailEventsReady) {
      emailEventsReady = query(
        `create table if not exists email_events (
          key text primary key,
          created_at timestamptz not null default now()
        )`,
      )
        .then(() => undefined)
        .catch((error) => {
          emailEventsReady = null;
          throw error;
        });
    }
    await emailEventsReady;
    const rows = await query<{ key: string }>(
      `insert into email_events (key) values ($1) on conflict (key) do nothing returning key`,
      [key],
    );
    return rows.length > 0;
  } catch {
    // If the guard table is unavailable, send the email rather than lose it.
    return true;
  }
}

/** Styled welcome email sent once when an account is created. */
export async function queueWelcomeEmail(input: {
  accountId: string;
  username: string;
  email: string;
}): Promise<boolean> {
  if (!emailConfigStatus().configured) return false;
  const base = baseUrl();
  return sendEmailSafely({
    to: input.email,
    toName: input.username,
    subject: welcomeEmailSubject(input.username),
    html: welcomeEmailHtml({ username: input.username, baseUrl: base }),
    text: welcomeEmailText({ username: input.username, baseUrl: base }),
    tags: ['welcome'],
    priority: 'normal',
  });
}

/** Security/account email that never blocks the action that triggered it. */
export async function queueSecurityEmail(input: {
  accountId: string;
  title: string;
  message: string;
  path?: string;
  actionLabel?: string;
  details?: Array<{ label: string; value: string }>;
}): Promise<boolean> {
  if (!emailConfigStatus().configured) return false;
  const account = await one<{ email: string; username: string }>(
    `select email, username from accounts where id = $1`,
    [input.accountId],
  ).catch(() => null);
  if (!account?.email) return false;
  const actionUrl = `${baseUrl()}${input.path ?? '/dashboard/settings?tab=security'}`;
  return sendEmailSafely({
    to: account.email,
    toName: account.username,
    subject: securityEmailSubject(input.title),
    priority: 'high',
    html: securityAlertEmailHtml({
      username: account.username,
      title: input.title,
      message: input.message,
      actionUrl,
      actionLabel: input.actionLabel,
      details: input.details,
      baseUrl: baseUrl(),
    }),
    text: securityAlertEmailText({
      username: account.username,
      title: input.title,
      message: input.message,
      actionUrl,
    }),
    tags: ['security'],
  });
}

/** Withdrawal status email. Called in the background so payouts stay fast. */
export async function queueWithdrawalEmail(input: {
  accountId: string;
  title: string;
  message: string;
  withdrawalId: string;
  amount?: string;
  currency?: string;
  status?: string;
}): Promise<boolean> {
  if (!emailConfigStatus().configured) return false;
  const account = await one<{ email: string; username: string }>(
    `select email, username from accounts where id = $1`,
    [input.accountId],
  ).catch(() => null);
  if (!account?.email) return false;
  const dedupeKey = `withdrawal:${input.withdrawalId}:${(input.status ?? input.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  if (!(await claimEmailOnce(dedupeKey))) return false;
  const actionUrl = `${baseUrl()}/dashboard/withdrawals/${input.withdrawalId}`;
  return sendEmailSafely({
    to: account.email,
    toName: account.username,
    subject: withdrawalEmailSubject(input),
    priority: 'high',
    html: withdrawalEmailHtml({
      username: account.username,
      title: input.title,
      message: input.message,
      amount: input.amount,
      currency: input.currency,
      status: input.status,
      actionUrl,
      baseUrl: baseUrl(),
    }),
    text: `Hi ${account.username},\n\n${input.title}\n\n${input.message}\n${input.amount ? `\nAmount: ${[input.amount, input.currency].filter(Boolean).join(' ')}` : ''}${input.status ? `\nStatus: ${input.status}` : ''}\n\nTrack your payout: ${actionUrl}\n\nCashcade — Paid offers, surveys and app tasks. Payouts by NOWPayments.`,
    tags: ['withdrawal'],
  });
}

export async function sendPromoEmailToAccount(input: {
  email: string;
  username: string;
  subject: string;
  message: string;
}) {
  return sendEmail({
    to: input.email,
    toName: input.username,
    subject: input.subject,
    html: promoEmailHtml({
      username: input.username,
      subject: input.subject,
      message: input.message,
      baseUrl: baseUrl(),
    }),
    text: `${input.subject}\n\n${input.message}\n\nManage emails: ${baseUrl()}/dashboard/settings?tab=notifications`,
    tags: ['promo'],
    priority: 'normal',
    headers: {
      Precedence: 'bulk',
      'List-Unsubscribe': `<${baseUrl()}/dashboard/settings?tab=notifications>`,
    },
  });
}
