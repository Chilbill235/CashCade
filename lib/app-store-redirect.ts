import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/api';
import { accountStatusFor, blockedResponse, wantsJson } from '@/lib/account-status';
import { getAppSessionByToken, markAppStoreClick, recordAppEvent } from '@/lib/apps';
import { requestBaseUrl } from '@/lib/app-tracking';

/** Shared tracked App Store redirect used by /go/app/<offer>/<token> and legacy /go/app/<token>. */
export async function handleAppStoreRedirect(req: Request, token: string, offerSlug?: string) {
  const base = requestBaseUrl(req);
  const session = await getAppSessionByToken(token).catch(() => null);

  if (!session) {
    return NextResponse.redirect(`${base}/dashboard/apps?error=install_link`, { status: 302 });
  }

  if (offerSlug) {
    const requested = decodeURIComponent(offerSlug).toLowerCase();
    const actual = String(session.offer_id ?? '').toLowerCase();
    if (requested !== actual) {
      return NextResponse.redirect(
        `${base}/go/app/${encodeURIComponent(actual)}/${encodeURIComponent(token)}`,
        { status: 302 },
      );
    }
  }

  // The click is an earning action. A banned/frozen owner of this link gets the
  // account-state JSON (API clients) or the status page (browsers) — never the
  // App Store with a live tracking token.
  const status = await accountStatusFor(session.account_id).catch(() => null);
  if (status && status.status !== 'active') {
    if (wantsJson(req)) return blockedResponse(status.status, status.status_reason);
    return NextResponse.redirect(
      `${base}/suspended?state=${status.status === 'banned' ? 'banned' : 'frozen'}`,
      { status: 302 },
    );
  }

  const clicked = await markAppStoreClick(token).catch(() => null);
  const target = String(clicked?.store_url ?? session.store_url ?? '');

  // Only ever redirect to the listing stored for this offer, and only on the
  // App Store host. A tampered row must not become an open redirect.
  if (!target.startsWith('https://apps.apple.com/')) {
    return NextResponse.redirect(`${base}/dashboard/apps?error=bad_store_url`, { status: 302 });
  }

  // Record the click truthfully. Apple never tells a website that an app was
  // installed, so this is NOT an install — only a signed SDK report or a partner
  // postback can unlock the payout.
  await recordAppEvent({
    accountId: session.account_id,
    campaign: session.offer_id,
    event: 'store_click',
    trackingId: session.id,
    source: 'store',
    ip: clientIp(req),
  }).catch(() => undefined);

  const response = NextResponse.redirect(target, { status: 302 });
  // Do not leak the install token in the Referer sent to the App Store.
  response.headers.set('referrer-policy', 'no-referrer');
  return response;
}
