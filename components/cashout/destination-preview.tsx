'use client';

import { AlertTriangle, Check, ShieldCheck, Trash2, Wallet } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { CopyField } from '@/components/ui';
import { checkAddress, type Currency } from './types';

export function DestinationPreview({
  currency,
  address,
  compact = false,
  onClear,
}: {
  currency?: Currency;
  address: string;
  compact?: boolean;
  onClear?: () => void;
}) {
  const value = address.trim();
  const ready = value.length >= 20;
  const check = checkAddress(currency, value);
  const warning = ready && check.state === 'warning' ? check.message : null;
  const valid = check.state === 'valid';

  return (
    <div
      className={`rounded-2xl border ${
        valid
          ? 'border-mint-400/30 bg-mint-400/[0.055]'
          : ready
            ? 'border-gold/25 bg-gold/[0.04]'
            : 'border-white/[0.07] bg-[#0e1117]'
      } ${compact ? 'p-3' : 'p-3.5'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="label">Destination preview</p>
        <span
          className={`pill ${
            valid
              ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
              : 'border-white/10 bg-white/[0.04] text-slate-400'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${valid ? 'bg-mint-400' : ready ? 'bg-gold' : 'bg-slate-600'}`} />
          {valid ? 'ready' : ready ? 'check' : 'waiting'}
        </span>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        {currency ? (
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
            style={{ background: `${currency.brand}1f` }}
          >
            <CryptoIcon src={currency.iconPath} ticker={currency.ticker} network={currency.network} alt={`${currency.name} logo`} size={22} />
          </span>
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.05] text-slate-500">
            <Wallet className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">
            {currency ? `${currency.ticker} · ${currency.network}` : 'Choose a network'}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {currency ? `${currency.name} · ~${currency.arrivalMinutes} min` : 'Your payout destination appears here'}
          </p>
        </div>
      </div>

      <div className="mt-2.5">
        {value ? (
          <CopyField value={value} wrap />
        ) : (
          <p className="rounded-xl border border-dashed border-white/10 bg-[#0b0e15] px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-500">
            Paste your wallet address above. The full address stays visible here while you withdraw.
          </p>
        )}
      </div>

      {warning && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-gold/25 bg-gold/[0.07] px-2 py-1.5 text-[11px] leading-relaxed text-gold">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          {warning}
        </p>
      )}

      {ready && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-mint-400/25 bg-mint-400/[0.08] px-2 py-1 text-[10.5px] font-semibold text-mint-300">
            {valid ? <Check className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
            Verify {currency?.network ?? 'network'} network
          </span>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="press inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[10.5px] font-medium text-slate-500 transition hover:text-coral"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      )}

      <p className={`mt-2 text-[11px] leading-relaxed ${valid ? 'text-mint-300/75' : 'text-slate-500'}`}>
        {valid
          ? 'This exact address receives the payout. Check the network before you confirm.'
          : 'The preview updates as you type or pick a saved address.'}
      </p>
    </div>
  );
}
