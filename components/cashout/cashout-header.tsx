'use client';

import { Banknote, Radio } from '@/components/icons';
import { Badge } from '@/components/ui';
import type { Meta } from './types';

export function CashoutHeader({
  step,
  meta,
  payoutAuthOk,
}: {
  step: 'form' | 'review' | 'sending' | 'done';
  meta: Meta;
  payoutAuthOk: boolean;
}) {
  const live = meta.providers.nowpayments && payoutAuthOk;
  const title =
    step === 'done'
      ? 'Payout created'
      : step === 'review' || step === 'sending'
        ? 'Review & send'
        : 'Send crypto';
  const subtitle = meta.providers.demoPayouts
    ? 'Demo payout engine · full lifecycle simulated'
    : live
      ? 'Live NOWPayments payout batch'
      : meta.providers.nowpayments
        ? 'Payout authentication failed · nothing can be sent'
        : 'Payout provider auth is not configured';

  return (
    <div className="flex min-h-[4.5rem] items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.012] px-4 py-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
          <Banknote className="h-[1.125rem] w-[1.125rem]" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{title}</p>
          <p className="truncate text-[11px] text-slate-500">{subtitle}</p>
        </div>
      </div>
      <Badge className="shrink-0" tone={meta.providers.demoPayouts ? 'gold' : live ? 'mint' : 'coral'}>
        <Radio className="h-3 w-3" />
        {meta.providers.demoPayouts ? 'demo' : live ? 'live' : 'paused'}
      </Badge>
    </div>
  );
}
