import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireModerator } from '@/lib/auth';
import { runAdminAction, type AdminActionInput } from '@/lib/admin';
import { rateLimit } from '@/lib/rate-limit';
import { getAdminSummary } from '@/lib/admin';

export const dynamic = 'force-dynamic';

const schema = z.object({
  action: z.enum([
    'ban',
    'freeze',
    'suspend',
    'timeout',
    'unban',
    'unfreeze',
    'unsuspend',
    'untimeout',
    'review_offer',
    'revoke_sessions',
    'credit',
    'warn',
    'hold_offers',
    'bot_feedback',
    'set_role',
    'ban_ip',
    'unban_ip',
    'dismiss_report',
    'ban_device',
    'unban_device',
    'reset_2fa',
  ]),
  accountId: z.string().uuid().optional(),
  progressId: z.string().uuid().optional(),
  decision: z.enum(['approve', 'reject']).optional(),
  reason: z.string().trim().max(300).optional(),
  amountCents: z.number().int().min(-10_000_000).max(10_000_000).optional(),
  role: z.enum(['user', 'mod', 'admin', 'owner']).optional(),
  /** Per-user offer hold toggle. */
  enabled: z.boolean().optional(),
  /** Bot learning direction. */
  direction: z.enum(['harsher', 'softer']).optional(),
  ip: z.string().trim().max(45).optional(),
  deviceId: z.string().trim().max(80).optional(),
  fingerprint: z.string().trim().regex(/^[a-f0-9]{64}$/).optional(),
  hours: z.number().int().min(0).max(8760).optional(),
  minutes: z.number().int().min(0).max(525_600).optional(),
  /** Keep the console's current user search when the action response refreshes. */
  search: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const admin = await requireModerator();
    await rateLimit(`admin-action:${admin.id}`, 40, 300);
    const body = schema.parse(await readJson(req));

    const needsAccount = [
      'ban',
      'freeze',
      'suspend',
      'timeout',
      'unban',
      'unfreeze',
      'unsuspend',
      'untimeout',
      'revoke_sessions',
      'credit',
      'warn',
      'hold_offers',
      'set_role',
      'reset_2fa',
    ];
    if (needsAccount.includes(body.action) && !body.accountId) {
      throw new HttpError(400, 'Pick an account first.', 'account_required');
    }
    if (body.action === 'review_offer') {
      if (!body.progressId) throw new HttpError(400, 'A held offer submission is required.', 'progress_required');
      if (!body.decision) throw new HttpError(400, 'Choose approve or reject.', 'decision_required');
    }
    if (body.action === 'credit' && typeof body.amountCents !== 'number') {
      throw new HttpError(400, 'Enter an amount.', 'amount_required');
    }
    if (body.action === 'warn' && !body.reason?.trim()) {
      throw new HttpError(400, 'Write a short warning for the user.', 'reason_required');
    }
    if (body.action === 'set_role' && !body.role) {
      throw new HttpError(400, 'Pick a role.', 'role_required');
    }
    if (body.action === 'bot_feedback' && !body.direction) {
      throw new HttpError(400, 'Choose harsher or softer.', 'direction_required');
    }
    if (body.action === 'ban_ip' || body.action === 'unban_ip') {
      if (!body.ip) throw new HttpError(400, 'Enter an IP address.', 'ip_required');
    }
    if (body.action === 'ban_device' || body.action === 'unban_device') {
      if (!body.deviceId) throw new HttpError(400, 'Enter a device id.', 'device_required');
    }

    const result = await runAdminAction(admin, body as AdminActionInput);
    // The action is already committed. A summary refresh failure must not turn
    // a successful approval or moderation action into a 500 for the staff console.
    let summary: Awaited<ReturnType<typeof getAdminSummary>> | null = null;
    try {
      summary = await getAdminSummary(body.search ?? '', admin.role);
    } catch (error) {
      console.warn('[admin] summary refresh after action failed', error);
    }
    return ok({ result, summary });
  });
}
