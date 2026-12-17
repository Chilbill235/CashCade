'use client';

import Link from 'next/link';
import { ArrowRight, Coins, ExternalLink, ShieldCheck, Sparkles, Wallet } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { DomainIllustration } from '@/components/brand/DomainIllustrations';
import { Badge, Progress, StatusPill } from '@/components/ui';
import { BalanceAmount } from '@/components/balance-display';
import { currencyIconPath } from '@/lib/currencies';
import { formatCents } from '@/lib/format';
import type { WithdrawalView } from '@/lib/view-types';
import type { Meta } from './types';

function RecentActivity({ recent }: { recent: WithdrawalView[] }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex min-h-[3.25rem] flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3 sm:px-5">
        <h2 className="label text-slate-300">Recent activity</h2>
        <Link
          href="/dashboard/withdrawals"
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg text-[11px] font-semibold text-mint-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
        >
          View all <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="flex min-h-[4.75rem] items-center gap-3 px-4 py-4">
          <DomainIllustration kind="payout" className="h-12 w-12 shrink-0 drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]" />
          <p className="text-[11px] leading-relaxed text-slate-400">
            No payouts yet. Your first withdrawal appears here with its status, tx hash and explorer link.
          </p>
        </div>
      ) : (
        <div className="space-y-2 p-3 sm:p-4">
          {recent.map((item) => (
            <div
              key={item.id}
              className="flex min-h-[3.75rem] items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.015] p-3.5 transition hover:border-white/[0.15] sm:p-4"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.04]">
                {currencyIconPath(item.currency) ? (
                  <CryptoIcon
                    src={currencyIconPath(item.currency)!}
                    ticker={item.ticker}
                    network={null}
                    badge={false}
                    alt={`${item.ticker} logo`}
                    size={26}
                  />
                ) : (
                  <Wallet className="h-4 w-4 text-slate-400" />
                )}
              </span>
              <Link
                href={`/dashboard/withdrawals/${item.id}`}
                className="group min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="num text-sm font-semibold tabular-nums text-white transition group-hover:text-mint-300">
                    {formatCents(item.amountCents)}
                  </span>
                  <span className="truncate text-[11px] tabular-nums text-slate-400">
                    {item.ticker} · {item.network}
                  </span>
                </span>
                <StatusPill status={item.status} />
              </Link>
              {item.explorerUrl ? (
                <a
                  href={item.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open transaction on the block explorer"
                  title="Open transaction on the block explorer"
                  className="press grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-mint-400/25 bg-mint-400/[0.08] text-mint-300 transition hover:bg-mint-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <Link
                  href={`/dashboard/withdrawals/${item.id}`}
                  aria-label={`Open payout tracker for ${formatCents(item.amountCents)} ${item.ticker}`}
                  className="press grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] text-slate-500 transition hover:border-mint-400/30 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ActivityAndLimitsBento({
  meta,
  ownerBypass,
  balance,
  effectiveMin,
  progress,
  recent,
  totalCashedOutCents,
  cashoutCount,
  payoutAuthOk,
  payoutRateLimited,
  payoutAuthError,
}: {
  meta: Meta;
  ownerBypass: boolean;
  balance: number;
  effectiveMin: number;
  progress: number;
  recent: WithdrawalView[];
  totalCashedOutCents: number;
  cashoutCount: number;
  payoutAuthOk: boolean;
  payoutRateLimited: boolean;
  payoutAuthError: string | null;
}) {
  const engineRows: Array<[string, string]> = [
    [
      'Provider',
      meta.providers.demoPayouts
        ? 'Demo engine'
        : meta.providers.nowpayments
          ? payoutAuthOk
            ? 'NOWPayments (live)'
            : payoutRateLimited
              ? 'NOWPayments (rate limited)'
              : 'NOWPayments (auth failed)'
          : 'NOWPayments (auth missing)',
    ],
    ['Method', 'Crypto only'],
    ['Minimum', ownerBypass ? 'None (owner)' : meta.rule.firstCashout ? '$10.00 first payout' : '$5.00 / 5% rule'],
    ['Tracking', 'Tx hash + explorer'],
  ];

  return (
    <div className="space-y-4">
      <RecentActivity recent={recent} />

      <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
        <section className="card flex h-full flex-col justify-between rounded-2xl p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="label">Readiness</p>
              <Badge tone={ownerBypass || balance >= effectiveMin ? 'mint' : 'slate'}>
                {ownerBypass ? 'unlimited' : balance >= effectiveMin ? 'ready' : 'not yet'}
              </Badge>
            </div>
            <BalanceAmount cents={balance} className="num mt-2 block text-xl font-semibold tabular-nums text-white" />
            {ownerBypass ? (
              <p className="mt-1 text-[11px] text-gold">No minimum · withdraw any amount, any time</p>
            ) : (
              <p className="num mt-1 text-[11px] leading-relaxed tabular-nums text-slate-400">
                {meta.rule.firstCashout
                  ? `First cashout unlocks at ${formatCents(meta.rule.minCents)}`
                  : `Minimum ${formatCents(meta.rule.minCents)} · 5% of ${formatCents(meta.lifetimeEarnedCents)} lifetime`}
              </p>
            )}
            <Progress value={progress} className="mt-2.5" />
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">{meta.rule.detail}</p>
        </section>

        <section className="card flex h-full flex-col justify-between rounded-2xl p-5">
          <div>
            <p className="label">Payout engine</p>
            <div className="mt-3 space-y-2 text-[11px] tabular-nums">
              {engineRows.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">{label}</span>
                  <span className="num text-right font-medium text-slate-200">{value}</span>
                </div>
              ))}
            </div>
            {meta.providers.demoPayouts && (
              <p className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2.5 text-[10.5px] leading-relaxed text-gold">
                Demo mode is on. Payouts move through queued → processing → broadcast → confirmed on a timer.
              </p>
            )}
            {!meta.providers.demoPayouts && !meta.providers.nowpayments && (
              <p className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2.5 text-[10.5px] leading-relaxed text-coral">
                Live payouts are paused because provider credentials are incomplete. Requests are refunded safely.
              </p>
            )}
            {!meta.providers.demoPayouts && meta.providers.nowpayments && !payoutAuthOk && (
              <p className="mt-3 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2.5 text-[10.5px] leading-relaxed text-coral">
                {payoutRateLimited
                  ? 'NOWPayments is rate-limiting the payout check. Wait a minute, then retry.'
                  : 'NOWPayments rejected the payout credentials, so withdrawals are paused.'}{' '}
                {payoutAuthError ? <span className="text-coral/70">({payoutAuthError.slice(0, 120)})</span> : null}
              </p>
            )}
          </div>
        </section>

        <section className="card flex h-full flex-col justify-between rounded-2xl p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-plum-500/15 text-plum-300">
                <Wallet className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-white">Need a wallet?</p>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
              USDT on TRON is the cheapest network for small payouts. Always verify the network matches before
              confirming.
            </p>
          </div>
          <Link
            href="/dashboard/withdrawals"
            className="mt-4 inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-xl px-1 text-[11px] font-semibold text-mint-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1117]"
          >
            Track existing payouts <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        <section className="card flex h-full flex-col justify-between rounded-2xl p-5">
          <div>
            <p className="label">Lifetime totals</p>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div>
                <p className="num text-lg font-semibold tabular-nums text-white">{formatCents(meta.lifetimeEarnedCents)}</p>
                <p className="text-[11px] text-slate-500">earned</p>
              </div>
              <div className="text-right">
                <p className="num text-lg font-semibold tabular-nums text-mint-300">{formatCents(totalCashedOutCents)}</p>
                <p className="text-[11px] text-slate-500">cashed out</p>
              </div>
            </div>
          </div>
          <div className="mt-4 space-y-2 text-[11px] leading-relaxed text-slate-400">
            <p className="flex items-start gap-2">
              <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{cashoutCount} completed withdrawal request{cashoutCount === 1 ? '' : 's'}</span>
            </p>
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Crypto payouts settle on-chain, usually in minutes.</span>
            </p>
          </div>
        </section>
      </div>

      <p className="flex items-center justify-center gap-1.5 px-2 pb-2 text-center text-[11px] leading-relaxed text-slate-500">
        <Sparkles className="h-3.5 w-3.5 shrink-0" /> Payouts are irreversible · always check the network before you send
      </p>
    </div>
  );
}
