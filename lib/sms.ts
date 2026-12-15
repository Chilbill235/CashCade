import { randomUUID } from 'node:crypto';
import { HttpError } from './api';

export type SmsProvider = 'textbee' | 'twilio' | 'vonage' | 'textbelt';

export type SmsConfigStatus = {
  provider: SmsProvider;
  configured: boolean;
  mode: 'live' | 'free-test';
  limited: boolean;
  from: string | null;
  note: string;
};

function env(name: string): string {
  return (process.env[name] || '').trim();
}

export function activeSmsProvider(): SmsProvider {
  const requested = env('SMS_PROVIDER').toLowerCase();
  if (requested === 'textbee' || requested === 'twilio' || requested === 'vonage' || requested === 'textbelt') {
    return requested;
  }
  // TextBee is the preferred free option: 50 SMS/day and 300/month on its free plan.
  if (env('TEXTBEE_API_KEY')) return 'textbee';
  if (env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_FROM')) return 'twilio';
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
        ? 'TextBee free plan: 50 SMS/day and 300/month from your own Android phone. Set TEXTBEE_DEVICE_ID to choose a phone.'
        : 'Add TEXTBEE_API_KEY (and optionally TEXTBEE_DEVICE_ID) from textbee.dev to send real SMS codes.',
    };
  }
  if (provider === 'twilio') {
    const ready = Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_FROM'));
    return {
      provider,
      configured: ready,
      mode: 'live',
      limited: false,
      from: env('TWILIO_FROM') || null,
      note: ready
        ? 'Twilio trial or paid account. Trial accounts can send only to verified numbers.'
        : 'Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM.',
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
      : 'Free Textbelt test mode: 1 SMS per day per IP. Add TEXTBEE_API_KEY for 50 free SMS/day, or TWILIO_* for higher volume.',
  };
}

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s().-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) return null;
  return cleaned;
}

/** Sends one SMS through the configured provider. */
export async function sendSms(to: string, message: string): Promise<{ provider: SmsProvider; id: string | null }> {
  const phone = normalizePhone(to);
  if (!phone) throw new HttpError(400, 'Enter a phone number in international format, for example +15551234567.', 'bad_phone');
  const status = smsConfigStatus();
  if (!status.configured) {
    throw new HttpError(503, `SMS is not configured. ${status.note}`, 'sms_unconfigured');
  }

  if (status.provider === 'textbee') {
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

  if (status.provider === 'twilio') {
    const sid = env('TWILIO_ACCOUNT_SID');
    const token = env('TWILIO_AUTH_TOKEN');
    const form = new URLSearchParams({ To: phone, From: env('TWILIO_FROM'), Body: message });
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    }).catch((error) => {
      throw new HttpError(502, `Could not reach Twilio: ${error instanceof Error ? error.message : 'network error'}`, 'sms_network');
    });
    const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!response.ok) {
      throw new HttpError(502, `Twilio could not send the SMS: ${data.message ?? `status ${response.status}`}`, 'sms_failed');
    }
    return { provider: 'twilio', id: data.sid ?? null };
  }

  if (status.provider === 'vonage') {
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
      `SMS could not be sent: ${data.error ?? `status ${response.status}`}. Free Textbelt mode allows 1 text per day per IP; add TextBee (50 free/day) or Twilio for reliable codes.`,
      'sms_failed',
    );
  }
  return { provider: 'textbelt', id: data.textId ?? null };
}
