'use client';

import { ArrowRight, ShieldCheck } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { Badge } from '@/components/ui';
import { formatCents } from '@/lib/format';
import { DestinationPreview } from './destination-preview';
import { checkAddress, type Currency } from './types';

export function StickyPayoutSummary({
  currency,
  amountCents,
  receiveCents,
  feeCents,
  address,
  destinationReady,
  canReview,
  disabledReason,
  onReview,
  onClearAddress,
}: {
  currency?: Currency;
  amountCents: number;
  receiveCents: number;
  feeCents: number;
  address: string;
  destinationReady: boolean;
  canReview: boolean;
  disabledReason: string | null;
  onReview: () => void;
  onClearAddress: () => void;
}) {
  const check = checkAddress(currency, address.trim());
  const addressOk = check.state === 'valid';

  return (
    <div className="notification-scroll hidden lg:sticky lg:top-[calc(var(--header-height)+env(safe-area-inset-top,0px)+1rem)] lg:block lg:max-h-[calc(100dvh-var(--header-height)-env(safe-area-inset-top,0px)-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
      <div className="card overflow-hidden rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="label">Payout summary</p>
          <Badge tone={addressOk ? 'mint' : 'slate'}>{addressOk ? 'ready' : 'draft'}</Badge>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mint-300/80">You receive</p>
            <p className="num mt-1 text-[2.1rem] font-bold leading-none tracking-tight tabular-nums text-mint-300">
              {formatCents(receiveCents)}
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10.5px] font-medium text-slate-300">
              {currency && (
                <CryptoIcon
                  src={currency.iconPath}
                  ticker={currency.ticker}
                  network={null}
                  badge={false}
                  alt=""
                  size={16}
                />
              )}
              {currency ? (
                <span className="flex items-center gap-1.5">
                  <span className="num font-semibold">{currency.ticker}</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-wide"
                    style={{ background: `${currency.brand}22`, color: currency.brand }}
                  >
                    {currency.network}
                  </span>
                </span>
              ) : (
                <span>Choose a network</span>
              )}
            </span>
          </div>
          <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#141821] px-4 py-2.5 text-right">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">You send</p>
            <p className="num mt-1 text-base font-semibold leading-none tabular-nums text-white">{formatCents(amountCents)}</p>
          </div>
        </div>

        <div className="mt-3.5 space-y-2 rounded-xl border border-white/[0.08] bg-[#0e1117] px-3.5 py-3 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">You send</span>
            <span className="num font-medium text-slate-200">{formatCents(amountCents)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">Network fee</span>
            <span className="num font-medium text-slate-200">
              {feeCents > 0 ? formatCents(feeCents) : 'No fee'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400">Arrival</span>
            <span className="num font-medium text-slate-200">~{currency?.arrivalMinutes ?? 5} min</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-2">
            <span className="font-medium text-slate-300">You receive</span>
            <span className="num font-semibold tabular-nums text-mint-300">{formatCents(receiveCents)}</span>
          </div>
        </div>

        <div className="mt-4">
          <DestinationPreview
            currency={currency}
            address={address}
            compact
            onClear={address ? onClearAddress : undefined}
          />
        </div>

        <button
          type="button"
          onClick={onReview}
          disabled={!canReview}
          className="btn-primary mt-4 flex h-12 min-h-[48px] w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
        >
          Review withdrawal
          <ArrowRight className="h-4 w-4 shrink-0" />
        </button>
        <p className="mt-2.5 flex min-h-8 items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-slate-400">
          {disabledReason ? (
            disabledReason
          ) : destinationReady ? (
            <>
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300/80" /> Address locked in this summary.
            </>
          ) : (
            'Add a destination to continue.'
          )}
        </p>
      </div>
    </div>
  );
}
