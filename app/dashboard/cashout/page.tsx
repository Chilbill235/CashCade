import type { Metadata } from 'next';
import { Banknote } from '@/components/icons';
import { CashoutForm } from '@/components/cashout/cashout-form';
import { Badge, PageHeader } from '@/components/ui';
import { requireEarningPage } from '@/lib/earning-guard';

export const metadata: Metadata = { title: 'Cash out' };
export default async function CashoutPage() {
  const account = await requireEarningPage('/dashboard/cashout');
  const owner = account?.role === 'owner';

  return (
    <div className="space-y-4 pb-10 sm:space-y-5">
      <PageHeader
        eyebrow="Payouts"
        title="Cash out"
        icon={<Banknote className="h-5 w-5" />}
        badge={<Badge tone={owner ? 'gold' : 'mint'}>{owner ? 'no minimum' : 'crypto only'}</Badge>}
        subtitle={
          owner
            ? 'Owner account: there is no minimum and no waiting period. Send any available balance to your wallet at any time.'
            : 'Crypto withdrawals only. New accounts unlock at $10.00; after your first payout the minimum becomes 5% of lifetime earnings with a $5.00 floor.'
        }
      />
      <CashoutForm />
    </div>
  );
}
