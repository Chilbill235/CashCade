'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BadgeCheck, Check, Coins, Sparkles, Target } from '@/components/icons';
import { formatCents } from '@/lib/format';
import { SETTLEMENT_PREVIEW_NETWORKS } from '@/lib/crypto-networks';
import type { LandingOffer } from '@/lib/landing-types';
import { OfferIcon } from './offer-icon';
import { TokenBadge } from './token-badge';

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
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 pb-9 pt-7 sm:px-6 sm:pb-10 sm:pt-9 lg:grid-cols-12 lg:gap-10 lg:pb-11 lg:pt-11">
        <div className="animate-fade-up lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            <span className="tabular-nums">{liveOfferCount} offers live</span> · instant crypto payouts
          </div>

          <h1 className="mt-4 text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl xl:text-[3.5rem]">
            Get paid for the internet{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
              you already scroll.
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Surveys, app trials and game milestones credit your balance server-side in real time. Withdraw
            straight to crypto, with a public receipt and on-chain transaction tracking from the first payout.
          </p>

          <div className="flex flex-col items-stretch gap-3 pt-5 sm:flex-row sm:items-center">
            <Link
              href={signedIn ? '/dashboard' : '/signup'}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-6 text-sm font-bold text-[#04130D] shadow-[0_0_30px_rgba(16,185,129,0.3)] transition-all hover:brightness-110 active:scale-[0.99] sm:text-base"
            >
              {signedIn ? 'Open dashboard' : 'Create free account'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={signedIn ? '/dashboard/offers' : `/signup?next=${encodeURIComponent('/dashboard/offers')}`}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/10 bg-[#11151E] px-5 text-sm font-medium text-slate-200 transition-all hover:bg-[#171C28] sm:text-base"
            >
              Explore live offers
            </Link>
          </div>

          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 text-xs text-slate-400">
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
            className="pointer-events-none absolute -inset-4 -z-10 rounded-[36px] bg-gradient-to-br from-emerald-400/15 via-transparent to-teal-500/10 blur-2xl"
          />

          <div className="relative rounded-2xl border border-white/[0.09] bg-[#0E1117]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:p-5">
            {payoutRail && (
              <div className="pointer-events-none absolute -top-3 right-4 z-20 hidden animate-float-slow items-center gap-2 rounded-full border border-white/10 bg-[#0A0D14]/95 px-2.5 py-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.6)] backdrop-blur sm:flex">
                <span key={payoutRail.id} className="animate-tab-in inline-flex items-center gap-2">
                  <TokenBadge symbol={payoutRail.symbol} accentHex={payoutRail.accentHex} size={20} glowing />
                  <span className="text-[10.5px] font-semibold text-white">
                    {payoutRail.symbol} · {payoutRail.network}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-blink rounded-full bg-emerald-400" />
                    payout ready
                  </span>
                </span>
              </div>
            )}

            <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3.5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Preview balance
                </p>
                <div className="relative mt-1 flex items-baseline gap-2">
                  <p className="text-[1.9rem] font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-[2.1rem]">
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
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]">
                <Sparkles className="h-3.5 w-3.5" />
                Interactive preview
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 py-3">
              {[
                { label: 'Today', value: `+${formatCents(creditedCents)}`, icon: Coins, tone: 'text-emerald-300 bg-emerald-500/[0.12] border-emerald-400/25' },
                { label: 'Tested', value: `${creditedOffers.length}/${offers.length}`, icon: BadgeCheck, tone: 'text-sky-300 bg-sky-500/[0.12] border-sky-400/25' },
                { label: 'Status', value: ready ? 'Cashout ready' : 'Building', icon: Target, tone: ready ? 'text-teal-300 bg-teal-500/[0.12] border-teal-300/25' : 'text-amber-300 bg-amber-500/[0.12] border-amber-400/25' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-white/[0.055] bg-[#141821] px-2.5 py-2">
                  <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                    <span className={`grid h-4 w-4 place-items-center rounded-md border ${stat.tone}`}>
                      <stat.icon className="h-2.5 w-2.5" />
                    </span>
                    {stat.label}
                  </p>
                  <p className="mt-1 truncate text-[12px] font-semibold tabular-nums text-white">{stat.value}</p>
                </div>
              ))}
            </div>

            <p className="pb-2 text-[10px] text-slate-600">
              Tap an offer to test how instant server-side crediting feels. This preview starts from the sum of
              the live offers in your dashboard offer wall.
            </p>

            <div className="space-y-2">
              {offers.map((offer) => {
                const active = credited.includes(offer.slug);
                return (
                  <button
                    key={offer.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleOffer(offer)}
                    className={`group flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition sm:p-3 ${
                      active
                        ? 'border-emerald-500/40 bg-emerald-500/[0.07]'
                        : 'border-white/[0.06] bg-white/[0.02] hover:-translate-y-px hover:border-emerald-500/30 hover:bg-white/[0.04]'
                    }`}
                  >
                    <OfferIcon category={offer.category} accent={offer.accent} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-white sm:text-sm">
                        {offer.title}
                      </span>
                      <span className="block truncate text-[10.5px] text-slate-500 sm:text-[11px]">
                        {offer.brand} · {offer.minutes} min · {offer.difficulty}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[13px] font-semibold tabular-nums text-emerald-300 sm:text-sm">
                        {formatCents(offer.payoutCents)}
                      </span>
                      <span
                        className={`mt-0.5 block text-[10px] font-medium ${
                          active ? 'text-emerald-300' : 'text-slate-600 group-hover:text-slate-400'
                        }`}
                      >
                        {active ? 'Simulated credit ✓' : 'Tap to test'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5 rounded-xl border border-white/[0.06] bg-[#0B0E14]/70 px-3 py-3">
              <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                <span>Cashout readiness</span>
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
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-500">
                  {primaryRail && (
                    <TokenBadge symbol={primaryRail.symbol} accentHex={primaryRail.accentHex} size={15} />
                  )}
                  {primaryRail
                    ? `${primaryRail.symbol} (${primaryRail.network}) · ${primaryRail.name}`
                    : 'Crypto payout rail'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold ${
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
