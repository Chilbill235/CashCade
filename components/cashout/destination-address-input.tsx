'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowRight, Check, ChevronDown, Wallet } from '@/components/icons';
import { CryptoIcon } from '@/components/crypto-icon';
import { checkAddress, type Currency, type SavedAddress } from './types';

export function DestinationAddressInput({
  currency,
  value,
  onChange,
  onPaste,
  savedAddresses,
  onSelectSaved,
  saveAddress,
  onToggleSave,
  addressLabel,
  onAddressLabelChange,
  suggestion,
  onUseSuggestion,
}: {
  currency?: Currency;
  value: string;
  onChange: (value: string) => void;
  onPaste: () => void;
  savedAddresses: SavedAddress[];
  onSelectSaved: (address: string) => void;
  saveAddress: boolean;
  onToggleSave: (checked: boolean) => void;
  addressLabel: string;
  onAddressLabelChange: (value: string) => void;
  suggestion: Currency | null;
  onUseSuggestion: () => void;
}) {
  const [savedOpen, setSavedOpen] = useState(false);
  const trimmed = value.trim();
  const check = checkAddress(currency, trimmed);
  const valid = check.state === 'valid';
  const warning = check.state === 'warning' ? check.message : null;

  return (
    <section className="space-y-3">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <label
          className="flex min-h-7 items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-300"
          htmlFor="address"
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/10 text-[11px] font-bold text-mint-300">
            3
          </span>
          {currency?.ticker ?? 'Wallet'} address
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {savedAddresses.length > 0 && (
            <button
              type="button"
              onClick={() => setSavedOpen((open) => !open)}
              aria-expanded={savedOpen}
              className="press inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-slate-300 transition hover:border-mint-400/30 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            >
              <Wallet className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Saved wallets</span>
              <span className="num rounded bg-white/[0.07] px-1.5 text-[10px] tabular-nums">{savedAddresses.length}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${savedOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onPaste}
            aria-label="Paste wallet address from clipboard"
            className="press inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-mint-400/30 bg-mint-400/[0.1] px-3 text-xs font-semibold text-mint-300 transition hover:bg-mint-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          >
            Paste
          </button>
        </div>
      </div>

      {savedOpen && savedAddresses.length > 0 && (
        <div className="animate-fade-up space-y-2 rounded-2xl border border-white/[0.08] bg-[#0e1117] p-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]">
          {savedAddresses.slice(0, 4).map((saved) => {
            const selected = trimmed === saved.address;
            return (
              <button
                key={saved.id}
                type="button"
                onClick={() => {
                  onSelectSaved(saved.address);
                  setSavedOpen(false);
                }}
                aria-pressed={selected}
                className={`press flex min-h-[3.25rem] w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  selected
                    ? 'border-mint-400/40 bg-mint-400/[0.08]'
                    : 'border-white/[0.08] bg-[#141821] hover:border-white/20'
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                    selected ? 'bg-mint-400/20 text-mint-300' : 'bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {selected ? <Check className="h-3 w-3" /> : <Wallet className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-slate-200">
                      {saved.label ?? 'Saved address'}
                    </span>
                    {saved.isDefault && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-gold">
                        default
                      </span>
                    )}
                  </span>
                  <span className="block truncate font-mono text-[11px] text-slate-400">
                    {saved.address.slice(0, 12)}…{saved.address.slice(-6)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border bg-[#141821] px-3.5 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition ${
          valid
            ? 'border-mint-400/50 ring-2 ring-mint-400/20'
            : warning
              ? 'border-gold/45'
              : 'border-white/[0.08] focus-within:border-mint-400/55 focus-within:ring-2 focus-within:ring-mint-400/20'
        }`}
      >
        {currency ? (
          <CryptoIcon
            src={currency.iconPath}
            ticker={currency.ticker}
            network={null}
            badge={false}
            alt=""
            size={22}
          />
        ) : (
          <Wallet className="h-4 w-4 shrink-0 text-slate-500" />
        )}
        <input
          id="address"
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          placeholder={currency ? `Paste your ${currency.network} wallet address` : 'Paste your wallet address'}
          aria-label={currency ? `${currency.ticker} wallet address on ${currency.network}` : 'Wallet address'}
          className="min-w-0 flex-1 bg-transparent py-0 font-mono text-base text-white outline-none placeholder:text-slate-500 focus-visible:outline-none sm:text-[13px]"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="done"
          aria-describedby="address-hint"
          aria-invalid={warning ? true : undefined}
        />
        {trimmed && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear wallet address"
            className="press inline-flex h-8 shrink-0 items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-semibold text-slate-400 transition hover:border-coral/35 hover:bg-white/[0.05] hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141821]"
          >
            Clear
          </button>
        )}
      </div>

      <div id="address-hint" className="space-y-2">
        {valid && check.validLabel ? (
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-mint-300">
            <Check className="h-3.5 w-3.5 shrink-0" /> {check.validLabel}
          </p>
        ) : warning ? (
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-gold">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{warning}</span>
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-slate-500">{currency?.addressHint}</p>
        )}

        {suggestion && (
          <button
            type="button"
            onClick={onUseSuggestion}
            className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-400/[0.08] px-3.5 py-2.5 text-left text-[11px] font-medium text-sky-200 transition hover:bg-sky-400/15 sm:w-auto"
          >
            <span className="min-w-0">
              This looks like a {suggestion.code.toLowerCase().includes('sol') ? 'Solana' : 'EVM'} address — switch to{' '}
              <span className="font-semibold text-white">
                {suggestion.ticker} · {suggestion.network}
              </span>
              ?
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        )}
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-transparent px-0.5 text-xs text-slate-300 transition hover:text-white">
        <input
          type="checkbox"
          checked={saveAddress}
          onChange={(event) => onToggleSave(event.target.checked)}
          className="h-4 w-4 shrink-0 rounded border-white/20 bg-ink-900 accent-mint-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141821]"
        />
        <span>Save this address for next time</span>
      </label>
      {saveAddress && (
        <>
          <label htmlFor="address-label" className="sr-only">
            Address label (optional)
          </label>
          <input
            id="address-label"
            value={addressLabel}
            onChange={(event) => onAddressLabelChange(event.target.value)}
            placeholder="Label (optional, e.g. Binance)"
            maxLength={40}
            aria-label="Address label (optional)"
            className="input h-11 min-h-[44px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#141821]"
          />
        </>
      )}
    </section>
  );
}
