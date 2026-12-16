import type { Metadata } from 'next';
import { Gift } from '@/components/icons';
import { OffersBrowser } from '@/components/offers/offers-browser';
import { PageHeader } from '@/components/ui';
import { requireEarningPage } from '@/lib/earning-guard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Offer wall' };

export default async function OffersPage() {
  await requireEarningPage('/dashboard/offers');
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Earn"
        title="Offer wall"
        icon={<Gift className="h-5 w-5" />}
        subtitle="Every offer is verified server-side. Answers never leave the server until you submit, and credits are idempotent so you cannot be double-charged or double-paid."
      />
      <OffersBrowser />
    </div>
  );
}
