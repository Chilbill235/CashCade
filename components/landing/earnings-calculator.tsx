'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { ArrowRight, Calculator, Coins, TrendingUp } from '@/components/icons';
import { formatCents } from '@/lib/format';

const FIRST_CASHOUT_CENTS = 1_000;

export function EarningsCalculator({
  averagePayoutCents,
  offerCount,
}: {
  averagePayoutCents: number;
  offerCount: number;
}) {
  const [perWeek, setPerWeek] = useState(5);
  const sliderId = useId();
  const weeklyCents = perWeek * averagePayoutCents;
  const monthlyCents = Math.round(weeklyCents * 4.33);
  const weeksToCashout = Math.max(1, Math.ceil(FIRST_CASHOUT_CENTS / Math.max(1, weeklyCents)));

  return (
    <section id="calculator" className="relative z-10 py-14 sm:py-20">
      <div className="shell grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
        <div>
          <p className="eyebrow">Earnings calculator</p>
          <h2 className="h-display mt-2 max-w-xl text-2xl font-semibold sm:text-4xl">
            A few offers a week adds up fast.
          </h2>
          <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-slate-400 sm:text-sm">
            Move the slider to see a simple monthly estimate. It uses the average payout across the live offer wall,
            so the number stays honest instead of promising a jackpot.
          </p>

          <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
            {[
              { label: 'Average payout', value: formatCents(averagePayoutCents), icon: Coins },
              { label: 'Offers live', value: String(offerCount), icon: Calculator },
              { label: 'First cashout', value: formatCents(FIRST_CASHOUT_CENTS), icon: TrendingUp },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint-400/10 text-mint-300">
                  <item.icon className="h-4 w-4" />
                </span>
                <p className="mt-3 text-[10px] uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                <p className="num mt-1 text-lg font-semibold text-white">{item.value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="card relative overflow-hidden p-5 sm:p-6">
          <span aria-hidden="true" className="corner-glow -right-24 -top-28 h-56 w-56" />
          <div className="relative">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={sliderId} className="label">
                Offers per week
              </label>
              <span className="pill border-mint-400/30 bg-mint-400/10 text-mint-300">
                {perWeek} {perWeek === 1 ? 'offer' : 'offers'}
              </span>
            </div>
            <input
              id={sliderId}
              type="range"
              min={1}
              max={25}
              step={1}
              value={perWeek}
              onChange={(event) => setPerWeek(Number(event.target.value))}
              className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full bg-white/[0.08] accent-mint-400"
              aria-valuetext={`${perWeek} offers per week`}
            />
            <div className="mt-2 flex justify-between text-[10px] text-slate-600">
              <span>1</span>
              <span>25</span>
            </div>

            <div className="mt-5 rounded-2xl border border-mint-400/20 bg-gradient-to-br from-mint-400/[0.12] to-transparent p-4">
              <p className="label text-mint-200/80">Estimated monthly</p>
              <p className="num mt-1 text-4xl font-semibold leading-none text-white">{formatCents(monthlyCents)}</p>
              <p className="mt-2 text-[11px] text-slate-400">
                {formatCents(weeklyCents)} per week at {formatCents(averagePayoutCents)} average
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-[0.1em] text-slate-500">First cashout</p>
                <p className="num mt-1 text-sm font-semibold text-white">
                  {weeksToCashout} {weeksToCashout === 1 ? 'week' : 'weeks'}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-[0.1em] text-slate-500">Yearly pace</p>
                <p className="num mt-1 text-sm font-semibold text-white">{formatCents(monthlyCents * 12)}</p>
              </div>
            </div>

            <Link href="/signup" className="btn-primary mt-4 w-full justify-center">
              Start earning
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-600">
              Estimates only. Your payout depends on the offers you complete and verify.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
