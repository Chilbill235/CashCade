import { one, query } from './db';
import { HttpError } from './api';

/**
 * IP bans are checked on sign-in and on every earning mutation. The list is
 * tiny, so a short in-process cache keeps a banned network from costing a
 * round trip on every request without delaying a fresh ban by more than 30s.
 */
type CacheEntry = { banned: boolean; expiresAt: number };
const cache = new Map<string, CacheEntry>();
const CACHE_MS = 30_000;

export function clearIpBanCache(ip?: string) {
  if (ip) cache.delete(ip.trim());
  else cache.clear();
}

export async function isIpBanned(ip: string): Promise<boolean> {
  const key = (ip ?? '').trim();
  if (!key) return false;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.banned;
  const row = await one(
    `select 1 from ip_bans where ip = $1 and (expires_at is null or expires_at > now()) limit 1`,
    [key],
  );
  cache.set(key, { banned: Boolean(row), expiresAt: Date.now() + CACHE_MS });
  return Boolean(row);
}

export async function assertIpAllowed(ip: string) {
  if (await isIpBanned(ip)) {
    throw new HttpError(
      403,
      'This network is blocked for offer-policy violations. Contact support if you believe this is a mistake.',
      'ip_banned',
    );
  }
}

export async function offerIpRisk(accountId: string, offerId: string, ip: string): Promise<number> {
  const row = await one<{ accounts: number }>(
    `select count(distinct account_id)::int as accounts
       from offer_events
      where offer_id = $1 and ip = $2 and kind = 'complete'
        and created_at > now() - interval '24 hours'
        and account_id <> $3`,
    [offerId, ip, accountId],
  );
  return Number(row?.accounts ?? 0);
}

export async function recordOfferEvent(input: {
  accountId: string;
  offerId: string;
  kind: 'start' | 'complete' | 'rejected' | 'postback' | 'fraud_flag';
  ip?: string | null;
  userAgent?: string | null;
  meta?: Record<string, unknown>;
}) {
  try {
    await query(
      `insert into offer_events (account_id, offer_id, kind, ip, user_agent, meta)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [input.accountId, input.offerId, input.kind, input.ip ?? null, input.userAgent?.slice(0, 400) ?? null, JSON.stringify(input.meta ?? {})],
    );
  } catch (error) {
    console.warn('[offers] event log failed', error);
  }
}
