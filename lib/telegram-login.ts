import { randomBytes } from 'node:crypto';
import { HttpError } from './api';
import {
  createAccount,
  createSession,
  logAudit,
  requestAuditContext,
  requestLoginApproval,
  setSessionCookie,
} from './auth';
import { one, query } from './db';
import {
  assertDeviceAllowed,
  assertNetworkAllowed,
  normalizeDevice,
  recordDevice,
  type DeviceInput,
} from './device';
import { notify } from './notify';
import { supportSiteName } from './support';
import { ensureTelegramSchema } from './telegram-otp';
import { getWalletSnapshot } from './wallet';

let schemaReady: Promise<void> | null = null;

export function ensureTelegramLoginSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await ensureTelegramSchema();
      await query(
        `create table if not exists telegram_login_tokens (
           id bigserial primary key,
           token text not null unique,
           status text not null default 'pending',
           account_id uuid references accounts(id) on delete cascade,
           telegram_chat_id text,
           telegram_username text,
           expires_at timestamptz not null,
           consumed_at timestamptz,
           created_at timestamptz not null default now()
         )`,
      );
      await query(
        `create index if not exists telegram_login_tokens_status_idx
           on telegram_login_tokens (status, expires_at)`,
      );
    })().catch((error: any) => {
      schemaReady = null;
      console.warn('[telegram-login] schema check failed (run `npm run db:push`)', error?.message ?? error);
    });
  }
  return schemaReady;
}

function validToken(value: string): boolean {
  return /^[a-f0-9]{32}$/i.test(value.trim());
}

export async function createTelegramLoginToken(): Promise<string> {
  await ensureTelegramLoginSchema();
  const token = randomBytes(16).toString('hex');
  await query(
    `insert into telegram_login_tokens (token, expires_at)
     values ($1, now() + interval '10 minutes')`,
    [token],
  );
  return token;
}

function cleanTelegramUsername(value?: string | null): string | null {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return cleaned || null;
}

async function nextTelegramUsername(seed: string | null, chatId: string): Promise<string> {
  const numericTail = chatId.replace(/\D/g, '').slice(-8) || 'user';
  const baseRaw =
    seed && seed.length >= 3 ? seed : `tg_${numericTail}`.slice(0, 24);
  const seedBase = baseRaw.slice(0, 20);
  const taken = await query<{ username: string }>(
    `select lower(username) as username from accounts where lower(username) like $1`,
    [`${seedBase}%`],
  );
  const used = new Set(taken.map((row) => row.username));
  let candidate = seedBase;
  for (let attempt = 0; used.has(candidate.toLowerCase()) && attempt < 8; attempt += 1) {
    candidate = `${seedBase.slice(0, 18)}${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return candidate;
}

/**
 * Called by the Telegram webhook when the user taps Start on a login deep link.
 * Finds the linked account for this chat, or creates a new Telegram-only account.
 */
export async function confirmTelegramLogin(
  rawToken: string,
  chatId: string,
  username?: string | null,
): Promise<{ userId: string; isNewAccount: boolean } | null> {
  const token = rawToken.trim().toLowerCase();
  if (!validToken(token)) return null;
  await ensureTelegramLoginSchema();

  const row = await one<{ id: string }>(
    `select id::text as id
       from telegram_login_tokens
      where token = $1 and status = 'pending' and consumed_at is null and expires_at > now()
      limit 1`,
    [token],
  ).catch(() => null);
  if (!row) return null;

  const cleanUsername = cleanTelegramUsername(username);
  const linked = await one<{ id: string }>(
    `select id from accounts where telegram_chat_id = $1 limit 1`,
    [chatId],
  ).catch(() => null);

  let userId = linked?.id ?? null;
  let isNewAccount = false;

  if (!userId) {
    const placeholderEmail = `telegram-${chatId.replace(/[^0-9]/g, '') || chatId.slice(0, 32)}@telegram.local`;
    const existingByEmail = await one<{ id: string }>(
      `select id from accounts where lower(email) = lower($1) limit 1`,
      [placeholderEmail],
    ).catch(() => null);
    if (existingByEmail?.id) {
      userId = existingByEmail.id;
    } else {
      const accountUsername = await nextTelegramUsername(cleanUsername, chatId);
      userId = await createAccount({
        email: placeholderEmail,
        username: accountUsername,
        passwordSet: false,
      });
      isNewAccount = true;
    }
  }

  await query(
    `update accounts
        set telegram_chat_id = $2,
            telegram_username = coalesce($3, telegram_username),
            telegram_verified_at = coalesce(telegram_verified_at, now()),
            phone_verified = true,
            phone_verified_at = coalesce(phone_verified_at, now()),
            updated_at = now()
      where id = $1`,
    [userId, chatId, cleanUsername],
  );

  const confirmed = await query<{ id: string }>(
    `update telegram_login_tokens
        set status = 'confirmed',
            account_id = $2,
            telegram_chat_id = $3,
            telegram_username = $4
      where id = $1 and status = 'pending' and consumed_at is null
      returning id`,
    [row.id, userId, chatId, cleanUsername],
  ).catch(() => []);
  if (!confirmed.length) return null;

  return { userId, isNewAccount };
}

export type TelegramLoginStatus =
  | { status: 'pending' }
  | {
      status: 'approval_required';
      approvalToken: string;
      expiresAt: string;
      deviceLabel: string;
      approverLabel: string | null;
      ip: string;
    }
  | { status: 'completed'; accountId: string; snapshot: Awaited<ReturnType<typeof getWalletSnapshot>> };

/**
 * Called by the browser while it waits for Telegram confirmation. A confirmed
 * token is consumed atomically, then a normal session cookie is issued.
 */
export async function completeTelegramLogin(
  rawToken: string,
  meta: { ip: string; userAgent: string; device?: DeviceInput | null },
): Promise<TelegramLoginStatus> {
  const token = rawToken.trim().toLowerCase();
  if (!validToken(token)) {
    throw new HttpError(400, 'That Telegram sign-in link is invalid.', 'invalid_token');
  }
  await ensureTelegramLoginSchema();

  const row = await one<{
    id: string;
    status: string;
    account_id: string | null;
    consumed_at: string | null;
    expired: boolean;
  }>(
    `select id::text as id, status, account_id, consumed_at, (expires_at <= now()) as expired
       from telegram_login_tokens
      where token = $1
      limit 1`,
    [token],
  ).catch(() => null);

  if (!row || row.consumed_at || row.expired) {
    throw new HttpError(410, 'This Telegram sign-in request expired. Start again.', 'telegram_login_expired');
  }
  if (row.status === 'pending') return { status: 'pending' };
  if (row.status !== 'confirmed' || !row.account_id) {
    throw new HttpError(410, 'This Telegram sign-in request is no longer valid.', 'telegram_login_expired');
  }

  const account = await one<{
    id: string;
    username: string;
    email: string;
    status: string;
    status_reason: string | null;
    status_until: string | null;
    totp_enabled: boolean;
    telegram_username: string | null;
  }>(
    `select id, username, email, status, status_reason, status_until, totp_enabled, telegram_username
       from accounts where id = $1`,
    [row.account_id],
  ).catch(() => null);
  if (!account) {
    throw new HttpError(410, 'This Telegram account could not be found. Start again.', 'telegram_login_expired');
  }

  const statusUntil = account.status_until ? new Date(account.status_until) : null;
  const restrictionExpired = statusUntil ? statusUntil.getTime() <= Date.now() : false;
  if (account.status === 'banned' && !restrictionExpired) {
    throw new HttpError(403, 'This account is banned.', 'account_banned', {
      blocked: true,
      accountStatus: 'banned',
      status: 'banned',
      reason: account.status_reason ?? null,
      statusUntil: statusUntil ? statusUntil.toISOString() : null,
      statusUrl: '/suspended?state=banned',
    });
  }
  if (account.totp_enabled) {
    throw new HttpError(
      403,
      'This account uses authenticator 2FA. Sign in with your password and authenticator code.',
      'totp_required',
    );
  }

  const consumed = await query<{ id: string }>(
    `update telegram_login_tokens
        set status = 'consumed', consumed_at = now()
      where id = $1 and status = 'confirmed' and consumed_at is null
      returning id`,
    [row.id],
  ).catch(() => []);
  if (!consumed.length) {
    throw new HttpError(410, 'This Telegram sign-in request was already used. Start again.', 'telegram_login_expired');
  }

  await assertDeviceAllowed(meta.device);
  await assertNetworkAllowed(meta.ip);

  const normalized = normalizeDevice(meta.device);
  const known = normalized.id
    ? await one(
        `select 1 from sessions
          where account_id = $1 and device_id = $2 and revoked_at is null limit 1`,
        [account.id, normalized.id],
      ).catch(() => null)
    : await one(
        `select 1 from sessions
          where account_id = $1
            and coalesce(user_agent, '') = $2
            and coalesce(ip, '') = $3
            and revoked_at is null
          limit 1`,
        [account.id, meta.userAgent.slice(0, 400), meta.ip],
      ).catch(() => null);

  const approval = await requestLoginApproval({
    accountId: account.id,
    ip: meta.ip,
    userAgent: meta.userAgent,
    device: meta.device,
    totpEnabled: false,
    known: Boolean(known),
  });
  if (approval) {
    return {
      status: 'approval_required',
      approvalToken: approval.approval.token,
      expiresAt: approval.approval.expiresAt.toISOString(),
      deviceLabel: approval.deviceLabel,
      approverLabel: approval.approverLabel,
      ip: approval.ip,
    };
  }

  const session = await createSession(account.id, {
    ip: meta.ip,
    userAgent: meta.userAgent,
    device: meta.device,
  });
  await setSessionCookie(session.token, session.expiresAt);
  await recordDevice(account.id, meta.device, {
    ip: meta.ip,
    userAgent: meta.userAgent,
    strict: true,
    sessionId: session.sessionId,
  }).catch(() => undefined);
  await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [account.id]).catch(
    () => undefined,
  );

  const audit = requestAuditContext(meta.ip, meta.userAgent, meta.device);
  await logAudit(account.id, 'login', {
    ...audit,
    provider: 'telegram',
    telegramUsername: account.telegram_username ?? null,
    newDevice: !known,
    twoFactor: false,
  });
  await notify({
    accountId: account.id,
    type: 'login',
    title: known ? 'Welcome back' : 'New device signed in',
    body: known
      ? `Signed in with Telegram as @${account.telegram_username ?? account.username}.`
      : `Signed in with Telegram as @${account.telegram_username ?? account.username} from a new browser.`,
    url: '/dashboard',
    priority: known ? 'normal' : 'high',
    dedupeKey: `telegram-login:${session.sessionId}`,
    suppressTelegram: true,
  }).catch(() => undefined);

  if (!known) {
    await notify({
      accountId: account.id,
      type: 'system',
      title: `Telegram sign-in confirmed on ${supportSiteName()}`,
      body: 'If this was not you, open Security Center and unlink Telegram right away.',
      url: '/dashboard/security',
      priority: 'high',
      dedupeKey: `telegram-login-security:${session.sessionId}`,
      suppressTelegram: true,
    }).catch(() => undefined);
  }

  const snapshot = await getWalletSnapshot(account.id);
  return { status: 'completed', accountId: account.id, snapshot };
}
