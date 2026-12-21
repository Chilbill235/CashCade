import { one } from './db';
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
    text: `${input.title}\n\n${input.message}\n\nTrack: ${actionUrl}`,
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
