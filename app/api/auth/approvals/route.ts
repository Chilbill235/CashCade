import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { getCurrentSessionId, getCurrentSessionMeta, logAudit, requireAccount } from '@/lib/auth';
import { listPendingApprovals, resolveLoginApproval } from '@/lib/approvals';
import { rateLimit } from '@/lib/rate-limit';
import { query } from '@/lib/db';
import { publish } from '@/lib/realtime';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    // Only devices on the network the sign-in came from can answer it. A phone
    // on mobile data is a different network and must never see this browser's
    // prompt, which is what made approvals look like they were showing up on
    // the wrong device.
    const session = await getCurrentSessionMeta().catch(() => null);
    return ok({ approvals: await listPendingApprovals(account.id, session?.ip ?? null) });
  });
}

const resolveSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(['approve', 'deny']),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = resolveSchema.parse(await readJson(req));
    await rateLimit(`approval-resolve:${account.id}`, 30, 300);

    const result = await resolveLoginApproval({
      accountId: account.id,
      id: body.id,
      decision: body.decision,
      sessionId: await getCurrentSessionId(),
    });
    if (!result.ok) {
      if (result.reason === 'not_found') {
        throw new HttpError(404, 'That sign-in request no longer exists.', 'not_found');
      }
      // Already decided on another device: telling the user it "expired" would
      // invite a pointless retry, so the message names the real outcome.
      if (result.reason === 'resolved') {
        throw new HttpError(
          409,
          result.status === 'approved'
            ? 'This sign-in was already approved on another device.'
            : 'This sign-in was already denied.',
          'approval_resolved',
        );
      }
      throw new HttpError(
        410,
        'That sign-in request expired. Sign in again on the new device.',
        'approval_expired',
      );
    }

    await logAudit(account.id, body.decision === 'approve' ? 'login_approved' : 'login_denied', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      approvalId: body.id,
    });

    // Requests are no longer filed in the notification list, but older rows may
    // still exist for this approval. Delete them so nothing decided or expired
    // can survive in the bell.
    const cleared = await query<{ id: string }>(
      `delete from notifications
        where account_id = $1 and dedupe_key = $2
        returning id`,
      [account.id, `login-approval:${body.id}`],
    ).catch(() => [] as { id: string }[]);
    if (cleared.length) await publish(account.id, 'notifications_cleared', { count: cleared.length });

    // Other signed-in devices should drop the prompt right away instead of
    // waiting for their 20-second poll to notice it was already decided here.
    await publish(account.id, 'approval_resolved', { id: body.id, status: result.status });

    return ok({ ok: true, status: result.status });
  });
}
