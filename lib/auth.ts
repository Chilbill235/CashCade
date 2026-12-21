import { cache } from 'react';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { one, query, tx } from './db';
import { HttpError } from './api';
import { randomToken, referralCode, sha256 } from './crypto';
import { notify } from './notify';
import { createLoginApproval, loginApprovalContext, notifyApprovalRequest } from './approvals';
import { ensureSecuritySchema } from './security';
import { decryptTotpSecret, verifyBackupCode, verifyTotp } from './totp';
import { verifyEmailCode } from './two-factor-email';
import {
  assertDeviceAllowed,
  assertNetworkAllowed,
  auditDeviceFields,
  isKnownDevice,
  normalizeDevice,
  recordDevice,
  type DeviceInput,
} from './device';
import { queueSecurityEmail } from './account-emails';
import { accountStatusBody, accountStatusCode, assertAccountActive } from './account-status';
import { getMaintenanceSettings, isMaintenanceBypass } from './maintenance';

export const SESSION_COOKIE = 'cashcade_session';
export const SESSION_TTL_DAYS = 30;

export type Account = {
  id: string;
  email: string;
  username: string;
  avatar_seed: string;
  country: string | null;
  status: string;
  status_reason: string | null;
  /** When a temporary ban/freeze lifts itself; null for permanent or active. */
  status_until: string | null;
  /** False for Google-created accounts until they choose a password. */
  password_set: boolean;
  role: 'user' | 'mod' | 'admin' | 'owner';
  referral_code: string;
  referred_by: string | null;
  referral_rewarded: boolean;
  balance_cents: number;
  lifetime_earned_cents: number;
  total_cashed_out_cents: number;
  cashout_count: number;
  xp: number;
  streak_days: number;
  last_reward_at: string | null;
  last_login_at: string | null;
  /** Set by a promo cashout pass; null when no pass is active. */
  cashout_waiver_until: string | null;
  created_at: string;
};

export function accountSelect(alias = 'a'): string {
  return `${alias}.id, ${alias}.email, ${alias}.username, ${alias}.avatar_seed, ${alias}.country,
    ${alias}.status, ${alias}.status_reason, ${alias}.status_until, ${alias}.role,
    -- Read through the row's JSON so a database that has not run the latest
    -- db:push still loads (the option is then absent and defaults to true).
    coalesce(to_jsonb(${alias})->>'password_set', 'true')::boolean as password_set,
    ${alias}.referral_code, ${alias}.referred_by, ${alias}.referral_rewarded,
    ${alias}.balance_cents::float8 as balance_cents,
    ${alias}.lifetime_earned_cents::float8 as lifetime_earned_cents,
    ${alias}.total_cashed_out_cents::float8 as total_cashed_out_cents,
    ${alias}.cashout_count, ${alias}.xp, ${alias}.streak_days,
    ${alias}.last_reward_at, ${alias}.last_login_at, ${alias}.created_at,
    -- JSON read keeps older databases working before the promo migration runs.
    nullif(to_jsonb(${alias})->>'cashout_waiver_until', '') as cashout_waiver_until`;
}

const iso = (value: unknown): string | null => (value ? new Date(value as string).toISOString() : null);

/** Shared audit metadata: IP, user agent, readable label and full device identity. */
export function requestAuditContext(ip: string, userAgentValue: string, device?: DeviceInput | null) {
  return {
    ip,
    userAgent: userAgentValue,
    deviceLabel: deviceLabel(userAgentValue),
    ...auditDeviceFields(device),
  };
}

/** Readable browser/device label from a user agent string, never blank. */
export function deviceLabel(ua: string | null | undefined): string {
  const value = (ua ?? '').trim();
  if (!value) return 'Unknown browser';
  const browser = /Edg\//i.test(value)
    ? 'Edge'
    : /OPR\/|Opera/i.test(value)
      ? 'Opera'
      : /Chrome\//i.test(value) && !/Chromium/i.test(value)
        ? 'Chrome'
        : /Firefox\//i.test(value)
          ? 'Firefox'
          : /Safari\//i.test(value) && /Version\//i.test(value)
            ? 'Safari'
            : /curl\//i.test(value)
              ? 'curl'
              : 'Browser';
  const os = /Windows NT/i.test(value)
    ? 'Windows'
    : /Android/i.test(value)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(value)
        ? 'iOS'
        : /Mac OS X|Macintosh/i.test(value)
          ? 'macOS'
          : /Linux/i.test(value)
            ? 'Linux'
            : 'Unknown OS';
  return `${browser} on ${os}`;
}

export function mapAccount(row: any): Account {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    avatar_seed: row.avatar_seed,
    country: row.country ?? null,
    status: row.status,
    status_reason: row.status_reason ?? null,
    status_until: iso(row.status_until),
    password_set: row.password_set !== false,
    role: (row.role ?? 'user') as Account['role'],
    referral_code: row.referral_code,
    referred_by: row.referred_by ?? null,
    referral_rewarded: Boolean(row.referral_rewarded),
    balance_cents: Number(row.balance_cents ?? 0),
    lifetime_earned_cents: Number(row.lifetime_earned_cents ?? 0),
    total_cashed_out_cents: Number(row.total_cashed_out_cents ?? 0),
    cashout_count: Number(row.cashout_count ?? 0),
    xp: Number(row.xp ?? 0),
    streak_days: Number(row.streak_days ?? 0),
    last_reward_at: iso(row.last_reward_at),
    last_login_at: iso(row.last_login_at),
    cashout_waiver_until: iso(row.cashout_waiver_until),
    created_at: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export async function logAudit(
  accountId: string | null,
  action: string,
  meta: { ip?: string; userAgent?: string; [key: string]: unknown } = {},
) {
  try {
    await query(
      `insert into audit_log (account_id, action, ip, user_agent, meta) values ($1, $2, $3, $4, $5::jsonb)`,
      [accountId, action, meta.ip ?? null, meta.userAgent ?? null, JSON.stringify(meta)],
    );
  } catch (error) {
    console.warn('[audit] failed', error);
  }
}

export async function createAccount(input: {
  email: string;
  username: string;
  password?: string;
  country?: string | null;
  referral?: string | null;
  googleId?: string | null;
  /** Google accounts start false; they set their own password later. */
  passwordSet?: boolean;
}) {
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim();
  const passwordHash = await bcrypt.hash(input.password ?? randomToken(32), 11);
  const code = referralCode();

  return tx(async (client) => {
    let referrerId: string | null = null;
    if (input.referral) {
      const referrer = await client.query(
        `select id from accounts where referral_code = upper($1) limit 1`,
        [input.referral.trim()],
      );
      referrerId = referrer.rows[0]?.id ?? null;
    }

    const inserted = await client.query(
      `insert into accounts (email, username, password_hash, country, referral_code, referred_by, avatar_seed, google_id, password_set)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id`,
      [
        email,
        username,
        passwordHash,
        input.country?.trim() || null,
        code,
        referrerId,
        ['mint', 'plum', 'gold', 'coral'][Math.floor(Math.random() * 4)],
        input.googleId ?? null,
        input.passwordSet ?? true,
      ],
    );
    const id = inserted.rows[0].id as string;
    await client.query(`insert into notification_prefs (account_id) values ($1) on conflict do nothing`, [id]);
    await client.query(
      `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description)
       values ($1, 'bonus', 0, 0, 'Account created')`,
      [id],
    );
    return id;
  }).catch((error: any) => {
    if (error?.code === '23505') {
      if (String(error.constraint ?? '').includes('email')) {
        throw new HttpError(409, 'An account with that email already exists.', 'email_taken');
      }
      throw new HttpError(409, 'That username is already taken.', 'username_taken');
    }
    throw error;
  });
}

/** Usernames are derived from the Google address and de-duplicated with a suffix. */
export async function createGoogleAccount(profile: { sub: string; email: string; name?: string | null }) {
  const email = profile.email.trim().toLowerCase();
  const base = (profile.name || email.split('@')[0] || 'earner')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20) || 'earner';
  const seed = base.length < 3 ? `${base}user`.slice(0, 24) : base;
  const taken = await query<{ username: string }>(
    `select lower(username) as username from accounts where lower(username) like $1`,
    [`${seed}%`],
  );
  const used = new Set(taken.map((row) => row.username));
  let username = seed;
  for (let attempt = 0; used.has(username.toLowerCase()) && attempt < 8; attempt += 1) {
    username = `${seed.slice(0, 18)}${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return createAccount({ email, username, googleId: profile.sub, passwordSet: false });
}

export async function createSession(
  accountId: string,
  meta: { ip: string; userAgent: string; device?: DeviceInput | null },
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000);
  // The session carries the device that opened it from the start. Without this
  // there is a window where a fresh session has no device id and a sign-in
  // approval cannot be addressed to it.
  const device = normalizeDevice(meta.device ?? null);
  const rows = await query<{ id: string }>(
    `insert into sessions (account_id, token_hash, user_agent, ip, device_label, device_id, fingerprint, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id`,
    [
      accountId,
      sha256(token),
      meta.userAgent.slice(0, 400),
      meta.ip,
      deviceLabel(meta.userAgent),
      device.id,
      device.fingerprint,
      expiresAt,
    ],
  ).catch(async (error: any) => {
    // A database that predates the device columns must still be able to sign
    // people in — the device is then attached by the first dashboard heartbeat
    // instead of turning every login into a 500.
    if (error?.code !== '42703') throw error;
    console.warn('[auth] sessions.device_id is missing; run `npm run db:push`', error?.message);
    return query<{ id: string }>(
      `insert into sessions (account_id, token_hash, user_agent, ip, device_label, expires_at)
       values ($1, $2, $3, $4, $5, $6)
       returning id`,
      [accountId, sha256(token), meta.userAgent.slice(0, 400), meta.ip, deviceLabel(meta.userAgent), expiresAt],
    );
  });
  return { token, sessionId: rows[0].id, expiresAt };
}

/**
 * Optional shared parent domain for auth cookies, e.g. `.cashcade.gg`.
 *
 * A dedicated sign-in host (auth.cashcade.gg) can only hand a session to the
 * main site when the cookie is scoped to the parent domain. Browsers refuse a
 * shared domain for public suffixes, so this works on a real domain only — not
 * on `*.vercel.app`, which is on the public suffix list.
 */
export function sessionCookieDomain(): string | undefined {
  const raw = (process.env.SESSION_COOKIE_DOMAIN ?? '').trim();
  if (!raw) return undefined;
  if (!raw.includes('.')) return undefined;
  return raw.startsWith('.') ? raw : `.${raw}`;
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const store = await cookies();
  store.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    domain: sessionCookieDomain(),
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  // Every auth cookie is cleared together: a leftover OAuth/2FA challenge or
  // passkey cookie after sign-out could finish a sign-in that should be dead.
  const names = [
    SESSION_COOKIE,
    'cashcade_google_state',
    'cashcade_google_next',
    'cashcade_google_device',
    'cashcade_google_2fa',
    'cashcade_passkey',
  ];
  for (const name of names) {
    store.set({
      name,
      value: '',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      domain: sessionCookieDomain(),
      // Both forms are set: some browsers and proxies honour Expires but ignore
      // maxAge, and an uncleared cookie is a session that never ends.
      maxAge: 0,
      expires: new Date(0),
    });
  }
}

export type LoginResult =
  | { approvalRequired: false; token: string; expiresAt: Date; accountId: string }
  | {
      approvalRequired: true;
      accountId: string;
      approval: { id: string; token: string; expiresAt: Date };
      /** Device on the same network that will be asked to confirm. */
      approverLabel: string | null;
      deviceLabel: string;
      ip: string;
    };

/**
 * Starts the same-network device approval prompt for a new browser when the
 * account has two-step sign-in enabled. Password sign-ins only: Google,
 * Telegram and passkey sign-ins complete on their own.
 */
export async function requestLoginApproval(input: {
  accountId: string;
  ip: string;
  userAgent: string;
  device?: DeviceInput | null;
  totpEnabled: boolean;
  known: boolean;
}): Promise<{
  approval: { id: string; token: string; expiresAt: Date };
  approverLabel: string | null;
  deviceLabel: string;
  ip: string;
} | null> {
  if (input.totpEnabled || input.known) return null;
  const approvalContext = await loginApprovalContext(input.accountId, input.ip).catch(() => null);
  if (!approvalContext?.required) return null;
  const approval = await createLoginApproval({
    accountId: input.accountId,
    ip: input.ip,
    userAgent: input.userAgent,
    label: deviceLabel(input.userAgent),
    device: input.device,
  }).catch((error) => {
    console.warn('[auth] sign-in approval unavailable', error);
    return null;
  });
  if (!approval) return null;
  await logAudit(input.accountId, 'login_approval_requested', {
    ...requestAuditContext(input.ip, input.userAgent, input.device),
    approvalId: approval.id,
  });
  await notifyApprovalRequest({
    accountId: input.accountId,
    approvalId: approval.id,
    token: approval.token,
    label: deviceLabel(input.userAgent),
    deviceIds: approvalContext.approverDeviceIds,
    excludeDeviceId: normalizeDevice(input.device).id,
    excludeUserAgent: input.userAgent.slice(0, 400),
  });
  return {
    approval,
    approverLabel: approvalContext.approverLabel,
    deviceLabel: deviceLabel(input.userAgent),
    ip: input.ip,
  };
}

export async function loginAccount(input: {
  email: string;
  password: string;
  totp?: string;
  ip: string;
  userAgent: string;
  device?: DeviceInput | null;
}): Promise<LoginResult> {
  await ensureSecuritySchema();
  const row = await one<any>(
    `select id, password_hash, google_id, password_set, status, status_reason, status_until,
            totp_enabled, totp_secret, totp_backup_codes
       from accounts where lower(email) = lower($1)`,
    [input.email.trim()],
  );
  const auditBase = requestAuditContext(input.ip, input.userAgent, input.device);
  const valid = row ? await bcrypt.compare(input.password, row.password_hash) : false;
  if (!row || !valid) {
    await logAudit(null, 'login_failed', { ...auditBase, email: input.email });
    // A Google sign-up has no password to guess: point them at the right button
    // instead of "email or password is incorrect".
    if (row?.google_id) {
      throw new HttpError(
        401,
        row.password_set
          ? 'That password did not match. This account also uses Google sign-in — try Continue with Google.'
          : 'This account was created with Google and has no password yet. Use Continue with Google, then set a password from your dashboard.',
        'google_account',
      );
    }
    throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
  }
  const restrictionExpired =
    row.status !== 'active' && row.status_until && new Date(row.status_until).getTime() <= Date.now();
  if ((row.status === 'banned' || row.status === 'suspended') && !restrictionExpired) {
    await logAudit(row.id, 'login_blocked', { ...auditBase, status: row.status });
    const lift = row.status_until ? ` It lifts automatically on ${new Date(row.status_until).toISOString().slice(0, 16).replace('T', ' ')} UTC.` : '';
    const label = row.status === 'suspended' ? 'suspended' : 'banned';
    const body = accountStatusBody(row.status, row.status_reason ?? null);
    throw new HttpError(
      403,
      `This account is ${label}.${lift} Contact support if you believe this is a mistake.`,
      accountStatusCode(row.status),
      {
        blocked: true,
        accountStatus: row.status,
        status: row.status,
        reason: row.status_reason ?? null,
        statusUntil: row.status_until ? new Date(row.status_until).toISOString() : null,
        statusUrl: body.statusUrl,
        appealUrl: body.appealUrl,
      },
    );
  }
  if (restrictionExpired) await releaseExpiredRestriction(row.id);

  // Authenticator 2FA (TOTP) or a one-time backup code is required after the
  // password check. The client receives twoFactorRequired and shows the code field.
  if (row.totp_enabled) {
    const code = (input.totp ?? '').trim();
    if (!code) {
      throw new HttpError(
        401,
        'Enter the 6-digit code from your authenticator app, your password, or request an email code.',
        'totp_required',
        { twoFactorRequired: true },
      );
    }
    const secret = decryptTotpSecret(row.totp_secret);
    let valid = Boolean(secret && verifyTotp(secret, code));
    if (!valid) {
      let codes: unknown = row.totp_backup_codes ?? [];
      if (typeof codes === 'string') {
        try {
          codes = JSON.parse(codes);
        } catch {
          codes = [];
        }
      }
      const hashes = Array.isArray(codes) ? codes.map(String) : [];
      const backupIndex = verifyBackupCode(code, hashes);
      if (backupIndex >= 0) {
        const remaining = hashes.filter((_, index) => index !== backupIndex);
        // Consume atomically: a concurrent second request with the same
        // backup code must not also succeed after the first one removed it.
        const consumed = await query<{ id: string }>(
          `update accounts
              set totp_backup_codes = $2::jsonb, updated_at = now()
            where id = $1 and (totp_backup_codes::jsonb ->> $3::int) = $4
            returning id`,
          [row.id, JSON.stringify(remaining), backupIndex, hashes[backupIndex]],
        );
        if (consumed.length) {
          valid = true;
          await logAudit(row.id, 'login_backup_code_used', { ...auditBase, remaining: remaining.length });
        }
      }
    }
    if (!valid) {
      const emailCodeOk = await verifyEmailCode(row.id, code).catch(() => false);
      if (emailCodeOk) {
        valid = true;
        await logAudit(row.id, 'login_email_code_used', { ...auditBase });
      }
    }
    // The account password is an accepted standalone 2FA fallback, typed again
    // on the code screen.
    if (!valid && code.length >= 6) {
      const passwordOk = await bcrypt.compare(code, row.password_hash).catch(() => false);
      if (passwordOk) {
        valid = true;
        await logAudit(row.id, 'login_password_fallback_used', { ...auditBase });
      }
    }
    if (!valid) {
      await logAudit(row.id, 'login_2fa_failed', { ...auditBase });
      throw new HttpError(
        401,
        'That code is not valid. Try the next authenticator code, an emailed code, a backup code or your password.',
        'invalid_totp',
        { twoFactorRequired: true },
      );
    }
  }

  await assertDeviceAllowed(input.device);
  await assertNetworkAllowed(input.ip);

  // "Known" means this exact browser/profile has signed in before. Matching on
  // user agent and IP alone treated every incognito window on the same wifi as
  // the same device, which silently skipped the approval gate; the device id
  // from the client is what actually identifies a browser. It falls back to
  // user agent + IP for clients that cannot send one.
  const device = normalizeDevice(input.device);
  // Recognised means this browser profile has signed into this account before.
  // Device profiles keep that memory across sign-out and session expiry, so a
  // known device never gets a false "new device" alert or email.
  const known = await isKnownDevice(row.id, input.device, {
    userAgent: input.userAgent,
    ip: input.ip,
  }).catch(() => false);

  // A new device must be confirmed by a device that is already signed in from
  // the same network right now. This only kicks in for that concurrent
  // same-network case, so a user can never be locked out of their own account
  // by signing in from somewhere their other devices are not.
  // 2FA accounts never use the device-approval popup: the valid TOTP/backup
  // code above already proved possession on this device, so sign in directly.
  const approvalContext =
    row.totp_enabled || known
      ? ({ required: false, approverLabel: null, approverDeviceIds: [] } as const)
      : await loginApprovalContext(row.id, input.ip).catch(() => null);

  if (!row.totp_enabled && !known && approvalContext?.required) {
    // If the approval table or push delivery is unavailable, fall through to a
    // normal sign-in rather than blocking a legitimate login.
    const approval = await createLoginApproval({
      accountId: row.id,
      ip: input.ip,
      userAgent: input.userAgent,
      label: deviceLabel(input.userAgent),
      device: input.device,
    }).catch((error) => {
      console.warn('[auth] sign-in approval unavailable', error);
      return null;
    });

    if (approval) {
      await logAudit(row.id, 'login_approval_requested', {
        ...auditBase,
        approvalId: approval.id,
      });

      // Delivered as a dialog to the signed-in devices on this network, or as
      // a push when they are away — never as a notification-row entry.
      await notifyApprovalRequest({
        accountId: row.id,
        approvalId: approval.id,
        token: approval.token,
        label: deviceLabel(input.userAgent),
        deviceIds: approvalContext.approverDeviceIds,
        excludeDeviceId: device.id,
        excludeUserAgent: input.userAgent.slice(0, 400),
      });

      return {
        approvalRequired: true,
        accountId: row.id,
        approval,
        approverLabel: approvalContext.approverLabel,
        deviceLabel: deviceLabel(input.userAgent),
        ip: input.ip,
      };
    }
  }

  const session = await createSession(row.id, { ip: input.ip, userAgent: input.userAgent, device: input.device });
  // This browser is signed in now, so any approval prompt it left behind is
  // stale. Left alone, those prompts kept offering Approve/Deny for a sign-in
  // that had already completed.
  await query(
    `update login_approvals
        set status = 'cancelled', resolved_at = now()
      where account_id = $1
        and status = 'pending'
        and coalesce(ip, '') = coalesce($2, '')
        and coalesce(user_agent, '') = coalesce($3, '')`,
    [row.id, input.ip, input.userAgent.slice(0, 400)],
  ).catch(() => undefined);
  await recordDevice(row.id, input.device, {
    ip: input.ip,
    userAgent: input.userAgent,
    strict: true,
    sessionId: session.sessionId,
  });
  await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [row.id]);
  await logAudit(row.id, 'login', {
    ...auditBase,
    newDevice: !known,
    twoFactor: Boolean(row.totp_enabled),
  });

  if (!known) {
    await notify({
      accountId: row.id,
      type: 'login',
      title: 'New device signed in',
      body: `${deviceLabel(input.userAgent)} · ${input.ip}. If this wasn't you, revoke the session in Settings → Security.`,
      url: '/dashboard/settings?tab=security',
      priority: 'high',
      dedupeKey: `login:${sha256(`${input.userAgent}${input.ip}`).slice(0, 24)}:${new Date().toISOString().slice(0, 13)}`,
      // The device that just signed in does not need to be told it did.
      excludeDeviceId: device.id,
    });
    // Security email includes the full device identity (UUID, fingerprint hash,
    // platform, timezone, IP) so the owner can recognise or reject the sign-in.
    const frozen = normalizeDevice(input.device);
    void queueSecurityEmail({
      accountId: row.id,
      title: 'New device signed in to Cashcade',
      message: `A new device signed in to your account${row.totp_enabled ? ' with 2FA' : ''}. If this was not you, change your password and sign out all sessions.`,
      path: '/dashboard/security',
      details: [
        { label: 'Device', value: deviceLabel(input.userAgent) },
        { label: 'Device UUID', value: frozen.id ?? 'not provided' },
        { label: 'Fingerprint', value: frozen.fingerprint ? frozen.fingerprint.slice(0, 24) + '…' : 'not provided' },
        { label: 'Platform', value: frozen.platform ?? 'unknown' },
        { label: 'Timezone', value: frozen.timezone ?? 'unknown' },
        { label: 'Language', value: frozen.language ?? 'unknown' },
        { label: 'Screen', value: frozen.screen ?? 'unknown' },
        { label: 'IP address', value: input.ip },
        { label: 'Time', value: new Date().toUTCString() },
      ],
    }).catch(() => undefined);
  }
  // Recognised devices sign in quietly: no login toast, push or email.

  return { approvalRequired: false, token: session.token, expiresAt: session.expiresAt, accountId: row.id };
}

/** Session id behind the current cookie, used to attribute sign-in approvals. */
/**
 * The current session's identity details, used to decide which browser may see
 * a sign-in approval prompt. Same-network devices are the only ones that were
 * never part of the request, so everything else is filtered out server-side.
 */
export async function getCurrentSessionMeta(): Promise<{
  id: string;
  deviceId: string | null;
  ip: string | null;
} | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await one<{ id: string; device_id: string | null; ip: string | null }>(
    `select id, device_id, ip from sessions where token_hash = $1 and revoked_at is null`,
    [sha256(token)],
  );
  return row ? { id: row.id, deviceId: row.device_id, ip: row.ip } : null;
}

export async function getCurrentSessionId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await one<{ id: string }>(`select id from sessions where token_hash = $1`, [sha256(token)]);
  return row?.id ?? null;
}

export const getSessionAccount = cache(async (): Promise<Account | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = sha256(token);
  const row = await one<any>(
    `select s.id as session_id, ${accountSelect('a')}
       from sessions s
       join accounts a on a.id = s.account_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
        -- A blocked device must lose its session outright, not bounce between
        -- "signed in" and "blocked" depending on which check runs first.
        and not exists (
          select 1 from device_bans b
           where (b.expires_at is null or b.expires_at > now())
             and ((s.device_id is not null and b.device_id = s.device_id)
                  or (s.fingerprint is not null and b.fingerprint = s.fingerprint))
        )
        and not exists (
          select 1 from ip_bans b
           where b.ip = s.ip and (b.expires_at is null or b.expires_at > now())
        )
      limit 1`,
    [tokenHash],
  );
  if (!row) return null;
  query(
    `update sessions set last_seen_at = now()
      where id = $1 and last_seen_at < now() - interval '3 minutes'`,
    [row.session_id],
  ).catch(() => undefined);

  const account = mapAccount(row);
  // A temporary ban or freeze lifts on its own. Normalising here means every
  // page and API route sees the account as active the moment it expires, even
  // if no cron ran.
  if (
    account.status !== 'active' &&
    account.status_until &&
    Date.parse(account.status_until) <= Date.now()
  ) {
    void releaseExpiredRestriction(account.id);
    account.status = 'active';
    account.status_reason = null;
    account.status_until = null;
  }
  return account;
});

/**
 * Lifts a ban or freeze whose `status_until` has passed. Fire-and-forget is
 * fine for callers: the normalised read already treats the account as active.
 */
export async function releaseExpiredRestriction(accountId: string): Promise<void> {
  await query(
    `update accounts
        set status = 'active', status_reason = null, status_until = null, updated_at = now()
      where id = $1 and status <> 'active' and status_until is not null and status_until <= now()`,
    [accountId],
  ).catch((error) => console.warn('[auth] restriction expiry failed', error));
}

export async function requireAccount(): Promise<Account> {
  const account = await getSessionAccount();
  if (!account) {
    throw new HttpError(401, 'Please sign in to continue.', 'unauthenticated');
  }
  // Banned sessions are rejected with the same rich body the tracking/credit
  // routes return, so an API client always sees `blocked`, `accountStatus` and
  // the reason instead of a bare 403. Frozen accounts can still read their
  // dashboard; write routes reject them through `assertNotFrozen`.
  if (account.status === 'banned' || account.status === 'suspended') {
    const banned = account.status === 'banned';
    throw new HttpError(
      403,
      banned
        ? 'This account is banned. Tracking links, offer credits and payouts are disabled.'
        : 'This account is suspended. Sign-in and earning are paused until staff restore it.',
      accountStatusCode(account.status),
      accountStatusBody(account.status, account.status_reason),
    );
  }
  // Server-wide maintenance blocks every account API for regular users and
  // junior moderators. Owners and senior moderators keep access so they can
  // turn maintenance off or check the site.
  const maintenance = await getMaintenanceSettings();
  if (maintenance.enabled && !(await isMaintenanceBypass(account, maintenance))) {
    throw new HttpError(503, maintenance.message, 'maintenance', {
      maintenance: true,
      title: maintenance.title,
      endsAt: maintenance.endsAt,
    });
  }
  return account;
}

/**
 * Frozen accounts can read their dashboard but cannot earn, track or cash out.
 * Banned accounts are rejected earlier by `requireAccount`, but the shared gate
 * re-checks both so no route can drift out of sync.
 */
export function assertNotFrozen(account: Account) {
  assertAccountActive(account);
}

export function canModerate(account: Pick<Account, 'role'> | null | undefined) {
  return account?.role === 'owner' || account?.role === 'admin' || account?.role === 'mod';
}

/** Owner and admin accounts can promote/demote users and mods and change site settings. */
export function canAdminister(account: Pick<Account, 'role'> | null | undefined) {
  return account?.role === 'owner' || account?.role === 'admin';
}

export function isAdminRole(role: string | null | undefined) {
  return role === 'owner' || role === 'admin';
}

export async function requireModerator(): Promise<Account> {
  const account = await requireAccount();
  if (!canModerate(account)) {
    throw new HttpError(403, 'You do not have access to the staff console.', 'forbidden');
  }
  return account;
}

export async function requireOwner(): Promise<Account> {
  const account = await requireAccount();
  if (account.role !== 'owner') {
    throw new HttpError(403, 'Owner access required.', 'forbidden');
  }
  return account;
}

export async function requireOwnerOrAdmin(): Promise<Account> {
  const account = await requireAccount();
  if (!isAdminRole(account.role)) {
    throw new HttpError(403, 'Owner or admin access required.', 'forbidden');
  }
  return account;
}

/**
 * Deletes session rows outright instead of flagging `revoked_at`.
 *
 * A flagged row still sits in Neon and keeps a device listed as a session, which
 * is why "revoke" looked like it did nothing. Everything tied to each deleted
 * session — its device's push subscriptions — is removed in the same call, so a
 * signed-out browser stops receiving offers, payout alerts and sign-in prompts.
 * Pending sign-in approvals that pointed at the session are handled by the
 * `on delete set null` foreign key.
 *
 * Pass `exceptTokenHash` to sign out every other device, or `sessionId` to end
 * one specific session.
 */
export async function deleteSessions(
  accountId: string,
  options: { exceptTokenHash?: string | null; sessionId?: string | null } = {},
): Promise<{ deleted: number; deviceIds: string[] }> {
  const rows = await query<{ device_id: string | null }>(
    `delete from sessions
      where account_id = $1
        and ($2::text is null or token_hash <> $2)
        and ($3::uuid is null or id = $3)
      returning device_id`,
    [accountId, options.exceptTokenHash ?? null, options.sessionId ?? null],
  );
  const deviceIds = Array.from(
    new Set(rows.map((row) => row.device_id).filter((id): id is string => Boolean(id))),
  );
  if (deviceIds.length) {
    await query(
      `delete from push_subscriptions where account_id = $1 and device_id = any($2::text[])`,
      [accountId, deviceIds],
    ).catch(() => undefined);
  }
  return { deleted: rows.length, deviceIds };
}

/**
 * Ends this browser's session for real: the row is deleted from Postgres (not
 * just flagged), the device's push subscription is dropped so a signed-out
 * browser stops receiving offers, payout alerts and sign-in approvals, and the
 * cookie is cleared even when the database call fails. A flaky connection must
 * never leave a usable session behind.
 */
export async function revokeCurrentSession(): Promise<{
  revoked: boolean;
  accountId: string | null;
  deviceId: string | null;
}> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  let accountId: string | null = null;
  let deviceId: string | null = null;
  let revoked = false;

  if (token) {
    const tokenHash = sha256(token);
    try {
      const row = await one<{
        id: string;
        account_id: string;
        device_id: string | null;
        ip: string | null;
        user_agent: string | null;
      }>(
        `select id, account_id, device_id, ip, user_agent from sessions where token_hash = $1`,
        [tokenHash],
      );
      if (row) {
        accountId = row.account_id;
        deviceId = row.device_id;
        await query(`delete from sessions where id = $1`, [row.id]);
        revoked = true;
        // Drop the device pairing data: push subscription and any pending
        // sign-in approval prompt this browser left behind.
        if (deviceId) {
          await query(`delete from push_subscriptions where account_id = $1 and device_id = $2`, [
            row.account_id,
            deviceId,
          ]).catch(() => undefined);
        }
        await query(
          `update login_approvals
              set status = 'cancelled', resolved_at = now()
            where account_id = $1 and status = 'pending'
              and coalesce(ip, '') = coalesce($2, '')
              and coalesce(user_agent, '') = coalesce($3, '')`,
          [row.account_id, row.ip ?? '', row.user_agent ?? ''],
        ).catch(() => undefined);
        // The audit log is the record that survives the delete.
        await logAudit(row.account_id, 'logout', { deviceId });
      }
    } catch (error) {
      console.warn('[auth] session delete failed, falling back to revoke', error);
      await query(`update sessions set revoked_at = now() where token_hash = $1`, [tokenHash]).catch(
        () => undefined,
      );
    }
  }

  await clearSessionCookie();
  return { revoked, accountId, deviceId };
}

/**
 * First password for a Google-created account. No current password exists, so
 * this only works while the account has never set one — it cannot be used to
 * overwrite a real password.
 */
export async function setInitialPassword(accountId: string, nextPassword: string) {
  const row = await one<{ password_set: boolean }>(`select password_set from accounts where id = $1`, [accountId]);
  if (!row) throw new HttpError(404, 'Account not found.', 'not_found');
  if (row.password_set) {
    throw new HttpError(
      400,
      'This account already has a password. Change it with your current password.',
      'password_already_set',
    );
  }
  const hash = await bcrypt.hash(nextPassword, 11);
  await query(
    `update accounts set password_hash = $2, password_set = true, updated_at = now()
      where id = $1 and password_set = false`,
    [accountId, hash],
  );
}

export async function changePassword(accountId: string, currentPassword: string, nextPassword: string) {
  const row = await one<{ password_hash: string }>(`select password_hash from accounts where id = $1`, [accountId]);
  if (!row) throw new HttpError(404, 'Account not found.', 'not_found');
  const valid = await bcrypt.compare(currentPassword, row.password_hash);
  if (!valid) throw new HttpError(400, 'Your current password is incorrect.', 'bad_password');
  const hash = await bcrypt.hash(nextPassword, 11);
  await query(`update accounts set password_hash = $2, password_set = true, updated_at = now() where id = $1`, [
    accountId,
    hash,
  ]);
  await deleteSessions(accountId);
  await notify({
    accountId,
    type: 'login',
    title: 'Password changed',
    body: 'Your password was updated and all other sessions were signed out.',
    url: '/dashboard/settings?tab=security',
    priority: 'high',
  });
}
