import { randomUUID } from 'node:crypto';
import { HttpError } from './api';
import type { CountryDial } from './country-calling-codes';

export type SmsProvider = 'textbee' | 'twilio' | 'vonage' | 'textbelt';

export type SmsConfigStatus = {
  provider: SmsProvider;
  configured: boolean;
  mode: 'live' | 'free-test' | 'verify';
  limited: boolean;
  from: string | null;
  note: string;
};

function env(name: string): string {
  return (process.env[name] || '').trim();
}

export function twilioVerifyConfigured(): boolean {
  return Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_VERIFY_SERVICE_SID'));
}

export function activeSmsProvider(): SmsProvider {
  const requested = env('SMS_PROVIDER').toLowerCase();
  if (requested === 'textbee' || requested === 'twilio' || requested === 'vonage' || requested === 'textbelt') {
    return requested;
  }
  // TextBee is the preferred free option: 50 SMS/day and 300/month on its free plan.
  if (env('TEXTBEE_API_KEY')) return 'textbee';
  if (env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && (env('TWILIO_FROM') || env('TWILIO_VERIFY_SERVICE_SID'))) {
    return 'twilio';
  }
  if (env('VONAGE_API_KEY') && env('VONAGE_API_SECRET') && env('VONAGE_FROM')) return 'vonage';
  return 'textbelt';
}

export function smsConfigStatus(): SmsConfigStatus {
  const provider = activeSmsProvider();
  if (provider === 'textbee') {
    const key = env('TEXTBEE_API_KEY');
    const device = env('TEXTBEE_DEVICE_ID');
    const ready = Boolean(key);
    return {
      provider,
      configured: ready,
      mode: 'live',
      limited: true,
      from: device || 'default device',
      note: ready
        ? 'TextBee free plan: 50 SMS/day and 300/month from your own Android phone.'
        : 'Add TEXTBEE_API_KEY (and optionally TEXTBEE_DEVICE_ID) from textbee.dev to send real SMS codes.',
    };
  }
  if (provider === 'twilio') {
    const verify = twilioVerifyConfigured();
    const hasFrom = Boolean(env('TWILIO_FROM'));
    const ready = Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && (hasFrom || verify));
    return {
      provider,
      configured: ready,
      mode: verify ? 'verify' : 'live',
      limited: verify ? true : false,
      from: hasFrom ? env('TWILIO_FROM') : verify ? 'Verify service' : null,
      note: verify
        ? 'Twilio Verify is active. It uses a Twilio template, so it works on trial accounts and sends a real 6-digit code.'
        : ready
          ? 'Twilio trial or paid account. Twilio trial blocks custom SMS text. Add TWILIO_VERIFY_SERVICE_SID for trial-safe codes, or upgrade Twilio. If Twilio refuses a custom text, the app falls back to TextBee or Textbelt.'
          : 'Add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN, plus TWILIO_FROM or TWILIO_VERIFY_SERVICE_SID.',
    };
  }
  if (provider === 'vonage') {
    const ready = Boolean(env('VONAGE_API_KEY') && env('VONAGE_API_SECRET') && env('VONAGE_FROM'));
    return {
      provider,
      configured: ready,
      mode: 'live',
      limited: false,
      from: env('VONAGE_FROM') || null,
      note: ready
        ? 'Vonage SMS account. Trial credit sends only to registered test numbers.'
        : 'Add VONAGE_API_KEY, VONAGE_API_SECRET and VONAGE_FROM.',
    };
  }
  const key = env('TEXTBELT_KEY') || 'textbelt';
  const paidKey = Boolean(env('TEXTBELT_KEY')) && env('TEXTBELT_KEY') !== 'textbelt';
  return {
    provider: 'textbelt',
    configured: true,
    mode: paidKey ? 'live' : 'free-test',
    limited: !paidKey,
    from: key,
    note: paidKey
      ? 'Textbelt paid key attached.'
      : 'Free Textbelt test mode: 1 SMS per day per IP. Add TEXTBEE_API_KEY for 50 free SMS/day, TWILIO_VERIFY_SERVICE_SID for trial-safe Twilio codes, or TWILIO_* for production.',
  };
}

/**
 * Accepts a full international number (+15551234567) or a local number plus
 * the account/IP country, and returns E.164.
 */
export function normalizePhone(raw: string, defaultCountry?: CountryDial | null): string | null {
  let cleaned = raw.trim().replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null;
  }
  if (!/^\d+$/.test(cleaned) || !defaultCountry) return null;
  const national = cleaned.replace(/^0+/, '');
  if (!national) return null;
  const full = `+${defaultCountry.dial}${national}`;
  return /^\+[1-9]\d{6,14}$/.test(full) ? full : null;
}

type DeliveryOutcome = { provider: SmsProvider; id: string | null };

export type SmsCodeDelivery = DeliveryOutcome & {
  /** True when the provider (Twilio Verify) checks the code itself. */
  managed: boolean;
  note?: string;
};

function twilioAuth(sid: string, token: string): string {
  return `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`;
}

function twilioTemplateError(message: string, code?: number): boolean {
  return code === 572006 || /invalid template name|predefined sms templates/i.test(message);
}

async function deliverViaTwilio(phone: string, message: string): Promise<DeliveryOutcome> {
  const sid = env('TWILIO_ACCOUNT_SID');
  const token = env('TWILIO_AUTH_TOKEN');
  const from = env('TWILIO_FROM');
  if (!from) {
    throw new HttpError(
      503,
      'Twilio needs TWILIO_FROM for custom SMS. To use a Twilio trial account, add TWILIO_VERIFY_SERVICE_SID (Twilio Verify) instead.',
      'sms_unconfigured',
    );
  }
  const form = new URLSearchParams({ To: phone, From: from, Body: message });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      authorization: twilioAuth(sid, token),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(502, `Could not reach Twilio: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
  if (!response.ok) {
    const raw = data.message ?? `status ${response.status}`;
    if (twilioTemplateError(raw, data.code)) {
      throw new HttpError(
        502,
        `Twilio trial accounts can only use predefined SMS templates. Add TWILIO_VERIFY_SERVICE_SID (Twilio Verify) or upgrade the Twilio account.`,
        'twilio_trial_template',
      );
    }
    if (data.code === 21608) {
      throw new HttpError(
        502,
        `Twilio could not send the SMS: ${raw} Trial Twilio accounts can send only to verified numbers. Add the number under Verified Caller IDs in the Twilio Console.`,
        'sms_failed',
      );
    }
    throw new HttpError(502, `Twilio could not send the SMS: ${raw}`, 'sms_failed');
  }
  return { provider: 'twilio', id: data.sid ?? null };
}

export async function sendTwilioVerification(to: string): Promise<{ id: string | null }> {
  const sid = env('TWILIO_ACCOUNT_SID');
  const token = env('TWILIO_AUTH_TOKEN');
  const service = env('TWILIO_VERIFY_SERVICE_SID');
  if (!sid || !token || !service) {
    throw new HttpError(503, 'Twilio Verify is not configured.', 'sms_unconfigured');
  }
  const form = new URLSearchParams({ To: to, Channel: 'sms' });
  const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(service)}/Verifications`, {
    method: 'POST',
    headers: {
      authorization: twilioAuth(sid, token),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(502, `Could not reach Twilio Verify: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
  if (!response.ok) {
    const raw = data.message ?? `status ${response.status}`;
    if (data.code === 60200 || data.code === 21608) {
      throw new HttpError(
        502,
        `Twilio Verify could not send the SMS: ${raw} Trial Twilio accounts can send only to verified numbers. Add the number under Verified Caller IDs in the Twilio Console.`,
        'sms_failed',
      );
    }
    throw new HttpError(502, `Twilio Verify could not send the SMS: ${raw}`, 'sms_failed');
  }
  return { id: data.sid ?? null };
}

export async function checkTwilioVerification(to: string, code: string): Promise<boolean> {
  const sid = env('TWILIO_ACCOUNT_SID');
  const token = env('TWILIO_AUTH_TOKEN');
  const service = env('TWILIO_VERIFY_SERVICE_SID');
  if (!sid || !token || !service) {
    throw new HttpError(503, 'Twilio Verify is not configured.', 'sms_unconfigured');
  }
  const form = new URLSearchParams({ To: to, Code: code });
  const response = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(service)}/VerificationChecks`,
    {
      method: 'POST',
      headers: {
        authorization: twilioAuth(sid, token),
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    },
  ).catch((error) => {
    throw new HttpError(502, `Could not reach Twilio Verify: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const data = (await response.json().catch(() => ({}))) as { status?: string; message?: string; code?: number };
  if (!response.ok) {
    if (response.status === 404) return false;
    throw new HttpError(502, `Twilio Verify could not check the code: ${data.message ?? `status ${response.status}`}`, 'sms_failed');
  }
  return data.status === 'approved';
}

async function deliverViaTextbee(phone: string, message: string): Promise<DeliveryOutcome> {
  const base = (env('TEXTBEE_BASE_URL') || 'https://api.textbee.dev/api/v1').replace(/\/$/, '');
  const deviceId = env('TEXTBEE_DEVICE_ID');
  const response = await fetch(`${base}/gateway/send-sms`, {
    method: 'POST',
    headers: {
      'x-api-key': env('TEXTBEE_API_KEY'),
      'content-type': 'application/json',
      accept: 'application/json',
      'Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify({
      recipients: [phone],
      message,
      ...(deviceId ? { deviceId } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(502, `Could not reach TextBee: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const payload = (await response.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    error?: string;
    data?: { success?: boolean; message?: string; error?: string; smsBatchId?: string };
  };
  const data = (payload.data ?? payload) as { success?: boolean; message?: string; error?: string; smsBatchId?: string };
  if (!response.ok || data.success === false) {
    throw new HttpError(
      502,
      `TextBee could not send the SMS: ${data.error ?? data.message ?? `status ${response.status}`}`,
      'sms_failed',
    );
  }
  return { provider: 'textbee', id: data.smsBatchId ?? null };
}

async function deliverViaVonage(phone: string, message: string): Promise<DeliveryOutcome> {
  const form = new URLSearchParams({
    api_key: env('VONAGE_API_KEY'),
    api_secret: env('VONAGE_API_SECRET'),
    from: env('VONAGE_FROM'),
    to: phone.replace(/^\+/, ''),
    text: message,
  });
  const response = await fetch('https://rest.nexmo.com/sms/json', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(502, `Could not reach Vonage: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const data = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ status?: string; 'error-text'?: string; 'message-id'?: string }>;
  };
  const first = data.messages?.[0];
  if (!response.ok || !first || first.status !== '0') {
    throw new HttpError(502, `Vonage could not send the SMS: ${first?.['error-text'] ?? `status ${response.status}`}`, 'sms_failed');
  }
  return { provider: 'vonage', id: first['message-id'] ?? null };
}

async function deliverViaTextbelt(phone: string, message: string): Promise<DeliveryOutcome> {
  const form = new URLSearchParams({ phone, message, key: env('TEXTBELT_KEY') || 'textbelt' });
  const response = await fetch('https://textbelt.com/text', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new HttpError(502, `Could not reach Textbelt: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
  });
  const data = (await response.json().catch(() => ({}))) as { success?: boolean; error?: string; textId?: string; quotaRemaining?: number };
  if (!response.ok || !data.success) {
    throw new HttpError(
      502,
      `SMS could not be sent: ${data.error ?? `status ${response.status}`}. Free Textbelt mode allows 1 text per day per IP; add TextBee (50 free/day) or Twilio Verify for reliable codes.`,
      'sms_failed',
    );
  }
  return { provider: 'textbelt', id: data.textId ?? null };
}

async function deliver(provider: SmsProvider, phone: string, message: string): Promise<DeliveryOutcome> {
  if (provider === 'twilio') return deliverViaTwilio(phone, message);
  if (provider === 'textbee') return deliverViaTextbee(phone, message);
  if (provider === 'vonage') return deliverViaVonage(phone, message);
  return deliverViaTextbelt(phone, message);
}

/** Sends one SMS through the configured provider. */
export async function sendSms(to: string, message: string): Promise<{ provider: SmsProvider; id: string | null }> {
  const phone = normalizePhone(to);
  if (!phone) throw new HttpError(400, 'Enter a valid mobile number.', 'bad_phone');
  const status = smsConfigStatus();
  if (!status.configured) {
    throw new HttpError(503, `SMS is not configured. ${status.note}`, 'sms_unconfigured');
  }
  return deliver(status.provider, phone, message);
}

const OTP_MESSAGE = (code: string) =>
  `Cashcade verification code: ${code}. It expires in 10 minutes. Never share it.`;

/**
 * Sends a one-time verification code.
 *
 * Twilio trial accounts reject custom SMS text (error 572006). If Twilio Verify
 * is configured we use it (Twilio supplies the template and checks the code).
 * Otherwise a trial rejection automatically falls back to TextBee or Textbelt
 * so the user still receives the real code.
 */
export async function sendSmsCode(to: string, code: string): Promise<SmsCodeDelivery> {
  const phone = normalizePhone(to);
  if (!phone) throw new HttpError(400, 'Enter a valid mobile number.', 'bad_phone');
  const status = smsConfigStatus();
  if (!status.configured) {
    throw new HttpError(503, `SMS is not configured. ${status.note}`, 'sms_unconfigured');
  }
  if (status.provider === 'twilio' && twilioVerifyConfigured()) {
    const sent = await sendTwilioVerification(phone);
    return {
      provider: 'twilio',
      id: sent.id,
      managed: true,
      note: 'Code sent by SMS with Twilio Verify. Enter the 6-digit code from the text message.',
    };
  }
  const message = OTP_MESSAGE(code);
  try {
    const sent = await deliver(status.provider, phone, message);
    return {
      ...sent,
      managed: false,
      note:
        status.provider === 'textbelt' && status.mode === 'free-test'
          ? 'Code sent with the free Textbelt test mode (1 SMS per day per IP).'
          : undefined,
    };
  } catch (error) {
    if (status.provider !== 'twilio' || !(error instanceof HttpError) || error.code !== 'twilio_trial_template') {
      throw error;
    }
    const fallback: SmsProvider = env('TEXTBEE_API_KEY') ? 'textbee' : 'textbelt';
    try {
      const sent = await deliver(fallback, phone, message);
      return {
        ...sent,
        managed: false,
        note: `Twilio trial cannot send custom text, so the code was sent with ${
          fallback === 'textbee' ? 'TextBee' : 'the free Textbelt test (1 SMS per day per IP)'
        }. Add TWILIO_VERIFY_SERVICE_SID for Twilio Verify, or upgrade Twilio.`,
      };
    } catch (fallbackError) {
      const reason = fallbackError instanceof Error ? fallbackError.message : 'unknown error';
      throw new HttpError(
        502,
        `Twilio trial cannot send custom SMS text, and the fallback (${fallback}) failed: ${reason} Add TWILIO_VERIFY_SERVICE_SID (Twilio Verify) or upgrade Twilio.`,
        'sms_failed',
      );
    }
  }
}
