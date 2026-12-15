import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { sessionCookieDomain } from '@/lib/auth';
import {
  GOOGLE_DEVICE_COOKIE,
  GOOGLE_NEXT_COOKIE,
  GOOGLE_STATE_COOKIE,
  googleAuthUrl,
  googleConfigured,
} from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL('/login?error=google_unavailable', req.url));
  }

  const state = randomBytes(24).toString('base64url');
  const nextRaw = req.nextUrl.searchParams.get('next') ?? '/dashboard';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';
  // Device identity travels through the OAuth round trip in a short-lived
  // cookie. Without it the callback cannot tell this browser from a new one,
  // which is why Google sign-in used to skip the approval gate entirely.
  const search = req.nextUrl.searchParams;
  const deviceId = (search.get('device') ?? '').trim().slice(0, 80);
  const fingerprint = (search.get('fingerprint') ?? '').trim().slice(0, 500);
  const deviceData = {
    id: deviceId,
    fingerprint,
    platform: (search.get('platform') ?? '').trim().slice(0, 80) || undefined,
    timezone: (search.get('timezone') ?? '').trim().slice(0, 80) || undefined,
    language: (search.get('language') ?? '').trim().slice(0, 40) || undefined,
    screen: (search.get('screen') ?? '').trim().slice(0, 40) || undefined,
    touch: search.get('touch') === 'true',
    memory: Number(search.get('memory')) || undefined,
  };
  const store = await cookies();
  const secure = process.env.NODE_ENV === 'production';
  // Same domain as the session cookie: when the OAuth hop runs on an auth
  // subdomain, the callback on the main domain still has to read this state.
  const domain = sessionCookieDomain();

  store.set({ name: GOOGLE_STATE_COOKIE, value: state, httpOnly: true, sameSite: 'lax', secure, path: '/', domain, maxAge: 600 });
  store.set({ name: GOOGLE_NEXT_COOKIE, value: next, httpOnly: true, sameSite: 'lax', secure, path: '/', domain, maxAge: 600 });
  if (deviceId) {
    store.set({
      name: GOOGLE_DEVICE_COOKIE,
      value: JSON.stringify(deviceData),
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      domain,
      maxAge: 600,
    });
  }

  return NextResponse.redirect(googleAuthUrl(state));
}
