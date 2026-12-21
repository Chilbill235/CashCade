import type { Metadata } from 'next';
import { OfferScreen } from '@/components/offers/offer-screen';
import { requireEarningPage } from '@/lib/earning-guard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Qualification check' };

function safeFrom(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/dashboard/offers';
  }
  if (raw.includes('/screen') || raw.includes('/disqualified')) return '/dashboard/offers';
  return raw.slice(0, 300);
}

export default async function OfferScreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { slug } = await params;
  await requireEarningPage(`/dashboard/offers/${slug}/screen`);
  const query = await searchParams;
  return <OfferScreen slug={slug} from={safeFrom(query.from)} />;
}
