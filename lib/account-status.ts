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

export const RESTRICTED_STATUSES = ['banned', 'frozen', 'suspended', 'timeout'] as const;

/** Maps a restriction status to the /suspended?state= view and its appeal subject. */
export function statusViewFor(status: string): { state: string; appealSubject: string } {
  switch (status) {
    case 'banned':
      return { state: 'banned', appealSubject: 'Account%20appeal' };
    case 'suspended':
      return { state: 'suspended', appealSubject: 'Suspended%20account' };
    case 'timeout':
      return { state: 'timeout', appealSubject: 'Timeout%20appeal' };
    case 'frozen':
      return { state: 'frozen', appealSubject: 'Frozen%20account' };
    default:
      return { state: status, appealSubject: 'Account%20appeal' };
  }
}

export function accountStatusBody(status: string, reason?: string | null): AccountStatusBody {
  const view = statusViewFor(status);
  return {
    ok: false,
    blocked: true,
    accountStatus: status,
    reason: reason ?? null,
    earningDisabled: true,
    cashoutDisabled: true,
    statusUrl: `/suspended?state=${view.state}`,
    appealUrl: `mailto:team@cashcade.gg?subject=${view.appealSubject}`,
  };
}

export function accountBlockedMessage(status: string): string {
  switch (status) {
    case 'banned':
      return 'This account is banned. Tracking links, offer credits and payouts are disabled.';
    case 'suspended':
      return 'This account is suspended. Sign-in and earning are paused until staff restore it.';
    case 'timeout':
      return 'This account is on a temporary timeout. Earning and cashouts resume automatically when it ends.';
    default:
      return 'This account is frozen while we review it. Tracking links, offer credits and payouts are paused.';
  }
}

export function accountStatusCode(status: string): string {
  switch (status) {
    case 'banned':
      return 'account_banned';
    case 'suspended':
      return 'account_suspended';
    case 'timeout':
      return 'account_timeout';
    default:
      return 'account_frozen';
  }
}

/** Throws a rich 403 unless the account is active. */
export function assertAccountActive(account: AccountGate): void {
  if (account.status === 'active') return;
  throw new HttpError(
    403,
    accountBlockedMessage(account.status),
    accountStatusCode(account.status),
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
  return NextResponse.json(
    {
      ...accountStatusBody(status, reason ?? null),
      error: accountBlockedMessage(status),
      code: accountStatusCode(status),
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
