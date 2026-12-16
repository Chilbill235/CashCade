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
import { Badge, StatusPill } from '@/components/ui';
import { WITHDRAWAL_STEPS, currencyIconPath, statusMeta } from '@/lib/currencies';
import { formatCents, formatCryptoAmount, formatDateTime } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { WithdrawalDetailView } from '@/lib/view-types';

export function WithdrawalTracker({ id }: { id: string }) {
  const { toast } = useLive();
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
      <div className="card mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-coral/25 bg-coral/[0.08] text-coral">
          <XCircle className="h-5 w-5" />
        </span>
        <p className="text-sm font-semibold text-white">{error}</p>
        <p className="mt-1 text-xs text-slate-500">
          The payout may belong to another account or the request failed. Check your history.
        </p>
        <Link href="/dashboard/withdrawals" className="btn-ghost btn-sm mt-4">
          Back to withdrawals
        </Link>
      </div>
    );
  }

  if (!withdrawal) {
    return (
      <div className="mx-auto max-w-6xl space-y-3" role="status" aria-live="polite">
        <div className="flex items-center gap-2">
          <div className="h-8 w-28 animate-pulse rounded-lg bg-white/[0.04]" />
          <div className="ml-auto h-8 w-24 animate-pulse rounded-lg bg-white/[0.04]" />
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <div className="card h-64 animate-pulse" />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="card h-48 animate-pulse" />
              <div className="card h-48 animate-pulse" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="card h-56 animate-pulse" />
            <div className="card h-32 animate-pulse" />
          </div>
        </div>
        <span className="sr-only">Loading payout tracker…</span>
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
  const events = [...withdrawal.events].reverse();

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      {/* One compact command strip keeps every primary action reachable without
          scrolling to the bottom of the tracker on desktop or phone. */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/dashboard/withdrawals"
          className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[11px] text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All withdrawals
        </Link>
        <span className="hidden text-[10px] text-slate-700 sm:inline">·</span>
        <span className="font-mono text-[10px] text-slate-500">#{withdrawal.shortId}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void load(true, true)}
            disabled={syncing}
            className="press btn-ghost btn-sm justify-center"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Sync
          </button>
          {withdrawal.explorerUrl && (
            <a
              href={withdrawal.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="press inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-mint-400/25 bg-mint-400/[0.08] px-3 text-xs font-semibold text-mint-300 transition hover:bg-mint-400/15"
            >
              Explorer <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <Link href="/dashboard/cashout" className="btn-primary min-h-9 justify-center rounded-xl px-3 text-xs">
            <Wallet className="h-3.5 w-3.5" /> New payout
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <section className="card relative overflow-hidden p-4 sm:p-5">
            <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-mint-400/[0.09] blur-3xl" />
            <div className="relative">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="label">Payout amount</p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="num text-[2rem] font-semibold leading-none text-white sm:text-[2.5rem]">
                      {formatCents(withdrawal.amountCents)}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-slate-400">
                      {currencyIconPath(withdrawal.currency) && (
                        <CryptoIcon
                          src={currencyIconPath(withdrawal.currency)!}
                          alt={`${withdrawal.ticker} logo`}
                          size={16}
                        />
                      )}
                      {withdrawal.ticker} · {withdrawal.network}
                      {withdrawal.demo ? ' · demo' : ' · NOWPayments'}
                    </p>
                  </div>
                </div>
                <span aria-live="polite" aria-atomic="true" key={withdrawal.status} className="animate-pop-in shrink-0">
                  <StatusPill status={withdrawal.status} />
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center">
                  {WITHDRAWAL_STEPS.map((label, index) => {
                    const reached = stepIndex >= index;
                    return (
                      <div key={label} className="flex flex-1 flex-col items-center gap-1">
                        <div className="flex w-full items-center">
                          <div
                            className={`h-px flex-1 ${
                              index === 0 ? 'bg-transparent' : reached ? 'bg-mint-400/50' : 'bg-white/10'
                            }`}
                          />
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[9px] ${
                              reached
                                ? 'border-mint-400/50 bg-mint-400/15 text-mint-300'
                                : 'border-white/10 bg-ink-900 text-slate-600'
                            }`}
                          >
                            {reached ? <Check className="h-2.5 w-2.5" /> : index + 1}
                          </span>
                          <div
                            className={`h-px flex-1 ${
                              index === WITHDRAWAL_STEPS.length - 1
                                ? 'bg-transparent'
                                : stepIndex > index
                                  ? 'bg-mint-400/50'
                                  : 'bg-white/10'
                            }`}
                          />
                        </div>
                        <span className={`text-[10px] ${reached ? 'text-slate-300' : 'text-slate-500'}`}>
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-center text-[11px] leading-relaxed text-slate-400">
                  {meta.note}
                  {!isFinal && ' · refreshes every 5s'}
                </p>
              </div>

              {failed && (
                <div className="mt-3 flex flex-col gap-2 rounded-xl border border-coral/30 bg-coral/[0.09] px-3 py-2.5 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-coral">
                      <XCircle className="h-3.5 w-3.5 shrink-0" /> Payout failed — funds returned
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-coral/80">
                      The provider could not finish the transfer. {formatCents(withdrawal.amountCents)} was credited
                      back to your balance.
                    </p>
                    {withdrawal.failureReason && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-[10px] text-slate-400">Technical detail</summary>
                        <p className="mt-1 break-words text-[10px] leading-relaxed text-slate-500">
                          {withdrawal.failureReason}
                        </p>
                      </details>
                    )}
                  </div>
                  <Link href="/dashboard/cashout" className="btn-primary btn-sm shrink-0 justify-center">
                    Try again <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {withdrawal.status === 'completed' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-mint-400/30 bg-mint-400/[0.08] px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-mint-300">
                      <Check className="h-3.5 w-3.5 shrink-0" /> Payout complete
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-mint-100/80">
                      {formatCents(withdrawal.amountCents)} reached your {withdrawal.network} wallet
                      {withdrawal.completedAt ? (
                        <>
                          {' · '}
                          <LiveTime iso={withdrawal.completedAt} />
                        </>
                      ) : null}
                      .
                    </p>
                  </div>
                  {withdrawal.receiptUrl && (
                    <a
                      href={withdrawal.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-mint-300 hover:underline"
                    >
                      Receipt <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              {cancelled && (
                <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-300">Payout cancelled — funds returned</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                    {formatCents(withdrawal.amountCents)} was released back to your balance.
                  </p>
                </div>
              )}
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <section className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="label">Transaction & address</p>
                {withdrawal.txHash ? (
                  <Badge tone="mint">
                    <ShieldCheck className="h-3 w-3" /> broadcast
                  </Badge>
                ) : failed || cancelled ? (
                  <Badge tone="red">not broadcast</Badge>
                ) : (
                  <Badge tone="slate">pending</Badge>
                )}
              </div>

              {withdrawal.txHash ? (
                <div className="mt-2 space-y-2">
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-ink-950/50 py-2 pl-3 pr-1.5">
                    <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-slate-200">
                      {withdrawal.txHash}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copy(withdrawal.txHash!, 'hash')}
                      className="press grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-mint-400/35 hover:text-mint-300"
                      aria-label="Copy transaction hash"
                    >
                      {copied === 'hash' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  {withdrawal.explorerUrl && (
                    <a
                      href={withdrawal.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="press inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-mint-400/25 bg-mint-400/[0.08] px-3 text-xs font-semibold text-mint-300 transition hover:bg-mint-400/15"
                    >
                      View on {withdrawal.network} explorer <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ) : (
                <p className="mt-2 rounded-xl border border-dashed border-white/10 bg-ink-950/30 px-3 py-2.5 text-[10px] leading-relaxed text-slate-500">
                  {failed || cancelled
                    ? 'Nothing was broadcast on-chain. The amount is back in your balance.'
                    : 'The transaction hash appears here the moment the payout is broadcast.'}
                </p>
              )}

              <div className="mt-2 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-ink-950/50 p-2.5 pl-3">
                <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-plum-300" />
                <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-slate-200">
                  {withdrawal.address}
                </code>
                <button
                  type="button"
                  onClick={() => void copy(withdrawal.address, 'address')}
                  className="press grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-mint-400/35 hover:text-mint-300"
                  aria-label="Copy address"
                >
                  {copied === 'address' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                Compare the first and last four characters with your wallet before the next payout.
              </p>
            </section>

            <section className="card p-4">
              <p className="label">Status timeline</p>
              <div className="mt-2 max-h-36 space-y-2 overflow-y-auto pr-1">
                {events.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Waiting for the first status event.</p>
                ) : (
                  events.map((event, index) => (
                    <div key={`${event.id}-${index}`} className="flex gap-2">
                      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${index === 0 ? 'bg-mint-400' : 'bg-slate-600'}`} />
                      <div className="min-w-0">
                        <p className="break-words text-[11px] leading-snug text-slate-300">{event.message}</p>
                        <p className="text-[10px] text-slate-500" title={formatDateTime(event.createdAt)}>
                          <LiveTime iso={event.createdAt} /> · {event.source}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <section className="card p-4">
            <p className="label">Payout details</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Network</dt>
                <dd className="mt-0.5 truncate font-medium text-slate-200">{withdrawal.network}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Crypto amount</dt>
                <dd className="mt-0.5 break-words font-medium text-slate-200">
                  {formatCryptoAmount(withdrawal.cryptoAmount, withdrawal.ticker)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Requested</dt>
                <dd className="mt-0.5 font-medium text-slate-200" title={formatDateTime(withdrawal.createdAt)}>
                  {formatDateTime(withdrawal.createdAt)}
                  <span className="block text-[9.5px] font-normal text-slate-500">
                    <LiveTime iso={withdrawal.createdAt} />
                  </span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Last update</dt>
                <dd className="mt-0.5 font-medium text-slate-200" title={formatDateTime(withdrawal.updatedAt)}>
                  <LiveTime iso={withdrawal.updatedAt} />
                  <span className="block text-[9.5px] font-normal text-slate-500">
                    {formatDateTime(withdrawal.updatedAt)}
                  </span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Settled</dt>
                <dd className="mt-0.5 font-medium text-slate-200">
                  {withdrawal.completedAt ? (
                    <>
                      {formatDateTime(withdrawal.completedAt)}
                      <span className="block text-[9.5px] font-normal text-slate-500">
                        <LiveTime iso={withdrawal.completedAt} />
                      </span>
                    </>
                  ) : failed ? (
                    'Not settled · refunded'
                  ) : cancelled ? (
                    'Cancelled · refunded'
                  ) : (
                    'Pending'
                  )}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Request IP</dt>
                <dd className="mt-0.5 break-all font-mono text-[10px] text-slate-300">{requestIp}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Provider payout ID</dt>
                <dd className="mt-0.5 break-all font-mono text-[10px] text-slate-300">
                  {withdrawal.nowpaymentsPayoutId ?? 'Not assigned'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Engine</dt>
                <dd className="mt-0.5 font-medium text-slate-200">
                  {withdrawal.demo ? 'Demo payout engine' : 'NOWPayments live'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="card p-4">
            <p className="label">Share & receipt</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copy(window.location.href, 'url')}
                className="btn-ghost btn-sm min-w-0 justify-center px-2 text-[10.5px]"
              >
                {copied === 'url' ? (
                  <Check className="h-3.5 w-3.5 text-mint-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Tracker link
              </button>
              {withdrawal.receiptUrl ? (
                <>
                  <a
                    href={withdrawal.receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost btn-sm min-w-0 justify-center px-2 text-[10.5px]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open receipt
                  </a>
                  <button
                    type="button"
                    onClick={() => void copy(withdrawal.receiptUrl!, 'receipt')}
                    className="btn-ghost btn-sm col-span-2 min-w-0 justify-center px-2 text-[10.5px]"
                  >
                    {copied === 'receipt' ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy public receipt link
                  </button>
                </>
              ) : (
                <span className="flex items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2 text-[10px] text-slate-600">
                  Receipt pending
                </span>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              The receipt exposes only the amount, status, masked address and transaction hash. The tracker link is
              scoped to your account.
            </p>
          </section>
        </div>
      </div>

      <p className="pb-2 text-center text-[10.5px] text-slate-500">
        Times use your device clock · status sources: {withdrawal.demo ? 'demo engine' : 'NOWPayments'} + Cashcade
      </p>
    </div>
  );
}
