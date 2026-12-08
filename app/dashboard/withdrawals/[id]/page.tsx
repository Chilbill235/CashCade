import type { Metadata } from 'next';
import { WithdrawalTracker } from '@/components/withdrawals/withdrawal-tracker';

export const metadata: Metadata = { title: 'Payout tracker' };

export default async function WithdrawalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WithdrawalTracker id={id} />;
}
