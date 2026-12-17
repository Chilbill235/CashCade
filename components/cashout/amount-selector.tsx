'use client';

import { useMemo } from 'react';
import { BalanceAmount } from '@/components/balance-display';
import { centsToUsdString, formatCents } from '@/lib/format';
import { sanitizeAmount } from './types';

export function AmountSelector({
  amount,
  onAmountChange,
  balance,
  effectiveMin,
  ownerBypass,
  belowMin,
  overBalance,
  amountBelowFee,
  feeCents,
}: {
  amount: string;
  onAmountChange: (value: string) => void;
  balance: number;
  effectiveMin: number;
  ownerBypass: boolean;
  belowMin: boolean;
  overBalance: boolean;
  amountBelowFee: boolean;
  feeCents: number;
}) {
  const presets = useMemo(() => {
    const raw = [
      { label: '25%', value: Math.floor(balance * 0.25) },
      { label: '50%', value: Math.floor(balance * 0.5) },
      { label: '75%', value: Math.floor(balance * 0.75) },
      { label: 'MAX', value: balance },
    ];
    const seen = new Set<number>();
    return raw.filter((preset) => {
      if (preset.value <= 0 || preset.value > balance) return false;
      if (seen.has(preset.value)) return false;
      seen.add(preset.value);
      return true;
    });
  }, [balance]);

  return (
    <section className="space-y-3">
      <div className="flex min-h-7 items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
          1
        </span>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">Amount</p>
        <span className="num ml-auto text-[11px] tabular-nums text-slate-400">
          {ownerBypass ? 'any amount' : `min ${formatCents(effectiveMin)}`}
        </span>
      </div>

      <div className="rounded-2xl border border-white/[0.07] bg-[#141821] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition focus-within:border-mint-400/50 focus-within:ring-2 focus-within:ring-mint-400/20">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <label className="label" htmlFor="amount">
            Amount (USD)
          </label>
          <button
            type="button"
            onClick={() => onAmountChange(balance > 0 ? centsToUsdString(balance) : '')}
            aria-label={`Use full available balance of ${formatCents(balance)}`}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[11px] text-slate-400 transition hover:bg-white/[0.04] hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141821]"
          >
            available <BalanceAmount cents={balance} className="num font-semibold text-slate-200" />
          </button>
        </div>

        <div className="mt-1 flex items-center gap-1.5">
          <span className="num text-2xl font-medium text-slate-500">$</span>
          <input
            id="amount"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            value={amount}
            onChange={(event) => onAmountChange(sanitizeAmount(event.target.value))}
            className="num w-full min-w-0 bg-transparent py-1 text-3xl font-bold tracking-tight tabular-nums text-white outline-none placeholder:text-slate-700 sm:text-4xl"
            placeholder="0.00"
            aria-describedby="amount-hint"
          />
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2.5">
          {presets.map((preset) => {
            const blocked = preset.value < effectiveMin;
            const active = Math.round((Number.parseFloat(amount) || 0) * 100) === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onAmountChange(centsToUsdString(preset.value))}
                disabled={blocked}
                title={blocked ? `Minimum is ${formatCents(effectiveMin)}` : undefined}
                aria-pressed={active}
                aria-label={`${preset.label} of available balance${blocked ? `, below minimum ${formatCents(effectiveMin)}` : ''}`}
                className={`press num h-10 min-h-[40px] w-full rounded-xl border px-2 text-xs font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141821] ${
                  active
                    ? 'border-mint-400/60 bg-mint-400/15 text-mint-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-mint-400/40 hover:text-mint-300'
                } disabled:cursor-not-allowed disabled:opacity-35`}
              >
                {preset.label}
              </button>
            );
          })}
          {presets.length < 4 &&
            Array.from({ length: 4 - presets.length }).map((_, index) => (
              <span key={`pad-${index}`} className="h-10 min-h-[40px] rounded-xl border border-dashed border-white/[0.06]" aria-hidden="true" />
            ))}
        </div>

        <div className="mt-2.5 flex min-h-[1.25rem] flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] tabular-nums">
          <span id="amount-hint" className="num text-slate-400">
            {ownerBypass ? 'min $0.01' : `min ${formatCents(effectiveMin)}`}
          </span>
          {belowMin && (
            <span className="text-gold">
              {ownerBypass ? 'Smallest withdrawal is $0.01.' : `Minimum is ${formatCents(effectiveMin)}.`}
            </span>
          )}
          {overBalance && <span className="text-coral">More than your available balance.</span>}
          {amountBelowFee && (
            <span className="text-coral">Must be more than the {formatCents(feeCents)} network fee.</span>
          )}
        </div>
      </div>
    </section>
  );
}
