import Link from 'next/link';
import { ArrowRight, Flame } from '@/components/icons';
import { DomainIllustration } from '@/components/brand/DomainIllustrations';
import { formatCents } from '@/lib/format';
import type { LandingOffer } from '@/lib/landing-types';

export function CompactOfferWall({
  offers,
  signedIn,
}: {
  offers: LandingOffer[];
  signedIn: boolean;
}) {
  return (
    <section id="offers" className="relative z-10 scroll-mt-20 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
              Live offer wall
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-[1.8rem]">
              Pick a task. Get paid.
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-400">
              Every card is live in the offer wall and credits server-side after verification.
            </p>
          </div>
          <Link
            href={signedIn ? '/dashboard/offers' : `/signup?next=${encodeURIComponent('/dashboard/offers')}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-emerald-300 transition hover:text-emerald-200"
          >
            Open full wall
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar md:mx-0 md:grid md:grid-cols-3 md:gap-3.5 md:overflow-visible md:px-0 md:pb-0">
          {offers.map((offer) => (
            <Link
              key={offer.slug}
              href={
                signedIn
                  ? `/dashboard/offers/${offer.slug}`
                  : `/signup?next=${encodeURIComponent(`/dashboard/offers/${offer.slug}`)}`
              }
              className="group flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col rounded-2xl border border-white/[0.07] bg-[#0E1117]/90 p-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/30 hover:bg-[#121720] md:w-auto md:max-w-none"
            >
              <div className="flex items-start justify-between gap-2">
                <DomainIllustration
                  kind={offer.category}
                  accent={offer.accent}
                  className="h-10 w-10 shrink-0 drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
                />
                {offer.hot && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                    <Flame className="h-2.5 w-2.5" />
                    Hot
                  </span>
                )}
              </div>

              <p className="mt-2.5 truncate text-[13.5px] font-semibold text-white transition group-hover:text-emerald-100">
                {offer.title}
              </p>
              <p className="mt-1 line-clamp-2 min-h-[2rem] text-[11px] leading-relaxed text-slate-500">
                {offer.tagline}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                <span className="truncate text-[10.5px] text-slate-500">
                  {offer.brand} · {offer.minutes} min · {offer.difficulty}
                </span>
                <span className="shrink-0 text-[15px] font-extrabold tabular-nums tracking-tight text-emerald-300">
                  {formatCents(offer.payoutCents)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
