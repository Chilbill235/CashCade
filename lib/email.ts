import { HttpError } from './api';

export type EmailConfigStatus = {
  provider: 'brevo';
  configured: boolean;
  fromEmail: string;
  fromName: string;
  replyTo: string;
  missing: string[];
  dailyLimit: number;
  docsUrl: string;
};

function fromEmail(): string {
  return (process.env.BREVO_FROM_EMAIL || process.env.EMAIL_FROM || '').trim();
}

function fromName(): string {
  return (process.env.BREVO_FROM_NAME || process.env.EMAIL_FROM_NAME || 'Cashcade').trim();
}

export function emailConfigStatus(): EmailConfigStatus {
  const key = (process.env.BREVO_API_KEY || '').trim();
  const from = fromEmail();
  const missing: string[] = [];
  if (!key) missing.push('BREVO_API_KEY');
  if (!from) missing.push('BREVO_FROM_EMAIL');
  return {
    provider: 'brevo',
    configured: Boolean(key && from),
    fromEmail: from,
    fromName: fromName(),
    replyTo: (process.env.BREVO_REPLY_TO || from).trim(),
    missing,
    dailyLimit: 300,
    docsUrl: 'https://app.brevo.com/settings/keys/api',
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type EmailInput = {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tags?: string[];
};

/** Sends one transactional or promotional email through Brevo's REST API. */
export async function sendEmail(input: EmailInput): Promise<{ messageId: string | null }> {
  const status = emailConfigStatus();
  if (!status.configured) {
    throw new HttpError(
      503,
      `Email is not configured. Add ${status.missing.join(' and ')} to the server environment.`,
      'email_unconfigured',
      { missing: status.missing, docsUrl: status.docsUrl },
    );
  }
  const to = (input.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new HttpError(400, 'Enter a valid email address.', 'bad_email');
  }
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const endpoint = (process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email').trim();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: status.fromName, email: status.fromEmail },
      replyTo: { email: input.replyTo || status.replyTo || status.fromEmail },
      to: [{ email: to, ...(input.toName ? { name: input.toName } : {}) }],
      subject: input.subject.slice(0, 200),
      htmlContent: input.html,
      ...(input.text ? { textContent: input.text.slice(0, 20_000) } : {}),
      ...(input.tags?.length ? { tags: input.tags.map((tag) => tag.slice(0, 40)).slice(0, 5) } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(
      502,
      `Could not reach Brevo: ${error instanceof Error ? error.message : 'network error'}`,
      'email_network',
    );
  });

  const data = (await response.json().catch(() => ({}))) as { messageId?: string; message?: string; error?: string };
  if (!response.ok) {
    const detail = data.message || data.error || `Brevo returned ${response.status}.`;
    throw new HttpError(
      response.status === 401 ? 502 : response.status >= 500 ? 502 : 400,
      `Brevo could not send the email: ${detail}`,
      'email_send_failed',
    );
  }
  return { messageId: typeof data.messageId === 'string' ? data.messageId : null };
}

/** Fire-and-forget email helper for alerts that must never block the main action. */
export async function sendEmailSafely(input: EmailInput): Promise<boolean> {
  if (!emailConfigStatus().configured) return false;
  try {
    await sendEmail(input);
    return true;
  } catch (error) {
    console.warn('[email] background send failed', error instanceof Error ? error.message : error);
    return false;
  }
}

function emailShell(input: {
  subject: string;
  heading: string;
  intro: string;
  paragraphs: string[];
  button?: { href: string; label: string; accent?: string };
  footer?: string;
  accent?: string;
}) {
  const accent = input.accent ?? '#4ef2c0';
  const paragraphs = input.paragraphs
    .filter(Boolean)
    .map((line) =>
      /^<(table|div|ul|ol)\b/i.test(line)
        ? line
        : `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#cbd5e1">${line}</p>`,
    )
    .join('');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:#04050a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.subject)}</div>
  <div style="padding:32px 16px">
    <div style="max-width:560px;margin:0 auto;border-radius:20px;border:1px solid rgba(255,255,255,0.1);background:linear-gradient(180deg,#0d1320,#080b13);padding:28px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:22px">
        <span style="display:inline-grid;place-items:center;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,#8bfad9,#4ef2c0);color:#04050a;font-weight:800;font-size:18px">C</span>
        <span style="font-size:18px;font-weight:700;color:#f8fafc;letter-spacing:-0.02em">Cashcade</span>
      </div>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#f8fafc;letter-spacing:-0.02em">${escapeHtml(input.heading)}</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#94a3b8">${input.intro}</p>
      ${paragraphs}
      ${input.button ? `<a href="${escapeHtml(input.button.href)}" style="display:inline-block;margin-top:8px;padding:12px 20px;border-radius:12px;background:${input.button.accent ?? accent};color:#04050a;font-weight:700;font-size:14px;text-decoration:none">${escapeHtml(input.button.label)}</a>` : ''}
      <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;line-height:1.6;color:#64748b">${input.footer ?? 'This is an automated security message from Cashcade.'}</p>
    </div>
  </div>
</body>
</html>`;
}

export function passwordResetEmailHtml(input: {
  username: string;
  resetUrl: string;
  expiresMinutes: number;
  ip?: string | null;
  device?: string | null;
}) {
  const detail = [input.device, input.ip].filter(Boolean).join(' · ');
  return emailShell({
    subject: 'Reset your Cashcade password',
    heading: 'Reset your password',
    intro: `Hi ${escapeHtml(input.username)},`,
    paragraphs: [
      'We received a request to reset the password for your Cashcade account.',
      `Use the button below within ${input.expiresMinutes} minutes. The link works once.`,
      ...(detail ? [`Request details: ${escapeHtml(detail)}`] : []),
      'If you did not request this, ignore this email. Your password stays the same and your account is safe.',
    ],
    button: { href: input.resetUrl, label: 'Reset password' },
    footer: `If the button does not work, paste this link into your browser:<br><span style="color:#94a3b8;word-break:break-all">${escapeHtml(input.resetUrl)}</span>`,
  });
}

export function passwordResetEmailText(input: { username: string; resetUrl: string; expiresMinutes: number }) {
  return `Hi ${input.username},\n\nReset your Cashcade password within ${input.expiresMinutes} minutes:\n${input.resetUrl}\n\nThis link works once. If you did not request it, ignore this email.`;
}

export function securityAlertEmailHtml(input: {
  username: string;
  title: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  details?: Array<{ label: string; value: string }>;
}) {
  const detailLines = (input.details ?? [])
    .filter((item) => item.value)
    .map(
      (item) =>
        `<tr><td style="padding:6px 0;color:#64748b;font-size:12px;width:38%">${escapeHtml(item.label)}</td><td style="padding:6px 0;color:#e2e8f0;font-size:12px;word-break:break-all">${escapeHtml(item.value)}</td></tr>`,
    )
    .join('');
  return emailShell({
    subject: input.title,
    heading: input.title,
    intro: `Hi ${escapeHtml(input.username)},`,
    paragraphs: [
      escapeHtml(input.message),
      ...(detailLines ? [`<table style="width:100%;border-collapse:collapse;margin:4px 0 14px">${detailLines}</table>`] : []),
    ],
    button: input.actionUrl ? { href: input.actionUrl, label: input.actionLabel ?? 'Open security center', accent: '#facc15' } : undefined,
    footer: 'If this was not you, secure your account now: reset your password and sign out all sessions.',
    accent: '#facc15',
  });
}

export function securityAlertEmailText(input: { username: string; title: string; message: string; actionUrl?: string }) {
  return `Hi ${input.username},\n\n${input.title}\n\n${input.message}\n${input.actionUrl ? `\nReview: ${input.actionUrl}` : ''}\n\nIf this was not you, reset your password and sign out all sessions.`;
}

export function withdrawalEmailHtml(input: {
  username: string;
  title: string;
  message: string;
  amount?: string;
  currency?: string;
  status?: string;
  actionUrl: string;
}) {
  return securityAlertEmailHtml({
    username: input.username,
    title: input.title,
    message: input.message,
    actionUrl: input.actionUrl,
    actionLabel: 'Track withdrawal',
    details: [
      { label: 'Amount', value: input.amount ?? '' },
      { label: 'Currency', value: input.currency ?? '' },
      { label: 'Status', value: input.status ?? '' },
    ],
  });
}

export function promoEmailHtml(input: {
  username: string;
  subject: string;
  message: string;
  baseUrl: string;
}) {
  const base = input.baseUrl.replace(/\/$/, '');
  const safeName = escapeHtml(input.username);
  const safeSubject = escapeHtml(input.subject);
  const paragraphs = input.message
    .split(/\n{2,}|\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#cbd5e1">${escapeHtml(line)}</p>`,
    )
    .join('');
  return emailShell({
    subject: input.subject,
    heading: input.subject,
    intro: `Hi ${safeName},`,
    paragraphs: [paragraphs],
    button: { href: `${base}/dashboard`, label: 'Open Cashcade' },
    footer: `You get this email because promotional emails are on for your Cashcade account. <a href="${base}/dashboard/settings?tab=notifications" style="color:#5eead4;text-decoration:underline">Unsubscribe or change email preferences</a>.`,
  });
}
