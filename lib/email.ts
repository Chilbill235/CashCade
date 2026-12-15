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
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: status.fromName, email: status.fromEmail },
      replyTo: { email: input.replyTo || status.replyTo || status.fromEmail },
      to: [{ email: input.to, ...(input.toName ? { name: input.toName } : {}) }],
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
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeSubject}</title></head>
<body style="margin:0;padding:0;background:#04050a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${safeSubject}</div>
  <div style="padding:32px 16px">
    <div style="max-width:560px;margin:0 auto;border-radius:20px;border:1px solid rgba(255,255,255,0.1);background:linear-gradient(180deg,#0d1320,#080b13);padding:28px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:22px">
        <span style="display:inline-grid;place-items:center;width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,#8bfad9,#4ef2c0);color:#04050a;font-weight:800;font-size:18px">C</span>
        <span style="font-size:18px;font-weight:700;color:#f8fafc;letter-spacing:-0.02em">Cashcade</span>
      </div>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#f8fafc;letter-spacing:-0.02em">${safeSubject}</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#94a3b8">Hi ${safeName},</p>
      ${paragraphs}
      <a href="${base}/dashboard" style="display:inline-block;margin-top:8px;padding:12px 20px;border-radius:12px;background:#4ef2c0;color:#04050a;font-weight:700;font-size:14px;text-decoration:none">Open Cashcade</a>
      <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;line-height:1.6;color:#64748b">
        You get this email because promotional emails are on in your Cashcade settings.
        <a href="${base}/dashboard/settings?tab=notifications" style="color:#5eead4;text-decoration:underline">Unsubscribe or change email preferences</a>.
      </p>
    </div>
  </div>
</body>
</html>`;
}
