import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Coins,
  Fingerprint,
  Gauge,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { OFFERS } from '@/lib/offers/catalog';
import { formatCents } from '@/lib/format';
import { CURRENCIES } from '@/lib/currencies';
import { CryptoIcon } from '@/components/crypto-icon';
import { PageSplash } from '@/components/page-splash';

const stats = [
  { label: 'Offers live', value: `${OFFERS.length}`, hint: 'surveys · apps · games' },
  { label: 'Avg. payout', value: formatCents(Math.round(OFFERS.reduce((s, o) => s + o.payoutCents, 0) / OFFERS.length)), hint: 'per completed task' },
  { label: 'First cashout', value: '$10', hint: 'crypto, no bank needed' },
  { label: 'Settlement', value: 'Live', hint: 'on-chain confirmations' },
];

const steps = [
  {
    title: 'Pick something you would do anyway',
    body: 'Surveys, app trials, game levels. Every card shows the exact payout, time cost and verification rules before you start.',
    icon: Sparkles,
  },
  {
    title: 'Track it live',
    body: 'Starts, approves and reversals stream into your dashboard in real time. Push notifications fire the moment a partner confirms.',
    icon: Radio,
  },
  {
    title: 'Cash out in crypto',
    body: 'USDT, BTC, ETH, SOL and more. First payout unlocks at $10, then the minimum follows your 5% earnings rule.',
    icon: Wallet,
  },
];

const features = [
  {
    title: 'Live payout tracking',
    body: 'Every withdrawal becomes a public URL with status, transaction hash and explorer links that update while you watch.',
    icon: Gauge,
  },
  {
    title: 'Notifications with deep links',
    body: 'Offer approvals, payout stages and new-device logins. In-app center plus real web push, all with tracking URLs.',
    icon: BellRing,
  },
  {
    title: 'Install + level tracking',
    body: 'Tracked campaign links record clicks, app opens, installs and level completions through signed pixel and postback endpoints.',
    icon: Smartphone,
  },
  {
    title: 'Fraud-checked rewards',
    body: 'Server-side answer keys, elapsed-time checks, idempotent credits, device sessions and revoked-session enforcement.',
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  const featured = OFFERS.filter((offer) => offer.hot || offer.premium).slice(0, 3);
  const max = Math.max(...featured.map((offer) => offer.payoutCents));

  return (
    <div className="relative overflow-hidden">
      <PageSplash />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] grid-lines opacity-40" />

      <header className="relative z-10 border-b border-white/[0.06]">
        <div className="shell flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400 font-display text-lg font-bold text-ink-950 shadow-glow">
              C
            </span>
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-slate-400 md:flex">
            <a className="transition hover:text-white" href="#offers">
              Offers
            </a>
            <a className="transition hover:text-white" href="#payouts">
              Payouts
            </a>
            <a className="transition hover:text-white" href="#tracking">
              Tracking
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-ghost btn-sm sm:px-4 sm:py-2 sm:text-sm">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">
              Start earning
            </Link>
          </div>
        </div>
      </header>

      <section className="relative z-10">
        <div className="shell grid items-center gap-14 pb-20 pt-16 grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-28 lg:pt-24">
          <div className="animate-fade-up">
            <div className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
              </span>
              {OFFERS.length} offers live · crypto payouts
            </div>

            <h1 className="h-display mt-6 text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
              Get paid for the internet
              <span className="block bg-gradient-to-r from-mint-300 via-mint-400 to-plum-300 bg-clip-text text-transparent">
                you already scroll.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Cashcade turns surveys, app trials and game levels into a balance you can withdraw in crypto. Every
              completion is verified server-side, credited instantly, and every payout is trackable on-chain.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <Link href="/signup" className="btn-primary w-full justify-center px-6 py-3 text-[15px] sm:w-auto">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="btn-ghost w-full justify-center px-6 py-3 text-[15px] sm:w-auto">
                I already have one
              </Link>
            </div>

            <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dd className="num text-2xl font-semibold text-white">{stat.value}</dd>
                  <dt className="mt-1 text-xs text-slate-500">{stat.label}</dt>
                  <p className="mt-0.5 text-[11px] text-slate-600">{stat.hint}</p>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="absolute -inset-6 -z-10 rounded-[36px] bg-gradient-to-br from-mint-400/20 via-transparent to-plum-500/20 blur-2xl" />
            <div className="card glow-ring overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
                <div>
                  <p className="label">Available balance</p>
                  <p className="num mt-1 text-3xl font-semibold text-white">$42.80</p>
                </div>
                <span className="pill border-mint-400/30 bg-mint-400/10 text-mint-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
                  live
                </span>
              </div>

              <div className="grid grid-cols-3 border-b border-white/[0.06] text-center">
                {[
                  ['Today', '+$6.25'],
                  ['Streak', '7 days'],
                  ['Level', 'Grinder'],
                ].map(([label, value]) => (
                  <div key={label} className="border-r border-white/[0.06] px-3 py-4 last:border-0">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
                    <p className="num mt-1 text-sm font-semibold text-white">{value}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 p-4">
                {featured.map((offer) => (
                  <div
                    key={offer.slug}
                    className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-900/60 p-3"
                  >
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-base"
                      style={{ background: `${offer.accent}1f`, color: offer.accent }}
                    >
                      {offer.glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{offer.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {offer.brand} · {offer.minutes} min
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num text-sm font-semibold text-mint-300">{formatCents(offer.payoutCents)}</p>
                      <p className="text-[10px] text-slate-600">+{Math.round(offer.payoutCents)} xp</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/[0.06] p-4">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Cashout readiness</span>
                  <span>
                    {formatCents(4280)} / {formatCents(1000)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <div className="h-full w-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300" />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">USDT (TRC20) · TRON</span>
                  <span className="pill border-plum-500/30 bg-plum-500/10 text-plum-300">
                    <BadgeCheck className="h-3 w-3" />
                    eligible
                  </span>
                </div>
              </div>
            </div>

            <div className="absolute -bottom-6 -left-4 hidden animate-float items-center gap-2 rounded-xl border border-mint-400/25 bg-ink-900/90 px-3 py-2 shadow-card backdrop-blur [animation-duration:7s] sm:flex">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-mint-400/15 text-mint-300">
                <Coins className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-[11px] font-semibold text-white">+$5.20 credited</p>
                <p className="text-[10px] text-slate-500">QuickBite trial · just now</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="offers" className="relative z-10 border-y border-white/[0.06] bg-ink-900/40 py-16">
        <div className="shell">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label">The offer wall</p>
              <h2 className="h-display mt-2 text-3xl font-semibold sm:text-4xl">Real tasks. Real payouts.</h2>
            </div>
            <Link href="/signup" className="btn-ghost btn-sm">
              Browse all {OFFERS.length}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {featured.map((offer) => (
              <div key={offer.slug} className="card card-hover relative overflow-hidden p-5">
                {offer.hot && (
                  <span className="pill absolute right-4 top-4 border-gold/30 bg-gold/10 text-gold">hot</span>
                )}
                <span
                  className="grid h-11 w-11 place-items-center rounded-xl text-lg"
                  style={{ background: `${offer.accent}1f`, color: offer.accent }}
                >
                  {offer.glyph}
                </span>
                <h3 className="h-display mt-4 text-lg font-semibold">{offer.title}</h3>
                <p className="mt-1.5 line-clamp-2 text-sm text-slate-400">{offer.tagline}</p>
                <div className="mt-5 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {offer.minutes} min · {offer.difficulty}
                  </span>
                  <span className="num text-lg font-semibold text-mint-300">{formatCents(offer.payoutCents)}</span>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round((offer.payoutCents / max) * 100)}%`,
                      background: offer.accent,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative z-10 py-20">
        <div className="shell grid gap-10 lg:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="relative">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-mint-300">
                  <step.icon className="h-5 w-5" />
                </span>
                <span className="num text-xs text-slate-600">0{index + 1}</span>
              </div>
              <h3 className="h-display mt-4 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="payouts" className="relative z-10 border-y border-white/[0.06] bg-ink-900/40 py-20">
        <div className="shell grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="label">Cashouts</p>
            <h2 className="h-display mt-2 text-3xl font-semibold sm:text-4xl">
              Crypto only. <span className="text-mint-300">No bank, no waiting week.</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400">
              Withdrawals run through NOWPayments payout batches. Your first cashout unlocks at $10.00. Once you have
              cashed out, your minimum becomes 5% of lifetime earnings (with a $5 floor) so larger accounts can move
              money without friction.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                ['First cashout', '$10.00 minimum'],
                ['After first payout', '5% of lifetime earned'],
                ['Fees', 'Network fee only'],
                ['Tracking', 'Tx hash + explorer URL'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500">{label}</p>
                  <p className="mt-1 text-sm font-medium text-white">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {CURRENCIES.slice(0, 8).map((currency) => (
                <span
                  key={currency.code}
                  className="pill border-white/10 bg-white/[0.03] text-slate-300"
                  title={`${currency.name} · ${currency.network}`}
                >
                  <CryptoIcon src={currency.iconPath} alt={`${currency.name} logo`} size={16} />
                  {currency.ticker}
                  <span className="text-slate-600">{currency.network}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="card glow-ring p-6">
            <div className="flex items-center justify-between">
              <p className="label">Withdrawal · live</p>
              <span className="pill border-mint-400/30 bg-mint-400/10 text-mint-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" />
                confirmed
              </span>
            </div>
            <p className="num mt-4 text-4xl font-semibold text-white">$64.00</p>
            <p className="mt-1 text-sm text-slate-400">64.00 USDT · TRC20</p>

            <div className="mt-6 space-y-4">
              {[
                ['Requested', 'Today, 14:02', true],
                ['Payout queued', 'NOWPayments batch accepted', true],
                ['Broadcast', 'Tx hash generated', true],
                ['Confirmed', 'Wallet balance updated', true],
              ].map(([title, detail, done], index) => (
                <div key={title as string} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-0.5 grid h-5 w-5 place-items-center rounded-full border text-[10px] ${
                        done
                          ? 'border-mint-400/40 bg-mint-400/15 text-mint-300'
                          : 'border-white/10 text-slate-600'
                      }`}
                    >
                      ✓
                    </span>
                    {index < 3 && <span className="mt-1 h-6 w-px bg-white/10" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{title}</p>
                    <p className="text-[11px] text-slate-500">{detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-ink-950/60 px-3 py-2.5">
              <Fingerprint className="h-4 w-4 text-plum-300" />
              <code className="min-w-0 truncate font-mono text-[11px] text-slate-400">0x8f4c…a92e</code>
              <span className="ml-auto text-[10px] text-slate-600">tronscan</span>
            </div>
          </div>
        </div>
      </section>

      <section id="tracking" className="relative z-10 py-20">
        <div className="shell">
          <p className="label">Under the hood</p>
          <h2 className="h-display mt-2 max-w-2xl text-3xl font-semibold sm:text-4xl">
            Built like a payments product, not a lead-gen page.
          </h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {features.map((feature) => (
              <div key={feature.title} className="card card-hover p-6">
                <feature.icon className="h-5 w-5 text-mint-300" />
                <h3 className="h-display mt-4 text-base font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative z-10 pb-24">
        <div className="shell">
          <div className="card relative overflow-hidden px-6 py-12 text-center sm:px-12">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-mint-400/10 via-transparent to-plum-500/10" />
            <div className="relative">
              <TrendingUp className="mx-auto h-7 w-7 text-mint-300" />
              <h2 className="h-display mt-4 text-3xl font-semibold sm:text-4xl">
                Your first $10 is a survey away.
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm text-slate-400">
                Create an account, complete a couple of offers, and watch your balance update in real time. No
                minimum activity, no monthly fees.
              </p>
              <div className="mt-7 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:justify-center">
                <Link href="/signup" className="btn-primary w-full justify-center px-6 py-3 sm:w-auto">
                  Start earning free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/login" className="btn-ghost w-full justify-center px-6 py-3 sm:w-auto">
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] py-10">
        <div className="shell flex flex-col gap-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-mint-400 font-display text-[11px] font-bold text-ink-950">
              C
            </span>
            <span className="text-slate-400">Cashcade</span>
            <span>· demo offer wall</span>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link className="transition hover:text-slate-300" href="/signup">
              Create account
            </Link>
            <Link className="transition hover:text-slate-300" href="/login">
              Sign in
            </Link>
            <Link className="transition hover:text-slate-300" href="/download">
              Get the app
            </Link>
            <span>Payouts by NOWPayments</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
