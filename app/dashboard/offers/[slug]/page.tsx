import type { Metadata } from 'next';
import { OfferDetail } from '@/components/offers/offer-detail';

export const metadata: Metadata = { title: 'Task' };

export default async function OfferPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <OfferDetail slug={slug} />;
}
