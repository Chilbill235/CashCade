'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Copy, Loader2, RefreshCw, ShieldCheck, X } from '@/components/icons';
import type { AddressVerifyResult } from '@/lib/address-verify';
import type { Currency } from './types';

export function AddressVerifyModal({
  open,
  onClose,
  currency,
  address,
  onResult,
}: {
  open: boolean;
  onClose: () => void;
  currency?: Currency;
  address: string;
  onResult?: (result: AddressVerifyResult) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<AddressVerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => setMounted(true), []);

  const runCheck = useCallback(async () => {
    if (!currency || !address.trim()) return;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch('/api/cashout/verify-address', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currency: currency.code, address: address.trim() }),
      });
      const payload = (await res.json().catch(() => ({}))) as { result?: AddressVerifyResult; error?: string };
      if (!res.ok || !payload.result) {
        throw new Error(payload.error || 'Address check failed. Try again.');
      }
      setData(payload.result);
      onResult?.(payload.result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Address check failed. Try again.');
    } finally {
      setLoading(false);
    }
  }, [currency, address, onResult]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    void runCheck();
  }, [open, runCheck]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  const valid = Boolean(data?.valid);
  const value = address.trim();

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  return createPortal(
    <div className="verify-modal-root fixed inset-0 z-[130] flex items-end justify-center p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label="Wallet address check">
      <button
        type="button"
        className="verify-modal-backdrop absolute inset-0 cursor-default bg-black/75 backdrop-blur-md"
        onClick={onClose}
        aria-label="Close address check"
      />
      <div className="verify-modal-card relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[26px] border border-white/[0.1] bg-[#0B0E14] shadow-[0_36px_90px_-20px_rgba(0,0,0,0.95)] sm:rounded-[26px]">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl border ${
                valid
                  ? 'border-mint-400/35 bg-mint-400/[0.12] text-mint-300'
                  : loading || !data
                    ? 'border-white/10 bg-white/[0.04] text-slate-300'
                    : 'border-rose-400/35 bg-rose-500/[0.12] text-rose-300'
              }`}
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : valid ? <ShieldCheck className="h-5 w-5" /> : data ? <AlertTriangle className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold tracking-tight text-white">Address check</h2>
              <p className="mt-0.5 truncate text-[11.5px] text-slate-400">
                {currency ? `${currency.name} · ${currency.network}` : 'Choose a network'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-400 transition hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <span className="relative grid h-16 w-16 place-items-center rounded-full border border-mint-400/25 bg-mint-400/[0.08]">
                <Loader2 className="h-7 w-7 animate-spin text-mint-300" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Checking address…</p>
                <p className="mt-1 text-xs text-slate-400">Format, checksum and network are being verified.</p>
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-4 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-rose-300" />
              <p className="mt-2 text-sm font-semibold text-white">Check failed</p>
              <p className="mt-1 text-xs text-rose-200/80">{error}</p>
              <button
                type="button"
                onClick={() => void runCheck()}
                className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-[11.5px] font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Try again
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              <div
                className={`rounded-2xl border px-4 py-4 text-center ${
                  valid
                    ? 'border-mint-400/30 bg-gradient-to-b from-mint-400/[0.12] to-mint-400/[0.03]'
                    : 'border-rose-400/30 bg-gradient-to-b from-rose-500/[0.12] to-rose-500/[0.03]'
                }`}
              >
                <span
                  className={`mx-auto grid h-14 w-14 place-items-center rounded-full border-2 ${
                    valid
                      ? 'border-mint-400/45 bg-mint-400/15 text-mint-300 shadow-[0_0_28px_-6px_rgba(78,242,192,0.65)]'
                      : 'border-rose-400/45 bg-rose-500/15 text-rose-300 shadow-[0_0_28px_-6px_rgba(251,113,133,0.55)]'
                  }`}
                >
                  {valid ? <Check className="h-7 w-7 stroke-[2.5]" /> : <X className="h-7 w-7 stroke-[2.5]" />}
                </span>
                <p className={`mt-3 text-base font-bold tracking-tight ${valid ? 'text-mint-200' : 'text-rose-200'}`}>
                  {valid ? 'Valid address' : 'Address not valid'}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-300">{data.message}</p>
                <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[10.5px] font-semibold text-slate-200">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: currency?.brand ?? '#94a3b8' }} />
                  {data.ticker} · {data.network}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#070A10] p-3">
                <code className="min-w-0 flex-1 break-all font-mono text-[11.5px] leading-relaxed text-slate-200">{value}</code>
                <button
                  type="button"
                  onClick={() => void copyAddress()}
                  aria-label={copied ? 'Address copied' : 'Copy address'}
                  title={copied ? 'Copied' : 'Copy address'}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 transition hover:border-mint-400/35 hover:text-mint-300"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>

              <ul className="mt-3 space-y-1.5">
                {data.checks.map((check) => (
                  <li
                    key={check.label}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${
                      check.ok ? 'border-white/[0.06] bg-white/[0.025]' : 'border-rose-400/20 bg-rose-500/[0.06]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                        check.ok ? 'bg-mint-400/15 text-mint-300' : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {check.ok ? <Check className="h-3 w-3 stroke-[2.6]" /> : <X className="h-3 w-3 stroke-[2.6]" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11.5px] font-semibold text-slate-100">{check.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{check.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/[0.07] bg-[#090C12] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-3.5">
          <span className="text-[10.5px] text-slate-500">
            {data ? `Checked ${new Date(data.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live server check'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-xs font-bold text-[#04130D] shadow-[0_0_22px_rgba(16,185,129,0.25)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090C12]"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
