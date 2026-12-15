import { NextResponse } from 'next/server';
import { one, query } from '@/lib/db';
import { getSessionAccount } from '@/lib/auth';
import { clientIp, userAgent } from '@/lib/api';
import { accountStatusFor, blockedResponse, wantsJson } from '@/lib/account-status';
import { platformForCampaign, requestBaseUrl } from '@/lib/app-tracking';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const url = new URL(req.url);
  const origin = requestBaseUrl(req) || url.origin;

  let tracked: any = null;
  try {
    tracked = await one(`select * from tracked_links where code = $1 and active = true`, [code]);
  } catch {
    tracked = null;
  }

  const campaign = tracked?.campaign ?? code;
  const targetPath = tracked?.target_path ?? '/download';
  const platform = tracked?.platform ?? url.searchParams.get('platform') ?? platformForCampaign(campaign);

  let accountId: string | null = null;
  try {
    const ref = url.searchParams.get('u');
    if (ref) {
      const row = await one<{ id: string }>(
        `select id from accounts where referral_code = upper($1) or lower(username) = lower($1) limit 1`,
        [ref],
      );
      accountId = row?.id ?? null;
    }
    if (!accountId) {
      const session = await getSessionAccount().catch(() => null);
      accountId = session?.id ?? null;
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
  return response;
}
