import { NextResponse } from 'next/server';
import { one, query } from '@/lib/db';
import { clientIp, userAgent } from '@/lib/api';
import { requestBaseUrl } from '@/lib/app-tracking';

export const dynamic = 'force-dynamic';

/** Tracked referral invite link: /join/<referralCode>. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = (() => {
    try {
      return decodeURIComponent(rawCode ?? '').trim().toUpperCase().slice(0, 32);
    } catch {
      return String(rawCode ?? '').trim().toUpperCase().slice(0, 32);
    }
  })();
  const origin = requestBaseUrl(req);
  const target = new URL('/signup', origin);

  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    target.searchParams.set('utm_source', 'invite');
    target.searchParams.set('utm_medium', 'referral');
    target.searchParams.set('utm_campaign', 'referral');
    return NextResponse.redirect(target, { status: 302 });
  }

  const referrer = await one<{ id: string; referral_code: string }>(
    `select id, referral_code from accounts where referral_code = upper($1) limit 1`,
    [code],
  ).catch(() => null);

  target.searchParams.set('ref', referrer?.referral_code ?? code);
  target.searchParams.set('utm_source', 'invite');
  target.searchParams.set('utm_medium', 'referral');
  target.searchParams.set('utm_campaign', 'referral');
  target.searchParams.set('utm_content', code);

  let clickId: string | null = null;
  try {
    const rows = await query<{ id: number }>(
      `insert into link_clicks (code, account_id, ip, user_agent, referrer)
       values ($1, $2, $3, $4, $5) returning id::float8 as id`,
      [
        `invite-${code}`,
        referrer?.id ?? null,
        clientIp(req),
        userAgent(req),
        req.headers.get('referer') ?? null,
      ],
    );
    clickId = String(rows[0]?.id ?? '');
  } catch {
    clickId = null;
  }
  if (clickId) target.searchParams.set('click', clickId);

  const response = NextResponse.redirect(target, { status: 302 });
  if (clickId) {
    response.cookies.set({
      name: 'cashcade_click',
      value: `${clickId}.invite-${code}`,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  response.cookies.set({
    name: 'cashcade_ref',
    value: referrer?.referral_code ?? code,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
