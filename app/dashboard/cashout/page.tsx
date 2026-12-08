import type { Metadata } from 'next';
import { CashoutForm } from '@/components/cashout/cashout-form';

export const metadata: Metadata = { title: 'Cash out' };

export default function CashoutPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h-display text-2xl font-semibold sm:text-3xl">Cash out</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Crypto withdrawals only. New accounts unlock at $10.00; after your first payout the minimum becomes 5% of
          lifetime earnings with a $5.00 floor.
        </p>
      </div>
      <CashoutForm />
    </div>
  );
}
