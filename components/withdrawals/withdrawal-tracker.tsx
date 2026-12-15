'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { CryptoIcon } from '@/components/crypto-icon';
import { Badge, CopyField, StatusPill } from '@/components/ui';
import { WITHDRAWAL_STEPS, currencyIconPath, statusMeta } from '@/lib/currencies';
import { formatCents, formatCryptoAmount, formatDateTime, formatElapsed } from '@/lib/format';
import { useNowMs } from '@/components/ui/live-time';
import type { WithdrawalDetailView } from '@/lib/view-types';

export function WithdrawalTracker({ id }: { id: string }) {
  const { toast } = useLive();
  const now = useNowMs();
  const [withdrawal, setWithdrawal] = useState<WithdrawalDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  // A slow request must never overwrite a newer status with an older one.
  const requestSeq = useRef(0);
  const manualSeq = useRef(0);
  const lastStatusRef = useRef<string | null>(null);

  const load = useCallback(
    async (manual = false, force = false) => {
      const request = ++requestSeq.current;
      if (manual) {
        manualSeq.current = request;
        setSyncing(true);
      }
      try {
        const response = await fetch(`/api/withdrawals/${id}${force ? '?force=1' : ''}`, {
          cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (request !== requestSeq.current) return;
        if (!response.ok) {
          setError(data?.error ?? 'Withdrawal not found.');
          return;
        }
        const next = data.withdrawal as WithdrawalDetailView;
        const previous = lastStatusRef.current;
        lastStatusRef.current = next.status;
        setWithdrawal(next);
        setError(null);
        if (manual && previous && previous !== next.status) {
          toast(
            next.status === 'completed'
              ? 'Payout confirmed on-chain.'
              : next.status === 'failed'
                ? 'Payout failed and the balance was refunded.'
                : `Payout status is now ${statusMeta(next.status).label}.`,
            next.status === 'failed' ? 'error' : 'success',
            'Payout updated',
          );
        }
      } catch {
        if (request === requestSeq.current) setError('Could not load this withdrawal.');
      } finally {
        if (manual && manualSeq.current === request) setSyncing(false);
      }
    },
    [id, toast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // The live stream tells us the new status before the follow-up fetch lands.
  // Patch it in immediately, then confirm with the server.
  useEffect(() => {
    const onWithdrawal = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; status?: string; txHash?: string | null }>).detail;
      if (!detail?.id || detail.id !== id) return;
      setWithdrawal((prev) =>
        prev
          ? {
              ...prev,
              status: detail.status ?? prev.status,
              txHash: detail.txHash ?? prev.txHash,
              updatedAt: new Date().toISOString(),
            }
          : prev,
      );
      void load();
    };
    const refresh = () => {
      if (document.visibilityState === 'visible') void load(false, true);
    };
    window.addEventListener('cashcade:withdrawal', onWithdrawal);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('cashcade:withdrawal', onWithdrawal);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [id, load]);

  useEffect(() => {
    if (!withdrawal) return;
    if (!['queued', 'processing', 'sent'].includes(withdrawal.status)) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [withdrawal?.status, load]);

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      toast('Copied to clipboard.', 'info');
      setTimeout(() => setCopied(null), 1600);
    } catch {
      toast('Clipboard is blocked in this browser.', 'error');
    }
  }

  if (error && !withdrawal) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-white">{error}</p>
        <Link href="/dashboard/withdrawals" className="btn-ghost btn-sm mt-4">
          Back to withdrawals
        </Link>
      </div>
    );
  }

  if (!withdrawal) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading payout…
      </div>
    );
  }

  const meta = statusMeta(withdrawal.status);
  const stepIndex = meta.step;
  const failed = withdrawal.status === 'failed';
  const cancelled = withdrawal.status === 'cancelled';
  const isFinal = ['completed', 'failed', 'cancelled'].includes(withdrawal.status);
  const requestIp =
    !withdrawal.requestedIp
      ? 'Not recorded'
      : withdrawal.requestedIp === '::1' || withdrawal.requestedIp === '127.0.0.1'
        ? 'Local test'
        : withdrawal.requestedIp;

  return (
    <div className="space-y-5">
      <Link href="/dashboard/withdrawals" className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> All withdrawals
      </Link>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="card relative overflow-hidden p-6">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-mint-400/[0.09] blur-3xl" />
            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="label">Withdrawal #{withdrawal.shortId}</p>
                  <p className="num mt-2 text-3xl font-semibold text-white sm:text-4xl">{formatCents(withdrawal.amountCents)}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                    {currencyIconPath(withdrawal.currency) && (
                      <CryptoIcon
                        src={currencyIconPath(withdrawal.currency)!}
                        alt={`${withdrawal.ticker} logo`}
                        size={18}
                      />
                    )}
                    {withdrawal.ticker} · {withdrawal.network}
                    {withdrawal.demo ? ' · demo engine' : ' · NOWPayments'}
                  </p>
                </div>
                <span aria-live="polite" aria-atomic="true" key={withdrawal.status} className="animate-pop-in">
                  <StatusPill status={withdrawal.status} />
                </span>
              </div>

              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                  {WITHDRAWAL_STEPS.map((label, index) => {
                    const reached = stepIndex >= index;
                    return (
                      <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
                        <div className="flex w-full items-center">
                          <div className={`h-px flex-1 ${index === 0 ? 'bg-transparent' : reached ? 'bg-mint-400/50' : 'bg-white/10'}`} />
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] ${
                              reached
                                ? 'border-mint-400/50 bg-mint-400/15 text-mint-300'
                                : 'border-white/10 bg-ink-900 text-slate-600'
                            }`}
                          >
                            {reached ? <Check className="h-3 w-3" /> : index + 1}
                          </span>
                          <div
                            className={`h-px flex-1 ${
                              index === WITHDRAWAL_STEPS.length - 1 ? 'bg-transparent' : stepIndex > index ? 'bg-mint-400/50' : 'bg-white/10'
                            }`}
                          />
                        </div>
                        <span className={`hidden text-[10px] sm:block ${reached ? 'text-slate-300' : 'text-slate-600'}`}>
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-center text-[11px] text-slate-500">
                  <span className="sm:hidden">
                    Step {Math.min(stepIndex + 1, WITHDRAWAL_STEPS.length)} of {WITHDRAWAL_STEPS.length} ·{' '}
                    {WITHDRAWAL_STEPS[Math.min(stepIndex, WITHDRAWAL_STEPS.length - 1)]}
                  </span>
                  <span className="hidden sm:inline">{meta.note}</span>
                  {!isFinal && ' · auto-refreshing every 5s'}
                </p>
              </div>

              {withdrawal.status === 'completed' && (
                <div className="mt-4 rounded-xl border border-mint-400/30 bg-mint-400/[0.08] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-mint-300">
                    <Check className="h-3.5 w-3.5" /> Payout complete
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-mint-100/80">
                    {formatCents(withdrawal.amountCents)} reached your {withdrawal.network} wallet.
                  </p>
                  {withdrawal.receiptUrl && (
                    <a
                      href={withdrawal.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-mint-300 hover:underline"
                    >
                      View public receipt <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              {failed && (
                <div className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-coral">
                    <XCircle className="h-3.5 w-3.5" /> Payout failed — funds returned
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-coral/80">
                    The provider could not complete this transfer. {formatCents(withdrawal.amountCents)} was credited
                    back to your balance, so nothing was lost.
                  </p>
                  {withdrawal.failureReason && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[10px] text-slate-400">Technical detail</summary>
                      <p className="mt-1 break-words text-[10px] leading-relaxed text-slate-500">
                        {withdrawal.failureReason}
                      </p>
                    </details>
                  )}
                  <Link href="/dashboard/cashout" className="btn-primary btn-sm mt-3">
                    Try again
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => void load(true, true)}
                  disabled={syncing}
                  className="btn-ghost btn-sm justify-center"
                >
                  {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Sync status
                </button>
                {withdrawal.explorerUrl && (
                  <a
                    href={withdrawal.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary btn-sm justify-center"
                  >
                    Explorer
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="label">Blockchain transaction</p>
              {withdrawal.txHash ? (
                <Badge tone="mint">
                  <ShieldCheck className="h-3 w-3" />
                  broadcast
                </Badge>
              ) : failed || cancelled ? (
                <Badge tone="red">not broadcast</Badge>
              ) : (
                <Badge tone="slate">pending</Badge>
              )}
            </div>

            {withdrawal.txHash ? (
              <div className="mt-3">
                <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-ink-950/50 py-2.5 pl-3.5 pr-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-slate-300">{withdrawal.txHash}</code>
                  <button
                    type="button"
                    onClick={() => void copy(withdrawal.txHash!, 'hash')}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 hover:text-mint-300"
                    aria-label="Copy transaction hash"
                  >
                    {copied === 'hash' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <a
                  href={withdrawal.explorerUrl ?? '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-[11px] text-mint-300 hover:underline"
                >
                  Open {withdrawal.network} explorer
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : failed || cancelled ? (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                No transaction was broadcast: the payout {failed ? 'failed' : 'was cancelled'} before signing. The
                amount was released back to your balance, so there is nothing to confirm on-chain.
              </p>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                A transaction hash appears the moment the payout is broadcast. This page picks it up automatically —
                no refresh needed once the stream is connected.
              </p>
            )}
          </div>

          <div className="card p-5">
            <p className="label">Status timeline</p>
            <div className="mt-3 space-y-3">
              {withdrawal.events.map((event, index) => (
                <div key={`${event.id}-${index}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-mint-400" />
                    {index < withdrawal.events.length - 1 && <span className="mt-1 h-full w-px bg-white/10" />}
                  </div>
                  <div className="pb-1">
                    <p className="text-[11px] font-medium text-slate-300">{event.message}</p>
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      {formatDateTime(event.createdAt)} · {event.source}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="card p-5">
            <p className="label">Payout details</p>
            <dl className="mt-3 space-y-3 text-[11px]">
              {[
                ['Amount', formatCents(withdrawal.amountCents)],
                ['Crypto amount', formatCryptoAmount(withdrawal.cryptoAmount, withdrawal.ticker)],
                ['Network', withdrawal.network],
                ['Requested', formatDateTime(withdrawal.createdAt)],
                ['Updated', formatElapsed(withdrawal.updatedAt, now)],
                [
                  'Settled',
                  withdrawal.completedAt
                    ? formatDateTime(withdrawal.completedAt)
                    : failed
                      ? 'Not settled · refunded'
                      : cancelled
                        ? 'Cancelled · refunded'
                        : 'Pending',
                ],
                ['Provider payout ID', withdrawal.nowpaymentsPayoutId ?? 'Not assigned'],
                ['Request IP', requestIp],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-slate-500">{label}</dt>
                  <dd className="break-all text-right font-medium text-slate-300">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="card p-5">
            <p className="label">Destination address</p>
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-ink-950/50 p-3">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-plum-300" />
              <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-slate-300">{withdrawal.address}</code>
              <button
                type="button"
                onClick={() => void copy(withdrawal.address, 'address')}
                className="text-slate-500 hover:text-mint-300"
                aria-label="Copy address"
              >
                {copied === 'address' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
              Crypto payouts are irreversible. Compare the first and last four characters with your wallet before
              requesting the next one.
            </p>
          </div>

          <div className="card p-5">
            <p className="label">Share this tracker</p>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              This URL is scoped to your account. Bookmark it to watch confirmations arrive without keeping the
              dashboard open.
            </p>
            <button
              type="button"
              onClick={() => void copy(window.location.href, 'url')}
              className="btn-ghost btn-sm mt-3 w-full"
            >
              {copied === 'url' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
              Copy tracker link
            </button>
          </div>

          <div className="card p-5">
            <p className="label">Public receipt</p>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              A signed, read-only receipt you can share as proof of payout. It exposes the amount, status, masked
              address and transaction hash — never your balance or email.
            </p>
            {withdrawal.receiptUrl && (
              <div className="mt-3 space-y-2">
                <CopyField value={withdrawal.receiptUrl} wrap />
                <a href={withdrawal.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-mint-300 hover:underline">
                  Open receipt
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          <Link href="/dashboard/cashout" className="btn-primary w-full py-3">
            <Wallet className="h-4 w-4" />
            New withdrawal
          </Link>
        </div>
      </div>

      {/* Thumb-reachable actions on phones: live status + sync without
          scrolling back to the top of the tracker. A finished payout no longer
          needs a floating bar, so it gets out of the way. */}
      {!isFinal && (
        <>
          <div className="mobile-action-bar fixed inset-x-3 z-30 lg:hidden">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-900/95 px-3.5 py-2.5 shadow-[0_20px_50px_-22px_rgba(0,0,0,0.95)] backdrop-blur-xl">
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-[0.14em] text-slate-500">#{withdrawal.shortId}</p>
                <p className="num truncate text-sm font-semibold text-white">{formatCents(withdrawal.amountCents)}</p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <StatusPill status={withdrawal.status} />
                <button
                  type="button"
                  onClick={() => void load(true, true)}
                  disabled={syncing}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 active:scale-95"
                  aria-label="Sync payout status"
                >
                  {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          <div className="h-16 lg:hidden" aria-hidden="true" />
        </>
      )}
    </div>
  );
}
