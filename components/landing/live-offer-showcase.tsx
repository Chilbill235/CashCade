import Link from 'next/link';
import { ArrowRight, Clock3 } from 'lucide-react';
import { formatCents } from '@/lib/format';
import type { LandingOffer } from '@/lib/landing-types';

const CATEGORY_LABELS: Record<string, string> = {
  survey: 'SURVEY',
  shopping: 'SHOPPING',
  gaming: 'GAME',
  finance: 'FINANCE',
  apps: 'APP',
  video: 'VIDEO',
  daily: 'DAILY',
};

function badgeFor(offer: LandingOffer): { label: string; className: string } {
  if (offer.hot) {
    return { label: 'HOT', className: 'border-amber-500/30 bg-amber-500/10 text-amber-300' };
  }
  if (offer.premium) {
    return { label: 'INSTANT', className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' };
  }
  const label = CATEGORY_LABELS[offer.category] ?? offer.category.toUpperCase();
  if (offer.category === 'survey') {
    return { label, className: 'border-sky-400/25 bg-sky-400/10 text-sky-300' };
  }
  if (offer.category === 'gaming' || offer.category === 'apps') {
    return { label, className: 'border-violet-400/25 bg-violet-400/10 text-violet-300' };
  }
  return { label, className: 'border-white/10 bg-white/[0.04] text-slate-300' };
}

export function LiveOfferShowcase({
  offers,
  offerCount,
  signedIn,
}: {
  offers: LandingOffer[];
  offerCount: number;
  signedIn: boolean;
}) {
  const maxPayout = Math.max(1, ...offers.map((offer) => offer.payoutCents));
  const browseHref = signedIn ? '/dashboard/offers' : `/signup?next=${encodeURIComponent('/dashboard/offers')}`;

  return (
    <section id="offers" className="relative z-10 scroll-mt-20 py-11 sm:py-12 lg:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">The offer wall</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-[2rem]">
              Real tasks. Real payouts.
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-400">
              Exact payouts, time estimates and verification rules are shown upfront before you start. No hidden
              thresholds, no surprise reversals.
            </p>
          </div>
          <Link
            href={browseHref}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-4 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/35 hover:bg-emerald-500/[0.06] hover:text-white"
          >
            Browse all {offerCount} offers
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="no-scrollbar -mx-4 mt-6 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 sm:mt-7 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
          {offers.map((offer) => {
            const badge = badgeFor(offer);
            const href = signedIn
              ? `/dashboard/offers/${offer.slug}`
              : `/signup?next=${encodeURIComponent(`/dashboard/offers/${offer.slug}`)}`;
            return (
              <Link
                key={offer.slug}
                href={href}
                className="group flex w-[82vw] max-w-[340px] shrink-0 snap-start flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0E1117] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/35 hover:shadow-[0_16px_40px_rgba(0,0,0,0.6)] md:w-auto md:max-w-none"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg"
                      style={{ background: `${offer.accent}1f`, color: offer.accent }}
                    >
                      {offer.glyph}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-lg font-bold leading-snug text-white transition-colors group-hover:text-emerald-300">
                    {offer.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-400">{offer.tagline}</p>
                </div>

                <div className="mt-5">
                  <div className="flex items-end justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock3 className="h-3.5 w-3.5" />
                      {offer.minutes} min · {offer.difficulty}
                    </span>
                    <span className="text-xl font-extrabold tabular-nums tracking-tight text-emerald-400">
                      {formatCents(offer.payoutCents)}
                    </span>
                  </div>
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(12, Math.round((offer.payoutCents / maxPayout) * 100))}%`,
                        background: `linear-gradient(90deg, ${offer.accent}, #34d399)`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-[10px] text-slate-600">by {offer.brand}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
