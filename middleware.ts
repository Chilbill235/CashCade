import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'cashcade_session';
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Reject cross-site state-changing API calls when the browser tells us where
 * they come from. Server-to-server calls (webhooks, crons, partner postbacks)
 * do not send an Origin header, so they keep working.
 */
function isCrossSiteRequest(req: NextRequest): boolean {
  if (!MUTATING.has(req.method)) return false;
  const origin = req.headers.get('origin');
  if (!origin) {
    const site = req.headers.get('sec-fetch-site');
    return site === 'cross-site';
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return true;
  }
  const hosts = new Set(
    [req.nextUrl.host, req.headers.get('x-forwarded-host'), req.headers.get('host')].filter(
      (value): value is string => Boolean(value),
    ),
  );
  return !hosts.has(originHost);
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname.startsWith('/api')) {
    if (isCrossSiteRequest(req)) {
      return NextResponse.json(
        { error: 'Cross-site request blocked.' },
        { status: 403, headers: { 'cache-control': 'no-store' } },
      );
    }
    return NextResponse.next();
  }

  if (!pathname.startsWith('/dashboard')) return NextResponse.next();

  const session = req.cookies.get(SESSION_COOKIE)?.value;
  if (session) {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }

  const login = new URL('/login', req.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
};
