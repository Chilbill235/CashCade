import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { listWithdrawals } from '@/lib/withdrawals';
import { computeCashoutRule } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const withdrawals = await listWithdrawals(account.id, 40);
    return ok({
      withdrawals,
      rule: computeCashoutRule(account),
      balanceCents: account.balance_cents,
    });
  });
}
