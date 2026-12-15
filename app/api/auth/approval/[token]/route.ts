import { handler, ok, clientIp, userAgent, HttpError } from '@/lib/api';
import { createSession, logAudit, requestAuditContext, setSessionCookie } from '@/lib/auth';
import { cancelLoginApproval, claimLoginApproval, getApprovalByToken } from '@/lib/approvals';
import { one, query } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { assertDeviceAllowed, recordDevice } from '@/lib/device';
import { rateLimit } from '@/lib/rate-limit';
import { getWalletSnapshot } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

/**
 * The waiting device polls with its approval token. Once another signed-in
 * device approves, the token is exchanged exactly once for a session — the
 * cookie is only ever issued to the device that holds the token and the password.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handler(async () => {
    const { token } = await params;
    const ip = clientIp(req);
    const ua = userAgent(req);
    // A 10-minute approval polled every 2.5s is ~240 requests, so the old limit
    // sat exactly on the boundary and a shared IP could 429 a valid request.
    await rateLimit(`approval-poll:${ip}`, 600, 600);

    const approval = await getApprovalByToken(token);
    if (!approval) {
      throw new HttpError(
        404,
        'This sign-in request expired. Please sign in again.',
        'approval_missing',
      );
    }

    if (approval.status === 'denied') {
      return ok({ status: 'denied', message: 'This sign-in was denied on your other device.' });
    }
    if (approval.status === 'cancelled') {
      return ok({ status: 'cancelled', message: 'This sign-in request was cancelled.' });
    }
    if (approval.status === 'expired') {
      return ok({ status: 'expired', message: 'This sign-in request expired. Please try again.' });
    }
    if (approval.status === 'pending') {
      return ok({ status: 'pending', expiresAt: approval.expiresAt });
    }

    // If 2FA was enabled after this approval was requested, do not let the
    // old approval bypass the authenticator. The user must sign in again and
    // enter a 2FA code on the dedicated screen.
    const totpState = await one<{ totp_enabled: boolean }>(
      `select coalesce((to_jsonb(a)->>'totp_enabled')::boolean, false) as totp_enabled
         from login_approvals la join accounts a on a.id = la.account_id
        where la.token_hash = $1 limit 1`,
      [sha256(token)],
    ).catch(() => null);
    if (totpState?.totp_enabled) {
      throw new HttpError(409, 'This account uses 2FA. Sign in again and enter your authenticator code.', 'totp_required');
    }

    const claimed = await claimLoginApproval(token);
    if (!claimed) {
      // Another poll from this device already used the token. Sending it again
      // would be a second session, so ask for a fresh sign-in instead.
      return ok({
        status: 'claimed',
        message: 'This approval was already used. Please sign in again.',
      });
    }

    // The approval may have been created before this browser was blocked. The
    // device gate runs again here so a queued approval cannot mint a session
    // for a device that is now banned.
    await assertDeviceAllowed(claimed.device);

    const session = await createSession(claimed.accountId, { ip, userAgent: ua, device: claimed.device });
    // The device was already checked at password time. Recording it here keeps
    // the approved session attributable (device bans, VPN review), which a
    // cookie-only hand-off would otherwise skip. It is scoped to the session
    // just created, never the account's newest one.
    await recordDevice(claimed.accountId, claimed.device, {
      ip,
      userAgent: ua,
      sessionId: session.sessionId,
    }).catch((error) => console.warn('[auth] approved device save failed', error));
    await setSessionCookie(session.token, session.expiresAt);
    await query(`update accounts set last_login_at = now(), updated_at = now() where id = $1`, [
      claimed.accountId,
    ]).catch(() => undefined);
    await logAudit(claimed.accountId, 'login', {
      ...requestAuditContext(ip, ua, claimed.device),
      approvedOnDevice: true,
      approvalId: claimed.id,
    });

    // The token is spent at this point, so the cookie above is the only way
    // this device gets in. A snapshot failure must never turn a successful
    // approval into an error the waiting tab would retry (and then be told the
    // token was already used) — the dashboard loads its own data anyway.
    const snapshot = await getWalletSnapshot(claimed.accountId).catch((error) => {
      console.warn('[auth] approved snapshot failed', error);
      return null;
    });
    return ok({ status: 'approved', snapshot });
  });
}

/** Withdraw a pending request from the device that started it. */
export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handler(async () => {
    const { token } = await params;
    await rateLimit(`approval-cancel:${clientIp(req)}`, 60, 600);
    const cancelled = await cancelLoginApproval(token);
    return ok({ ok: true, cancelled });
  });
}
