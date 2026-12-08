import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const SECRET = () => {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    throw new Error('SESSION_SECRET must be at least 16 characters.');
  }
  return value;
};

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string): string {
  return createHmac('sha256', SECRET()).update(value).digest('hex');
}

export function hmac(value: string, secret = SECRET()): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Compact signed payload used for tracking + unsubscribe URLs. */
export function signPayload(payload: Record<string, unknown>, ttlSeconds = 60 * 60 * 24 * 30): string {
  const body = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${encoded}.${hmac(encoded)}`;
}

export function readPayload<T = Record<string, unknown>>(token: string): T | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  if (!safeEqual(hmac(encoded), signature)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || parsed.exp * 1000 < Date.now()) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

export function referralCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = randomBytes(8);
  for (let i = 0; i < 7; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
