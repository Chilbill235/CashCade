'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, ShieldCheck, Trash2, Wallet } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import type { AddressVerifyResult } from '@/lib/address-verify';
import { AddressVerifyModal } from './address-verify-modal';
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
  const [copied, setCopied] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(null);
  const value = address.trim();
  const ready = value.length >= 20;
  const check = checkAddress(currency, value);
  const warning = ready && check.state === 'warning' ? check.message : null;
  const valid = check.state === 'valid';
  const verifyKey = currency ? `${currency.code}:${value}` : null;
  const verified = Boolean(verifyKey && verifiedKey === verifyKey);

  useEffect(() => {
    setVerifiedKey(null);
  }, [verifyKey]);

  const handleVerifyResult = useCallback((result: AddressVerifyResult) => {
    setVerifiedKey(result.valid ? `${result.currency}:${result.address}` : null);
  }, []);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div
      className={`rounded-2xl border ${
        valid
          ? 'border-mint-400/30 bg-mint-400/[0.055]'
          : ready
            ? 'border-gold/25 bg-gold/[0.04]'
            : 'border-white/[0.08] bg-[#0e1117]'
      } ${compact ? 'p-4' : 'p-4 sm:p-5'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label text-slate-300">Destination preview</p>
        <span
          className={`pill ${
            valid
              ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
              : ready
                ? 'border-gold/25 bg-gold/10 text-gold'
                : 'border-white/10 bg-white/[0.04] text-slate-300'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${verified || valid ? 'bg-mint-400' : ready ? 'bg-gold' : 'bg-slate-500'}`} />
          {verified ? 'verified' : valid ? 'ready' : ready ? 'check' : 'waiting'}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        {currency ? (
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
            style={{ background: `${currency.brand}1f` }}
          >
            <CryptoIcon
              src={currency.iconPath}
              ticker={currency.ticker}
              network={null}
              badge={false}
              alt={`${currency.name} logo`}
              size={28}
            />
          </span>
        ) : (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-slate-500">
            <Wallet className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-semibold text-white">
            {currency ? (
              <>
                <span className="font-bold">{currency.ticker}</span>
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide"
                  style={{ background: `${currency.brand}22`, color: currency.brand }}
                >
                  {currency.network}
                </span>
              </>
            ) : (
              'Choose a network'
            )}
          </p>
          <p className="mt-1 truncate text-[11px] tabular-nums text-slate-400">
            {currency ? (
              <>
                {currency.name} · ~<span className="num">{currency.arrivalMinutes}</span> min
              </>
            ) : (
              'Your payout destination appears here'
            )}
          </p>
        </div>
      </div>

      <div className="mt-3">
        {value ? (
          <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0b0e15] p-3">
            <code
              title={value}
              className="min-w-0 flex-1 break-all font-mono text-xs leading-relaxed text-slate-200 sm:text-sm"
            >
              {value}
            </code>
            <button
              type="button"
              onClick={() => void copyAddress()}
              aria-label={copied ? 'Destination address copied' : 'Copy destination address'}
              title={copied ? 'Copied to clipboard' : 'Copy destination address'}
              className="press grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 transition hover:border-mint-400/35 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0e15]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-mint-300" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <span role="status" className="sr-only">
              {copied ? 'Destination address copied' : ''}
            </span>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-white/[0.08] bg-[#0b0e15] p-3 text-[11.5px] leading-relaxed text-slate-400">
            Paste your wallet address above. The full address stays visible here while you withdraw.
          </p>
        )}
      </div>

      {warning && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2 text-[11px] leading-relaxed text-gold">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          {warning}
        </p>
      )}

      {ready && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
          <button
            type="button"
            onClick={() => setVerifyOpen(true)}
            className={`press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] ${
              verified
                ? 'border-mint-400/40 bg-mint-400/[0.14] text-mint-200 hover:bg-mint-400/[0.2]'
                : 'border-mint-400/25 bg-mint-400/[0.08] text-mint-300 hover:border-mint-400/45 hover:bg-mint-400/[0.14]'
            }`}
          >
            {verified ? <Check className="h-3.5 w-3.5 shrink-0" /> : <ShieldCheck className="h-3.5 w-3.5 shrink-0" />}
            {verified ? 'Verified' : `Verify ${currency?.network ?? 'network'} address`}
          </button>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear destination address"
              className="press inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            >
              <Trash2 className="h-3 w-3 shrink-0" /> Clear
            </button>
          )}
        </div>
      )}

      <p className={`mt-2.5 text-[11px] leading-relaxed ${valid ? 'text-mint-300/80' : 'text-slate-400'}`}>
        {verified
          ? 'Server check passed. This exact address receives the payout on the selected network.'
          : valid
            ? 'This exact address receives the payout. Run the address check before you confirm.'
            : 'The preview updates as you type or pick a saved address.'}
      </p>

      <AddressVerifyModal
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        currency={currency}
        address={value}
        onResult={handleVerifyResult}
      />
    </div>
  );
}
