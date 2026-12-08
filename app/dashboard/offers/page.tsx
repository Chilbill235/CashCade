import type { Metadata } from 'next';
import { OffersBrowser } from '@/components/offers/offers-browser';
import { requireEarningPage } from '@/lib/earning-guard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Offer wall' };

export default async function OffersPage() {
  await requireEarningPage('/dashboard/offers');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h-display text-2xl font-semibold sm:text-3xl">Offer wall</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Every offer is verified server-side. Answers never leave the server until you submit, and credits are
          idempotent so you cannot be double-charged or double-paid.
        </p>
      </div>
      <OffersBrowser />
    </div>
  );
}
