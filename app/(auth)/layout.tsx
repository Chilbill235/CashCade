import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Coins, Radio, ShieldCheck, Wallet } from 'lucide-react';
import { PageSplash } from '@/components/page-splash';

const HIGHLIGHTS = [
  { icon: Coins, title: 'Instant credits', body: 'Verified completions land in your ledger immediately.' },
  { icon: Wallet, title: 'Crypto cashouts', body: 'USDT, BTC, ETH, SOL, LTC and more via NOWPayments.' },
  { icon: Radio, title: 'Live tracking', body: 'Status, tx hash and explorer links update as you watch.' },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
      <PageSplash label="Opening secure sign-in" />

      {/* Brand panel — desktop only. */}
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] bg-ink-900/50 p-12 lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-25" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -left-32 top-1/4 h-80 w-80 animate-aurora rounded-full bg-mint-400/12 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 animate-aurora rounded-full bg-plum-500/15 blur-3xl [animation-delay:-7s]"
          aria-hidden="true"
        />

        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-500 font-display text-lg font-bold text-ink-950 shadow-glow">
            C
          </span>
          <span className="h-display text-lg font-semibold">Cashcade</span>
        </Link>

        <div className="relative max-w-md">
          <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
            </span>
            Live payouts
          </span>

          <h2 className="h-display mt-5 text-[2.6rem] font-semibold leading-[1.06] xl:text-5xl">
            Small tasks.
            <br />
            <span className="text-gradient">Real crypto.</span>
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            Track every offer in real time, get push alerts when a partner approves you, and follow your payout from
            request to on-chain confirmation.
          </p>

          <ul className="mt-9 space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item.title}
                className="group flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition hover:border-white/15 hover:bg-white/[0.05]"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-400/10 text-mint-300 transition group-hover:bg-mint-400/15">
                  <item.icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-[11px] text-slate-600">
          <BadgeCheck className="h-3.5 w-3.5 text-mint-400/60" />
          Payouts processed by NOWPayments · demo offer wall
        </div>
      </aside>

      {/* Form column. */}
      <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 -z-10 h-80 w-80 rounded-full bg-mint-400/[0.08] blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 -z-10 h-72 w-72 rounded-full bg-plum-500/[0.10] blur-3xl"
        />
        <div className="relative flex items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </Link>
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-mint-300 to-mint-500 font-display text-xs font-bold text-ink-950">
              C
            </span>
            <span className="h-display text-sm font-semibold">Cashcade</span>
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-[12px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white lg:hidden"
          >
            Sign up
          </Link>
          <span className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-mint-400/50" />
            Secure session
          </span>
        </div>

        <div className="relative flex flex-1 items-center justify-center px-4 pb-8 pt-2 sm:px-8 sm:pb-12">
          <div className="w-full max-w-[26rem] animate-fade-up">{children}</div>
        </div>

        <div className="relative px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8">
          <p className="text-center text-[10px] leading-relaxed text-slate-600">
            By continuing you agree to the demo terms · Payouts by NOWPayments
          </p>
        </div>
      </div>
    </div>
  );
}
