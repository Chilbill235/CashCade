import { NextResponse } from 'next/server';
import { one, query } from './db';
import { getSessionAccount } from './auth';
import { clientIp, userAgent } from './api';
import { accountStatusFor, blockedResponse, wantsJson } from './account-status';
import { platformForCampaign, requestBaseUrl } from './app-tracking';

/**
 * Tracked outbound link. Works for both /l/<code> and the legacy /r/<code>
 * path, logs the click with campaign attribution, then forwards with UTM tags
 * plus the referral code and click id so every landing page can be attributed.
 */
export async function handleTrackedLink(req: Request, rawCode: string) {
  const code = (() => {
    try {
      return decodeURIComponent(rawCode ?? '').trim().slice(0, 80);
    } catch {
      return String(rawCode ?? '').trim().slice(0, 80);
    }
  })();
  const url = new URL(req.url);
  const origin = requestBaseUrl(req) || url.origin;

  let tracked: any = null;
  try {
    tracked = await one(`select * from tracked_links where code = $1 and active = true`, [code]);
  } catch {
    tracked = null;
  }

  const campaign = tracked?.campaign ?? code ?? 'tracked-link';
  const targetPath = tracked?.target_path ?? '/download';
  const platform = tracked?.platform ?? url.searchParams.get('platform') ?? platformForCampaign(campaign);

  let accountId: string | null = null;
  let referralCode: string | null = null;
  try {
    const ref = url.searchParams.get('u') ?? url.searchParams.get('ref');
    if (ref) {
      const row = await one<{ id: string; referral_code: string }>(
        `select id, referral_code from accounts where referral_code = upper($1) or lower(username) = lower($1) limit 1`,
        [ref],
      );
      accountId = row?.id ?? null;
      referralCode = row?.referral_code ?? null;
    }
    if (!accountId) {
      const session = await getSessionAccount().catch(() => null);
      accountId = session?.id ?? null;
      referralCode = session?.referral_code ?? null;
    }
  } catch {
    accountId = null;
  }

  // A tracked click from a banned/frozen account is not a valid earning action.
  if (accountId) {
    const status = await accountStatusFor(accountId).catch(() => null);
    if (status && status.status !== 'active') {
      if (wantsJson(req)) return blockedResponse(status.status, status.status_reason);
      return NextResponse.redirect(
        new URL(`/suspended?state=${status.status === 'banned' ? 'banned' : 'frozen'}`, origin),
        { status: 302 },
      );
    }
  }

  let clickId: string | null = null;
  try {
    const rows = await query<{ id: number }>(
      `insert into link_clicks (code, account_id, ip, user_agent, referrer)
       values ($1, $2, $3, $4, $5) returning id::float8 as id`,
      [campaign, accountId, clientIp(req), userAgent(req), req.headers.get('referer') ?? null],
    );
    clickId = String(rows[0]?.id ?? '');
  } catch {
    clickId = null;
  }

  const redirect = new URL(targetPath, origin);
  redirect.searchParams.set('campaign', campaign);
  redirect.searchParams.set('platform', platform);
  if (clickId) redirect.searchParams.set('click', clickId);
  if (referralCode) redirect.searchParams.set('ref', referralCode);
  if (!redirect.searchParams.has('utm_source')) {
    redirect.searchParams.set('utm_source', referralCode ? 'referral' : 'cashcade');
  }
  if (!redirect.searchParams.has('utm_medium')) redirect.searchParams.set('utm_medium', 'tracked_link');
  if (!redirect.searchParams.has('utm_campaign')) redirect.searchParams.set('utm_campaign', campaign);
  if (!redirect.searchParams.has('utm_content')) redirect.searchParams.set('utm_content', code || campaign);

  const response = NextResponse.redirect(redirect, { status: 302 });
  if (clickId) {
    response.cookies.set({
      name: 'cashcade_click',
      value: `${clickId}.${campaign}`,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  if (referralCode) {
    response.cookies.set({
      name: 'cashcade_ref',
      value: referralCode,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return response;
}
