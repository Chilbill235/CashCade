import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { getLandingData } from '@/lib/landing';
import { getMaintenanceSettings } from '@/lib/maintenance';
import { demoPayoutsEnabled } from '@/lib/nowpayments';
import { supportSiteName } from '@/lib/support';
import { PageSplash } from '@/components/page-splash';
import { PublicNavbar } from '@/components/landing/public-navbar';
import { HeroSection } from '@/components/landing/hero-section';
import { CryptoNetworkMarquee } from '@/components/landing/crypto-network-marquee';
import { LiveOfferShowcase } from '@/components/landing/live-offer-showcase';
import { CalculatorAndCashoutSection } from '@/components/landing/calculator-and-cashout-section';
import { FaqAndFooter } from '@/components/landing/faq-and-footer';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const siteName = supportSiteName();
  const data = getLandingData(siteName);
  return {
    title: { absolute: `${siteName} — crypto payouts for real tasks` },
    description: `Complete surveys, app trials and game milestones and cash out in crypto from ${data.minCashoutLabel}. ${data.networkCount} payout rails with live on-chain tracking.`,
  };
}

export default async function LandingPage() {
  const siteName = supportSiteName();
  const [account, maintenance] = await Promise.all([
    getSessionAccount().catch(() => null),
    getMaintenanceSettings().catch(() => ({ enabled: false })),
  ]);
  const signedIn = Boolean(account && account.status !== 'banned');
  const data = getLandingData(siteName);
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: data.faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <div id="top" className="relative min-h-screen bg-[#07080C] text-slate-200">
      <PageSplash />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-x-0 top-0 h-[760px]"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 50% -5%, rgba(16, 185, 129, 0.13), rgba(20, 184, 166, 0.04), transparent)',
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-[640px] opacity-[0.035]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            maskImage: 'radial-gradient(ellipse at 50% 0%, black 10%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 10%, transparent 72%)',
          }}
        />
      </div>

      <PublicNavbar siteName={siteName} signedIn={signedIn} balanceCents={account?.balance_cents ?? 0} />

      <main className="relative">
        <HeroSection
          offers={data.heroOffers}
          liveOfferCount={data.offerCount}
          minCashoutCents={data.minCashoutCents}
          minCashoutLabel={data.minCashoutLabel}
          signedIn={signedIn}
        />

        <CryptoNetworkMarquee />

        <LiveOfferShowcase
          offers={data.featuredOffers}
          offerCount={data.offerCount}
          signedIn={signedIn}
        />

        <CalculatorAndCashoutSection
          averagePayoutCents={data.averagePayoutCents}
          offerCount={data.offerCount}
          minCashoutCents={data.minCashoutCents}
          minCashoutLabel={data.minCashoutLabel}
          laterPercent={data.laterPercent}
          laterFloorLabel={data.laterFloorLabel}
          cheapestFeeCents={data.cheapestFeeCents}
          cheapestNetworkLabel={data.cheapestNetworkLabel}
          fastestArrivalMinutes={data.fastestArrivalMinutes}
          slowestArrivalMinutes={data.slowestArrivalMinutes}
          signedIn={signedIn}
        />

        <FaqAndFooter
          siteName={siteName}
          faqs={data.faqs}
          signedIn={signedIn}
          minCashoutLabel={data.minCashoutLabel}
          maintenanceOn={Boolean(maintenance?.enabled)}
          demoPayouts={demoPayoutsEnabled()}
        />
      </main>
    </div>
  );
}
