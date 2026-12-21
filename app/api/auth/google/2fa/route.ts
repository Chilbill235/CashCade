import { z } from 'zod';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { one, query } from '@/lib/db';
import { readPayload } from '@/lib/crypto';
import { GOOGLE_2FA_COOKIE } from '@/lib/google';
import {
  createSession,
  deviceLabel,
  logAudit,
  releaseExpiredRestriction,
  requestAuditContext,
  sessionCookieDomain,
  setSessionCookie,
} from '@/lib/auth';
import { decryptTotpSecret, verifyBackupCode, verifyTotp } from '@/lib/totp';
import { verifyEmailCode } from '@/lib/two-factor-email';
import { assertDeviceAllowed, assertNetworkAllowed, recordDevice, type DeviceInput } from '@/lib/device';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot } from '@/lib/wallet';
import { notify } from '@/lib/notify';
import { queueSecurityEmail } from '@/lib/account-emails';

export const dynamic = 'force-dynamic';

type GoogleTwoFactorChallenge = {
  kind?: string;
  accountId?: string;
  next?: string;
  email?: string;
  device?: unknown;
};

const schema = z.object({
  code: z.string().trim().min(6).max(200),
});

async function clearChallengeCookie() {
  const store = await cookies();
  store.set({
    name: GOOGLE_2FA_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    domain: sessionCookieDomain(),
    maxAge: 0,
    expires: new Date(0),
  });
}

function safeNext(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard';
}

/** The signed challenge carries the device captured before the OAuth hop. */
function challengeDevice(value: unknown): DeviceInput | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const text = (key: string, max: number) =>
    typeof raw[key] === 'string' && raw[key].trim() ? raw[key].trim().slice(0, max) : undefined;
  const device: DeviceInput = {
    id: text('id', 80),
    fingerprint: text('fingerprint', 500),
    platform: text('platform', 80),
    timezone: text('timezone', 80),
    language: text('language', 40),
    screen: text('screen', 40),
    touch: raw.touch === true,
    memory: typeof raw.memory === 'number' && Number.isFinite(raw.memory) ? raw.memory : undefined,
  };
  return Object.values(device).some((item) => item !== undefined) ? device : null;
}

/**
 * Finish a Google sign-in that was held for authenticator verification.
 *
 * The callback only stores a signed, HttpOnly challenge after Google proves the
 * email. This route verifies the current TOTP or a one-time backup code, then
 * creates the session exactly like a normal sign-in. A Google login can never
 * skip 2FA, and a failed code never creates a session.
 */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await rateLimit(`google-2fa:${ip}`, 12, 600);

    const store = await cookies();
    const challenge = readPayload<GoogleTwoFactorChallenge>(store.get(GOOGLE_2FA_COOKIE)?.value ?? '');
    if (!challenge || challenge.kind !== 'google_2fa' || !challenge.accountId) {
      throw new HttpError(401, 'Your Google sign-in expired. Start again.', 'google_2fa_expired');
    }

    const body = schema.parse(await readJson(req));
    const row = await one<{
      id: string;
      email: string;
      username: string;
      status: string;
      status_reason: string | null;
      status_until: string | null;
      totp_enabled: boolean | null;
      totp_secret: string | null;
      totp_backup_codes: unknown;
      password_hash: string | null;
      password_set: boolean;
    }>(
      `select id, email, username, status, status_reason, status_until,
              coalesce((to_jsonb(accounts)->>'totp_enabled')::boolean, false) as totp_enabled,
              coalesce((to_jsonb(accounts)->>'password_set')::boolean, true) as password_set,
              password_hash, totp_secret, totp_backup_codes
         from accounts where id = $1 limit 1`,
      [challenge.accountId],
    );
    if (!row) {
      await clearChallengeCookie();
      throw new HttpError(401, 'This account is no longer available. Start again.', 'google_2fa_expired');
    }

    const restrictionExpired =
      row.status !== 'active' && row.status_until && new Date(row.status_until).getTime() <= Date.now();
    if (restrictionExpired) await releaseExpiredRestriction(row.id);
    if ((row.status === 'banned' || row.status === 'suspended') && !restrictionExpired) {
      await clearChallengeCookie();
      const banned = row.status === 'banned';
      throw new HttpError(
        403,
        banned
          ? 'This account is banned. Contact support if you believe this is a mistake.'
          : 'This account is suspended. Contact support if you believe this is a mistake.',
        banned ? 'account_banned' : 'account_suspended',
        {
          blocked: true,
          accountStatus: row.status,
          status: row.status,
          reason: row.status_reason ?? null,
          statusUntil: row.status_until ? new Date(row.status_until).toISOString() : null,
          statusUrl: `/suspended?state=${banned ? 'banned' : 'suspended'}`,
        },
      );
    }
    if (!row.totp_enabled) {
      await clearChallengeCookie();
      throw new HttpError(401, 'Two-step verification is no longer active. Start sign-in again.', 'totp_not_required');
    }

    const device: DeviceInput = challengeDevice(challenge.device) ?? {};
    const code = body.code.trim();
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
        const consumed = await query<{ id: string }>(
          `update accounts
              set totp_backup_codes = $2::jsonb, updated_at = now()
            where id = $1 and (totp_backup_codes::jsonb ->> $3::int) = $4
            returning id`,
          [row.id, JSON.stringify(remaining), backupIndex, hashes[backupIndex]],
        );
        if (consumed.length) {
          valid = true;
          await logAudit(row.id, 'login_google_backup_code_used', {
            ...requestAuditContext(ip, ua, device),
            remaining: remaining.length,
          });
        }
      }
    }
    if (!valid) {
      const emailCodeOk = await verifyEmailCode(row.id, code).catch(() => false);
      if (emailCodeOk) {
        valid = true;
        await logAudit(row.id, 'login_google_email_code_used', requestAuditContext(ip, ua, device));
      }
    }
    // The account password is an accepted standalone 2FA fallback, typed again
    // on the code screen. Google-only accounts without a password cannot use it.
    if (!valid && row.password_set && row.password_hash && code.length >= 6) {
      const passwordOk = await bcrypt.compare(code, row.password_hash).catch(() => false);
      if (passwordOk) {
        valid = true;
        await logAudit(row.id, 'login_google_password_fallback_used', requestAuditContext(ip, ua, device));
      }
    }
    if (!valid) {
      await logAudit(row.id, 'login_google_2fa_failed', requestAuditContext(ip, ua, device));
      throw new HttpError(
        401,
        'That code is not valid. Try the next authenticator code, an emailed code, a backup code or your password.',
        'invalid_totp',
        { twoFactorRequired: true },
      );
    }

    await assertDeviceAllowed(device);
    await assertNetworkAllowed(ip);

    const known = device.id
      ? await one(
          `select 1 from sessions
            where account_id = $1 and device_id = $2 and revoked_at is null limit 1`,
          [row.id, device.id],
        )
      : await one(
          `select 1 from sessions
            where account_id = $1 and coalesce(user_agent, '') = $2 and coalesce(ip, '') = $3 and revoked_at is null
            limit 1`,
          [row.id, ua.slice(0, 400), ip],
        );

    const session = await createSession(row.id, { ip, userAgent: ua, device });
    await query(
      `update login_approvals
          set status = 'cancelled', resolved_at = now()
        where account_id = $1 and status = 'pending'
          and coalesce(ip, '') = coalesce($2, '')
          and coalesce(user_agent, '') = coalesce($3, '')`,
      [row.id, ip, ua.slice(0, 400)],
    ).catch(() => undefined);
    await recordDevice(row.id, device, {
      ip,
      userAgent: ua,
      strict: true,
      sessionId: session.sessionId,
    });
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [row.id]);
    await logAudit(row.id, 'login_google', {
      ...requestAuditContext(ip, ua, device),
      google: true,
      twoFactor: true,
      newDevice: !known,
    });

    await setSessionCookie(session.token, session.expiresAt);
    await clearChallengeCookie();

    if (!known) {
      await notify({
        accountId: row.id,
        type: 'login',
        title: 'New device signed in',
        body: `${deviceLabel(ua)} · ${ip}. If this wasn't you, revoke the session in Settings → Security.`,
        url: '/dashboard/settings?tab=security',
        priority: 'high',
        dedupeKey: `google-login:${new Date().toISOString().slice(0, 13)}:${session.sessionId}`,
        excludeDeviceId: device.id,
      }).catch(() => undefined);
      void queueSecurityEmail({
        accountId: row.id,
        title: 'New device signed in to Cashcade with Google',
        message: 'A new device signed in to your account with Google and your authenticator code. If this was not you, sign out all sessions and review your security settings.',
        path: '/dashboard/security',
        details: [
          { label: 'Device', value: deviceLabel(ua) },
          { label: 'Device UUID', value: device.id ?? 'not provided' },
          { label: 'Platform', value: device.platform ?? 'unknown' },
          { label: 'Timezone', value: device.timezone ?? 'unknown' },
          { label: 'IP address', value: ip },
          { label: 'Time', value: new Date().toUTCString() },
        ],
      }).catch(() => undefined);
    } else {
      await notify({
        accountId: row.id,
        type: 'login',
        title: 'Welcome back',
        body: `Signed in with Google and 2FA from ${deviceLabel(ua)}.`,
        url: '/dashboard',
        dedupeKey: `google-login-ok:${new Date().toISOString().slice(0, 13)}:${session.sessionId}`,
      }).catch(() => undefined);
    }

    const snapshot = await getWalletSnapshot(row.id).catch(() => null);
    return ok({ ok: true, next: safeNext(challenge.next), snapshot });
  });
}

/** Cancel the pending Google 2FA challenge and return to the normal login. */
export async function DELETE(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await clearChallengeCookie();
    return ok({ ok: true });
  });
}
