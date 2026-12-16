'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Banknote, Clock, ExternalLink, Radio, RefreshCw, Wallet } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { CryptoIcon } from '@/components/crypto-icon';
import { currencyIconPath } from '@/lib/currencies';
import { Badge, Empty, PageHeader, Segmented, StatCard, StatusPill } from '@/components/ui';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { WithdrawalView } from '@/lib/view-types';

type WithdrawalFilter = 'all' | 'active' | 'completed' | 'refunded';

export default function WithdrawalsPage() {
  const { snapshot, connected } = useLive();
  const [withdrawals, setWithdrawals] = useState<WithdrawalView[] | null>(null);
  const [filter, setFilter] = useState<WithdrawalFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const requestSeq = useRef(0);
  const manualSeq = useRef(0);

  const load = useCallback(async (manual = false) => {
    const request = ++requestSeq.current;
    if (manual) {
      manualSeq.current = request;
      setRefreshing(true);
    }
    try {
      const response = await fetch('/api/withdrawals', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (request !== requestSeq.current) return;
      setWithdrawals(response.ok ? data.withdrawals ?? [] : []);
    } catch {
      if (request === requestSeq.current) setWithdrawals([]);
    } finally {
      if (manual && manualSeq.current === request) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // A payout event patches the list immediately; a slow poll covers a dropped
  // live stream, and returning to the tab refreshes without a reload.
  useEffect(() => {
    const onWithdrawal = () => void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('cashcade:withdrawal', onWithdrawal);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 15_000);
    return () => {
      window.removeEventListener('cashcade:withdrawal', onWithdrawal);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [load]);

  const pending = (withdrawals ?? []).filter((item) =>
    ['queued', 'processing', 'sent'].includes(item.status),
  );
  const completed = (withdrawals ?? []).filter((item) => item.status === 'completed');
  const refunded = (withdrawals ?? []).filter((item) => item.status === 'failed' || item.status === 'cancelled');
  const settled = completed.length + refunded.length;
  const successRate = settled ? Math.round((completed.length / settled) * 100) : 0;
  const filtered =
    filter === 'all'
      ? withdrawals ?? []
      : filter === 'active'
        ? pending
        : filter === 'completed'
          ? completed
          : refunded;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Payouts"
        title="Withdrawals"
        icon={<Banknote className="h-5 w-5" />}
        badge={
          <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
            live tracking
          </span>
        }
        subtitle="Each payout gets its own URL with status, tx hash and explorer link."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className="btn-ghost btn-sm justify-center"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link href="/dashboard/cashout" className="btn-primary btn-sm justify-center">
              <Banknote className="h-3.5 w-3.5" />
              New withdrawal
            </Link>
          </>
        }
      />

      <div className="grid gap-3 grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Available"
          value={formatCents(snapshot.balanceCents)}
          hint="ready to withdraw"
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="In flight"
          value={String(pending.length)}
          hint="queued · processing · broadcast"
          icon={<Radio className="h-4 w-4" />}
          tone="plum"
        />
        <StatCard
          label="Cashed out"
          value={formatCents(snapshot.totalCashedOutCents)}
          hint={`${snapshot.cashoutCount} requests`}
          icon={<ArrowUpRight className="h-4 w-4" />}
          tone="gold"
        />
        <StatCard
          label="Success rate"
          value={`${successRate}%`}
          hint={`${refunded.length} refunded`}
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      <Segmented
        ariaLabel="Filter payouts"
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'all', label: 'All', count: withdrawals?.length ?? 0 },
          { id: 'active', label: 'In flight', count: pending.length },
          { id: 'completed', label: 'Completed', count: completed.length },
          { id: 'refunded', label: 'Refunded', count: refunded.length },
        ]}
      />

      <div className="card overflow-hidden">
        <div className="card-head">
          <div>
            <p className="card-title">Payout history</p>
            <p className="card-sub">
              {filter === 'all' ? 'Newest first' : `${filtered.length} ${filter === 'active' ? 'in flight' : filter}`} · updates live
            </p>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="pill border-mint-400/20 bg-mint-400/[0.06] text-mint-300">
              {completed.length} completed
            </span>
            <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
              {refunded.length} refunded
            </span>
          </div>
        </div>

        {withdrawals === null ? (
          <div role="status" aria-live="polite" className="divide-y divide-white/[0.05]">
            {[0, 1, 2].map((key) => (
              <div key={key} className="flex items-center gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-white/[0.05]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-white/[0.06]" />
                  <div className="h-2.5 w-40 max-w-full animate-pulse rounded bg-white/[0.04]" />
                </div>
                <div className="h-5 w-20 shrink-0 animate-pulse rounded-full bg-white/[0.05]" />
              </div>
            ))}
            <span className="sr-only">Loading payouts…</span>
          </div>
        ) : withdrawals.length === 0 ? (
          <div className="p-5">
            <Empty
              icon={<Banknote className="h-5 w-5" />}
              title="No withdrawals yet"
              body="Once you hit the minimum you can request a crypto payout. It will show up here with live status."
              action={
                <Link href="/dashboard/cashout" className="btn-primary btn-sm">
                  Request a cashout
                </Link>
              }
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-300">Nothing in this filter</p>
            <p className="mt-1 text-xs text-slate-500">
              {filter === 'active' ? 'No payout is moving right now.' : `No ${filter} payouts yet.`}
            </p>
          </div>
        ) : (
          <div className="stagger divide-y divide-white/[0.05]">
            {filtered.map((withdrawal) => (
              <div
                key={withdrawal.id}
                className="flex min-h-[4.5rem] items-center gap-2 px-4 py-3.5 transition hover:bg-white/[0.025] sm:gap-3 sm:px-5 sm:py-4"
              >
                <Link
                  href={`/dashboard/withdrawals/${withdrawal.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.04] text-sm text-slate-300 transition group-hover:bg-white/[0.07]">
                    {currencyIconPath(withdrawal.currency) ? (
                      <CryptoIcon
                        src={currencyIconPath(withdrawal.currency)!}
                        alt={`${withdrawal.ticker} logo`}
                        size={24}
                      />
                    ) : (
                      withdrawal.ticker.slice(0, 1)
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="num text-sm font-semibold text-white transition group-hover:text-mint-300">
                        {formatCents(withdrawal.amountCents)}
                      </p>
                      <span className="truncate text-[11px] text-slate-500">
                        {withdrawal.ticker} · {withdrawal.network}
                      </span>
                      {withdrawal.demo && <Badge tone="gold">demo</Badge>}
                      {withdrawal.status === 'failed' && (
                        <span className="text-[10px] font-semibold text-mint-300">refunded</span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-[11px] text-slate-500">
                      #{withdrawal.shortId} · <LiveTime iso={withdrawal.createdAt} />
                      {withdrawal.txHash ? (
                        <span className="font-mono text-slate-600"> · {withdrawal.txHash.slice(0, 12)}…</span>
                      ) : null}
                    </p>
                  </div>
                </Link>
                {/* Status and the explorer shortcut keep their own column so
                    the amount and network never get squeezed on a phone. */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <StatusPill status={withdrawal.status} />
                  {withdrawal.explorerUrl ? (
                    <a
                      href={withdrawal.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open transaction on the block explorer"
                      title="Open transaction on the block explorer"
                      className="press grid h-9 w-9 place-items-center rounded-lg border border-mint-400/25 bg-mint-400/[0.08] text-mint-300 transition hover:bg-mint-400/15"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <Link
                      href={`/dashboard/withdrawals/${withdrawal.id}`}
                      aria-label="Open payout tracker"
                      className="press grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] text-slate-500 transition hover:border-mint-400/30 hover:text-mint-300"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {completed.length > 0 && (
        <p className="flex items-center gap-1.5 px-1 text-[11px] leading-relaxed text-slate-500">
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          Confirmed payouts: {completed.length} · explorer links open the exact transaction for the selected network.
        </p>
      )}
    </div>
  );
}
