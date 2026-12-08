import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { one, query } from '@/lib/db';
import {
  createGoogleAccount,
  createSession,
  deviceLabel,
  logAudit,
  setSessionCookie,
  type Account,
} from '@/lib/auth';
import { clientIp, userAgent, HttpError } from '@/lib/api';
import { notify } from '@/lib/notify';
import {
  GOOGLE_NEXT_COOKIE,
  GOOGLE_STATE_COOKIE,
  exchangeGoogleCode,
  fetchGoogleProfile,
  googleConfigured,
} from '@/lib/google';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed } from '@/lib/device';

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
  store.delete(GOOGLE_STATE_COOKIE);
  store.delete(GOOGLE_NEXT_COOKIE);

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

    const existing = await one<{ id: string; status: string; role: Account['role'] }>(
      `select id, status, role from accounts
        where google_id = $1 or lower(email) = lower($2)
        order by (google_id is not null) desc
        limit 1`,
      [profile.sub, profile.email],
    );

    if (existing?.status === 'banned') {
      return NextResponse.redirect(new URL('/suspended?state=banned', req.url));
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

    const session = await createSession(accountId, { ip, userAgent: ua });
    await setSessionCookie(session.token, session.expiresAt);
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [accountId]);
    await logAudit(accountId, isNew ? 'signup_google' : 'login_google', { ip, userAgent: ua, google: true });

    if (!isNew) {
      await notify({
        accountId,
        type: 'login',
        title: 'Signed in with Google',
        body: `${deviceLabel(ua)} · ${ip}. If this wasn't you, revoke the session in Settings → Security.`,
        url: '/dashboard/settings?tab=security',
        dedupeKey: `google-login:${new Date().toISOString().slice(0, 13)}:${session.sessionId}`,
      });
    }

    return NextResponse.redirect(new URL(nextPath, req.url));
  } catch (error) {
    if (error instanceof HttpError && (error.code === 'vpn_blocked' || error.code === 'ip_banned')) {
      return NextResponse.redirect(
        new URL(`/suspended?state=blocked&reason=${encodeURIComponent(error.code)}`, req.url),
      );
    }
    console.error('[google] callback failed', error);
    return failRedirect(req, 'google_failed');
  }
}
