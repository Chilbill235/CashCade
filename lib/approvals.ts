import { one, query } from './db';
import { randomToken, sha256 } from './crypto';
import type { DeviceInput } from './device';

/** How long a new device waits for another signed-in device to confirm it. */
export const APPROVAL_TTL_SECONDS = 10 * 60;

export type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled';

export type ApprovalView = {
  id: string;
  label: string;
  ip: string | null;
  status: ApprovalStatus;
  createdAt: string;
  expiresAt: string;
  resolvedAt: string | null;
};

function mapApproval(row: any): ApprovalView {
  return {
    id: row.id as string,
    label: (row.device_label as string | null) || 'Unknown device',
    ip: (row.ip as string | null) ?? null,
    status: (row.status ?? 'pending') as ApprovalStatus,
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
  };
}

export type ApprovalContext = {
  /** The sign-in must be confirmed elsewhere before a session is issued. */
  required: boolean;
  /** Device that is already signed in and will receive the prompt. */
  approverLabel: string | null;
  /**
   * Those devices' ids, so the push can be addressed to the approver instead of
   * every device on the account (which included the browser signing in).
   */
  approverDeviceIds: string[];
};

/**
 * Two addresses belong to the same network when they match exactly. Loopback is
 * the exception: a browser can present as '::1' on one request and '127.0.0.1'
 * on the next, and locally that is still the same machine and the same wifi.
 */
function sameNetwork(column: string): string {
  return `(coalesce(${column}, '') = $2 or (coalesce(${column}, '') in ('::1', '127.0.0.1') and $2 in ('::1', '127.0.0.1')))`;
}

/**
 * A sign-in is only held for confirmation when the account has another
 * session that is *currently* signed in from the same network — a second
 * device on the same connection, signed into the same account at that moment.
 *
 * That is the only scenario where the person at the keyboard is standing next
 * to a device that can vouch for them, so it is the only scenario where
 * locking the new sign-in makes sense. A login from anywhere else proceeds
 * normally (with the usual new-device notification), which also means nobody
 * can be locked out of their own account from a hotel wifi.
 *
 * "Current" is a recent session heartbeat or a live dashboard tab: presence
 * beats continuously while the app is open, so a device that has been sitting
 * on the dashboard for hours still counts.
 */
export async function loginApprovalContext(accountId: string, ip: string): Promise<ApprovalContext> {
  const row = await one<{
    same_network_session: boolean;
    approver_label: string | null;
    approver_device_ids: string[] | null;
    has_push: boolean;
    has_live_tab: boolean;
    enabled: boolean;
  }>(
    `select
       exists(
         select 1 from sessions s
          where s.account_id = $1
            and s.revoked_at is null
            and s.expires_at > now()
            and ${sameNetwork('s.ip')}
            and (s.last_seen_at > now() - interval '20 minutes'
                 or exists (select 1 from account_presence p
                             where p.account_id = s.account_id
                               and p.last_seen_at > now() - interval '2 minutes'))
       ) as same_network_session,
       (select s.device_label from sessions s
         where s.account_id = $1
           and s.revoked_at is null
           and s.expires_at > now()
           and ${sameNetwork('s.ip')}
         order by s.last_seen_at desc nulls last
         limit 1) as approver_label,
       (select array_remove(array_agg(distinct s.device_id), null)
          from sessions s
         where s.account_id = $1
           and s.revoked_at is null
           and s.expires_at > now()
           and ${sameNetwork('s.ip')}
           and (s.last_seen_at > now() - interval '20 minutes'
                or exists (select 1 from account_presence p
                            where p.account_id = s.account_id
                              and p.last_seen_at > now() - interval '2 minutes'))
       ) as approver_device_ids,
       exists(select 1 from push_subscriptions where account_id = $1) as has_push,
       exists(select 1 from account_presence
                where account_id = $1
                  and last_seen_at > now() - interval '2 minutes') as has_live_tab,
       coalesce((select login_approval_enabled from notification_prefs where account_id = $1), true) as enabled`,
    [accountId, ip],
  );

  const required = Boolean(
    row?.same_network_session && (row?.has_push || row?.has_live_tab) && row?.enabled,
  );
  return {
    required,
    approverLabel: required ? (row?.approver_label ?? null) : null,
    approverDeviceIds: required ? (row?.approver_device_ids ?? []).filter(Boolean) : [],
  };
}

export async function createLoginApproval(input: {
  accountId: string;
  ip: string;
  userAgent: string;
  label: string;
  device?: DeviceInput | null;
}): Promise<{ id: string; token: string; expiresAt: Date }> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + APPROVAL_TTL_SECONDS * 1000);
  const rows = await query<{ id: string }>(
    `insert into login_approvals (account_id, token_hash, device_label, user_agent, ip, device, expires_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)
     returning id`,
    [
      input.accountId,
      sha256(token),
      input.label,
      input.userAgent.slice(0, 400),
      input.ip,
      input.device ? JSON.stringify(input.device) : null,
      expiresAt,
    ],
  );
  return { id: rows[0].id, token, expiresAt };
}

/**
 * The waiting device can withdraw its own request, so the prompt does not sit
 * on the other device's dashboard until it expires.
 */
export async function cancelLoginApproval(token: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `update login_approvals
        set status = 'cancelled', resolved_at = now()
      where token_hash = $1 and status = 'pending' and expires_at > now()
      returning id`,
    [sha256(token)],
  );
  return rows.length > 0;
}

export async function getApprovalByToken(
  token: string,
): Promise<(ApprovalView & { accountId: string }) | null> {
  const row = await one<any>(
    `select id, account_id, device_label, ip, status, created_at, expires_at, resolved_at
       from login_approvals
      where token_hash = $1`,
    [sha256(token)],
  );
  if (!row) return null;

  // Expire lazily so a stale request never looks pending in the UI.
  if (row.status === 'pending' && new Date(row.expires_at).getTime() <= Date.now()) {
    await query(`update login_approvals set status = 'expired', resolved_at = now() where id = $1`, [
      row.id,
    ]).catch(() => undefined);
    row.status = 'expired';
  }

  return { ...mapApproval(row), accountId: row.account_id as string };
}

export async function listPendingApprovals(accountId: string): Promise<ApprovalView[]> {
  const rows = await query<any>(
    `select id, device_label, ip, status, created_at, expires_at, resolved_at
       from login_approvals
      where account_id = $1 and status = 'pending' and expires_at > now()
      order by created_at desc
      limit 10`,
    [accountId],
  );
  return rows.map(mapApproval);
}

export async function resolveLoginApproval(input: {
  accountId: string;
  id: string;
  decision: 'approve' | 'deny';
  sessionId: string | null;
}): Promise<
  | { ok: true; status: 'approved' | 'denied' }
  | { ok: false; reason: 'not_found' | 'expired' | 'resolved'; status?: string }
> {
  const status = input.decision === 'approve' ? 'approved' : 'denied';
  const rows = await query<{ id: string }>(
    `update login_approvals
        set status = $3, resolved_at = now(), resolved_by_session = $4
      where id = $1 and account_id = $2 and status = 'pending' and expires_at > now()
      returning id`,
    [input.id, input.accountId, status, input.sessionId],
  );
  if (!rows.length) {
    const existing = await one<{ status: string }>(
      `select status from login_approvals where id = $1 and account_id = $2`,
      [input.id, input.accountId],
    );
    if (!existing) return { ok: false, reason: 'not_found' };
    // Pending rows only fail the update because the TTL passed. Expired and
    // cancelled requests are equally unusable; approved/denied were already
    // decided on another device.
    if (existing.status !== 'approved' && existing.status !== 'denied') {
      return { ok: false, reason: 'expired', status: existing.status };
    }
    return { ok: false, reason: 'resolved', status: existing.status };
  }
  return { ok: true, status };
}

/**
 * One-time exchange: the requesting device trades its approval token for a
 * session. Only a claimed token creates a cookie, and only within five minutes
 * of the confirmation.
 */
export async function claimLoginApproval(token: string): Promise<{
  id: string;
  accountId: string;
  device: DeviceInput | null;
} | null> {
  const rows = await query<{ id: string; account_id: string; device: DeviceInput | null }>(
    `update login_approvals
        set claimed_at = now()
      where token_hash = $1
        and status = 'approved'
        and claimed_at is null
        and resolved_at > now() - interval '5 minutes'
      returning id, account_id, device`,
    [sha256(token)],
  );
  const row = rows[0];
  return row ? { id: row.id, accountId: row.account_id, device: row.device ?? null } : null;
}
