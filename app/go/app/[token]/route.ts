import { NextResponse } from 'next/server';
import { appBaseUrl, getAppSessionByToken, markAppStoreClick } from '@/lib/apps';

export const dynamic = 'force-dynamic';

/** Tracked App Store redirect. Logs the click, then leaves for the real listing. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await getAppSessionByToken(token).catch(() => null);

  if (!session) {
    return NextResponse.redirect(`${appBaseUrl()}/dashboard/apps?error=install_link`, { status: 302 });
  }

  const clicked = await markAppStoreClick(token).catch(() => null);
  const target = String(clicked?.store_url ?? session.store_url ?? '');

  // Only ever redirect to the listing stored for this offer, and only on the
  // App Store host. A tampered row must not become an open redirect.
  if (!target.startsWith('https://apps.apple.com/')) {
    return NextResponse.redirect(`${appBaseUrl()}/dashboard/apps?error=bad_store_url`, { status: 302 });
  }

  const response = NextResponse.redirect(target, { status: 302 });
  // Do not leak the install token in the Referer sent to the App Store.
  response.headers.set('referrer-policy', 'no-referrer');
  return response;
}
