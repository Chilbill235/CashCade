import { NextResponse } from 'next/server';
import { handleAppStoreRedirect } from '@/lib/app-store-redirect';

export const dynamic = 'force-dynamic';

/**
 * Tracked App Store redirect:
 *   /go/app/<offer>/<installToken>  (canonical readable URL)
 *   /go/app/<installToken>          (legacy URL)
 */
export async function GET(req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  if (path.length === 1) return handleAppStoreRedirect(req, path[0]);
  if (path.length === 2) return handleAppStoreRedirect(req, path[1], path[0]);
  return NextResponse.redirect(new URL('/dashboard/apps?error=install_link', req.url), { status: 302 });
}
