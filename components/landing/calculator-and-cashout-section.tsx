'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  Check,
  Clock3,
  Coins,
  Copy,
  Fingerprint,
  TrendingUp,
  Wallet,
} from '@/components/icons';
import { formatCents } from '@/lib/format';
import { SETTLEMENT_PREVIEW_NETWORKS } from '@/lib/crypto-networks';
import { TokenBadge } from './token-badge';

const PRESETS = [3, 10, 20];
const TX_PREVIEW: Record<string, string> = {
  usdttrc20: '8f4c1d7a9e2b6c3f5a0d8e7b1c4f9a2e6d3b7c1f8a5e2d9c4b6f1a3e7d9c2b5a',
  sol: '5xQ2mN8vR4tK7pL9cW3zH6jY1bF8dS2gA4uE7nM3qT6vX9kP2rC',
  btc: '4c1f8a5e2d9c4b6f1a3e7d9c2b5a8f4c1d7a9e2b6c3f5a0d8e7b1c4f9a2e',
};

export function CalculatorAndCashoutSection({
  averagePayoutCents,
  offerCount,
  minCashoutCents,
  minCashoutLabel,
  laterPercent,
  laterFloorLabel,
  cheapestFeeCents,
  cheapestNetworkLabel,
  fastestArrivalMinutes,
  slowestArrivalMinutes,
  signedIn,
}: {
  averagePayoutCents: number;
  offerCount: number;
  minCashoutCents: number;
  minCashoutLabel: string;
  laterPercent: number;
  laterFloorLabel: string;
  cheapestFeeCents: number;
  cheapestNetworkLabel: string;
  fastestArrivalMinutes: number;
  slowestArrivalMinutes: number;
  signedIn: boolean;
}) {
  const [perWeek, setPerWeek] = useState(5);
  const [railId, setRailId] = useState(SETTLEMENT_PREVIEW_NETWORKS[0]?.id ?? '');
  const [copied, setCopied] = useState(false);
  const sliderId = useId();

  const weeklyCents = perWeek * averagePayoutCents;
  const monthlyCents = Math.round(weeklyCents * 4.33);
  const weeksToCashout = Math.max(1, Math.ceil(minCashoutCents / Math.max(1, weeklyCents)));
  const firstCashoutEta =
    weeklyCents >= minCashoutCents ? 'This week' : `${weeksToCashout} ${weeksToCashout === 1 ? 'week' : 'weeks'}`;
  const sliderFill = ((perWeek - 1) / 24) * 100;
  const activeRail =
    SETTLEMENT_PREVIEW_NETWORKS.find((rail) => rail.id === railId) ?? SETTLEMENT_PREVIEW_NETWORKS[0];
  const txHash = activeRail ? TX_PREVIEW[activeRail.id] ?? '' : '';
  const startHref = signedIn ? '/dashboard' : '/signup';

  async function copyHash() {
    if (!txHash) return;
    try {
      await navigator.clipboard.writeText(txHash);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <section id="calculator" className="relative z-10 scroll-mt-20 py-11 sm:py-12 lg:py-14">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
              Earnings calculator
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-[2rem]">
              A few offers a week adds up fast.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-400">
              Move the slider to see a simple monthly estimate. It uses the real live average payout of{' '}
              <span className="font-semibold text-white">{formatCents(averagePayoutCents)}</span> across the active
              offer wall, never an inflated jackpot number.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              {[
                { label: 'Avg payout', value: formatCents(averagePayoutCents), icon: Coins },
                { label: 'Offers live', value: String(offerCount), icon: Calculator },
                { label: 'First cashout', value: minCashoutLabel, icon: TrendingUp },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/[0.07] bg-[#0E1117] px-3 py-3 sm:px-4 sm:py-3.5"
                >
                  <span className="icon-tile relative grid h-8 w-8 place-items-center rounded-lg border border-emerald-400/20 bg-emerald-500/[0.1] text-emerald-300">
                    <item.icon className="relative z-10 h-4 w-4" />
                  </span>
                  <p className="mt-2.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-white sm:text-base">{item.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E1117]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.55),inset_0_1px_0_0_rgba(255,255,255,0.07)] sm:p-5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl"
              />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor={sliderId} className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Offers per week
                  </label>
                  <div className="flex items-center gap-1.5">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPerWeek(preset)}
                        aria-pressed={perWeek === preset}
                        className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                          perWeek === preset
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset}/wk
                      </button>
                    ))}
                    <span className="ml-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-semibold tabular-nums text-emerald-300">
                      {perWeek} {perWeek === 1 ? 'offer' : 'offers'}
                    </span>
                  </div>
                </div>

                <input
                  id={sliderId}
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={perWeek}
                  onChange={(event) => setPerWeek(Number(event.target.value))}
                  className="range-mint mt-4"
                  style={{
                    background: `linear-gradient(to right, #4ef2c0 0%, #22d3a0 ${sliderFill}%, rgba(255,255,255,0.08) ${sliderFill}%, rgba(255,255,255,0.08) 100%)`,
                  }}
                  aria-valuetext={`${perWeek} offers per week`}
                />
                <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-slate-600">
                  <span>1</span>
                  <span>25</span>
                </div>

                <div className="mt-4 rounded-xl border border-emerald-500/25 bg-[#121822] p-4 sm:p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-200/80">
                    Estimated monthly
                  </p>
                  <p className="mt-1 text-4xl font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-5xl">
                    {formatCents(monthlyCents)}
                  </p>
                  <p className="mt-2 text-[11px] tabular-nums text-slate-400">
                    {formatCents(weeklyCents)} per week at {formatCents(averagePayoutCents)} average
                  </p>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                      First cashout
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-white">{firstCashoutEta}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                      Yearly pace
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                      {formatCents(monthlyCents * 12)}
                    </p>
                  </div>
                </div>

                <Link
                  href={startHref}
                  className="mt-3.5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-5 text-sm font-bold text-[#04130D] shadow-[0_0_26px_rgba(16,185,129,0.25)] transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  {signedIn ? 'Open dashboard' : 'Start earning'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-600">
                  Estimates only. Actual payouts depend on the offers you complete and verify.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="payouts"
        className="relative z-10 scroll-mt-20 border-y border-white/[0.06] bg-[#090B10]/60 py-11 sm:py-12 lg:py-14"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
              Instant crypto cashouts
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-[2rem]">
              Crypto only.{' '}
              <span className="text-emerald-300">No bank, no waiting week.</span>
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-400">
              Withdrawals run through NOWPayments payout batches. Your first cashout unlocks at{' '}
              <span className="font-semibold text-white">{minCashoutLabel}</span>. After that, the minimum is{' '}
              {laterPercent}% of lifetime earnings with a {laterFloorLabel} floor. Every stage sends a notification
              and a public receipt with its transaction hash.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {[
                { label: 'First cashout', value: `${minCashoutLabel} minimum`, hint: 'Unlocks after your first tasks', icon: Wallet, tone: 'text-teal-300' },
                {
                  label: 'After first payout',
                  value: `${laterPercent}% of lifetime earned`,
                  hint: `${laterFloorLabel} floor`,
                  icon: TrendingUp,
                  tone: 'text-emerald-300',
                },
                {
                  label: 'Fees',
                  value: 'Network fee only',
                  hint: `From ${formatCents(cheapestFeeCents)} on ${cheapestNetworkLabel}`,
                  icon: Coins,
                  tone: 'text-amber-300',
                },
                { label: 'Tracking', value: 'Tx hash + explorer URL', hint: 'Public receipt page', icon: BadgeCheck, tone: 'text-sky-300' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/[0.07] bg-[#0E1117] px-3.5 py-3 transition hover:border-white/[0.14]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                      {item.label}
                    </p>
                    <span className={`icon-tile grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] ${item.tone}`}>
                      <item.icon className="relative z-10 h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] font-semibold text-white">{item.value}</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{item.hint}</p>
                </div>
              ))}
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-3.5 w-3.5 text-emerald-300" />
                Typical arrival {fastestArrivalMinutes}–{slowestArrivalMinutes} min
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-3.5 w-3.5 text-emerald-300" />
                Server-verified payouts
              </span>
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E1117]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.55),inset_0_1px_0_0_rgba(255,255,255,0.07)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Settlement tracker
                  </p>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Preview
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  confirmed
                </span>
              </div>

              {SETTLEMENT_PREVIEW_NETWORKS.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {SETTLEMENT_PREVIEW_NETWORKS.map((rail) => {
                    const active = rail.id === activeRail?.id;
                    return (
                      <button
                        key={rail.id}
                        type="button"
                        onClick={() => setRailId(rail.id)}
                        aria-pressed={active}
                        style={active ? { borderColor: `${rail.accentHex}80`, backgroundColor: `${rail.accentHex}18` } : undefined}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border px-3 text-[11px] font-semibold transition ${
                          active
                            ? 'text-white'
                            : 'border-white/[0.08] bg-white/[0.025] text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <TokenBadge symbol={rail.symbol} accentHex={rail.accentHex} size={18} />
                        {rail.symbol} · {rail.network}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeRail && (
                <div key={activeRail.id} className="animate-tab-in">
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-b border-white/[0.06] pb-4">
                    <div>
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                        Withdrawal amount
                      </p>
                      <p className="mt-0.5 text-3xl font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-4xl">
                        {minCashoutLabel}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        in {activeRail.symbol} · {activeRail.network}
                      </p>
                    </div>
                    <div className="text-right text-[10.5px] tabular-nums text-slate-400">
                      <p>
                        Fee <span className="font-semibold text-white">{activeRail.estFee}</span>
                      </p>
                      <p className="mt-0.5">
                        ETA <span className="font-semibold text-white">{activeRail.estArrival}</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    {[
                      ['Requested', 'From your available balance'],
                      ['Payout queued', 'NOWPayments payout batch accepted'],
                      ['Broadcast', `Sent on ${activeRail.network}`],
                      ['Confirmed', 'Wallet balance updated on-chain'],
                    ].map(([title, detail], index) => (
                      <div key={title} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                            <Check className="h-3 w-3" />
                          </span>
                          {index < 3 && <span className="mt-1 h-5 w-px bg-white/10" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-white">{title}</p>
                          <p className="text-[11px] text-slate-500">{detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0B0E14]/70 px-3 py-2.5">
                    <Fingerprint className="h-4 w-4 shrink-0 text-emerald-300/80" />
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-400">
                      {txHash.slice(0, 8)}…{txHash.slice(-4)}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyHash()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
                      aria-label="Copy preview transaction hash"
                    >
                      {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <span className="shrink-0 text-[10px] font-medium text-slate-500">{activeRail.explorerHost}</span>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
                    Interactive preview with illustrative values. Real withdrawals show the confirmed{activeRail ? ` ${activeRail.network}` : ''}{' '}
                    transaction hash and a public receipt link.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
