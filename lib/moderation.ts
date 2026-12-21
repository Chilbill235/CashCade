import { one, query } from './db';
import { HttpError } from './api';

/**
 * IP bans are checked on sign-in and on every earning mutation. The list is
 * There is deliberately no in-process cache: a ban or unban must apply on the
 * very next request, including on another server instance.
 */
export function clearIpBanCache(_ip?: string) {
  /* kept for existing callers; ban checks are always live */
}

export async function isIpBanned(ip: string): Promise<boolean> {
  const key = (ip ?? '').trim();
  if (!key) return false;
  const row = await one(
    `select 1 from ip_bans where ip = $1 and (expires_at is null or expires_at > now()) limit 1`,
    [key],
  );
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
  kind: 'start' | 'complete' | 'rejected' | 'postback' | 'fraud_flag' | 'disqualified' | 'qualified' | 'pending_review';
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
