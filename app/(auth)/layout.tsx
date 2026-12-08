import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Coins, Radio, Wallet } from 'lucide-react';
import { PageSplash } from '@/components/page-splash';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <PageSplash label="Opening secure sign-in" />
      <div className="relative hidden overflow-hidden border-r border-white/[0.06] bg-ink-900/40 p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-30" />
        <div className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-mint-400/10 blur-3xl" />

        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950">
            C
          </span>
          <span className="h-display text-lg font-semibold">Cashcade</span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="h-display text-4xl font-semibold leading-[1.1]">
            Small tasks.
            <br />
            <span className="text-mint-300">Real crypto.</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Track every offer in real time, get push alerts when a partner approves you, and follow your payout from
            request to on-chain confirmation.
          </p>

          <div className="mt-9 space-y-3">
            {[
              { icon: Coins, title: 'Instant credits', body: 'Verified completions land in your ledger immediately.' },
              { icon: Wallet, title: 'Crypto cashouts', body: 'USDT, BTC, ETH, SOL, LTC and more via NOWPayments.' },
              { icon: Radio, title: 'Live tracking', body: 'Status, tx hash and explorer links update as you watch.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-mint-400/10 text-mint-300">
                  <item.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-[11px] text-slate-600">
          <BadgeCheck className="h-3.5 w-3.5 text-mint-400/60" />
          Payouts processed by NOWPayments · demo offer wall
        </div>
      </div>

      <div className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            Back to site
          </Link>
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-mint-400 font-display text-xs font-bold text-ink-950">
              C
            </span>
            <span className="h-display text-sm font-semibold">Cashcade</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full max-w-sm animate-fade-up">{children}</div>
        </div>
      </div>
    </div>
  );
}
