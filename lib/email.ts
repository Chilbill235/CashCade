import { HttpError } from './api';
import { publicSiteUrl } from './site-url';
import {
  promoRewardCta,
  promoRewardDetail,
  promoRewardDisplay,
  promoRewardLabel,
  type PromoRewardType,
} from './promo-shared';

export { PROMO_REWARD_TYPES, promoEmailSubject, promoRewardAmount, type PromoRewardType } from './promo-shared';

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

function safeBaseUrl(value: string): string {
  return value.trim().replace(/\/$/, '');
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return publicSiteUrl();
  }
}

/**
 * Email clients load images from a public URL, not from the Next.js bundle.
 * Assets live under /public/email on the app's own origin; EMAIL_ASSET_BASE_URL
 * can point them at a dedicated CDN when one is configured.
 */
function emailAssetUrl(base: string, file: string): string {
  const override = (process.env.EMAIL_ASSET_BASE_URL || '').trim();
  if (override) return `${safeBaseUrl(override)}/email/${file}`;
  return `${base}/email/${file}`;
}

export type EmailPriority = 'high' | 'normal' | 'low';

export type EmailInput = {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tags?: string[];
  headers?: Record<string, string>;
  /** High-priority mail asks the inbox to sort it as important. */
  priority?: EmailPriority;
};

export function passwordResetEmailSubject(username: string): string {
  return `Reset your Cashcade password, ${username}`;
}

export function securityEmailSubject(title: string): string {
  const clean = title.trim();
  return /^security/i.test(clean) ? clean : `Security alert: ${clean}`;
}

export function twoFactorCodeEmailSubject(): string {
  return 'Your Cashcade security code';
}

export function twoFactorCodeEmailHtml(input: {
  username: string;
  code: string;
  expiresMinutes: number;
  baseUrl?: string;
}) {
  const base = safeBaseUrl(input.baseUrl ?? publicSiteUrl());
  return emailShell({
    subject: twoFactorCodeEmailSubject(),
    preheader: `Your Cashcade security code is ${input.code}. It expires in ${input.expiresMinutes} minutes.`,
    heading: 'Your security code',
    intro: `Hi ${escapeHtml(input.username)},`,
    badge: 'Two-step verification',
    accent: '#4ef2c0',
    baseUrl: base,
    hero: { file: 'security-hero.jpg', alt: 'A protected account shield' },
    paragraphs: [
      'Use this code to finish signing in to your Cashcade account.',
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px;"><tr><td align="center" style="padding:22px 16px 20px;border-radius:20px;background-color:#07120f;background-image:linear-gradient(160deg,#0d2a23,#071411 62%,#0a1624);border:1px solid #1f5a4c;"><p style="margin:0 0 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:9px;line-height:1;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#7df8d3;">Your one-time code</p><p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:38px;line-height:1.05;font-weight:800;letter-spacing:0.24em;color:#eafff8;text-indent:0.24em;">${escapeHtml(input.code)}</p></td></tr></table>`,
    ],
    callout: {
      title: `This code expires in ${input.expiresMinutes} minutes`,
      body: 'It works once. If you did not try to sign in, ignore this email and change your password if you are worried.',
      tone: 'mint',
    },
    button: { href: `${base}/login`, label: 'Finish signing in' },
    footer: 'You received this email because a sign-in to your Cashcade account asked for an email code. Cashcade staff will never ask for this code.',
  });
}

export function welcomeEmailSubject(username: string): string {
  return `Welcome to Cashcade, ${username}`;
}

export function welcomeEmailHtml(input: { username: string; baseUrl?: string }) {
  const base = safeBaseUrl(input.baseUrl ?? publicSiteUrl());
  return emailShell({
    subject: welcomeEmailSubject(input.username),
    preheader: 'Your Cashcade account is ready. Start earning with your first verified offer.',
    heading: 'Welcome to Cashcade',
    intro: `Hi ${escapeHtml(input.username)},`,
    badge: 'Account created',
    accent: '#4ef2c0',
    baseUrl: base,
    hero: { file: 'promo-hero.jpg', alt: 'Cashcade rewards and offers' },
    paragraphs: [
      'Your account is ready. Complete surveys, app tasks and micro-offers, and every approved credit lands in your balance instantly.',
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 18px;"><tr>
        <td width="33%" style="padding:10px 8px;border:1px solid #1e2a3b;border-radius:12px 0 0 12px;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:#c5d0df;text-align:center;"><strong style="color:#f8fafc;">$0</strong><br>to start</td>
        <td width="33%" style="padding:10px 8px;border-top:1px solid #1e2a3b;border-bottom:1px solid #1e2a3b;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:#c5d0df;text-align:center;"><strong style="color:#f8fafc;">$10</strong><br>first cashout</td>
        <td width="33%" style="padding:10px 8px;border:1px solid #1e2a3b;border-radius:0 12px 12px 0;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:#c5d0df;text-align:center;"><strong style="color:#f8fafc;">Crypto</strong><br>payouts by NOWPayments</td>
      </tr></table>`,
    ],
    callout: {
      title: 'First step: pick an easy offer',
      body: 'Daily offers and short surveys take about a minute. Answers are graded on the server and credits are idempotent, so you are never paid twice or double-charged.',
      tone: 'mint',
    },
    button: { href: `${base}/dashboard/offers`, label: 'Find your first offer' },
    footer: 'You received this email because you created a Cashcade account. Account, payout and security emails are always sent to this address.',
  });
}

export function welcomeEmailText(input: { username: string; baseUrl?: string }) {
  const base = safeBaseUrl(input.baseUrl ?? publicSiteUrl());
  return `Hi ${input.username},\n\nWelcome to Cashcade. Your account is ready.\n\nComplete surveys, app tasks and micro-offers, and approved credits land in your balance instantly.\n\nFind your first offer: ${base}/dashboard/offers\n\nNeed help? Visit ${base}/dashboard/support\n\nCashcade — Paid offers, surveys and app tasks. Payouts by NOWPayments.`;
}

export function twoFactorCodeEmailText(input: { username: string; code: string; expiresMinutes: number }) {
  return `Hi ${input.username},\n\nYour Cashcade security code is ${input.code}.\nIt expires in ${input.expiresMinutes} minutes and works once.\n\nIf you did not try to sign in, ignore this email. Cashcade staff will never ask you for this code.`;
}

export function withdrawalEmailSubject(input: {
  title: string;
  status?: string;
  amount?: string;
  currency?: string;
}): string {
  const amount = [input.amount, input.currency].filter(Boolean).join(' ');
  if (input.status && amount) return `Payout ${input.status.toLowerCase()}: ${amount}`;
  if (amount) return `Payout update: ${amount}`;
  return input.title;
}

function priorityHeaders(priority: EmailPriority | undefined): Record<string, string> {
  if (priority === 'high') {
    return {
      'X-Priority': '1 (Highest)',
      'X-MSMail-Priority': 'High',
      Importance: 'High',
      Priority: 'urgent',
    };
  }
  if (priority === 'low') {
    return {
      'X-Priority': '5 (Lowest)',
      'X-MSMail-Priority': 'Low',
      Importance: 'Low',
      Priority: 'non-urgent',
    };
  }
  return {};
}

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
  const headers: Record<string, string> = {
    ...priorityHeaders(input.priority),
    ...(input.headers ?? {}),
  };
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
      ...(Object.keys(headers).length ? { headers } : {}),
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

type EmailDetail = { label: string; value: string };

type EmailShellInput = {
  subject: string;
  preheader?: string;
  heading: string;
  intro: string;
  paragraphs: string[];
  button?: { href: string; label: string; accent?: string };
  footer?: string;
  accent?: string;
  badge?: string;
  baseUrl: string;
  hero?: { file: string; alt: string };
  details?: EmailDetail[];
  callout?: { title: string; body: string; tone?: 'mint' | 'gold' };
};

function detailRows(details: EmailDetail[]): string {
  return details
    .filter((item) => item.value)
    .map(
      (item, index, list) => `<tr>
        <td style="padding:10px 0;${index < list.length - 1 ? 'border-bottom:1px solid #1a2433;' : ''}font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.4;letter-spacing:0.08em;text-transform:uppercase;color:#7f8ea3;vertical-align:top;">${escapeHtml(item.label)}</td>
        <td align="right" style="padding:10px 0 10px 16px;${index < list.length - 1 ? 'border-bottom:1px solid #1a2433;' : ''}font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.45;color:#e8eef7;word-break:break-word;vertical-align:top;">${escapeHtml(item.value)}</td>
      </tr>`,
    )
    .join('');
}

function emailShell(input: EmailShellInput): string {
  const accent = input.accent ?? '#4ef2c0';
  const base = safeBaseUrl(input.baseUrl);
  const logo = emailAssetUrl(base, 'logo.png');
  const hero = input.hero ? emailAssetUrl(base, input.hero.file) : null;
  const paragraphs = input.paragraphs
    .filter(Boolean)
    .map((line) =>
      /^<(table|div|ul|ol|p)\b/i.test(line)
        ? line
        : `<p style="margin:0 0 15px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#c5d0df;">${line}</p>`,
    )
    .join('');
  const details = input.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px;border-collapse:separate;background-color:#0c1320;border:1px solid #223047;border-radius:18px;">
        <tr><td style="padding:6px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${detailRows(input.details)}</table>
        </td></tr>
      </table>`
    : '';
  const calloutTone =
    input.callout?.tone === 'gold'
      ? { bg: '#1b1710', border: '#4b3a16', title: '#f7c948', body: '#c9b98f' }
      : { bg: '#0b1a17', border: '#1c4a3d', title: '#7df8d3', body: '#a9c9bf' };
  const callout = input.callout
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px;border-collapse:separate;background-color:${calloutTone.bg};border:1px solid ${calloutTone.border};border-left:3px solid ${calloutTone.title};border-radius:16px;">
        <tr><td style="padding:16px 18px;">
          <p style="margin:0 0 5px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.4;font-weight:800;color:${calloutTone.title};">${escapeHtml(input.callout.title)}</p>
          <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.65;color:${calloutTone.body};">${input.callout.body}</p>
        </td></tr>
      </table>`
    : '';
  const btnAccent = input.button?.accent ?? accent;
  const button = input.button
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cc-btn" style="margin:4px 0 28px;">
        <tr><td align="left" bgcolor="${btnAccent}" style="border-radius:14px;mso-padding-alt:15px 28px;box-shadow:0 16px 34px -18px ${btnAccent};">
          <a href="${escapeHtml(input.button.href)}" style="display:inline-block;padding:15px 28px;border-radius:14px;background-color:${btnAccent};background-image:linear-gradient(135deg,rgba(255,255,255,0.24),rgba(255,255,255,0) 48%,rgba(0,0,0,0.12));font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.2;font-weight:800;color:#04110d;text-decoration:none;letter-spacing:-0.01em;text-align:center;">${escapeHtml(input.button.label)} &nbsp;&rarr;</a>
        </td></tr>
      </table>`
    : '';
  const badge = input.badge
    ? `<span style="display:inline-block;padding:6px 10px;border-radius:999px;border:1px solid ${accent}55;background-color:${accent}14;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:9px;line-height:1;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${accent};">${escapeHtml(input.badge)}</span>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
  <title>${escapeHtml(input.subject)}</title>
  <style>
    body { -webkit-font-smoothing: antialiased; }
    a { -webkit-tap-highlight-color: transparent; }
    @media only screen and (max-width:620px) {
      .cc-wrap { padding:16px 10px 24px !important; }
      .cc-card { width:100% !important; border-radius:22px !important; }
      .cc-pad { padding-left:22px !important; padding-right:22px !important; }
      .cc-head { padding-top:20px !important; padding-bottom:18px !important; }
      .cc-body { padding-top:26px !important; padding-bottom:4px !important; }
      .cc-title { font-size:25px !important; line-height:1.18 !important; letter-spacing:-0.03em !important; }
      .cc-hero { height:auto !important; max-height:220px !important; object-fit:cover !important; }
      .cc-lead { font-size:14.5px !important; line-height:1.65 !important; }
      .cc-btn a { display:block !important; text-align:center !important; width:100% !important; box-sizing:border-box !important; }
      .cc-foot-links a { display:inline-block !important; margin:0 12px 8px 0 !important; }
      .cc-badge { display:none !important; }
      .cc-tag { display:none !important; }
    }
    @media (max-width:380px) {
      .cc-pad { padding-left:18px !important; padding-right:18px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#05070d;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:#05070d;">${escapeHtml(input.preheader ?? input.subject)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#05070d" style="background-color:#05070d;">
    <tr>
      <td align="center" class="cc-wrap" style="padding:36px 12px 44px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="cc-card" style="width:600px;max-width:600px;border-collapse:separate;background-color:#0b111c;background-image:linear-gradient(180deg,#0e1626,#0a0e17 46%,#080c14);border:1px solid #223047;border-radius:26px;overflow:hidden;">
          <tr><td style="height:4px;background-color:${accent};background-image:linear-gradient(90deg,${accent},#8b5cf6);font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td class="cc-pad cc-head" style="padding:22px 30px 20px;background-color:#0b111c;border-bottom:1px solid rgba(255,255,255,0.055);">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="48" valign="middle">
                    <img src="${escapeHtml(logo)}" width="44" height="44" alt="Cashcade" style="display:block;width:44px;height:44px;border:0;border-radius:14px;outline:none;text-decoration:none;box-shadow:0 8px 20px -10px rgba(78,242,192,0.55);">
                  </td>
                  <td style="padding-left:13px;vertical-align:middle;">
                    <span style="display:block;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;line-height:1.05;font-weight:800;letter-spacing:-0.03em;color:#f8fafc;">Cashcade</span>
                    <span class="cc-tag" style="display:block;margin-top:5px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:8.5px;line-height:1;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#6b7c93;">Earn &middot; Track &middot; Cash out</span>
                  </td>
                  <td align="right" valign="middle" class="cc-badge">${badge}</td>
                </tr>
              </table>
            </td>
          </tr>
          ${
            hero
              ? `<tr><td bgcolor="#081018" style="padding:0;font-size:0;line-height:0;background-color:#081018;"><img src="${escapeHtml(hero)}" width="600" height="240" alt="${escapeHtml(input.hero?.alt ?? 'Cashcade')}" class="cc-hero" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;"></td></tr>`
              : ''
          }
          <tr>
            <td class="cc-pad cc-body" style="padding:34px 30px 10px;background-color:#0b111c;">
              <p style="margin:0 0 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;line-height:1.4;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:${accent};"><span style="display:inline-block;width:6px;height:6px;margin-right:7px;border-radius:999px;background-color:${accent};vertical-align:1px;"></span>${escapeHtml(input.badge ?? 'Cashcade')}</p>
              <h1 class="cc-title" style="margin:0 0 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:30px;line-height:1.14;font-weight:800;letter-spacing:-0.035em;color:#f8fafc;">${escapeHtml(input.heading)}</h1>
              <p class="cc-lead" style="margin:0 0 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15.5px;line-height:1.7;color:#d6e0ee;">${input.intro}</p>
              ${paragraphs}
              ${details}
              ${callout}
              ${button}
            </td>
          </tr>
          <tr>
            <td class="cc-pad" style="padding:22px 30px 26px;background-color:#070b12;border-top:1px solid #1b2536;">
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.75;color:#8b9bb0;">${input.footer ?? 'This is an automated security message from Cashcade.'}</p>
              <p class="cc-foot-links" style="margin:16px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;line-height:1.6;"><a href="${base}/dashboard" style="color:#7df8d3;text-decoration:none;font-weight:700;">Dashboard</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="${base}/dashboard/security" style="color:#7df8d3;text-decoration:none;font-weight:700;">Security center</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="${base}/dashboard/support" style="color:#7df8d3;text-decoration:none;font-weight:700;">Support</a></p>
              <p style="margin:14px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;line-height:1.7;color:#4b5a6d;">Cashcade &middot; Paid offers, surveys and app tasks &middot; Payouts by NOWPayments<br>Sent securely by Cashcade &middot; Never share codes or passwords by email.</p>
            </td>
          </tr>
        </table>
        <p style="margin:18px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;line-height:1.6;color:#3d4b5d;text-align:center;">You received this email because it relates to your Cashcade account.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function passwordResetEmailHtml(input: {
  username: string;
  resetUrl: string;
  expiresMinutes: number;
  ip?: string | null;
  device?: string | null;
  baseUrl?: string;
}) {
  const base = safeBaseUrl(input.baseUrl ?? originOf(input.resetUrl));
  const detail = [input.device, input.ip].filter(Boolean).join(' · ');
  return emailShell({
    subject: passwordResetEmailSubject(input.username),
    preheader: `Your password reset link expires in ${input.expiresMinutes} minutes.`,
    heading: 'Reset your password',
    intro: `Hi ${escapeHtml(input.username)},`,
    badge: 'Account security',
    accent: '#4ef2c0',
    baseUrl: base,
    hero: { file: 'reset-hero.jpg', alt: 'A secure lock and key' },
    paragraphs: [
      'We received a request to reset the password for your Cashcade account. Choose a new password with the button below.',
      ...(detail ? [`<p style="margin:0 0 15px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.65;color:#7f8ea3;">Request details: ${escapeHtml(detail)}</p>`] : []),
    ],
    callout: {
      title: `This link expires in ${input.expiresMinutes} minutes`,
      body: 'It works once. If you did not request a reset, ignore this email. Your password stays the same and your account is safe.',
      tone: 'mint',
    },
    button: { href: input.resetUrl, label: 'Reset password' },
    footer: `If the button does not work, paste this link into your browser:<br><span style="color:#a8b6c8;word-break:break-all;">${escapeHtml(input.resetUrl)}</span><br><br>For your safety, never share this link with anyone.`,
  });
}

export function passwordResetEmailText(input: { username: string; resetUrl: string; expiresMinutes: number }) {
  return `Hi ${input.username},

We received a request to reset your Cashcade password.
Open this link within ${input.expiresMinutes} minutes:
${input.resetUrl}

This link works once. If you did not request it, ignore this email. Your password stays the same.

For your safety, never share this link with anyone.`;
}

export function securityAlertEmailHtml(input: {
  username: string;
  title: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
  details?: Array<{ label: string; value: string }>;
  baseUrl?: string;
}) {
  const base = safeBaseUrl(input.baseUrl ?? (input.actionUrl ? originOf(input.actionUrl) : 'https://cash-cade.vercel.app'));
  return emailShell({
    subject: securityEmailSubject(input.title),
    preheader: input.message,
    heading: input.title,
    intro: `Hi ${escapeHtml(input.username)},`,
    badge: 'Security alert',
    accent: '#f7c948',
    baseUrl: base,
    hero: { file: 'security-hero.jpg', alt: 'A protected account shield' },
    paragraphs: [
      `<p style="margin:0 0 15px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#c5d0df;">${escapeHtml(input.message)}</p>`,
    ],
    details: input.details,
    callout: {
      title: 'If this was not you',
      body: 'Reset your password and sign out all sessions now. If you need help, contact Cashcade support.',
      tone: 'gold',
    },
    button: input.actionUrl
      ? { href: input.actionUrl, label: input.actionLabel ?? 'Review security', accent: '#f7c948' }
      : undefined,
    footer: 'You received this security email because something changed on your Cashcade account. We never ask for your password or authenticator code by email.',
  });
}

export function securityAlertEmailText(input: { username: string; title: string; message: string; actionUrl?: string }) {
  return `Hi ${input.username},

${input.title}

${input.message}
${input.actionUrl ? `\nReview this activity: ${input.actionUrl}` : ''}

If this was not you, reset your password and sign out all sessions now.

Cashcade staff never ask for your password or authenticator code by email.`;
}

export function withdrawalEmailHtml(input: {
  username: string;
  title: string;
  message: string;
  amount?: string;
  currency?: string;
  status?: string;
  actionUrl: string;
  baseUrl?: string;
}) {
  return emailShell({
    subject: withdrawalEmailSubject(input),
    preheader: input.message,
    heading: input.title,
    intro: `Hi ${escapeHtml(input.username)},`,
    badge: 'Payout update',
    accent: '#4ef2c0',
    baseUrl: safeBaseUrl(input.baseUrl ?? originOf(input.actionUrl)),
    hero: { file: 'payout-hero.jpg', alt: 'A completed payout' },
    paragraphs: [
      `<p style="margin:0 0 15px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#c5d0df;">${escapeHtml(input.message)}</p>`,
    ],
    details: [
      { label: 'Amount', value: input.amount ?? '' },
      { label: 'Currency', value: input.currency ?? '' },
      { label: 'Status', value: input.status ?? '' },
    ],
    button: { href: input.actionUrl, label: 'Track withdrawal' },
    footer: 'Payouts are processed by NOWPayments. Follow every status change from your Cashcade withdrawals page, or contact support if a payout looks wrong.',
  });
}

export function promoEmailHtml(input: {
  username: string;
  subject: string;
  message: string;
  baseUrl: string;
  reward?: {
    type: PromoRewardType;
    amountCents: number;
    claimUrl: string;
    expiresInDays?: number;
  };
}) {
  const base = safeBaseUrl(input.baseUrl);
  const safeName = escapeHtml(input.username);
  const paragraphs = input.message
    .split(/\n{2,}|\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 15px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#c5d0df;">${escapeHtml(line)}</p>`,
    )
    .join('');
  const firstLine = input.message.split(/\n{2,}|\r?\n/).map((line) => line.trim()).find(Boolean) ?? input.subject;
  const rewardLabel = input.reward ? promoRewardLabel(input.reward.type) : null;
  const rewardValue = input.reward ? promoRewardDisplay(input.reward.type, input.reward.amountCents) : null;
  const rewardDetail = input.reward ? promoRewardDetail(input.reward.type) : null;
  const rewardBlock = input.reward
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px;border-collapse:separate;background-color:#1b1710;border:1px solid #4b3a16;border-radius:16px;">
        <tr><td style="padding:16px;">
          <p style="margin:0 0 4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;line-height:1.4;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#f7c948;">${escapeHtml(rewardLabel ?? 'Your reward')}</p>
          <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-0.04em;color:#fff8e6;">${escapeHtml(rewardValue ?? '')}</p>
          <p style="margin:8px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#c9b98f;">${escapeHtml(rewardDetail ?? '')}${input.reward.expiresInDays ? ` Link expires in ${input.reward.expiresInDays} days.` : ''} Sign in, then tap the claim button.</p>
        </td></tr>
      </table>`
    : '';
  const preheader = input.reward ? `${rewardLabel}: ${rewardValue} is ready to claim.` : firstLine;
  return emailShell({
    subject: input.subject,
    preheader,
    heading: input.subject,
    intro: `Hi ${safeName},`,
    badge: input.reward ? rewardLabel ?? 'Your reward' : 'Cashcade update',
    accent: '#4ef2c0',
    baseUrl: base,
    hero: { file: 'promo-hero.jpg', alt: 'Cashcade rewards and offers' },
    paragraphs: [
      paragraphs,
      rewardBlock,
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 18px;">
        <tr>
          <td style="padding:10px 12px;border:1px solid #1e2a3b;border-radius:12px 0 0 12px;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.4;color:#c5d0df;text-align:center;">New offers</td>
          <td style="padding:10px 12px;border-top:1px solid #1e2a3b;border-bottom:1px solid #1e2a3b;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.4;color:#c5d0df;text-align:center;">Fast payouts</td>
          <td style="padding:10px 12px;border:1px solid #1e2a3b;border-radius:0 12px 12px 0;background-color:#0e1521;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.4;color:#c5d0df;text-align:center;">Daily bonuses</td>
        </tr>
      </table>`,
    ],
    button: input.reward
      ? { href: input.reward.claimUrl, label: promoRewardCta(input.reward.type, input.reward.amountCents), accent: '#f7c948' }
      : { href: `${base}/dashboard`, label: 'Open Cashcade' },
    footer: `You get this email because promotional emails are on for your Cashcade account.<br><a href="${base}/dashboard/settings?tab=notifications" style="color:#7df8d3;text-decoration:underline;">Change email preferences</a>.`,
  });
}
