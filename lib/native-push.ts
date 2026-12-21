import { connect } from 'node:http2';
import { createHash, createSign } from 'node:crypto';
import { query } from './db';
import type { PushPayload } from './push';

export type NativePlatform = 'ios' | 'android';

type NativeTokenRow = {
  token: string;
  platform: string;
  device_id: string | null;
  user_agent: string | null;
};

let tableReady: Promise<void> | null = null;

/** Lazily create the token table so an existing database needs no migration step. */
export function ensureNativePushTable(): Promise<void> {
  if (!tableReady) {
    tableReady = query(
      `create table if not exists native_push_tokens (
        id uuid primary key default gen_random_uuid(),
        account_id uuid not null references accounts(id) on delete cascade,
        token text not null unique,
        platform text not null default 'ios',
        device_id text,
        device_label text,
        user_agent text,
        created_at timestamptz not null default now(),
        last_used_at timestamptz
      )`,
    )
      .then(() =>
        query(`create index if not exists native_push_tokens_account_idx on native_push_tokens (account_id)`),
      )
      .then(() => undefined)
      .catch((error) => {
        tableReady = null;
        throw error;
      });
  }
  return tableReady;
}

function apnsConfig() {
  const keyId = (process.env.APNS_KEY_ID ?? '').trim();
  const teamId = (process.env.APNS_TEAM_ID ?? '').trim();
  const bundleId = (process.env.APNS_BUNDLE_ID ?? '').trim() || 'app.cashcade.mobile';
  const rawKey = (process.env.APNS_PRIVATE_KEY ?? '').trim();
  const key = rawKey.includes('\\n') ? rawKey.replace(/\\n/g, '\n') : rawKey;
  const production = (process.env.APNS_ENVIRONMENT ?? 'production').trim().toLowerCase() !== 'sandbox';
  return { keyId, teamId, bundleId, key, production };
}

/** True only when every APNs value is present. */
export function nativePushConfigured(): boolean {
  const cfg = apnsConfig();
  return Boolean(cfg.keyId && cfg.teamId && cfg.key && cfg.bundleId);
}

export function nativePushDiagnostics() {
  const cfg = apnsConfig();
  return {
    configured: nativePushConfigured(),
    environment: cfg.production ? 'production' : 'sandbox',
    bundleId: cfg.bundleId,
  };
}

let cachedJwt: { token: string; expiresAt: number } | null = null;

function apnsJwt(): string {
  const cfg = apnsConfig();
  if (cachedJwt && cachedJwt.expiresAt > Date.now() + 60_000) return cachedJwt.token;
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: cfg.keyId })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({ iss: cfg.teamId, iat: Math.floor(Date.now() / 1000) })).toString(
    'base64url',
  );
  const signer = createSign('SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign({ key: cfg.key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const token = `${header}.${claims}.${signature}`;
  // Apple accepts a token for up to 1 hour. Refresh at 50 minutes.
  cachedJwt = { token, expiresAt: Date.now() + 50 * 60_000 };
  return token;
}

/** Must match the UNNotificationCategory identifiers registered in AppDelegate. */
function apnsCategory(payload: PushPayload): string {
  if (payload.approvalId) return 'CASH_APPROVAL';
  const kind = (payload.kind ?? '').toLowerCase();
  if (/cashout|payout|withdraw/.test(kind)) return 'CASH_CASHOUT';
  if (/login|security/.test(kind)) return 'CASH_LOGIN';
  if (/offer/.test(kind)) return 'CASH_OFFER';
  if (/bonus|quest|reward|streak/.test(kind)) return 'CASH_BONUS';
  if (/marketing/.test(kind)) return 'CASH_MARKETING';
  return 'CASH_SYSTEM';
}

function tokenHash(token: string): string {
  return `apns:${createHash('sha256').update(token).digest('hex').slice(0, 16)}`;
}

async function logNativeDelivery(
  accountId: string,
  token: string,
  payload: PushPayload,
  status: 'delivered' | 'failed' | 'expired',
  statusCode?: number,
  error?: string,
) {
  try {
    await query(
      `insert into push_deliveries (account_id, endpoint_hash, title, body, url, status, status_code, error)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        accountId,
        tokenHash(token),
        payload.title.slice(0, 120),
        payload.body.slice(0, 300),
        payload.url ?? null,
        status,
        statusCode ?? null,
        error ? error.slice(0, 300) : null,
      ],
    );
  } catch {
    /* analytics must never break delivery */
  }
}

async function sendOneApns(
  token: string,
  body: string,
  topic: string,
  production: boolean,
  priority: 'normal' | 'high',
): Promise<{ ok: true } | { ok: false; status: number; expired: boolean; reason: string }> {
  const host = production ? 'api.push.apple.com' : 'api.sandbox.push.apple.com';
  const client = connect(`https://${host}:443`);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: { ok: true } | { ok: false; status: number; expired: boolean; reason: string }) => {
      if (settled) return;
      settled = true;
      try {
        client.close();
      } catch {
        /* already closed */
      }
      resolve(value);
    };
    client.on('error', (error) => finish({ ok: false, status: 0, expired: false, reason: error.message }));
    const req = client.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${apnsJwt()}`,
      'apns-topic': topic,
      'apns-push-type': 'alert',
      'apns-priority': priority === 'high' ? '10' : '5',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + 48 * 3600),
      'content-type': 'application/json',
    });
    let status = 200;
    let responseBody = '';
    req.on('response', (headers) => {
      status = Number(headers[':status'] ?? 0);
    });
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      responseBody += chunk;
    });
    req.on('end', () => {
      if (status === 200) {
        finish({ ok: true });
        return;
      }
      let reason = responseBody;
      try {
        reason = JSON.parse(responseBody)?.reason ?? responseBody;
      } catch {
        /* keep text */
      }
      const expired = status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered';
      finish({ ok: false, status, expired, reason: String(reason || 'delivery failed') });
    });
    req.on('error', (error) => finish({ ok: false, status: 0, expired: false, reason: error.message }));
    req.end(body);
  });
}

/** Deliver one push to every native iOS token on the account. */
export async function sendNativeToAccount(
  accountId: string,
  payload: PushPayload,
  options: { priority?: 'normal' | 'high'; skipLog?: boolean; deviceIds?: string[]; excludeDeviceId?: string | null } = {},
): Promise<{ delivered: number; failed: number; targeted?: number; skipped?: 'unconfigured' | 'no_subscriptions' | 'filtered' }> {
  if (!nativePushConfigured()) return { delivered: 0, failed: 0, skipped: 'unconfigured' };
  await ensureNativePushTable().catch(() => undefined);
  let rows: NativeTokenRow[] = [];
  try {
    rows = await query<NativeTokenRow>(
      `select token, platform, device_id, user_agent from native_push_tokens where account_id = $1`,
      [accountId],
    );
  } catch {
    return { delivered: 0, failed: 0, skipped: 'no_subscriptions' };
  }
  let targets = rows.filter((row) => row.platform === 'ios');
  if (options.excludeDeviceId) targets = targets.filter((row) => row.device_id !== options.excludeDeviceId);
  const allow = (options.deviceIds ?? []).filter(Boolean);
  if (allow.length) targets = targets.filter((row) => row.device_id && allow.includes(row.device_id));
  if (!targets.length) return { delivered: 0, failed: 0, skipped: 'no_subscriptions' };

  const cfg = apnsConfig();
  const category = apnsCategory(payload);
  const bodyText = payload.body;
  const aps: Record<string, unknown> = {
    alert: { title: payload.title, body: bodyText },
    sound: 'default',
    category,
    'thread-id': payload.kind ?? 'system',
  };
  if (Number.isFinite(Number(payload.badgeCount))) aps.badge = Number(payload.badgeCount);
  if (payload.requireInteraction || options.priority === 'high') aps['interruption-level'] = 'time-sensitive';
  const body = JSON.stringify({
    aps,
    url: payload.url ?? '/dashboard',
    notificationId: payload.notificationId ?? null,
    approvalId: payload.approvalId ?? null,
    kind: payload.kind ?? 'system',
  });

  let delivered = 0;
  let failed = 0;
  await Promise.allSettled(
    targets.map(async (row) => {
      const result = await sendOneApns(row.token, body, cfg.bundleId, cfg.production, options.priority ?? 'normal');
      if (result.ok) {
        delivered += 1;
        await query(`update native_push_tokens set last_used_at = now() where token = $1`, [row.token]).catch(
          () => undefined,
        );
        if (!options.skipLog) await logNativeDelivery(accountId, row.token, payload, 'delivered');
      } else {
        failed += 1;
        if (result.expired) {
          await query(`delete from native_push_tokens where token = $1`, [row.token]).catch(() => undefined);
          if (!options.skipLog) await logNativeDelivery(accountId, row.token, payload, 'expired', result.status);
        } else if (!options.skipLog) {
          await logNativeDelivery(accountId, row.token, payload, 'failed', result.status, result.reason);
        }
        if (result.status === 403 || result.status === 400) {
          console.warn(`[apns] delivery failed ${result.status}: ${result.reason}`);
        }
      }
    }),
  );
  return { delivered, failed, targeted: targets.length };
}

export async function registerNativeToken(input: {
  accountId: string;
  token: string;
  platform: string;
  deviceId?: string | null;
  deviceLabel?: string | null;
  userAgent?: string | null;
}) {
  await ensureNativePushTable();
  await query(
    `insert into native_push_tokens (account_id, token, platform, device_id, device_label, user_agent)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (token) do update set
       account_id = excluded.account_id,
       platform = excluded.platform,
       device_id = excluded.device_id,
       device_label = excluded.device_label,
       user_agent = excluded.user_agent`,
    [
      input.accountId,
      input.token,
      input.platform === 'android' ? 'android' : 'ios',
      input.deviceId ?? null,
      input.deviceLabel ?? null,
      input.userAgent ?? null,
    ],
  );
}

export async function listNativeTokens(accountId: string) {
  await ensureNativePushTable().catch(() => undefined);
  const rows = await query<any>(
    `select id, platform, device_id, device_label, last_used_at, created_at
       from native_push_tokens where account_id = $1 order by created_at desc`,
    [accountId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    platform: String(row.platform),
    deviceId: (row.device_id as string | null) ?? null,
    label: (row.device_label as string | null) ?? 'iOS app',
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function removeNativeTokens(accountId: string, filter: { token?: string; deviceId?: string; id?: string }) {
  await ensureNativePushTable().catch(() => undefined);
  if (filter.token) {
    await query(`delete from native_push_tokens where account_id = $1 and token = $2`, [accountId, filter.token]);
  } else if (filter.deviceId) {
    await query(`delete from native_push_tokens where account_id = $1 and device_id = $2`, [
      accountId,
      filter.deviceId,
    ]);
  } else if (filter.id) {
    await query(`delete from native_push_tokens where account_id = $1 and id = $2`, [accountId, filter.id]);
  } else {
    await query(`delete from native_push_tokens where account_id = $1`, [accountId]);
  }
}
