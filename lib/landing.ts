import { formatCents } from './format';
import { OFFERS, type Offer } from './offers/catalog';
import { CRYPTO_NETWORKS } from './crypto-networks';
import {
  FIRST_CASHOUT_MIN_CENTS,
  LATER_CASHOUT_FLOOR_CENTS,
  LATER_CASHOUT_PERCENT,
} from './wallet';
import type { LandingFaq, LandingOffer } from './landing-types';

function toLandingOffer(offer: Offer): LandingOffer {
  return {
    slug: offer.slug,
    title: offer.title,
    brand: offer.brand,
    glyph: offer.glyph,
    accent: offer.accent,
    category: offer.category,
    payoutCents: offer.payoutCents,
    minutes: offer.minutes,
    difficulty: offer.difficulty,
    tagline: offer.tagline,
    hot: Boolean(offer.hot),
    premium: Boolean(offer.premium),
    kind: offer.kind,
  };
}

/**
 * Everything the landing page renders is computed from the same sources the
 * product uses: the live offer catalog, CURRENCIES payout rails and the wallet
 * cashout constants. Change a payout rule or add a network in one place and
 * the hero, marquee, calculator, FAQ and footer all follow.
 */
export function getLandingData(siteName: string) {
  const offerCount = OFFERS.length;
  const averagePayoutCents = Math.round(
    OFFERS.reduce((sum, offer) => sum + offer.payoutCents, 0) / Math.max(1, offerCount),
  );
  const ranked = [...OFFERS].sort((a, b) => {
    const score = (offer: Offer) => Number(Boolean(offer.hot)) * 2 + Number(Boolean(offer.premium));
    return score(b) - score(a) || b.payoutCents - a.payoutCents;
  });
  const heroOffers = ranked.slice(0, 3).map(toLandingOffer);
  const wallOffers = ranked.slice(0, 9).map(toLandingOffer);

  const minCashoutCents = FIRST_CASHOUT_MIN_CENTS;
  const minCashoutLabel = formatCents(minCashoutCents);
  const laterPercent = LATER_CASHOUT_PERCENT;
  const laterFloorCents = LATER_CASHOUT_FLOOR_CENTS;
  const laterFloorLabel = formatCents(laterFloorCents);

  const networks = CRYPTO_NETWORKS;
  const cheapest = [...networks].sort((a, b) => a.feeCents - b.feeCents)[0];
  const fastest = [...networks].sort((a, b) => a.arrivalMinutes - b.arrivalMinutes)[0];
  const slowest = [...networks].sort((a, b) => b.arrivalMinutes - a.arrivalMinutes)[0];
  const examples = networks
    .slice(0, 4)
    .map((network) => `${network.symbol} on ${network.network}`)
    .join(', ');

  const faqs: LandingFaq[] = [
    {
      question: 'How do I get paid?',
      answer: `Create a free ${siteName} account, complete offers and cash out to a crypto wallet through NOWPayments. There are ${networks.length} payout rails, including ${examples}. Your first cashout unlocks at ${minCashoutLabel}.`,
    },
    {
      question: 'Do I need a bank account?',
      answer: `No. ${siteName} pays in crypto only, so you never need a bank account. You only need a wallet address for the coin and network you choose. Check that the address matches the selected network before you submit.`,
    },
    {
      question: 'How fast are payouts?',
      answer: `Most payouts queue as soon as they are approved. Typical arrival is ${fastest?.arrivalMinutes ?? 2}–${slowest?.arrivalMinutes ?? 30} minutes depending on the network, and network fees start at ${formatCents(cheapest?.feeCents ?? 0)} on ${cheapest?.symbol ?? 'SOL'} (${cheapest?.network ?? 'Solana'}). Each payout shows four stages: requested, payout queued, broadcast, and confirmed, with a transaction hash and explorer link.`,
    },
    {
      question: 'How are offers verified?',
      answer:
        'Offers are checked on the server. Answers stay on the server until you submit, elapsed-time checks catch rushed tasks, and credits are idempotent so a retry cannot pay you twice or charge you twice.',
    },
    {
      question: 'What if an offer does not credit?',
      answer:
        'Open the offer from your dashboard and check its status first. If it still looks wrong, contact support from your account with the offer name and the time you completed it. The support team reviews the verification record before any manual credit.',
    },
  ];

  return {
    siteName,
    offerCount,
    averagePayoutCents,
    heroOffers,
    wallOffers,
    minCashoutCents,
    minCashoutLabel,
    laterPercent,
    laterFloorCents,
    laterFloorLabel,
    cheapestFeeCents: cheapest?.feeCents ?? 0,
    cheapestNetworkLabel: `${cheapest?.symbol ?? 'SOL'} (${cheapest?.network ?? 'Solana'})`,
    fastestArrivalMinutes: fastest?.arrivalMinutes ?? 2,
    slowestArrivalMinutes: slowest?.arrivalMinutes ?? 30,
    networkCount: networks.length,
    faqs,
  };
}

export type LandingData = ReturnType<typeof getLandingData>;
