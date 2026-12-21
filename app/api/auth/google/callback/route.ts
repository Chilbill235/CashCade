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
import { createLoginApproval, loginApprovalContext, notifyApprovalRequest } from '@/lib/approvals';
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
import { assertDeviceAllowed, assertNetworkAllowed, recordDevice, type DeviceInput } from '@/lib/device';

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

    const existing = await one<{
      id: string;
      status: string;
      status_reason: string | null;
      status_until: string | null;
      role: Account['role'];
      totp_enabled: boolean | null;
    }>(
      `select id, status, status_reason, status_until, role,
              coalesce((to_jsonb(accounts)->>'totp_enabled')::boolean, false) as totp_enabled
         from accounts
        where google_id = $1 or lower(email) = lower($2)
        order by (google_id is not null) desc
        limit 1`,
      [profile.sub, profile.email],
    );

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
      await query(`update accounts set google_id = coalesce(google_id, $2), updated_at = now() where id = $1`, [
        accountId,
        profile.sub,
      ]);
    }

    // Same rule as password sign-in: a browser this account has never signed in
    // from stays out until a device already signed in on this network confirms
    // it. The waiting tab is sent to the login screen, which polls the token.
    let known = true;
    if (existing) {
      known = device?.id
        ? Boolean(
            await one(
              `select 1 from sessions
                where account_id = $1 and device_id = $2 and revoked_at is null limit 1`,
              [existing.id, device.id],
            ),
          )
        : Boolean(
            await one(
              `select 1 from sessions
                where account_id = $1 and coalesce(user_agent, '') = $2 and coalesce(ip, '') = $3 and revoked_at is null
                limit 1`,
              [existing.id, ua.slice(0, 400), ip],
            ),
          );

      if (!known) {
        const context = await loginApprovalContext(existing.id, ip).catch(() => null);
        if (context?.required) {
          const approval = await createLoginApproval({
            accountId: existing.id,
            ip,
            userAgent: ua,
            label: deviceLabel(ua),
            device,
          }).catch((error) => {
            console.warn('[google] sign-in approval unavailable', error);
            return null;
          });

          if (approval) {
            await logAudit(existing.id, 'login_approval_requested', {
              ...requestAuditContext(ip, ua, device),
              approvalId: approval.id,
              google: true,
            });
            await notifyApprovalRequest({
              accountId: existing.id,
              approvalId: approval.id,
              token: approval.token,
              label: deviceLabel(ua),
              deviceIds: context.approverDeviceIds,
              excludeDeviceId: device?.id ?? null,
              excludeUserAgent: ua.slice(0, 400),
              google: true,
            });

            const wait = new URL('/login', req.url);
            wait.searchParams.set('approval', approval.token);
            wait.searchParams.set('expires', approval.expiresAt.toISOString());
            wait.searchParams.set('device', deviceLabel(ua));
            if (context.approverLabel) wait.searchParams.set('approver', context.approverLabel);
            wait.searchParams.set('ip', ip);
            if (nextPath !== '/dashboard') wait.searchParams.set('next', nextPath);
            return NextResponse.redirect(wait);
          }
        }
      }
    }

    const session = await createSession(accountId, { ip, userAgent: ua, device });
    await recordDevice(accountId, device, { ip, userAgent: ua, sessionId: session.sessionId }).catch(() => undefined);
    await setSessionCookie(session.token, session.expiresAt);
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [accountId]);
    await logAudit(accountId, isNew ? 'signup_google' : 'login_google', {
      ...requestAuditContext(ip, ua, device),
      google: true,
      newDevice: !known,
    });

    if (!isNew) {
      await notify({
        accountId,
        type: 'login',
        title: known ? 'Signed in with Google' : 'New device signed in',
        body: known
          ? `Signed in with Google from ${deviceLabel(ua)}.`
          : `${deviceLabel(ua)} · ${ip} signed in with Google. If this wasn't you, revoke the session in Settings → Security.`,
        url: known ? '/dashboard' : '/dashboard/settings?tab=security',
        priority: known ? 'normal' : 'high',
        dedupeKey: `google-login:${new Date().toISOString().slice(0, 13)}:${session.sessionId}`,
        // The browser that just signed in does not need to be told it did.
        excludeDeviceId: device?.id ?? null,
      });
      if (!known) {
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
