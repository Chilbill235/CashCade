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

function apiHeaders(init?: ResponseInit): Headers {
  const headers = new Headers(init?.headers);
  // Account, balance and moderation data must never be served from a browser
  // or CDN cache. The live stream is the only place that keeps state fresh.
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store, max-age=0');
  headers.set('x-content-type-options', 'nosniff');
  return headers;
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: apiHeaders(init) });
}

export function fail(message: string, status = 400, code = 'error', details?: unknown) {
  return NextResponse.json(
    { error: message, code, details },
    { status, headers: apiHeaders() },
  );
}

export async function handler(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof HttpError) {
      // Object details are spread at the top level as well, so account-state
      // responses (banned/frozen) carry `blocked`, `accountStatus`, `reason`,
      // `statusUrl` and `appealUrl` as first-class JSON fields.
      if (error.details && typeof error.details === 'object' && !Array.isArray(error.details)) {
        return NextResponse.json(
          { error: error.message, code: error.code, ...(error.details as Record<string, unknown>) },
          { status: error.status },
        );
      }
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
  // A service worker (notification Approve/Deny) and some installed-app
  // webviews omit Origin but still carry the browser-set Sec-Fetch-Site header.
  // That header cannot be forged by a page, so it is a safe same-origin proof
  // for the buttons that act on a push without an open tab.
  if (req.headers.get('sec-fetch-site') === 'same-origin') return;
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

export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.split(',')[0]?.trim().replace(/^\[|\]$/g, '') ?? '';
  if (!value || value.includes(' ') || value.length > 64) return null;
  // IPv4-mapped IPv6 (common on Node/Windows proxies) should compare as IPv4.
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(value)) value = value.slice(7);
  const match = value.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/);
  if (match) {
    const parts = match[1].split('.').map(Number);
    return parts.every((part) => part >= 0 && part <= 255) ? parts.join('.') : null;
  }
  // Lightweight IPv6 validation: hex groups and optional compression only.
  if (/^[0-9a-f:]+$/i.test(value) && value.includes(':')) return value.toLowerCase();
  return null;
}

/**
 * Resolve the real client address from trusted proxy headers. Prefer the
 * single-value headers set by the hosting edge; fall back to the first
 * x-forwarded-for hop and validate it so a spoofed/invalid header cannot
 * become an IP-ban identity.
 */
export function clientIp(req: Request): string {
  const candidates = [
    req.headers.get('x-real-ip'),
    req.headers.get('x-forwarded-for'),
    req.headers.get('cf-connecting-ip'),
  ];
  for (const candidate of candidates) {
    const normalized = normalizeIp(candidate);
    if (normalized) return normalized;
  }
  return '127.0.0.1';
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
