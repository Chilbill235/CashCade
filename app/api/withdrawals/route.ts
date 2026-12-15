import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { listWithdrawals, syncActiveWithdrawals } from '@/lib/withdrawals';
import { computeCashoutRule } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    // Pull the newest live payouts before listing so a completed payout is not
    // shown as still processing when the user opens the history page.
    await syncActiveWithdrawals(account.id, 3).catch(() => undefined);
    const withdrawals = await listWithdrawals(account.id, 40);
    return ok({
      withdrawals,
      rule: computeCashoutRule(account),
      balanceCents: account.balance_cents,
    });
  });
}
