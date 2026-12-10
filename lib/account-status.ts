import { NextResponse } from 'next/server';
import { HttpError } from './api';
import { one, query } from './db';

/**
 * One gate for every money- or tracking-shaped endpoint.
 *
 * Banned and frozen accounts do not get a generic 401/403: they get a stable JSON
 * body that says exactly which state the account is in, why, what is disabled and
 * where to appeal. `handler()` spreads this body into the response, so both the
 * browser and an API client can branch on `code` / `accountStatus` / `blocked`.
 */
export type AccountGate = { id?: string; status: string; status_reason?: string | null };

export type AccountStatusBody = {
  ok: false;
  blocked: true;
  accountStatus: string;
  reason: string | null;
  earningDisabled: boolean;
  cashoutDisabled: boolean;
  statusUrl: string;
  appealUrl: string;
};

export function accountStatusBody(status: string, reason?: string | null): AccountStatusBody {
  const banned = status === 'banned';
  return {
    ok: false,
    blocked: true,
    accountStatus: status,
    reason: reason ?? null,
    earningDisabled: true,
    cashoutDisabled: true,
    statusUrl: `/suspended?state=${banned ? 'banned' : status === 'frozen' ? 'frozen' : 'blocked'}`,
    appealUrl: banned
      ? 'mailto:team@cashcade.gg?subject=Account%20appeal'
      : 'mailto:team@cashcade.gg?subject=Frozen%20account',
  };
}

export function accountBlockedMessage(status: string): string {
  if (status === 'banned') {
    return 'This account is banned. Tracking links, offer credits and payouts are disabled.';
  }
  return 'This account is frozen while we review it. Tracking links, offer credits and payouts are paused.';
}

/** Throws a rich 403 unless the account is active. */
export function assertAccountActive(account: AccountGate): void {
  if (account.status === 'active') return;
  throw new HttpError(
    403,
    accountBlockedMessage(account.status),
    account.status === 'banned' ? 'account_banned' : 'account_frozen',
    accountStatusBody(account.status, account.status_reason ?? null),
  );
}

export async function accountStatusFor(accountId: string) {
  return one<{ id: string; status: string; status_reason: string | null; status_until: string | null }>(
    `select id, status, status_reason, status_until from accounts where id = $1`,
    [accountId],
  );
}

/** Same gate for token-based routes that only carry an account id. */
export async function assertAccountIdActive(accountId: string) {
  const row = await accountStatusFor(accountId);
  if (!row) throw new HttpError(404, 'Unknown account.', 'account_not_found');
  // A temporary ban that has run out must not keep blocking postbacks and
  // tracking links until somebody happens to open the dashboard.
  if (row.status !== 'active' && row.status_until && new Date(row.status_until).getTime() <= Date.now()) {
    await query(
      `update accounts
          set status = 'active', status_reason = null, status_until = null, updated_at = now()
        where id = $1 and status <> 'active' and status_until is not null and status_until <= now()`,
      [row.id],
    ).catch(() => undefined);
    return { ...row, status: 'active', status_reason: null, status_until: null };
  }
  assertAccountActive(row);
  return row;
}

/**
 * For routes outside `handler()` (image pixels, redirects) where a JSON body is
 * the answer instead of an image or a store redirect.
 */
export function blockedResponse(status: string, reason?: string | null) {
  const banned = status === 'banned';
  return NextResponse.json(
    {
      ...accountStatusBody(status, reason ?? null),
      error: accountBlockedMessage(status),
      code: banned ? 'account_banned' : 'account_frozen',
    },
    { status: 403, headers: { 'cache-control': 'no-store, no-cache, must-revalidate, private' } },
  );
}

/** A request that explicitly wants machine-readable output instead of a redirect. */
export function wantsJson(req: Request): boolean {
  const url = new URL(req.url);
  if (url.searchParams.get('format') === 'json') return true;
  const accept = req.headers.get('accept') ?? '';
  return accept.includes('application/json') && !accept.includes('text/html');
}
