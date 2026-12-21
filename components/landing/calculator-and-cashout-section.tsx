'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { useLandingSession } from './landing-session';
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
import { CryptoTokenIcon } from '@/components/brand/CryptoTokenIcon';
import { formatCents } from '@/lib/format';
import { SETTLEMENT_PREVIEW_NETWORKS } from '@/lib/crypto-networks';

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
  const live = useLandingSession();
  const isSignedIn = live ? live.signedIn : signedIn;
  const startHref = isSignedIn ? '/dashboard' : '/signup';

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
    <section className="relative z-10 border-y border-white/[0.06] bg-[#090B10]/55 py-8">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 sm:px-6 lg:grid-cols-12">
        {/* Earnings calculator */}
        <div id="calculator" className="min-w-0 scroll-mt-20 lg:col-span-6">
          <div className="h-full rounded-2xl border border-white/[0.07] bg-[#0E1117]/80 p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
                  Earnings calculator
                </p>
                <h2 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                  A few offers a week adds up fast.
                </h2>
              </div>
              <span className="hidden items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/[0.08] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-flex">
                <Calculator className="h-3 w-3" /> Live average
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Move the slider for a simple monthly estimate based on the live average payout of{' '}
              <span className="font-semibold text-white">{formatCents(averagePayoutCents)}</span> across the active
              offer wall.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: 'Avg payout', value: formatCents(averagePayoutCents), icon: Coins },
                { label: 'Offers live', value: String(offerCount), icon: Calculator },
                { label: 'First cashout', value: minCashoutLabel, icon: TrendingUp },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/[0.06] bg-[#121720] px-2.5 py-2">
                  <p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                    <item.icon className="h-3 w-3 shrink-0 text-emerald-300" />
                    <span className="truncate">{item.label}</span>
                  </p>
                  <p className="mt-1 truncate text-[13px] font-bold tabular-nums text-white">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-3.5 rounded-xl border border-emerald-500/20 bg-[#121822] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={sliderId} className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Offers per week
                </label>
                <div className="flex items-center gap-1">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPerWeek(preset)}
                      aria-pressed={perWeek === preset}
                      className={`min-h-[32px] rounded-full border px-2.5 text-[10px] font-semibold transition ${
                        perWeek === preset
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                      }`}
                    >
                      {preset}/wk
                    </button>
                  ))}
                  <span className="ml-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-emerald-300">
                    {perWeek} offers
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
                className="range-mint mt-3.5 min-h-[44px]"
                style={{
                  background: `linear-gradient(to right, #4ef2c0 0%, #22d3a0 ${sliderFill}%, rgba(255,255,255,0.08) ${sliderFill}%, rgba(255,255,255,0.08) 100%)`,
                }}
                aria-valuetext={`${perWeek} offers per week`}
              />

              <div className="mt-2 flex items-end justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0B0E14]/70 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.13em] text-emerald-200/75">
                    Estimated monthly
                  </p>
                  <p className="mt-0.5 text-3xl font-extrabold leading-none tabular-nums tracking-tight text-white">
                    {formatCents(monthlyCents)}
                  </p>
                  <p className="mt-1 text-[10px] tabular-nums text-slate-500">
                    {formatCents(weeklyCents)} per week at {formatCents(averagePayoutCents)} average
                  </p>
                </div>
                <div className="shrink-0 text-right text-[10px] tabular-nums text-slate-500">
                  <p>
                    First cashout
                    <span className="mt-0.5 block font-semibold text-white">{firstCashoutEta}</span>
                  </p>
                  <p className="mt-1.5">
                    Yearly pace
                    <span className="mt-0.5 block font-semibold text-white">{formatCents(monthlyCents * 12)}</span>
                  </p>
                </div>
              </div>
            </div>

            <Link
              href={startHref}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-sm font-bold text-[#04130D] shadow-[0_0_26px_rgba(16,185,129,0.25)] transition-all hover:brightness-110 active:scale-[0.99]"
            >
              {isSignedIn ? 'Open dashboard' : 'Start earning'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-1.5 text-center text-[10px] leading-relaxed text-slate-600">
              Estimates only. Actual payouts depend on the offers you complete and verify.
            </p>
          </div>
        </div>

        {/* Live on-chain cashout proof */}
        <div id="payouts" className="min-w-0 scroll-mt-20 lg:col-span-6">
          <div className="h-full rounded-2xl border border-white/[0.07] bg-[#0E1117]/80 p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
                  Instant crypto cashouts
                </p>
                <h2 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                  Crypto only. <span className="text-emerald-300">No bank, no waiting week.</span>
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[9.5px] font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                confirmed preview
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Withdrawals run through NOWPayments payout batches. First cashout unlocks at{' '}
              <span className="font-semibold text-white">{minCashoutLabel}</span>. After that, the minimum is{' '}
              {laterPercent}% of lifetime earnings with a {laterFloorLabel} floor.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: 'First cashout', value: `${minCashoutLabel} minimum`, icon: Wallet, tone: 'text-teal-300' },
                { label: 'After first payout', value: `${laterPercent}% of lifetime`, icon: TrendingUp, tone: 'text-emerald-300' },
                { label: 'Fees', value: 'Network fee only', icon: Coins, tone: 'text-amber-300' },
                { label: 'Tracking', value: 'Tx hash + explorer', icon: BadgeCheck, tone: 'text-sky-300' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/[0.06] bg-[#121720] px-2.5 py-2">
                  <p className="flex items-center justify-between gap-2 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                    <span className="truncate">{item.label}</span>
                    <item.icon className={`h-3 w-3 shrink-0 ${item.tone}`} />
                  </p>
                  <p className="mt-1 truncate text-[12px] font-semibold text-white">{item.value}</p>
                  {item.label === 'Fees' && (
                    <p className="mt-0.5 truncate text-[9.5px] text-slate-500">
                      From {formatCents(cheapestFeeCents)} on {cheapestNetworkLabel}
                    </p>
                  )}
                  {item.label === 'After first payout' && (
                    <p className="mt-0.5 truncate text-[9.5px] text-slate-500">{laterFloorLabel} floor</p>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3.5 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0B0E14]/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Settlement tracker <span className="ml-1 text-slate-600">· preview</span>
                </p>
                <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
                  <Clock3 className="h-3 w-3 text-emerald-300" />
                  {fastestArrivalMinutes}–{slowestArrivalMinutes} min typical
                </span>
              </div>

              {SETTLEMENT_PREVIEW_NETWORKS.length > 1 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {SETTLEMENT_PREVIEW_NETWORKS.map((rail) => {
                    const active = rail.id === activeRail?.id;
                    return (
                      <button
                        key={rail.id}
                        type="button"
                        onClick={() => setRailId(rail.id)}
                        aria-pressed={active}
                        style={active ? { borderColor: `${rail.accentHex}80`, backgroundColor: `${rail.accentHex}18` } : undefined}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                          active
                            ? 'text-white'
                            : 'border-white/[0.08] bg-white/[0.025] text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <CryptoTokenIcon symbol={rail.symbol} accentHex={rail.accentHex} network={rail.network} size={18} />
                        {rail.symbol} · {rail.network}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeRail && (
                <div key={activeRail.id} className="animate-tab-in">
                  <div className="mt-3 flex flex-wrap items-end justify-between gap-2 border-b border-white/[0.06] pb-3">
                    <div>
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                        Withdrawal amount
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-3xl">
                        {minCashoutLabel}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        in {activeRail.symbol} · {activeRail.network}
                      </p>
                    </div>
                    <div className="text-right text-[10px] tabular-nums text-slate-400">
                      <p>
                        Fee <span className="font-semibold text-white">{activeRail.estFee}</span>
                      </p>
                      <p className="mt-0.5">
                        ETA <span className="font-semibold text-white">{activeRail.estArrival}</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                    {[
                      ['Requested', 'From balance'],
                      ['Queued', 'Batch accepted'],
                      ['Broadcast', `Sent on ${activeRail.network}`],
                      ['Confirmed', 'Wallet updated'],
                    ].map(([title, detail]) => (
                      <div key={title} className="flex gap-2">
                        <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-white">{title}</p>
                          <p className="truncate text-[9.5px] text-slate-500">{detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <Fingerprint className="h-3.5 w-3.5 shrink-0 text-emerald-300/80" />
                    <code className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-400">
                      {txHash.slice(0, 8)}…{txHash.slice(-4)}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyHash()}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 text-[10px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
                      aria-label="Copy preview transaction hash"
                    >
                      {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <span className="hidden shrink-0 text-[9.5px] font-medium text-slate-500 sm:inline">
                      {activeRail.explorerHost}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[9.5px] leading-relaxed text-slate-600">
                    Interactive preview with illustrative values. Real withdrawals show the confirmed{' '}
                    {activeRail.network} transaction hash and a public receipt link.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
