'use client';

import { useState } from 'react';
import { ArrowRight, ChevronDown, Lock, Wallet } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { formatCents } from '@/lib/format';
import { DestinationPreview } from './destination-preview';
import type { Currency } from './types';

export function MobileStickyCheckoutBar({
  step,
  currency,
  address,
  amountCents,
  receiveCents,
  feeCents,
  canReview,
  providerReady,
  accountFrozen,
  onReview,
  onConfirm,
  onClearAddress,
}: {
  step: 'form' | 'review';
  currency?: Currency;
  address: string;
  amountCents: number;
  receiveCents: number;
  feeCents: number;
  canReview: boolean;
  providerReady: boolean;
  accountFrozen: boolean;
  onReview: () => void;
  onConfirm: () => void;
  onClearAddress: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const receiveDisabled = step === 'review' ? !providerReady || accountFrozen : !canReview;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-2 px-3 lg:hidden">
      {expanded && (
        <div className="pointer-events-auto w-full max-w-xl animate-fade-up overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#090e12]/95 p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.96)] backdrop-blur-md">
          <DestinationPreview
            currency={currency}
            address={address}
            compact
            onClear={address ? onClearAddress : undefined}
          />
          <div className="mt-2.5 space-y-2 rounded-xl border border-white/[0.08] bg-[#0b0e15] px-3.5 py-3 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-400">You send</span>
              <span className="num font-medium text-slate-200">{formatCents(amountCents)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Network fee</span>
              <span className="num font-medium text-slate-200">{formatCents(feeCents)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-400">Arrival</span>
              <span className="num font-medium text-slate-200">~{currency?.arrivalMinutes ?? 5} min</span>
            </div>
          </div>
        </div>
      )}

      <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/10 bg-[#090e12]/95 px-3.5 py-3 shadow-[0_20px_50px_-22px_rgba(0,0,0,0.95)] backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.05]"
            style={currency ? { background: `${currency.brand}1f` } : undefined}
          >
            {currency ? (
              <CryptoIcon
                src={currency.iconPath}
                ticker={currency.ticker}
                network={null}
                badge={false}
                alt=""
                size={26}
              />
            ) : (
              <Wallet className="h-4 w-4 text-slate-500" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mint-300/75">You receive</p>
            <p className="num truncate text-lg font-bold leading-tight tabular-nums text-mint-300">
              {formatCents(receiveCents)}
              {currency ? (
                <span className="ml-1.5 text-[11px] font-medium text-slate-400">{currency.ticker}</span>
              ) : null}
            </p>
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
              className="mt-1 flex min-h-7 w-full items-center gap-1.5 text-left"
            >
              <span className="num truncate text-[10.5px] tabular-nums text-slate-400">
                {currency ? `${currency.network} · fee ${formatCents(feeCents)} · ~${currency.arrivalMinutes} min` : 'Choose a network'}
              </span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[10.5px] font-semibold text-mint-300/85">
                {expanded ? 'Hide' : 'Details'}
                <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={step === 'review' ? onConfirm : onReview}
            disabled={receiveDisabled}
            className="btn-primary ml-auto h-11 min-h-11 shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0f12] disabled:opacity-50"
          >
            {step === 'review' ? <Lock className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
            {step === 'review' ? 'Confirm' : 'Review'}
          </button>
        </div>
      </div>
    </div>
  );
}
