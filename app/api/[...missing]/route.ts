import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function notFound(req: Request) {
  const url = new URL(req.url);
  return NextResponse.json(
    {
      error: `No API route exists at ${url.pathname}.`,
      code: 'route_not_found',
      status: 404,
      method: req.method,
    },
    {
      status: 404,
      headers: { 'cache-control': 'no-store, max-age=0', 'x-content-type-options': 'nosniff' },
    },
  );
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
export const OPTIONS = notFound;
