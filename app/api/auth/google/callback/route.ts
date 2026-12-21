import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { one, query } from '@/lib/db';
import { signPayload } from '@/lib/crypto';
import {
  createGoogleAccount,
  createSession,
  deviceLabel,
  logAudit,
  releaseExpiredRestriction,
  requestAuditContext,
  sessionCookieDomain,
  setSessionCookie,
  type Account,
} from '@/lib/auth';
import { queueSecurityEmail } from '@/lib/account-emails';
import { clientIp, userAgent, HttpError } from '@/lib/api';
import { notify } from '@/lib/notify';
import {
  GOOGLE_2FA_COOKIE,
  GOOGLE_DEVICE_COOKIE,
  GOOGLE_NEXT_COOKIE,
  GOOGLE_STATE_COOKIE,
  exchangeGoogleCode,
  fetchGoogleProfile,
  googleConfigured,
} from '@/lib/google';
import { assertIpAllowed } from '@/lib/moderation';
import { assertDeviceAllowed, assertNetworkAllowed, isKnownDevice, recordDevice, type DeviceInput } from '@/lib/device';

export const dynamic = 'force-dynamic';

function failRedirect(req: NextRequest, code: string) {
  const url = new URL('/login', req.url);
  url.searchParams.set('error', code);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  if (!googleConfigured()) return failRedirect(req, 'google_unavailable');

  const store = await cookies();
  const expectedState = store.get(GOOGLE_STATE_COOKIE)?.value;
  const nextPath = store.get(GOOGLE_NEXT_COOKIE)?.value ?? '/dashboard';
  const deviceCookie = store.get(GOOGLE_DEVICE_COOKIE)?.value;
  store.delete(GOOGLE_STATE_COOKIE);
  store.delete(GOOGLE_NEXT_COOKIE);
  store.delete(GOOGLE_DEVICE_COOKIE);

  let device: DeviceInput | null = null;
  try {
    const parsed = deviceCookie
      ? (JSON.parse(deviceCookie) as Record<string, unknown>)
      : null;
    if (parsed && typeof parsed.id === 'string' && parsed.id) {
      device = {
        id: parsed.id,
        fingerprint: typeof parsed.fingerprint === 'string' ? parsed.fingerprint : undefined,
        platform: typeof parsed.platform === 'string' ? parsed.platform.slice(0, 80) : undefined,
        timezone: typeof parsed.timezone === 'string' ? parsed.timezone.slice(0, 80) : undefined,
        language: typeof parsed.language === 'string' ? parsed.language.slice(0, 40) : undefined,
        screen: typeof parsed.screen === 'string' ? parsed.screen.slice(0, 40) : undefined,
        touch: parsed.touch === true,
        memory: typeof parsed.memory === 'number' && Number.isFinite(parsed.memory) ? parsed.memory : undefined,
      };
    }
  } catch {
    device = null;
  }

  const params = req.nextUrl.searchParams;
  if (params.get('error')) return failRedirect(req, 'google_cancelled');

  const state = params.get('state');
  const code = params.get('code');
  if (!state || !code || !expectedState || state !== expectedState) {
    return failRedirect(req, 'google_state');
  }

  const ip = clientIp(req);
  const ua = userAgent(req);

  try {
    await assertIpAllowed(ip);
    await assertNetworkAllowed(ip);
    const tokens = await exchangeGoogleCode(code);
    if (!tokens.access_token) return failRedirect(req, 'google_failed');
    const profile = await fetchGoogleProfile(tokens.access_token);
    if (!profile.email_verified) return failRedirect(req, 'google_unverified');

    // The device gate runs for new and existing accounts alike: a banned
    // browser must not be able to create a fresh account through Google.
    await assertDeviceAllowed(device);

    type GoogleAccountRow = {
      id: string;
      status: string;
      status_reason: string | null;
      status_until: string | null;
      role: Account['role'];
      totp_enabled: boolean | null;
      google_id: string | null;
    };
    const accountColumns = `id, status, status_reason, status_until, role, google_id,
              coalesce((to_jsonb(accounts)->>'totp_enabled')::boolean, false) as totp_enabled`;
    const [byGoogle, byEmail] = await Promise.all([
      one<GoogleAccountRow>(`select ${accountColumns} from accounts where google_id = $1 limit 1`, [profile.sub]),
      one<GoogleAccountRow>(
        `select ${accountColumns} from accounts where lower(email) = lower($1) limit 1`,
        [profile.email],
      ),
    ]);
    // Strict linking: one Google account can only ever belong to one Cashcade
    // account, and an account linked to a different Google account stays with
    // that account instead of being silently re-linked.
    if (byGoogle && byEmail && byGoogle.id !== byEmail.id) {
      return failRedirect(req, 'google_conflict');
    }
    if (!byGoogle && byEmail?.google_id && byEmail.google_id !== profile.sub) {
      return failRedirect(req, 'google_linked_other');
    }
    const existing = byGoogle ?? byEmail ?? null;

    if (existing) {
      const restrictionExpired =
        existing.status !== 'active' &&
        existing.status_until &&
        new Date(existing.status_until).getTime() <= Date.now();
      if (restrictionExpired) await releaseExpiredRestriction(existing.id);
      if ((existing.status === 'banned' || existing.status === 'suspended') && !restrictionExpired) {
        const suspended = new URL('/suspended', req.url);
        suspended.searchParams.set('state', existing.status === 'banned' ? 'banned' : 'suspended');
        if (existing.status_reason) suspended.searchParams.set('reason', existing.status_reason);
        if (existing.status_until) suspended.searchParams.set('until', new Date(existing.status_until).toISOString());
        return NextResponse.redirect(suspended);
      }
      // Google proved the email, but an authenticator is still required. Keep
      // the verified account in a short-lived signed cookie and finish the
      // sign-in on the dedicated 2FA screen. This never creates a session yet.
      if (existing.totp_enabled) {
        const challenge = signPayload(
          {
            kind: 'google_2fa',
            accountId: existing.id,
            next: nextPath,
            email: profile.email,
            device,
          },
          10 * 60,
        );
        store.set({
          name: GOOGLE_2FA_COOKIE,
          value: challenge,
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          domain: sessionCookieDomain(),
          maxAge: 10 * 60,
        });
        await logAudit(existing.id, 'login_google_2fa_required', requestAuditContext(ip, ua, device));
        const next = new URL('/login', req.url);
        next.searchParams.set('google_2fa', '1');
        if (nextPath !== '/dashboard') next.searchParams.set('next', nextPath);
        return NextResponse.redirect(next);
      }
    }

    let accountId = existing?.id;
    let isNew = false;
    if (!accountId) {
      accountId = await createGoogleAccount(profile);
      isNew = true;
      await notify({
        accountId,
        type: 'system',
        title: 'Welcome to Cashcade',
        body: 'Your offer wall is live. Complete your first offer to unlock your $10 cashout.',
        url: '/dashboard/offers',
      });
    } else {
      // Only fill an empty link. A different Google account is never overwritten.
      try {
        await query(
          `update accounts set google_id = $2, updated_at = now() where id = $1 and google_id is null`,
          [accountId, profile.sub],
        );
      } catch {
        return failRedirect(req, 'google_conflict');
      }
    }

    // A recognised browser profile signs in quietly; only a device this account
    // has never used before raises the "new device" alert and email.
    const known = existing
      ? await isKnownDevice(existing.id, device, { userAgent: ua, ip }).catch(() => false)
      : true;

    // Google already verified this person, so sign in directly. Device approval
    // is a separate step for password sign-ins only and must never stack on
    // top of Google sign-in.
    const session = await createSession(accountId, { ip, userAgent: ua, device });
    await query(
      `update login_approvals
          set status = 'cancelled', resolved_at = now()
        where account_id = $1
          and status = 'pending'
          and coalesce(ip, '') = coalesce($2, '')
          and coalesce(user_agent, '') = coalesce($3, '')`,
      [accountId, ip, ua.slice(0, 400)],
    ).catch(() => undefined);
    await recordDevice(accountId, device, { ip, userAgent: ua, sessionId: session.sessionId }).catch(() => undefined);
    await setSessionCookie(session.token, session.expiresAt);
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [accountId]);
    await logAudit(accountId, isNew ? 'signup_google' : 'login_google', {
      ...requestAuditContext(ip, ua, device),
      google: true,
      newDevice: !known,
    });

    if (!isNew && !known) {
      await notify({
        accountId,
        type: 'login',
        title: 'New device signed in',
        body: `${deviceLabel(ua)} · ${ip} signed in with Google. If this wasn't you, revoke the session in Settings → Security.`,
        url: '/dashboard/settings?tab=security',
        priority: 'high',
        dedupeKey: `google-login:${new Date().toISOString().slice(0, 13)}:${session.sessionId}`,
        // The browser that just signed in does not need to be told it did.
        excludeDeviceId: device?.id ?? null,
      });
      void queueSecurityEmail({
        accountId,
        title: 'New device signed in to Cashcade with Google',
        message: 'A new device signed in to your account with Google. If this was not you, sign out all sessions and review your security settings.',
        path: '/dashboard/security',
        details: [
          { label: 'Device', value: deviceLabel(ua) },
          { label: 'Device UUID', value: device?.id ?? 'not provided' },
          { label: 'Platform', value: device?.platform ?? 'unknown' },
          { label: 'Timezone', value: device?.timezone ?? 'unknown' },
          { label: 'IP address', value: ip },
          { label: 'Time', value: new Date().toUTCString() },
        ],
      }).catch(() => undefined);
    }

    return NextResponse.redirect(new URL(nextPath, req.url));
  } catch (error) {
    if (
      error instanceof HttpError &&
      (error.code === 'vpn_blocked' || error.code === 'ip_banned' || error.code === 'device_banned')
    ) {
      return NextResponse.redirect(
        new URL(`/suspended?state=blocked&reason=${encodeURIComponent(error.code)}`, req.url),
      );
    }
    console.error('[google] callback failed', error);
    return failRedirect(req, 'google_failed');
  }
}
