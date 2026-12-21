import { NextResponse } from 'next/server';
import { getVideoSessionByToken, videoWatchPath } from '@/lib/video';
import { findOffer } from '@/lib/offers/catalog';
import { requestBaseUrl } from '@/lib/app-tracking';

export const dynamic = 'force-dynamic';

/** Legacy /watch/<token> link: HTTP 307 to the readable canonical URL. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await getVideoSessionByToken(token).catch(() => null);
  const offer = session ? findOffer(String(session.offer_id)) : undefined;
  const path = session
    ? videoWatchPath(offer, String(session.offer_id), token)
    : `/watch/video/unknown/${encodeURIComponent(token)}`;
  return NextResponse.redirect(new URL(path, requestBaseUrl(req)), { status: 307 });
}
