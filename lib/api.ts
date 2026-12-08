import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400, code = 'error', details?: unknown) {
  return NextResponse.json({ error: message, code, details }, { status });
}

export async function handler(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.message, error.status, error.code, error.details);
    }
    if (error instanceof ZodError) {
      return fail('Please check the highlighted fields.', 422, 'validation_error', error.flatten().fieldErrors);
    }
    console.error('[api]', error);
    const message = error instanceof Error ? error.message : 'Unexpected error';
    return fail(
      process.env.NODE_ENV === 'production' ? 'Something went wrong on our side. Please retry.' : message,
      500,
      'internal_error',
    );
  }
}

/** Blocks cross-site form posts; non-browser clients (no Origin) are allowed through. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('host');
  const allowed = new Set(
    [process.env.APP_URL?.replace(/\/$/, ''), host ? `https://${host}` : null, host ? `http://${host}` : null].filter(
      Boolean,
    ) as string[],
  );
  if (!allowed.has(origin)) {
    throw new HttpError(403, 'Cross-origin request blocked.', 'bad_origin');
  }
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? '127.0.0.1';
}

export function userAgent(req: Request): string {
  return (req.headers.get('user-agent') ?? 'unknown').slice(0, 400);
}

export async function readJson<T = unknown>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'Expected a JSON body.', 'invalid_json');
  }
}
