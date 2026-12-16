import Link from 'next/link';
import { ArrowRight, Clock, ShieldCheck, Wallet } from '@/components/icons';

export function ReceiptGrowthCard() {
  return (
    <section className="card relative overflow-hidden p-4 sm:p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-mint-400/[0.12] blur-2xl"
      />
      <div className="relative">
        <p className="label text-mint-300/80">Start earning</p>
        <h2 className="h-display mt-1.5 text-lg font-semibold text-white">Start earning on Cashcade</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
          Paid offers, surveys and app tasks with crypto payouts tracked on-chain.
        </p>
        <ul className="mt-3 space-y-1.5 text-[11px] text-slate-300">
          <li className="flex items-center gap-2">
            <Wallet className="h-3.5 w-3.5 shrink-0 text-mint-300/80" />
            Instant crypto payouts via NOWPayments
          </li>
          <li className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-mint-300/80" />
            $10 minimum cashout
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-mint-300/80" />
            Live on-chain status and explorer links
          </li>
        </ul>
        <Link
          href="/signup"
          className="btn-primary mt-4 min-h-[44px] w-full justify-center py-2.5 text-sm"
        >
          Create an account <ArrowRight className="h-4 w-4" />
        </Link>
        <p className="mt-2 text-center text-[11px] text-slate-500">
          Crypto payouts via NOWPayments · first cashout from $10
        </p>
      </div>
    </section>
  );
}
