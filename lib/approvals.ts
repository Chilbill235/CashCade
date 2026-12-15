import { one, query } from './db';
import { randomToken, sha256 } from './crypto';
import type { DeviceInput } from './device';
import { sendPushToAccount } from './push';
import { publish } from './realtime';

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
    label: (row.device_label as string | null) || (row.user_agent ? String(row.user_agent).slice(0, 60) : 'Device details not recorded'),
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
type ApprovalCore = {
  same_network_session: boolean;
  approver_label: string | null;
  approver_device_ids: string[] | null;
};

let warnedMissingPresence = false;

/**
 * Sessions on this network that are still alive. `presence` folds in an open
 * dashboard tab (a tab that has been idle for a while still counts because it
 * keeps beating); it is optional so a database without the presence table can
 * still answer instead of failing the whole lookup.
 */
async function approvalCore(
  accountId: string,
  ip: string,
  options: { presence: boolean; devices: boolean },
): Promise<ApprovalCore | null> {
  const recent = `(s.last_seen_at > now() - interval '20 minutes'${
    options.presence
      ? ` or exists (select 1 from account_presence p
                       where p.account_id = s.account_id
                         and p.last_seen_at > now() - interval '2 minutes')`
      : ''
  })`;
  // `null::text[]` keeps the row shape when the device column is missing, so a
  // pre-migration database still answers instead of failing the lookup.
  const deviceIds = options.devices
    ? `(select array_remove(array_agg(distinct s.device_id), null)
          from sessions s
         where s.account_id = $1
           and s.revoked_at is null
           and s.expires_at > now()
           and ${sameNetwork('s.ip')}
           and ${recent}
       )`
    : `null::text[]`;
  const rows = await query<ApprovalCore>(
    `select
       exists(
         select 1 from sessions s
          where s.account_id = $1
            and s.revoked_at is null
            and s.expires_at > now()
            and ${sameNetwork('s.ip')}
            and ${recent}
       ) as same_network_session,
       (select s.device_label from sessions s
         where s.account_id = $1
           and s.revoked_at is null
           and s.expires_at > now()
           and ${sameNetwork('s.ip')}
         order by s.last_seen_at desc nulls last
         limit 1) as approver_label,
       ${deviceIds} as approver_device_ids`,
    [accountId, ip],
  );
  return rows[0] ?? null;
}

export async function loginApprovalContext(accountId: string, ip: string): Promise<ApprovalContext> {
  // The core signal lives in `sessions` alone. Push devices, a live tab and the
  // preference are read separately and tolerate a missing table or column, so a
  // partially migrated database falls back to sensible defaults instead of
  // silently switching two-step sign-in off (which looked like "it never asks").
  let core: ApprovalCore | null = null;
  try {
    core = await approvalCore(accountId, ip, { presence: true, devices: true });
  } catch (error) {
    if (!warnedMissingPresence) {
      warnedMissingPresence = true;
      console.warn('[approvals] richer session lookup unavailable, falling back', error);
    }
    try {
      core = await approvalCore(accountId, ip, { presence: false, devices: true });
    } catch {
      core = await approvalCore(accountId, ip, { presence: false, devices: false }).catch(() => null);
    }
  }

  const [push, live, prefs] = await Promise.all([
    one<{ has_push: boolean }>(
      `select exists(select 1 from push_subscriptions where account_id = $1) as has_push`,
      [accountId],
    ).catch(() => null),
    one<{ has_live_tab: boolean }>(
      `select exists(select 1 from account_presence
                      where account_id = $1
                        and last_seen_at > now() - interval '2 minutes') as has_live_tab`,
      [accountId],
    ).catch(() => null),
    one<{ login_approval_enabled: boolean }>(
      `select login_approval_enabled from notification_prefs where account_id = $1`,
      [accountId],
    ).catch(() => null),
  ]);

  const enabled = prefs?.login_approval_enabled ?? true;
  const reachable = Boolean(push?.has_push || live?.has_live_tab);
  const required = Boolean(core?.same_network_session && enabled && reachable);

  return {
    required,
    approverLabel: required ? (core?.approver_label ?? null) : null,
    approverDeviceIds: required ? (core?.approver_device_ids ?? []).filter(Boolean) : [],
  };
}

/**
 * Kills older pending prompts from the same browser. Repeated sign-in attempts
 * from one device used to stack several pending approvals, so approving one
 * still left the others sitting on the dashboard after the sign-in had already
 * completed.
 */
async function cancelSiblingApprovals(input: {
  accountId: string;
  ip: string;
  userAgent: string;
  exceptId?: string | null;
}): Promise<void> {
  await query(
    `update login_approvals
        set status = 'cancelled', resolved_at = now()
      where account_id = $1
        and status = 'pending'
        and coalesce(ip, '') = coalesce($2, '')
        and coalesce(user_agent, '') = coalesce($3, '')
        and ($4::uuid is null or id <> $4::uuid)`,
    [input.accountId, input.ip, input.userAgent.slice(0, 400), input.exceptId ?? null],
  ).catch(() => undefined);
}

export async function createLoginApproval(input: {
  accountId: string;
  ip: string;
  userAgent: string;
  label: string;
  device?: DeviceInput | null;
}): Promise<{ id: string; token: string; expiresAt: Date }> {
  // One live request per browser: a retry replaces the previous prompt instead
  // of adding another one.
  await cancelSiblingApprovals({ accountId: input.accountId, ip: input.ip, userAgent: input.userAgent });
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
    `select id, account_id, coalesce(device_label, left(user_agent, 60), 'Device details not recorded') as device_label,
            ip, status, created_at, expires_at, resolved_at, device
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

export async function listPendingApprovals(
  accountId: string,
  /**
   * Network of the device asking. A prompt only exists because a signed-in
   * device is on the requesting network, so only devices on that network may
   * be shown it — otherwise a phone on mobile data got a dialog for a sign-in
   * happening on a home laptop that it had no part in.
   */
  requesterIp?: string | null,
): Promise<ApprovalView[]> {
  const params: unknown[] = [accountId];
  let network = '';
  if (requesterIp) {
    network = `and ${sameNetwork('ip')}`;
    params.push(requesterIp);
  }
  const rows = await query<any>(
    `select id, coalesce(device_label, left(user_agent, 60), 'Device details not recorded') as device_label,
            ip, status, created_at, expires_at, resolved_at
       from login_approvals
      where account_id = $1
        and status = 'pending'
        and expires_at > now()
        -- Once the waiting device exchanged its token for a session the prompt
        -- has been used; it must never be offered again.
        and claimed_at is null
        ${network}
      order by created_at desc
      limit 10`,
    params,
  );
  return rows.map(mapApproval);
}

/**
 * Sends the sign-in request to the devices that can actually answer it.
 *
 * Deliberately no inbox row: an approval is a decision with a ten-minute
 * lifetime, not a message. Filing it in the notification list left prompts in
 * the bell after they had been approved, denied or expired, and made the unread
 * badge count something the user could not act on.
 *
 * The push targets the signed-in devices on the requesting network. The
 * browser asking to sign in is excluded both by device id and by user agent
 * (for subscriptions saved before device ids existed), so it never receives its
 * own prompt. The service worker is what decides whether an operating-system
 * notification is drawn: a device with a visible tab shows the in-app dialog
 * instead, and only a device with the app closed or backgrounded buzzes.
 */
export async function notifyApprovalRequest(input: {
  accountId: string;
  approvalId: string;
  token: string;
  /** Readable name of the device asking to sign in. */
  label: string;
  deviceIds?: string[];
  excludeDeviceId?: string | null;
  excludeUserAgent?: string | null;
  google?: boolean;
}): Promise<void> {
  // The live stream is the instant path for a tab that is already open. It
  // replaces the notification row that used to carry the prompt into the
  // inbox, so an open dashboard still pops the dialog immediately even when
  // push is unavailable for that device.
  await publish(input.accountId, 'approval_requested', {
    id: input.approvalId,
    label: input.label,
  }).catch(() => undefined);

  await sendPushToAccount(
    input.accountId,
    {
      title: 'Sign-in waiting for approval',
      body: `${input.label}${input.google ? ' is signing in with Google' : ''} from your network. Tap to approve or deny.`,
      url: `/approve/${input.token}`,
      tag: `approval-${input.approvalId}`.slice(0, 32),
      kind: 'login',
      requireInteraction: true,
      renotify: true,
      approvalId: input.approvalId,
      actions: [
        { action: 'approve', title: 'Approve' },
        { action: 'deny', title: 'Deny' },
      ],
    },
    {
      priority: 'high',
      deviceIds: input.deviceIds ?? [],
      excludeDeviceId: input.excludeDeviceId ?? null,
      excludeUserAgent: input.excludeUserAgent ?? null,
    },
  ).catch((error) => {
    // A push outage must never turn the approval request into a failed login:
    // the in-app dialog on an open dashboard still reaches the user.
    console.warn('[approvals] approval push failed', error);
  });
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
  const rows = await query<{ id: string; ip: string | null; user_agent: string | null }>(
    `update login_approvals
        set status = $3, resolved_at = now(), resolved_by_session = $4
      where id = $1 and account_id = $2 and status = 'pending' and expires_at > now()
      returning id, ip, user_agent`,
    [input.id, input.accountId, status, input.sessionId],
  );
  if (rows.length) {
    // The decision is made for this browser, so any other prompt it queued is a
    // dead request — deciding one used to leave the rest on screen.
    await cancelSiblingApprovals({
      accountId: input.accountId,
      ip: rows[0].ip ?? '',
      userAgent: rows[0].user_agent ?? '',
      exceptId: rows[0].id,
    });
  }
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
