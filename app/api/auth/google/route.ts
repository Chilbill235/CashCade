import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { GOOGLE_NEXT_COOKIE, GOOGLE_STATE_COOKIE, googleAuthUrl, googleConfigured } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL('/login?error=google_unavailable', req.url));
  }

  const state = randomBytes(24).toString('base64url');
  const nextRaw = req.nextUrl.searchParams.get('next') ?? '/dashboard';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';
  const store = await cookies();
  const secure = process.env.NODE_ENV === 'production';

  store.set({ name: GOOGLE_STATE_COOKIE, value: state, httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 600 });
  store.set({ name: GOOGLE_NEXT_COOKIE, value: next, httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 600 });

  return NextResponse.redirect(googleAuthUrl(state));
}
