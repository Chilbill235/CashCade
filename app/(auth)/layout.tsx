import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Coins, LockKeyhole, Radio, ShieldCheck, Wallet } from '@/components/icons';
import { BrandMark } from '@/components/brand-mark';
import { supportSiteName } from '@/lib/support';

const HIGHLIGHTS = [
  { icon: Coins, title: 'Instant credits', body: 'Verified completions land in your ledger immediately.' },
  { icon: Wallet, title: 'Crypto cashouts', body: 'USDT, BTC, ETH, SOL, LTC and more via NOWPayments.' },
  { icon: Radio, title: 'Live tracking', body: 'Status, tx hash and explorer links update as you watch.' },
];

const COINS = ['USDT', 'BTC', 'ETH', 'SOL'];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const siteName = supportSiteName();
  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
      {/* Brand panel — desktop only. */}
      <aside className="relative hidden overflow-hidden border-r border-white/[0.06] bg-[#070a11] p-10 lg:flex lg:flex-col xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_70%_at_20%_0%,rgba(78,242,192,0.10),transparent_68%),radial-gradient(70%_60%_at_100%_100%,rgba(139,92,246,0.12),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-[0.18]" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -left-32 top-1/4 h-80 w-80 animate-aurora rounded-full bg-mint-400/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 animate-aurora rounded-full bg-plum-500/12 blur-3xl [animation-delay:-7s]"
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-10 w-10" />
            <span className="h-display text-lg font-semibold">{siteName}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.07] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-mint-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
            </span>
            Live payouts
          </span>
        </div>

        <div className="auth-stagger relative my-auto max-w-[30rem] py-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300/80">
            Earn on your schedule
          </p>
          <h2 className="h-display mt-4 text-[2.6rem] font-semibold leading-[1.04] xl:text-[3.2rem]">
            Small tasks.
            <br />
            <span className="text-gradient">Real crypto.</span>
          </h2>
          <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-slate-400">
            Track every offer in real time, get push alerts when a partner approves you, and follow your payout from
            request to on-chain confirmation.
          </p>

          <ul className="auth-stagger mt-7 space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item.title}
                className="group flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 transition hover:border-white/[0.14] hover:bg-white/[0.045]"
              >
                <span className="icon-tile relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-mint-400/20 bg-mint-400/[0.1] text-mint-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition group-hover:border-mint-400/35 group-hover:shadow-[0_0_22px_-8px_rgba(78,242,192,0.7)]">
                  <item.icon className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-600">Cash out in</span>
            {COINS.map((coin) => (
              <span
                key={coin}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-mint-400/80" />
                {coin}
              </span>
            ))}
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-[10.5px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <BadgeCheck className="h-3.5 w-3.5 text-mint-400/60" />
            Payouts by NOWPayments
          </span>
          <span>Demo offer wall</span>
        </div>
      </aside>

      {/* Form column. */}
      <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#05060b]">
        <span
          aria-hidden="true"
          className="auth-aura pointer-events-none absolute -right-24 -top-28 -z-10 h-80 w-80 rounded-full bg-mint-400/[0.12] blur-3xl"
        />
        <span
          aria-hidden="true"
          className="auth-aura pointer-events-none absolute -bottom-28 -left-24 -z-10 h-72 w-72 rounded-full bg-plum-500/[0.12] blur-3xl [animation-delay:-6s]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(78,242,192,0.10),transparent_70%)]"
        />
        <div className="pointer-events-none absolute inset-0 -z-10 grid-lines opacity-[0.14]" aria-hidden="true" />
        <div className="relative flex items-center justify-between gap-3 px-5 py-4 sm:px-8 sm:py-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-[12.5px] text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back to home</span>
          </Link>
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <BrandMark className="h-8 w-8" />
            <span className="h-display text-sm font-semibold">{siteName}</span>
          </Link>
          <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-[10px] text-slate-500 lg:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-mint-400/60" />
            Secure session
          </span>
        </div>

        <div className="relative flex flex-1 flex-col items-center justify-center gap-5 px-4 pb-8 pt-3 sm:px-8 sm:pb-10">
          <div className="w-full max-w-[28rem]">{children}</div>
          {/* Compact trust strip for phones and tablets where the brand panel is hidden. */}
          <ul className="auth-stagger grid w-full max-w-[28rem] grid-cols-3 gap-2 lg:hidden">
            {[
              { icon: LockKeyhole, label: 'Encrypted session' },
              { icon: Coins, label: 'Instant credits' },
              { icon: Wallet, label: 'Crypto payouts' },
            ].map((item) => (
              <li
                key={item.label}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5 text-center"
              >
                <span className="icon-tile grid h-7 w-7 place-items-center rounded-lg border border-mint-400/20 bg-mint-400/[0.08] text-mint-300">
                  <item.icon className="relative z-10 h-4 w-4" />
                </span>
                <span className="text-[9.5px] font-medium leading-tight text-slate-400">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8">
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[10px] leading-relaxed text-slate-600">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-mint-400/50" /> 2FA and device approval supported
            </span>
            <span aria-hidden="true">·</span>
            <span>Payouts by NOWPayments</span>
          </p>
        </div>
      </div>
    </div>
  );
}
