'use client';

import { useState } from 'react';
import { Check, Copy } from '@/components/icons';

/**
 * Single-line address pill. The first and last characters stay visible while
 * the middle is muted or clipped, so the number never wraps or breaks mid-way
 * on a 320px screen. Works for both masked ("Ygs89N…REB8") and full addresses.
 */
export function MaskedAddressPill({
  address,
  copyValue,
  className = '',
}: {
  address: string;
  /** Text placed on the clipboard. Defaults to the displayed address. */
  copyValue?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const maskedParts = address.includes('…') ? address.split('…') : null;
  const head = maskedParts ? maskedParts[0] : address.slice(0, 4);
  const tail = maskedParts ? (maskedParts[1] ?? '') : address.slice(-4);
  const middle = maskedParts ? '' : address.slice(4, -4);

  async function copy() {
    try {
      await navigator.clipboard.writeText(copyValue ?? address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div
      className={`flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B0E15] py-1.5 pl-3 pr-1.5 ${className}`}
    >
      <span className="flex min-w-0 flex-1 items-center font-mono text-[11px] leading-none sm:text-xs" title={address}>
        <span className="shrink-0 font-semibold text-white">{head}</span>
        {maskedParts ? (
          <span className="shrink-0 px-0.5 text-slate-500">…</span>
        ) : (
          <span className="min-w-0 flex-1 truncate px-1 text-slate-500">{middle}</span>
        )}
        <span className="shrink-0 font-semibold text-mint-300">{tail}</span>
      </span>
      <button
        type="button"
        onClick={() => void copy()}
        className="press grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-mint-400/35 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E15] sm:h-9 sm:w-9"
        aria-label={copied ? 'Address copied' : 'Copy address'}
        title={copied ? 'Copied to clipboard' : 'Copy address'}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
        <span role="status" className="sr-only">
          {copied ? 'Copied to clipboard' : ''}
        </span>
      </button>
    </div>
  );
}
