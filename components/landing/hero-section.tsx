'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BadgeCheck, Check, Sparkles } from '@/components/icons';
import { CryptoTokenIcon } from '@/components/brand/CryptoTokenIcon';
import { DomainIllustration } from '@/components/brand/DomainIllustrations';
import { formatCents } from '@/lib/format';
import { SETTLEMENT_PREVIEW_NETWORKS } from '@/lib/crypto-networks';
import type { LandingOffer } from '@/lib/landing-types';
import { useLandingSession } from './landing-session';

export function HeroSection({
  offers,
  liveOfferCount,
  minCashoutCents,
  minCashoutLabel,
  signedIn,
}: {
  offers: LandingOffer[];
  liveOfferCount: number;
  minCashoutCents: number;
  minCashoutLabel: string;
  signedIn: boolean;
}) {
  const live = useLandingSession();
  const isSignedIn = live ? live.signedIn : signedIn;
  const [credited, setCredited] = useState<string[]>([]);
  const [flash, setFlash] = useState<{ amountCents: number; positive: boolean; nonce: number } | null>(null);
  const [payoutIndex, setPayoutIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPayoutIndex((index) => (index + 1) % Math.max(1, SETTLEMENT_PREVIEW_NETWORKS.length));
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);

  const baseCents = useMemo(
    () => offers.reduce((sum, offer) => sum + offer.payoutCents, 0),
    [offers],
  );
  const creditedOffers = offers.filter((offer) => credited.includes(offer.slug));
  const creditedCents = creditedOffers.reduce((sum, offer) => sum + offer.payoutCents, 0);
  const previewBalanceCents = baseCents + creditedCents;
  const payoutRail = SETTLEMENT_PREVIEW_NETWORKS[payoutIndex % Math.max(1, SETTLEMENT_PREVIEW_NETWORKS.length)];
  const primaryRail = SETTLEMENT_PREVIEW_NETWORKS[0];
  const ready = previewBalanceCents >= minCashoutCents;
  const progress = Math.min(100, Math.round((previewBalanceCents / Math.max(1, minCashoutCents)) * 100));

  function toggleOffer(offer: LandingOffer) {
    const isOn = credited.includes(offer.slug);
    setCredited((current) =>
      isOn ? current.filter((slug) => slug !== offer.slug) : [...current, offer.slug],
    );
    setFlash((current) => ({
      amountCents: offer.payoutCents,
      positive: !isOn,
      nonce: (current?.nonce ?? 0) + 1,
    }));
  }

  return (
    <section className="relative z-10">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 pb-6 pt-5 sm:px-6 sm:pb-7 sm:pt-6 lg:grid-cols-12 lg:gap-8 lg:pb-8 lg:pt-7">
        <div className="animate-fade-up lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            <span className="tabular-nums">{liveOfferCount} offers live</span> · instant crypto payouts
          </div>

          <h1 className="mt-3.5 text-[2rem] font-extrabold leading-[1.06] tracking-tight text-white sm:text-[2.65rem] xl:text-[3.15rem]">
            Get paid for the internet{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
              you already scroll.
            </span>
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Surveys, app trials and game milestones credit your balance server-side in real time. Withdraw
            straight to crypto, with a public receipt and on-chain transaction tracking from the first payout.
          </p>

          <div className="flex flex-col items-stretch gap-2.5 pt-4 sm:flex-row sm:items-center">
            <Link
              href={isSignedIn ? '/dashboard' : '/signup'}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-5 text-sm font-bold text-[#04130D] shadow-[0_0_30px_rgba(16,185,129,0.3)] transition-all hover:brightness-110 active:scale-[0.99] sm:min-h-[48px]"
            >
              {isSignedIn ? 'Open dashboard' : 'Create free account'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={isSignedIn ? '/dashboard/offers' : `/signup?next=${encodeURIComponent('/dashboard/offers')}`}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-white/10 bg-[#11151E] px-5 text-sm font-medium text-slate-200 transition-all hover:bg-[#171C28] sm:min-h-[48px]"
            >
              Explore live offers
            </Link>
          </div>

          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3.5 text-[11.5px] text-slate-400">
            {[
              'No bank account needed',
              'Server-verified postbacks',
              `First cashout from ${minCashoutLabel}`,
            ].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-up [animation-delay:120ms] lg:col-span-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 -z-10 rounded-[32px] bg-gradient-to-br from-emerald-400/15 via-transparent to-teal-500/10 blur-2xl"
          />

          <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0E1117]/95 p-3.5 shadow-[0_24px_70px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Preview balance
                </p>
                <div className="relative mt-0.5 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-3xl">
                    {formatCents(previewBalanceCents)}
                  </p>
                  {flash && (
                    <span
                      key={flash.nonce}
                      aria-live="polite"
                      className={`landing-flash absolute left-0 top-full mt-0.5 whitespace-nowrap text-[11px] font-bold tabular-nums ${
                        flash.positive ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {flash.positive ? '+' : '−'}
                      {formatCents(flash.amountCents)}
                    </span>
                  )}
                </div>
              </div>

              {payoutRail && (
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-[#0A0D14]/90 px-2.5 py-1.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
                  <span key={payoutRail.id} className="animate-tab-in inline-flex items-center gap-1.5">
                    <CryptoTokenIcon
                      symbol={payoutRail.symbol}
                      accentHex={payoutRail.accentHex}
                      network={payoutRail.network}
                      size={18}
                    />
                    <span className="whitespace-nowrap text-[10px] font-semibold text-white sm:text-[10.5px]">
                      {payoutRail.symbol} · {payoutRail.network}
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[9.5px] font-medium text-emerald-300 sm:text-[10px]">
                      <span className="h-1.5 w-1.5 animate-blink rounded-full bg-emerald-400" />
                      payout ready
                    </span>
                  </span>
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 divide-x divide-white/[0.07] rounded-xl bg-[#131720] px-3 py-2 text-xs">
              <div className="min-w-0 pr-2">
                <p className="text-[9px] font-semibold uppercase tracking-[0.11em] text-slate-500">Today</p>
                <p className="mt-0.5 truncate font-semibold tabular-nums text-emerald-300">
                  +{formatCents(creditedCents)}
                </p>
              </div>
              <div className="min-w-0 px-2">
                <p className="text-[9px] font-semibold uppercase tracking-[0.11em] text-slate-500">Tested</p>
                <p className="mt-0.5 truncate font-semibold tabular-nums text-white">
                  {creditedOffers.length}/{offers.length}
                </p>
              </div>
              <div className="min-w-0 pl-2">
                <p className="text-[9px] font-semibold uppercase tracking-[0.11em] text-slate-500">Status</p>
                <p className={`mt-0.5 truncate font-semibold ${ready ? 'text-teal-300' : 'text-amber-300'}`}>
                  {ready ? 'Cashout ready' : 'Building'}
                </p>
              </div>
            </div>

            <div className="mt-2 space-y-1.5">
              {offers.map((offer) => {
                const active = credited.includes(offer.slug);
                return (
                  <button
                    key={offer.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleOffer(offer)}
                    className={`group flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-emerald-500/40 bg-emerald-500/[0.07]'
                        : 'border-white/[0.06] bg-white/[0.02] hover:border-emerald-500/30 hover:bg-white/[0.04]'
                    }`}
                  >
                    <DomainIllustration
                      kind={offer.category}
                      accent={offer.accent}
                      className="h-8 w-8 shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                    />
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-white">
                      {offer.title}
                      <span className="ml-1.5 text-[10px] font-medium text-slate-500">{offer.minutes} min</span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-bold tabular-nums text-emerald-300">
                      +{formatCents(offer.payoutCents)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 rounded-xl border border-white/[0.06] bg-[#0B0E14]/70 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3 text-emerald-300" />
                  Cashout readiness
                </span>
                <span className="tabular-nums">
                  {formatCents(previewBalanceCents)} / {formatCents(minCashoutCents)}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] text-slate-500">
                  {primaryRail && (
                    <CryptoTokenIcon
                      symbol={primaryRail.symbol}
                      accentHex={primaryRail.accentHex}
                      network={primaryRail.network}
                      size={16}
                    />
                  )}
                  <span className="truncate">
                    {primaryRail
                      ? `${primaryRail.symbol} (${primaryRail.network}) · ${primaryRail.name}`
                      : 'Crypto payout rail'}
                  </span>
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${
                    ready
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <BadgeCheck className="h-3 w-3" />
                  {ready ? 'eligible' : `${formatCents(Math.max(0, minCashoutCents - previewBalanceCents))} to go`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
