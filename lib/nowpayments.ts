import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './api';
import { dbReady, one, query } from './db';
import type { WithdrawalStatus } from './currencies';

const STABLECOINS = new Set(['usdttrc20', 'usdterc20', 'usdcsol', 'usdcmatic', 'usdcbsc']);

const baseUrl = () => (process.env.NOWPAYMENTS_API_BASE || 'https://api.nowpayments.io/v1').replace(/\/+$/, '');

/**
 * .env templates routinely contain values like `NOWPAYMENTS_PAYOUT_TOKEN=""`.
 * Treat quoted blanks as absent; otherwise NOWPayments receives an empty
 * Authorization header and rejects every payout.
 */
function envValue(name: string): string | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value || undefined;
}

const payoutJwtFromEnv = () => envValue('NOWPAYMENTS_PAYOUT_TOKEN') ?? envValue('NOWPAYMENTS_PAYOUT_JWT');
const payoutCredentials = () => ({
  email: envValue('NOWPAYMENTS_EMAIL'),
  password: envValue('NOWPAYMENTS_PASSWORD'),
});
const looksLikeJwt = (value: string) => value.split('.').length === 3;

function jwtExpiresAt(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function paymentsConfigured(): boolean {
  const credentials = payoutCredentials();
  const preset = payoutJwtFromEnv();
  const presetUsable = Boolean(
    preset &&
      looksLikeJwt(preset) &&
      ((jwtExpiresAt(preset) ?? Number.POSITIVE_INFINITY) > Date.now() + 30_000),
  );
  return Boolean(
    envValue('NOWPAYMENTS_API_KEY') &&
      (presetUsable || (credentials.email && credentials.password)),
  );
}

let authCache: { token: string; expiresAt: number } | null = null;

/**
 * NOWPayments throttles `POST /auth` to five FAILED logins per minute and then
 * answers 429. Retrying inside that window only holds the block open, so the
 * deadline is shared by every caller: a cashout page load, a cashout attempt
 * and an owner-console Retry all see the throttle without contacting the
 * provider again.
 */
let authThrottleUntil = 0;
const AUTH_THROTTLE_MS = 60_000;
const AUTH_THROTTLE_MAX_MS = 15 * 60_000;

/**
 * The throttle arrives as HTTP 429, but proxies and some NOWPayments responses
 * repeat it in the body (`statusCode: 429`, `code: TOO_MANY_REQUESTS`) while
 * the HTTP status stays 200. Trust both, so a throttled login can never be
 * reported as a rejected credential.
 */
function authThrottled(response: Response, data: any): boolean {
  if (response.status === 429) return true;
  if (Number(data?.statusCode ?? data?.status_code) === 429) return true;
  if (String(data?.code ?? '').toUpperCase() === 'TOO_MANY_REQUESTS') return true;
  return /too many requests/i.test(String(data?.message ?? ''));
}

function authThrottleWindowMs(response: Response, data: any): number {
  const asMs = (value: unknown) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed * 1000 : null;
  };
  const header = (response.headers.get('retry-after') ?? '').trim();
  const fromHeader =
    asMs(header) ?? (Number.isFinite(Date.parse(header)) ? Date.parse(header) - Date.now() : null);
  const window = fromHeader ?? asMs(data?.retry_after ?? data?.retryAfter) ?? AUTH_THROTTLE_MS;
  return Math.min(Math.max(window, 1_000), AUTH_THROTTLE_MAX_MS);
}

type AuthSnapshot = {
  token?: string | null;
  tokenExpiresAt?: number;
  throttleUntil?: number;
  probeUntil?: number;
  ok?: boolean;
  error?: string | null;
  code?: string | null;
  checkedAt?: string;
  lastStatus?: number | null;
  lastMessage?: string | null;
};

/**
 * Serverless instances each own a copy of the module, so an in-memory cooldown
 * is invisible to the next cold Lambda: it logs in again, eats another 429 and
 * holds the block open forever. The same snapshot is kept in Postgres so every
 * instance sees one deadline and one cached probe result.
 */
const AUTH_STATE_KEY = 'nowpayments:payout-auth';
let stateTableReady = false;
let stateTableBroken = false;

async function ensureStateTable(): Promise<boolean> {
  if (stateTableReady) return true;
  if (stateTableBroken || !dbReady()) return false;
  try {
    await query(
      `create table if not exists provider_state (
         key text primary key,
         value jsonb not null,
         updated_at timestamptz not null default now()
       )`,
    );
    stateTableReady = true;
    return true;
  } catch (error) {
    stateTableBroken = true;
    console.warn('[nowpayments] shared auth state table unavailable', error);
    return false;
  }
}

async function readAuthSnapshot(): Promise<AuthSnapshot | null> {
  if (!(await ensureStateTable())) return null;
  try {
    const row = await one<{ value: AuthSnapshot }>(
      `select value from provider_state where key = $1`,
      [AUTH_STATE_KEY],
    );
    return row?.value ?? null;
  } catch (error) {
    console.warn('[nowpayments] could not read shared auth state', error);
    return null;
  }
}

async function mergeAuthSnapshot(patch: AuthSnapshot): Promise<void> {
  if (!(await ensureStateTable())) return;
  try {
    await query(
      `insert into provider_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = provider_state.value || $2::jsonb, updated_at = now()`,
      [AUTH_STATE_KEY, JSON.stringify(patch)],
    );
  } catch (error) {
    console.warn('[nowpayments] could not persist shared auth state', error);
  }
}

/** The farthest-known block, from this instance or from any other one. */
async function throttleDeadline(): Promise<number> {
  const shared = Number((await readAuthSnapshot())?.throttleUntil ?? 0);
  if (shared > authThrottleUntil) authThrottleUntil = shared;
  return authThrottleUntil;
}

function authThrottleError(remainingMs: number): HttpError {
  const wait = Math.max(1, Math.ceil(remainingMs / 1000));
  return new HttpError(
    503,
    `NOWPayments rate-limited the payout auth check (HTTP 429): /auth allows five failed logins per minute. Wait ${wait}s before retrying — attempts inside that window only extend the block and say nothing about the configured credentials.`,
    'payout_auth_rate_limited',
  );
}

/** NOWPayments mints a short-lived payout JWT from the account credentials. */
async function mintPayoutJwt(force = false): Promise<string> {
  const { email, password } = payoutCredentials();
  if (!email || !password) {
    throw new HttpError(
      503,
      'Live payouts need NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD so the payout JWT can be refreshed automatically.',
      'payout_auth_unconfigured',
    );
  }
  const blockedUntil = await throttleDeadline();
  if (blockedUntil > Date.now()) throw authThrottleError(blockedUntil - Date.now());
  if (!force && authCache && authCache.expiresAt > Date.now() + 30_000) return authCache.token;

  // Reuse a JWT another instance just minted. Without this every cold Lambda
  // performs its own /auth login, which is what walks into the 5-failures-per
  // -minute limit on a busy deployment.
  if (!force) {
    const shared = await readAuthSnapshot();
    const sharedExpiry = Number(shared?.tokenExpiresAt ?? 0);
    if (shared?.token && sharedExpiry > Date.now() + 30_000) {
      authCache = { token: shared.token, expiresAt: sharedExpiry };
      return authCache.token;
    }
  }

  const { response, data } = await npFetch('/auth', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok || !data?.token) {
    const detail = data?.message || data?.error || `HTTP ${response.status}`;
    if (authThrottled(response, data)) {
      const window = authThrottleWindowMs(response, data);
      authThrottleUntil = Date.now() + window;
      console.error('[nowpayments] /auth rate limited', {
        status: response.status,
        detail,
        waitSeconds: Math.ceil(window / 1000),
      });
      await mergeAuthSnapshot({
        throttleUntil: authThrottleUntil,
        lastStatus: response.status,
        lastMessage: detail,
        checkedAt: new Date().toISOString(),
      });
      throw authThrottleError(window);
    }
    await mergeAuthSnapshot({
      lastStatus: response.status,
      lastMessage: detail,
      checkedAt: new Date().toISOString(),
    });
    console.error('[nowpayments] /auth rejected the login', {
      status: response.status,
      detail,
    });
    throw new HttpError(
      502,
      `NOWPayments rejected the payout credentials (${detail}). Use the account's login email and password — the API key alone cannot mint a payout JWT.`,
      'payout_auth_failed',
    );
  }

  authThrottleUntil = 0;
  const token = String(data.token);
  const expiresAt = jwtExpiresAt(token) ?? Date.now() + 4 * 60_000;
  authCache = { token, expiresAt };
  await mergeAuthSnapshot({
    token,
    tokenExpiresAt: expiresAt,
    throttleUntil: 0,
    lastStatus: response.status,
    lastMessage: null,
    checkedAt: new Date().toISOString(),
  });
  return token;
}

/**
 * Authorization for payout calls. A pasted `NOWPAYMENTS_PAYOUT_TOKEN` is only
 * used when it actually is a JWT; a legacy token or an API key pasted there is
 * ignored in favour of minting from account credentials. That way one stale
 * variable can never block payouts that could authenticate another way.
 */
async function payoutAuthHeaders(options: { ignorePreset?: boolean } = {}): Promise<Record<string, string>> {
  const preset = options.ignorePreset ? undefined : payoutJwtFromEnv();
  const { email, password } = payoutCredentials();
  const canRefresh = Boolean(email && password);

  if (preset) {
    if (looksLikeJwt(preset)) {
      const expiresAt = jwtExpiresAt(preset);
      if (!expiresAt || expiresAt > Date.now() + 30_000) {
        return { Authorization: `Bearer ${preset}` };
      }
      if (!canRefresh) {
        throw new HttpError(
          503,
          'The NOWPayments payout JWT has expired. Add NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD so it can be refreshed automatically.',
          'payout_auth_expired',
        );
      }
      return { Authorization: `Bearer ${await mintPayoutJwt(true)}` };
    }

    if (canRefresh) {
      console.warn('[nowpayments] NOWPAYMENTS_PAYOUT_TOKEN is not a JWT — ignoring it and minting from account credentials.');
      return { Authorization: `Bearer ${await mintPayoutJwt()}` };
    }
    throw new HttpError(
      503,
      'NOWPAYMENTS_PAYOUT_TOKEN is not a payout JWT (a JWT has three dot-separated segments). Clear it and set NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD for automatic refresh.',
      'payout_auth_unconfigured',
    );
  }

  return { Authorization: `Bearer ${await mintPayoutJwt()}` };
}

let authProbe: { until: number; ok: boolean; error: string | null; code: string | null } | null = null;

/**
 * Cached payout-auth preflight. The cashout screen, the withdrawal API and the
 * owner console use it to prove the credentials can mint a JWT before a
 * withdrawal row exists, so a wrong password cannot become a failed payout plus
 * a refund. Both outcomes are cached for a minute to stay clear of the /auth
 * rate limit while still recovering quickly after a password fix; a throttle is
 * cached for its full window so probing cannot extend it.
 */
export async function payoutAuthProbe(options: { force?: boolean } = {}): Promise<{
  ok: boolean;
  error: string | null;
  code: string | null;
}> {
  if (demoPayoutsEnabled()) return { ok: true, error: null, code: null };
  if (!paymentsConfigured()) {
    return {
      ok: false,
      error:
        'Payout credentials are missing. Set NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD (dashboard login, not the API key).',
      code: 'payout_auth_unconfigured',
    };
  }

  // A valid pasted JWT needs no network call to prove itself.
  const preset = payoutJwtFromEnv();
  if (preset && looksLikeJwt(preset)) {
    const expiresAt = jwtExpiresAt(preset);
    if (!expiresAt || expiresAt > Date.now() + 30_000) return { ok: true, error: null, code: null };
  }

  // Shared probe result first: a Lambda that starts cold must not repeat a
  // check another instance just ran, and must not re-trigger a block.
  if (!options.force) {
    const shared = await readAuthSnapshot();
    if (shared && Number(shared.probeUntil ?? 0) > Date.now()) {
      const blocked = Number(shared.throttleUntil ?? 0);
      if (shared.code === 'payout_auth_rate_limited' && blocked > Date.now()) {
        return {
          ok: false,
          error: throttleDetailMessage(blocked - Date.now(), shared),
          code: 'payout_auth_rate_limited',
        };
      }
      return { ok: Boolean(shared.ok), error: shared.error ?? null, code: shared.code ?? null };
    }
  }

  if (!options.force && authProbe && Date.now() < authProbe.until) {
    return { ok: authProbe.ok, error: authProbe.error, code: authProbe.code };
  }

  try {
    await mintPayoutJwt(Boolean(options.force));
    authProbe = { until: Date.now() + 60_000, ok: true, error: null, code: null };
  } catch (error) {
    const code = error instanceof HttpError ? error.code : null;
    const snapshot = code === 'payout_auth_rate_limited' ? await readAuthSnapshot() : null;
    authProbe = {
      until:
        code === 'payout_auth_rate_limited'
          ? Math.max(authThrottleUntil, Date.now() + 1_000)
          : Date.now() + 60_000,
      ok: false,
      error:
        code === 'payout_auth_rate_limited'
          ? throttleDetailMessage(Math.max(0, authThrottleUntil - Date.now()), snapshot)
          : error instanceof Error
            ? error.message
            : 'NOWPayments payout authentication failed.',
      code,
    };
  }
  await mergeAuthSnapshot({
    probeUntil: authProbe.until,
    ok: authProbe.ok,
    error: authProbe.error,
    code: authProbe.code,
    checkedAt: new Date().toISOString(),
  });
  return { ok: authProbe.ok, error: authProbe.error, code: authProbe.code };
}

/** Throttle text that also names the last real answer from the provider. */
function throttleDetailMessage(remainingMs: number, snapshot: AuthSnapshot | null): string {
  const wait = Math.max(1, Math.ceil(remainingMs / 1000));
  const last = snapshot?.lastStatus
    ? ` The last /auth attempt returned HTTP ${snapshot.lastStatus}${snapshot.lastMessage ? `: ${snapshot.lastMessage}` : ''}.`
    : ' No rejected /auth response was recorded — the block is coming from this server\'s IP, not from a bad password.';
  return `NOWPayments is rate-limiting the payout login for this deployment (HTTP 429, shared across instances). Retry in ${wait}s.${last}`;
}

function fingerprint(value: string | undefined): string | null {
  if (!value) return null;
  return createHash('sha256').update(`cashcade:${value}`).digest('hex').slice(0, 10);
}

/**
 * Secret-free view of the payout config this instance sees. The fingerprints
 * are stable across machines, so a Vercel value that differs from a working
 * local .env shows up by comparison instead of guesswork.
 */
export function payoutAuthDiagnostics() {
  const { email, password } = payoutCredentials();
  return {
    emailFingerprint: fingerprint(email),
    emailDomain: email?.split('@')[1] ?? null,
    passwordFingerprint: fingerprint(password),
    passwordLength: password?.length ?? null,
    apiKeyFingerprint: fingerprint(envValue('NOWPAYMENTS_API_KEY')),
    presetJwt: Boolean(payoutJwtFromEnv()),
  };
}

let egressCache: { ip: string | null; at: number } | null = null;

/** Public egress IP of this server — the address a provider allowlist must contain. */
async function egressIp(): Promise<string | null> {
  if (egressCache && Date.now() - egressCache.at < 5 * 60_000) return egressCache.ip;
  let ip: string | null = null;
  try {
    const response = await fetch('https://api.ipify.org', { cache: 'no-store' });
    ip = response.ok ? (await response.text()).trim() || null : null;
  } catch {
    ip = null;
  }
  egressCache = { ip, at: Date.now() };
  return ip;
}

/**
 * What the last real auth attempt saw, for the owner console. Unlike the probe
 * snapshot this survives a 429, so the UI can say "the provider answered 401"
 * instead of only "rate limited".
 */
export async function payoutAuthState() {
  const snapshot = await readAuthSnapshot();
  return {
    lastStatus: snapshot?.lastStatus ?? null,
    lastMessage: snapshot?.lastMessage ?? null,
    checkedAt: snapshot?.checkedAt ?? null,
    throttleSeconds: Math.max(
      0,
      Math.ceil((Number(snapshot?.throttleUntil ?? 0) - Date.now()) / 1000),
    ),
    region: process.env.VERCEL_REGION ?? null,
    egressIp: await egressIp(),
  };
}

async function payoutFetch(path: string, init: RequestInit = {}) {
  let result = await npFetch(path, { ...init, headers: { ...(init.headers ?? {}), ...(await payoutAuthHeaders()) } });
  // A JWT can be revoked or expire between cache checks. Refresh once and retry
  // when the account credentials are available.
  if (result.response.status === 401) {
    const { email, password } = payoutCredentials();
    if (email && password) {
      authCache = null;
      await mergeAuthSnapshot({ token: null, tokenExpiresAt: 0 });
      // Ignore the preset JWT here: a revoked or stale one would just fail again.
      result = await npFetch(path, {
        ...init,
        headers: { ...(init.headers ?? {}), ...(await payoutAuthHeaders({ ignorePreset: true })) },
      });
    }
  }
  return result;
}

/** RFC 6238 TOTP (SHA-1, 6 digits, 30s) for automatic payout verification. */
function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.replace(/[^A-Z2-7]/gi, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of clean) {
    const index = alphabet.indexOf(character);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function payoutTotp(): string | null {
  const secret = envValue('NOWPAYMENTS_2FA_SECRET');
  if (!secret) return null;
  const key = base32Decode(secret);
  if (!key.length) return null;
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
  return code;
}

async function verifyPayoutBatch(batchId: string): Promise<{ verified: boolean; error?: string }> {
  const code = payoutTotp();
  if (!code) {
    return { verified: false, error: 'NOWPAYMENTS_2FA_SECRET is not configured.' };
  }
  const { response, data } = await payoutFetch(`/payout/${encodeURIComponent(batchId)}/verify`, {
    method: 'POST',
    body: JSON.stringify({ verification_code: code }),
  });
  if (!response.ok) {
    return {
      verified: false,
      error: data?.message || data?.error || `Payout verification returned HTTP ${response.status}.`,
    };
  }
  return { verified: true };
}

/**
 * Demo payouts keep the full withdrawal lifecycle explorable before live
 * NOWPayments keys are wired up. They are forced off as soon as real keys land
 * unless CASHOUT_DEMO_MODE is explicitly true.
 */
export function demoPayoutsEnabled(): boolean {
  if (envValue('CASHOUT_DEMO_MODE') === 'true') return true;
  // An API key means the deployment is trying to pay live. Never silently fake
  // a withdrawal just because payout auth is incomplete.
  return !envValue('NOWPAYMENTS_API_KEY');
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
  const apiKey = envValue('NOWPAYMENTS_API_KEY');
  if (!apiKey) {
    throw new HttpError(503, 'NOWPayments is not configured on this deployment.', 'payments_unconfigured');
  }
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    // A hung provider must never hold a page render open.
    signal: init.signal ?? AbortSignal.timeout(Number(envValue('NOWPAYMENTS_TIMEOUT_MS') || '12000')),
    headers: {
      'x-api-key': apiKey,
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
  /** A live batch exists but still needs its 2FA verification call. */
  requiresVerification: boolean;
  verificationError: string | null;
};

export async function createPayout(input: {
  amountCents: number;
  currency: string;
  address: string;
  externalId: string;
  ipnUrl: string;
  label: string;
}): Promise<PayoutStart> {
  const demo = demoPayoutsEnabled();
  if (!demo && !paymentsConfigured()) {
    throw new HttpError(
      503,
      'Live payouts are paused: add NOWPAYMENTS_EMAIL + NOWPAYMENTS_PASSWORD (or a valid payout JWT) so the provider can authenticate. No payout was created.',
      'payout_auth_unconfigured',
    );
  }

  const cryptoAmount = demo
    ? Number(((input.amountCents / 100) * (STABLECOINS.has(input.currency) ? 1 : 0.000016)).toFixed(8))
    : await quoteCryptoAmount(input.amountCents, input.currency);

  if (demo) {
    return {
      demo: true,
      payoutId: `demo_${randomBytes(6).toString('hex')}`,
      withdrawalId: `demo_w_${randomBytes(6).toString('hex')}`,
      status: 'queued',
      txHash: null,
      cryptoAmount,
      requiresVerification: false,
      verificationError: null,
    };
  }

  const { response, data } = await payoutFetch('/payout', {
    method: 'POST',
    body: JSON.stringify({
      ipn_callback_url: input.ipnUrl,
      // NOWPayments rejects unknown top-level fields (e.g. `external_id is not
      // allowed`). The correlation id belongs on the withdrawal as
      // `unique_external_id`, which is what the payout IPN echoes back.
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
  const payoutId =
    data?.id != null
      ? String(data.id)
      : data?.batch_withdrawal_id != null
        ? String(data.batch_withdrawal_id)
        : null;
  const rawStatus = String(data?.status ?? withdrawal?.status ?? 'creating').toLowerCase();
  const needsVerification = Boolean(payoutId) && ['creating', 'waiting', 'new'].includes(rawStatus);
  let verificationError: string | null = null;

  if (needsVerification && payoutId) {
    // The batch already exists at this point. A verification timeout or auth
    // error must leave it queued for manual verification, never bubble up and
    // trigger a refund while the provider may still send the payout.
    try {
      const verification = await verifyPayoutBatch(payoutId);
      if (!verification.verified) {
        verificationError = verification.error ?? 'Payout verification failed.';
      }
    } catch (error) {
      verificationError = error instanceof Error ? error.message : 'Payout verification request failed.';
    }
  }

  return {
    demo: false,
    payoutId,
    withdrawalId: withdrawal?.id != null ? String(withdrawal.id) : null,
    status: mapPayoutStatus(data?.status ?? withdrawal?.status),
    txHash: withdrawal?.hash ?? null,
    cryptoAmount,
    requiresVerification: needsVerification && Boolean(verificationError),
    verificationError,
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
