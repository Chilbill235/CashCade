import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, HttpError, clientIp, userAgent } from '@/lib/api';
import { requireAccount, logAudit, revokeCurrentSession, deleteSessions } from '@/lib/auth';
import { one, query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  // Optional for Google sign-ups, which have no password of their own yet.
  password: z.string().max(200).optional(),
  confirm: z.literal('DELETE'),
});

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    await rateLimit(`delete:${account.id}`, 3, 900);
    const body = schema.parse(await readJson(req));

    if (account.password_set) {
      const row = await one<{ password_hash: string }>(`select password_hash from accounts where id = $1`, [
        account.id,
      ]);
      if (!body.password || !row || !(await bcrypt.compare(body.password, row.password_hash))) {
        throw new HttpError(400, 'Password is incorrect.', 'bad_password');
      }
    }
    if (account.balance_cents >= 1000) {
      throw new HttpError(
        400,
        `Cash out your ${(account.balance_cents / 100).toFixed(2)} balance before closing the account. Balances under $10 are forfeited.`,
        'balance_remaining',
      );
    }

    await query(`update accounts set status = 'closed', updated_at = now() where id = $1`, [account.id]);
    // Every session row is deleted (not flagged) so the closed account leaves no
    // live-looking session behind in Neon, and no device keeps its push channel.
    await deleteSessions(account.id);
    await query(`delete from push_subscriptions where account_id = $1`, [account.id]).catch(
      () => undefined,
    );
    await logAudit(account.id, 'account_closed', {
      ip: clientIp(req),
      userAgent: userAgent(req),
      balanceCents: account.balance_cents,
    });
    await revokeCurrentSession();

    return ok({ closed: true });
  });
}
