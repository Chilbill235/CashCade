import type { Metadata } from 'next';
import { Gamepad2 } from '@/components/icons';
import { OffersBrowser } from '@/components/offers/offers-browser';
import { PageHeader } from '@/components/ui';
import { requireEarningPage } from '@/lib/earning-guard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Games' };

export default async function GamesPage() {
  await requireEarningPage('/dashboard/games');
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Arcade"
        title="Games"
        icon={<Gamepad2 className="h-5 w-5" />}
        subtitle="6 built-in arcade games, each with its own mechanics and 10–15 minutes of tracked levels. Install, open and every level are verified on our own server — no App Store or Apple SDK needed — and the credit lands automatically."
      />
      <OffersBrowser initialCategory="gaming" />
    </div>
  );
}
