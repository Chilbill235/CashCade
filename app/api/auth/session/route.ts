import { handler, ok } from '@/lib/api';
import { getSessionAccount, SESSION_COOKIE } from '@/lib/auth';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await getSessionAccount();
    if (!account) return ok({ authenticated: false, account: null });
    const store = await cookies();
    return ok({
      authenticated: true,
      cookie: Boolean(store.get(SESSION_COOKIE)),
      account: {
        id: account.id,
        username: account.username,
        email: account.email,
        balanceCents: account.balance_cents,
        memberSince: account.created_at,
        status: account.status,
        statusReason: account.status_reason,
        // Lets the suspended page count down a temporary ban/freeze live.
        statusUntil: account.status_until,
        role: account.role,
      },
    });
  });
}
