'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from '@/components/icons';

export function ClaimRewardButton({
  code,
  amountLabel,
  label,
  ctaLabel,
}: {
  code: string;
  amountLabel: string;
  label: string;
  ctaLabel?: string;
}) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string | null;
    display: string | null;
    label: string;
    balanceChanged: boolean;
    balanceLabel: string | null;
  } | null>(null);

  async function claim() {
    setStatus('busy');
    setError(null);
    try {
      const response = await fetch('/api/promo/claim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus('error');
        setError(data?.error ?? 'Could not claim this reward right now.');
        return;
      }
      setResult({
        message: typeof data.message === 'string' ? data.message : null,
        display: typeof data.display === 'string' ? data.display : null,
        label: typeof data.label === 'string' ? data.label : label,
        balanceChanged: Boolean(data.balanceChanged),
        balanceLabel:
          typeof data.balanceCents === 'number' ? `$${(Number(data.balanceCents) / 100).toFixed(2)}` : null,
      });
      setStatus('done');
    } catch {
      setStatus('error');
      setError('Network error. Please try again.');
    }
  }

  if (status === 'done' && result) {
    return (
      <div className="rounded-2xl border border-mint-400/25 bg-mint-400/[0.08] p-4 text-center animate-pop-in">
        <CheckCircle2 className="mx-auto h-8 w-8 text-mint-300" />
        <p className="mt-2 text-sm font-semibold text-white">{result.label} claimed</p>
        {result.display && (
          <p className="num mt-1 text-lg font-semibold text-mint-200">{result.display}</p>
        )}
        {result.message && (
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{result.message}</p>
        )}
        {result.balanceChanged && (
          <p className="mt-1.5 text-[11px] text-slate-400">
            Your balance is now <span className="font-semibold text-mint-200">{result.balanceLabel ?? 'updated'}</span>.
          </p>
        )}
        <Link href="/dashboard" className="btn-primary btn-sm mt-4 w-full justify-center">
          Open dashboard
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void claim()}
        disabled={status === 'busy'}
        className="btn-primary w-full justify-center py-3 text-sm"
      >
        {status === 'busy' ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Claiming…
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            {ctaLabel ?? `Claim ${amountLabel} · ${label}`}
          </>
        )}
      </button>
      {error && (
        <p role="alert" className="mt-2 rounded-xl border border-coral/25 bg-coral/[0.07] px-3 py-2 text-[11px] leading-relaxed text-coral">
          {error}
        </p>
      )}
    </div>
  );
}
