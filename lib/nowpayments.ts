import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './api';
import type { WithdrawalStatus } from './currencies';

const STABLECOINS = new Set(['usdttrc20', 'usdterc20', 'usdcsol', 'usdcmatic', 'usdcbsc']);

const baseUrl = () => (process.env.NOWPAYMENTS_API_BASE || 'https://api.nowpayments.io/v1').replace(/\/+$/, '');

export function paymentsConfigured(): boolean {
  return Boolean(
    process.env.NOWPAYMENTS_API_KEY &&
      (process.env.NOWPAYMENTS_PAYOUT_TOKEN ||
        (process.env.NOWPAYMENTS_EMAIL && process.env.NOWPAYMENTS_PASSWORD)),
  );
}

const looksLikeJwt = (value: string) => value.split('.').length === 3;

let authCache: { token: string; expiresAt: number } | null = null;

/** NOWPayments mints a short-lived payout JWT from the account credentials. */
async function mintPayoutJwt(): Promise<string> {
  const email = process.env.NOWPAYMENTS_EMAIL;
  const password = process.env.NOWPAYMENTS_PASSWORD;
  if (!email || !password) {
    throw new HttpError(
      503,
      'Live payouts need NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD (or a JWT in NOWPAYMENTS_PAYOUT_TOKEN).',
      'payout_auth_unconfigured',
    );
  }
  if (authCache && authCache.expiresAt > Date.now() + 30_000) return authCache.token;

  const { response, data } = await npFetch('/auth', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok || !data?.token) {
    throw new HttpError(
      502,
      data?.message || 'NOWPayments rejected the payout credentials.',
      'payout_auth_failed',
    );
  }

  const token = String(data.token);
  let expiresAt = Date.now() + 4 * 60_000;
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    if (payload?.exp) expiresAt = Number(payload.exp) * 1000;
  } catch {
    /* opaque token — fall back to the short cache window */
  }
  authCache = { token, expiresAt };
  return token;
}

async function payoutAuthHeaders(): Promise<Record<string, string>> {
  const preset = process.env.NOWPAYMENTS_PAYOUT_TOKEN?.trim();
  if (preset) {
    // Dashboard-issued JWT, or the legacy email-verification token.
    return looksLikeJwt(preset)
      ? { Authorization: `Bearer ${preset}` }
      : { 'x-email-verification-token': preset };
  }
  return { Authorization: `Bearer ${await mintPayoutJwt()}` };
}

/**
 * Demo payouts keep the full withdrawal lifecycle explorable before live
 * NOWPayments keys are wired up. They are forced off as soon as real keys land
 * unless CASHOUT_DEMO_MODE is explicitly true.
 */
export function demoPayoutsEnabled(): boolean {
  if (process.env.CASHOUT_DEMO_MODE === 'true') return true;
  return !paymentsConfigured();
}

export function mapPayoutStatus(raw?: string | null): WithdrawalStatus {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'FINISHED':
    case 'DONE':
      return 'completed';
    case 'SENT':
      return 'sent';
    case 'PROCESSING':
    case 'SENDING':
    case 'CONVERTING':
      return 'processing';
    case 'FAILED':
    case 'REJECTED':
    case 'REJECTED_NOT_CHECKED':
    case 'EXPIRED':
    case 'CANCELLED':
    case 'CANCELED':
      return 'failed';
    default:
      return 'queued';
  }
}

export const stageForStatus = (status: string): string => {
  switch (status) {
    case 'processing':
      return 'processing';
    case 'sent':
      return 'broadcast';
    case 'completed':
      return 'confirmed';
    case 'failed':
    case 'cancelled':
      return 'failed';
    default:
      return 'requested';
  }
};

async function npFetch(path: string, init: RequestInit = {}) {
  if (!process.env.NOWPAYMENTS_API_KEY) {
    throw new HttpError(503, 'NOWPayments is not configured on this deployment.', 'payments_unconfigured');
  }
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    // A hung provider must never hold a page render open.
    signal: init.signal ?? AbortSignal.timeout(Number(process.env.NOWPAYMENTS_TIMEOUT_MS || 12_000)),
    headers: {
      'x-api-key': process.env.NOWPAYMENTS_API_KEY,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  });
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { response, data };
}

export async function quoteCryptoAmount(usdCents: number, currency: string): Promise<number> {
  const usd = usdCents / 100;
  if (STABLECOINS.has(currency)) return Number(usd.toFixed(6));
  const { response, data } = await npFetch(
    `/estimate?amount=${usd.toFixed(2)}&currency_from=usd&currency_to=${encodeURIComponent(currency)}`,
  );
  const amount = Number(data?.estimated_amount ?? 0);
  if (!response.ok || !Number.isFinite(amount) || amount <= 0) {
    throw new HttpError(
      502,
      data?.message || `NOWPayments could not quote a rate for ${currency.toUpperCase()}. Try USDT or retry shortly.`,
      'quote_failed',
    );
  }
  return amount;
}

export type PayoutStart = {
  demo: boolean;
  payoutId: string | null;
  withdrawalId: string | null;
  status: WithdrawalStatus;
  txHash: string | null;
  cryptoAmount: number;
};

export async function createPayout(input: {
  amountCents: number;
  currency: string;
  address: string;
  externalId: string;
  ipnUrl: string;
  label: string;
}): Promise<PayoutStart> {
  const cryptoAmount = demoPayoutsEnabled()
    ? Number(((input.amountCents / 100) * (STABLECOINS.has(input.currency) ? 1 : 0.000016)).toFixed(8))
    : await quoteCryptoAmount(input.amountCents, input.currency);

  if (demoPayoutsEnabled()) {
    return {
      demo: true,
      payoutId: `demo_${randomBytes(6).toString('hex')}`,
      withdrawalId: `demo_w_${randomBytes(6).toString('hex')}`,
      status: 'queued',
      txHash: null,
      cryptoAmount,
    };
  }

  const { response, data } = await npFetch('/payout', {
    method: 'POST',
    headers: await payoutAuthHeaders(),
    body: JSON.stringify({
      ipn_callback_url: input.ipnUrl,
      external_id: input.externalId,
      withdrawals: [
        {
          address: input.address,
          currency: input.currency,
          amount: cryptoAmount,
          ipn_callback_url: input.ipnUrl,
          // Echoed back on payout IPNs as `unique_external_id`.
          unique_external_id: input.externalId,
        },
      ],
    }),
  });

  if (!response.ok) {
    const baseMessage =
      data?.message ||
      (data?.errors ? JSON.stringify(data.errors).slice(0, 240) : 'NOWPayments rejected the payout request.');
    const hint =
      response.status === 401 || response.status === 403
        ? ' Check the payout JWT, 2FA status and IP/address whitelisting in the NOWPayments dashboard.'
        : '';
    throw new HttpError(502, `${baseMessage}${hint}`.trim(), 'payout_rejected', data);
  }

  const withdrawal = Array.isArray(data?.withdrawals) ? data.withdrawals[0] : null;
  return {
    demo: false,
    payoutId: data?.id != null ? String(data.id) : null,
    withdrawalId: withdrawal?.id != null ? String(withdrawal.id) : null,
    status: mapPayoutStatus(data?.status ?? withdrawal?.status),
    txHash: withdrawal?.hash ?? null,
    cryptoAmount,
  };
}

export type PayoutStatusResult = {
  status: WithdrawalStatus;
  rawStatus: string;
  txHash: string | null;
  withdrawalId: string | null;
  failureReason: string | null;
};

/**
 * `GET /v1/payout/:id` answers with an array of withdrawals (older responses
 * used `{ withdrawals: [...] }`), so normalise every shape to a list.
 */
function payoutItems(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.withdrawals)) return data.withdrawals;
  if (Array.isArray(data?.payouts)) return data.payouts;
  if (data && typeof data === 'object' && ('id' in data || 'status' in data)) return [data];
  return [];
}

export async function getPayoutStatus(
  payoutId: string,
  fallbackId?: string | null,
): Promise<PayoutStatusResult> {
  let lastError: any = null;
  for (const id of [payoutId, fallbackId].filter(Boolean) as string[]) {
    // Status lookups render a page, so cap them well below the payout timeout.
    const { response, data } = await npFetch(`/payout/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      lastError = data;
      continue;
    }

    const items = payoutItems(data);
    // Batches here always hold one withdrawal, but pick ours explicitly when
    // the response carries several so a sibling failure cannot refund us.
    const own =
      items.find((item) => item?.id != null && [payoutId, fallbackId].includes(String(item.id))) ?? items[0] ?? null;
    const txHash = own?.hash ?? items.find((item) => item?.hash)?.hash ?? data?.payout_hash ?? null;
    const rawStatus = String(own?.status ?? data?.status ?? data?.payout_status ?? 'WAITING');
    const failed = mapPayoutStatus(own?.status) === 'failed';
    return {
      status: mapPayoutStatus(rawStatus),
      rawStatus,
      txHash,
      withdrawalId: own?.id != null ? String(own.id) : null,
      failureReason: failed ? String(own?.error || own?.status || 'Payout failed') : null,
    };
  }
  throw new HttpError(
    502,
    lastError?.message || 'Could not read payout status from NOWPayments.',
    'payout_lookup_failed',
  );
}

export function demoTxHash(currency: string): string {
  if (currency === 'btc' || currency === 'ltc' || currency === 'doge') {
    return randomBytes(32).toString('hex');
  }
  if (currency === 'sol' || currency === 'usdcsol') {
    return randomBytes(64).toString('base64url').slice(0, 64);
  }
  return `0x${randomBytes(32).toString('hex')}`;
}

export function demoProgress(createdAt: string | Date): {
  status: WithdrawalStatus;
  stage: string;
  elapsedSeconds: number;
} {
  const created = typeof createdAt === 'string' ? new Date(createdAt) : createdAt;
  const elapsed = Math.max(0, (Date.now() - created.getTime()) / 1000);
  if (elapsed < 6) return { status: 'queued', stage: 'requested', elapsedSeconds: elapsed };
  if (elapsed < 16) return { status: 'processing', stage: 'processing', elapsedSeconds: elapsed };
  if (elapsed < 30) return { status: 'sent', stage: 'broadcast', elapsedSeconds: elapsed };
  return { status: 'completed', stage: 'confirmed', elapsedSeconds: elapsed };
}

const sortJsonKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortJsonKeys((value as Record<string, unknown>)[key]);
        return acc;
      }, {});
  }
  return value;
};

/**
 * NOWPayments signs the IPN body with HMAC-SHA512 over its JSON with keys
 * sorted recursively (PHP `json_encode` + `ksort`, PHP's `JSON_UNESCAPED_SLASHES`
 * matches `JSON.stringify`). Payout IPNs use the same header as invoice IPNs:
 * `x-nowpayments-sig`.
 *
 * Both the sorted re-serialisation and the raw body are accepted: the official
 * SDKs sign the sorted form, while some historical bodies were already sorted
 * before signing. Both use the same secret, so trying both only widens
 * compatibility and never weakens verification.
 */
export function verifyIpnSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET?.trim();
  if (!secret || !signature) return false;

  const provided = signature.trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(provided)) return false;
  const providedBuffer = Buffer.from(provided, 'hex');

  const candidates = new Set<string>();
  try {
    candidates.add(JSON.stringify(sortJsonKeys(JSON.parse(rawBody))));
  } catch {
    return false;
  }
  candidates.add(rawBody);
  candidates.add(rawBody.trim());

  for (const candidate of candidates) {
    const expected = createHmac('sha512', secret).update(candidate).digest();
    if (expected.length === providedBuffer.length && timingSafeEqual(expected, providedBuffer)) return true;
  }
  return false;
}
