import type { Metadata } from 'next';
import { CashoutForm } from '@/components/cashout/cashout-form';
import { requireEarningPage } from '@/lib/earning-guard';

export const metadata: Metadata = { title: 'Cash out' };
export default async function CashoutPage() {
  const account = await requireEarningPage('/dashboard/cashout');
  const owner = account?.role === 'owner';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h-display text-2xl font-semibold sm:text-3xl">Cash out</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          {owner
            ? 'Owner account: there is no minimum and no waiting period. Send any available balance to your wallet at any time.'
            : 'Crypto withdrawals only. New accounts unlock at $10.00; after your first payout the minimum becomes 5% of lifetime earnings with a $5.00 floor.'}
        </p>
      </div>
      <CashoutForm />
    </div>
  );
}
