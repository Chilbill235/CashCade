import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/api';
import { accountStatusFor, blockedResponse, wantsJson } from '@/lib/account-status';
import { appBaseUrl, getAppSessionByToken, markAppStoreClick, recordAppEvent } from '@/lib/apps';

export const dynamic = 'force-dynamic';

/** Tracked App Store redirect. Logs the click, then leaves for the real listing. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await getAppSessionByToken(token).catch(() => null);

  if (!session) {
    return NextResponse.redirect(`${appBaseUrl()}/dashboard/apps?error=install_link`, { status: 302 });
  }

  // The click is an earning action. A banned/frozen owner of this link gets the
  // account-state JSON (API clients) or the status page (browsers) — never the
  // App Store with a live tracking token.
  const status = await accountStatusFor(session.account_id).catch(() => null);
  if (status && status.status !== 'active') {
    if (wantsJson(req)) return blockedResponse(status.status, status.status_reason);
    return NextResponse.redirect(
      `${appBaseUrl()}/suspended?state=${status.status === 'banned' ? 'banned' : 'frozen'}`,
      { status: 302 },
    );
  }

  const clicked = await markAppStoreClick(token).catch(() => null);
  const target = String(clicked?.store_url ?? session.store_url ?? '');

  // Only ever redirect to the listing stored for this offer, and only on the
  // App Store host. A tampered row must not become an open redirect.
  if (!target.startsWith('https://apps.apple.com/')) {
    return NextResponse.redirect(`${appBaseUrl()}/dashboard/apps?error=bad_store_url`, { status: 302 });
  }

  // Record the download start as soon as the tracked press happens. Apple never
  // tells a website that an app was installed, so the tracked store click is the
  // install signal — written here, server-side, never by the browser. A partner
  // postback or the signed SDK can still report its own events on top; they are
  // deduped against this row.
  await recordAppEvent({
    accountId: session.account_id,
    campaign: session.offer_id,
    event: 'install',
    trackingId: session.id,
    ip: clientIp(req),
  }).catch(() => undefined);

  const response = NextResponse.redirect(target, { status: 302 });
  // Do not leak the install token in the Referer sent to the App Store.
  response.headers.set('referrer-policy', 'no-referrer');
  return response;
}
