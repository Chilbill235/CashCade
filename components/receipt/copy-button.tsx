'use client';

import { useState } from 'react';
import { Check, Copy } from '@/components/icons';

export function ReceiptCopyButton({
  value,
  label = 'Copy link',
  copiedLabel = 'Copied to clipboard!',
  variant = 'pill',
  className = '',
  ariaLabel,
}: {
  /** Text to copy. Defaults to the current page URL. */
  value?: string;
  label?: string;
  copiedLabel?: string;
  variant?: 'pill' | 'button' | 'icon' | 'icon-sm';
  className?: string;
  ariaLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = value ?? window.location.href;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  }

  if (variant === 'icon' || variant === 'icon-sm') {
    const size = variant === 'icon' ? 'h-11 w-11' : 'h-11 w-11 sm:h-7 sm:w-7';
    return (
      <button
        type="button"
        onClick={() => void copy()}
        className={`press grid shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-mint-400/35 hover:text-mint-300 ${size} ${className}`}
        aria-label={ariaLabel ?? (copied ? 'Copied' : label)}
        title={copied ? copiedLabel : label}
      >
        {copied ? (
          <Check className={variant === 'icon' ? 'h-4 w-4 text-mint-300' : 'h-3.5 w-3.5 text-mint-300'} />
        ) : (
          <Copy className={variant === 'icon' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        )}
        <span role="status" className="sr-only">
          {copied ? copiedLabel : ''}
        </span>
      </button>
    );
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={() => void copy()}
        className={`press btn-ghost min-h-[44px] w-full justify-center ${className}`}
        aria-label={ariaLabel ?? label}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? copiedLabel : label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className={`press inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-slate-300 transition hover:border-mint-400/35 hover:text-mint-300 sm:min-h-8 ${className}`}
      aria-label={ariaLabel ?? label}
    >
      {copied ? <Check className="h-3 w-3 text-mint-300" /> : <Copy className="h-3 w-3" />}
      {copied ? copiedLabel : label}
    </button>
  );
}
