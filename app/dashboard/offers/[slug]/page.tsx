import type { Metadata } from 'next';
import { OfferDetail } from '@/components/offers/offer-detail';
import { requireEarningPage } from '@/lib/earning-guard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Task' };
export default async function OfferPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireEarningPage(`/dashboard/offers/${slug}`);
  return <OfferDetail slug={slug} />;
}
