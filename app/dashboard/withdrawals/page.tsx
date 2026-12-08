'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Banknote, Clock, ExternalLink, Loader2, Radio, Wallet } from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { CryptoIcon } from '@/components/crypto-icon';
import { currencyIconPath } from '@/lib/currencies';
import { Badge, Empty, Progress, StatCard, StatusPill } from '@/components/ui';
import { formatCents, relativeTime } from '@/lib/format';
import type { WithdrawalView } from '@/lib/view-types';

export default function WithdrawalsPage() {
  const { snapshot, tick, connected } = useLive();
  const [withdrawals, setWithdrawals] = useState<WithdrawalView[] | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/withdrawals', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { withdrawals: [] }))
      .then((data) => {
        if (active) setWithdrawals(data.withdrawals ?? []);
      })
      .catch(() => {
        if (active) setWithdrawals([]);
      });
    return () => {
      active = false;
    };
  }, [tick]);

  const pending = (withdrawals ?? []).filter((item) =>
    ['queued', 'processing', 'sent'].includes(item.status),
  );
  const completed = (withdrawals ?? []).filter((item) => item.status === 'completed');
  const failed = (withdrawals ?? []).filter((item) => item.status === 'failed');
  const successRate = withdrawals?.length ? Math.round((completed.length / withdrawals.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="h-display text-2xl font-semibold sm:text-3xl">Withdrawals</h1>
            <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
              live tracking
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Each payout gets its own URL with status, tx hash and explorer link.
          </p>
        </div>
        <Link href="/dashboard/cashout" className="btn-primary btn-sm">
          <Banknote className="h-3.5 w-3.5" />
          New withdrawal
        </Link>
      </div>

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
          label="Total cashed out"
          value={formatCents(snapshot.totalCashedOutCents)}
          hint={`${snapshot.cashoutCount} requests`}
          icon={<ArrowUpRight className="h-4 w-4" />}
          tone="gold"
        />
        <StatCard
          label="Success rate"
          value={`${successRate}%`}
          hint={`${failed.length} refunded`}
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-white">Payout history</p>
            <p className="text-[11px] text-slate-500">Newest first · auto-refreshes over the live stream</p>
          </div>
          <Progress value={withdrawals?.length ? 100 : 0} className="hidden w-32 sm:block" />
        </div>

        {withdrawals === null ? (
          <div className="flex items-center gap-2 px-5 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading payouts…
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
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {withdrawals.map((withdrawal) => (
              <Link
                key={withdrawal.id}
                href={`/dashboard/withdrawals/${withdrawal.id}`}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-white/[0.025]"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.04] text-sm text-slate-300">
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
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="num text-sm font-semibold text-white">{formatCents(withdrawal.amountCents)}</p>
                    <span className="text-[11px] text-slate-500">
                      {withdrawal.ticker} · {withdrawal.network}
                    </span>
                    {withdrawal.demo && <Badge tone="gold">demo</Badge>}
                    {withdrawal.status === 'failed' && <span className="text-[10px] font-semibold text-mint-300">refunded</span>}
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-600">
                    #{withdrawal.shortId} · {relativeTime(withdrawal.createdAt)}
                    {withdrawal.txHash ? ` · ${withdrawal.txHash.slice(0, 12)}…` : ''}
                  </p>
                </div>
                <StatusPill status={withdrawal.status} />
                {withdrawal.explorerUrl ? (
                  <ExternalLink className="hidden h-3.5 w-3.5 text-slate-600 sm:block" />
                ) : (
                  <ArrowUpRight className="hidden h-3.5 w-3.5 text-slate-600 sm:block" />
                )}
              </Link>
            ))}
          </div>
        )}
      </div>

      {completed.length > 0 && (
        <p className="text-[11px] text-slate-600">
          Confirmed payouts: {completed.length} · explorer links open the exact transaction for the selected network.
        </p>
      )}
    </div>
  );
}
