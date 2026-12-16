import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Clock3,
  Coins,
  Fingerprint,
  Gauge,
  Menu,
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
import { BrandMark } from '@/components/brand-mark';
import { PageSplash } from '@/components/page-splash';
import { EarningsCalculator } from '@/components/landing/earnings-calculator';
import { Faq, FAQ_ITEMS } from '@/components/landing/faq';

const stats = [
  { label: 'Offers live', value: `${OFFERS.length}`, hint: 'surveys · apps · games' },
  {
    label: 'Avg. payout',
    value: formatCents(Math.round(OFFERS.reduce((s, o) => s + o.payoutCents, 0) / OFFERS.length)),
    hint: 'per completed task',
  },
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
  const averagePayout = Math.round(OFFERS.reduce((sum, offer) => sum + offer.payoutCents, 0) / OFFERS.length);
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <div className="relative">
      <PageSplash />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      {/* Decoration only. The clip lives here, not on the page root, so the
          sticky header keeps sticking while scrolling. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-x-0 top-0 h-[680px] grid-lines opacity-40" />
        <div className="absolute -left-40 top-[-10rem] h-[30rem] w-[30rem] animate-aurora rounded-full bg-mint-400/[0.10] blur-3xl" />
      </div>

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-ink-950 shadow-[0_18px_50px_-42px_rgba(0,0,0,0.95)]">
        <div className="shell flex h-16 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="h-display text-lg font-semibold">Cashcade</span>
          </Link>

          <nav className="hidden items-center gap-1 text-sm text-slate-400 md:flex" aria-label="Sections">
            {[
              ['#offers', 'Offers'],
              ['#calculator', 'Calculator'],
              ['#how', 'How it works'],
              ['#payouts', 'Payouts'],
              ['#faq', 'FAQ'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg px-3 py-2 transition hover:bg-white/[0.05] hover:text-white"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden text-sm text-slate-300 transition hover:text-white sm:inline-flex sm:px-3 sm:py-2">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary btn-sm px-3.5 sm:px-4 sm:py-2 sm:text-sm">
              Start earning
              <ArrowRight className="h-3.5 w-3.5 sm:hidden" />
            </Link>
            <a
              href="#offers"
              aria-label="Browse offers"
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 text-slate-300 transition hover:border-white/20 hover:text-white md:hidden"
            >
              <Menu className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      <section className="relative z-10">
        <div className="shell grid grid-cols-1 items-center gap-10 pb-14 pt-10 sm:gap-14 sm:pt-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-24 lg:pt-20">
          <div className="animate-fade-up">
            <div className="pill border-mint-400/25 bg-mint-400/[0.08] text-mint-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
              </span>
              {OFFERS.length} offers live · crypto payouts
            </div>

            <h1 className="h-display mt-5 text-[2.15rem] font-semibold leading-[1.06] sm:text-5xl lg:text-[3.6rem]">
              Get paid for the internet
              <span className="block text-gradient">you already scroll.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-400 sm:mt-5 sm:text-[17px]">
              Cashcade turns surveys, app trials and game levels into a balance you can withdraw in crypto. Every
              completion is verified server-side, credited instantly, and every payout is trackable on-chain.
            </p>

            <div className="mt-7 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
              <Link href="/signup" className="btn-primary btn-lg w-full justify-center sm:w-auto">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="btn-ghost btn-lg w-full justify-center sm:w-auto">
                I already have one
              </Link>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-2.5 sm:mt-10 sm:grid-cols-4 sm:gap-3">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="relative overflow-hidden rounded-2xl border border-white/[0.075] bg-gradient-to-b from-white/[0.045] to-white/[0.015] px-3.5 py-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.055)] transition duration-200 hover:-translate-y-0.5 hover:border-mint-400/25"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
                  />
                  <dd className="num text-[1.35rem] font-semibold leading-none text-white">{stat.value}</dd>
                  <dt className="mt-1.5 text-[11px] font-medium text-slate-400">{stat.label}</dt>
                  <p className="mt-0.5 text-[10px] leading-snug text-slate-600">{stat.hint}</p>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative isolate animate-fade-up [animation-delay:120ms]">
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -z-20 hidden h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 md:block"
              aria-hidden="true"
            >
              <span className="orbit-slow absolute inset-0 rounded-full border border-dashed border-mint-400/20" />
              <span className="orbit-slow-reverse absolute inset-10 rounded-full border border-plum-400/20" />
              <span className="absolute inset-24 animate-glow rounded-full bg-mint-400/[0.12] blur-3xl" />
            </div>
            <div
              className="absolute -inset-4 -z-10 rounded-[40px] bg-gradient-to-br from-mint-400/20 via-transparent to-plum-500/20 blur-2xl"
              aria-hidden="true"
            />
            <div className="pointer-events-none absolute -top-12 left-8 z-20 hidden animate-float items-center gap-2 rounded-2xl border border-white/10 bg-ink-900/95 px-2.5 py-2 shadow-card backdrop-blur lg:flex [animation-delay:-1.4s]">
              <CryptoIcon src="/crypto/btc.svg" alt="" size={22} />
              <span className="num text-[11px] font-semibold text-white">BTC</span>
              <span className="text-[10px] text-slate-500">payout ready</span>
            </div>
            <div className="pointer-events-none absolute -bottom-12 right-2 z-20 hidden animate-float items-center gap-2 rounded-2xl border border-gold/25 bg-ink-900/95 px-2.5 py-2 shadow-card backdrop-blur lg:flex [animation-delay:-3.2s]">
              <CryptoIcon src="/crypto/usdt.svg" alt="" size={22} />
              <span className="num text-[11px] font-semibold text-gold">+$12.50</span>
            </div>
            <div className="card glow-ring overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-4 sm:px-6">
                <div>
                  <p className="label">Available balance</p>
                  <p className="num mt-1 text-[1.75rem] font-semibold leading-none text-white sm:text-3xl">$42.80</p>
                </div>
                <span className="pill border-mint-400/30 bg-mint-400/10 text-mint-300">
                  <span className="h-1.5 w-1.5 animate-blink rounded-full bg-mint-400" />
                  live
                </span>
              </div>

              <div className="grid grid-cols-3 border-b border-white/[0.06] text-center">
                {[
                  ['Today', '+$6.25'],
                  ['Streak', '7 days'],
                  ['Level', 'Grinder'],
                ].map(([label, value], index) => (
                  <div
                    key={label}
                    className={`px-2 py-3.5 sm:px-3 sm:py-4 ${index < 2 ? 'border-r border-white/[0.06]' : ''}`}
                  >
                    <p className="text-[9px] uppercase tracking-[0.14em] text-slate-500 sm:text-[10px]">{label}</p>
                    <p className="num mt-1 text-[13px] font-semibold text-white sm:text-sm">{value}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2 p-3 sm:space-y-2.5 sm:p-4">
                {featured.map((offer) => (
                  <div
                    key={offer.slug}
                    className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-900/60 p-2.5 transition hover:border-white/[0.14] sm:p-3"
                  >
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-base"
                      style={{ background: `${offer.accent}1f`, color: offer.accent }}
                    >
                      {offer.glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-white sm:text-sm">{offer.title}</p>
                      <p className="truncate text-[10px] text-slate-500 sm:text-[11px]">
                        {offer.brand} · {offer.minutes} min
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num text-[13px] font-semibold text-mint-300 sm:text-sm">
                        {formatCents(offer.payoutCents)}
                      </p>
                      <p className="text-[9px] text-slate-600 sm:text-[10px]">+{Math.round(offer.payoutCents)} xp</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/[0.06] px-3 py-3.5 sm:px-4 sm:py-4">
                <div className="flex items-center justify-between text-[10px] text-slate-500 sm:text-[11px]">
                  <span>Cashout readiness</span>
                  <span>{formatCents(4280)} / {formatCents(1000)}</span>
                </div>
                <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <div className="h-full w-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300" />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500 sm:text-[11px]">USDT (TRC20) · TRON</span>
                  <span className="pill border-plum-500/30 bg-plum-500/10 text-plum-300">
                    <BadgeCheck className="h-3 w-3" />
                    eligible
                  </span>
                </div>
              </div>
            </div>

            <div className="absolute -bottom-5 left-3 hidden animate-float items-center gap-2 rounded-xl border border-mint-400/25 bg-ink-900/95 px-3 py-2 shadow-card backdrop-blur [animation-duration:7s] sm:flex">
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

      {/* Supported currencies — a quiet marquee that adds motion without JS. */}
      <div className="relative z-10 overflow-hidden border-y border-white/[0.06] bg-ink-900/40 py-3">
        <div className="marquee-track flex w-max animate-marquee items-center gap-2 [animation-duration:60s]">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex items-center gap-2" aria-hidden={copy === 1}>
              {CURRENCIES.map((currency) => (
                <span key={currency.code} className="chip whitespace-nowrap">
                  <CryptoIcon src={currency.iconPath} alt="" size={14} />
                  {currency.ticker}
                  <span className="text-slate-600">{currency.network}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <section id="offers" className="relative z-10 py-14 sm:py-16">
        <div className="shell">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">The offer wall</p>
              <h2 className="h-display mt-2 text-2xl font-semibold sm:text-4xl">Real tasks. Real payouts.</h2>
            </div>
            <Link href="/signup" className="btn-ghost btn-sm">
              Browse all {OFFERS.length}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="snap-rail mt-8 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
            {featured.map((offer) => (
              <div key={offer.slug} className="card card-hover snap-card relative overflow-hidden p-5">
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

      <EarningsCalculator averagePayoutCents={averagePayout} offerCount={OFFERS.length} />

      <section id="how" className="relative z-10 border-y border-white/[0.06] bg-ink-900/40 py-14 sm:py-20">
        <div className="shell">
          <p className="eyebrow">How it works</p>
          <h2 className="h-display mt-2 max-w-xl text-2xl font-semibold sm:text-4xl">
            Three steps from bored to paid.
          </h2>

          <div className="mt-9 grid gap-4 sm:mt-10 lg:grid-cols-3">
            {steps.map((step, index) => (
              <div key={step.title} className="relative rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-mint-300">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <span className="num text-xs text-slate-600">0{index + 1}</span>
                </div>
                <h3 className="h-display mt-4 text-base font-semibold sm:text-lg">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-400 sm:text-sm">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="payouts" className="relative z-10 py-14 sm:py-20">
        <div className="shell grid items-center gap-10 lg:grid-cols-2 lg:gap-12">
          <div>
            <p className="eyebrow">Cashouts</p>
            <h2 className="h-display mt-2 text-2xl font-semibold sm:text-4xl">
              Crypto only. <span className="text-mint-300">No bank, no waiting week.</span>
            </h2>
            <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-slate-400 sm:mt-4 sm:text-sm">
              Withdrawals run through NOWPayments payout batches. Your first cashout unlocks at $10.00. Once you have
              cashed out, your minimum becomes 5% of lifetime earnings (with a $5 floor) so larger accounts can move
              money without friction.
            </p>

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {[
                ['First cashout', '$10.00 minimum'],
                ['After first payout', '5% of lifetime earned'],
                ['Fees', 'Network fee only'],
                ['Tracking', 'Tx hash + explorer URL'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</p>
                  <p className="mt-1 text-[13px] font-medium text-white sm:text-sm">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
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

          <div className="card glow-ring p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <p className="label">Withdrawal · live</p>
              <span className="pill border-mint-400/30 bg-mint-400/10 text-mint-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" />
                confirmed
              </span>
            </div>
            <p className="num mt-4 text-3xl font-semibold text-white sm:text-4xl">$64.00</p>
            <p className="mt-1 text-[13px] text-slate-400 sm:text-sm">64.00 USDT · TRC20</p>

            <div className="mt-5 space-y-3.5 sm:mt-6 sm:space-y-4">
              {[
                ['Requested', 'Today, 14:02'],
                ['Payout queued', 'NOWPayments batch accepted'],
                ['Broadcast', 'Tx hash generated'],
                ['Confirmed', 'Wallet balance updated'],
              ].map(([title, detail], index) => (
                <div key={title} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-full border border-mint-400/40 bg-mint-400/15 text-[10px] text-mint-300">
                      ✓
                    </span>
                    {index < 3 && <span className="mt-1 h-6 w-px bg-white/10" />}
                  </div>
                  <div>
                    <p className="text-[13px] font-medium text-white sm:text-sm">{title}</p>
                    <p className="text-[11px] text-slate-500">{detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-ink-950/60 px-3 py-2.5">
              <Fingerprint className="h-4 w-4 shrink-0 text-plum-300" />
              <code className="min-w-0 truncate font-mono text-[11px] text-slate-400">0x8f4c…a92e</code>
              <span className="ml-auto shrink-0 text-[10px] text-slate-600">tronscan</span>
            </div>
          </div>
        </div>
      </section>

      <section id="tracking" className="relative z-10 border-y border-white/[0.06] bg-ink-900/40 py-14 sm:py-20">
        <div className="shell">
          <p className="eyebrow">Under the hood</p>
          <h2 className="h-display mt-2 max-w-2xl text-2xl font-semibold sm:text-4xl">
            Built like a payments product, not a lead-gen page.
          </h2>
          <div className="mt-8 grid gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-4">
            {features.map((feature) => (
              <div key={feature.title} className="card card-hover p-5 sm:p-6">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="h-display mt-3.5 text-[15px] font-semibold sm:text-base">{feature.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400 sm:text-sm">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Faq />

      <section className="relative z-10 py-14 sm:py-20">
        <div className="shell">
          <div className="card relative overflow-hidden px-5 py-10 text-center sm:px-12 sm:py-12">
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-mint-400/[0.12] via-transparent to-plum-500/[0.12]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 animate-aurora rounded-full bg-plum-500/20 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-mint-400/10 text-mint-300">
                <TrendingUp className="h-5 w-5" />
              </span>
              <h2 className="h-display mx-auto mt-4 max-w-lg text-2xl font-semibold sm:text-4xl">
                Your first $10 is a survey away.
              </h2>
              <p className="mx-auto mt-2.5 max-w-lg text-[13px] leading-relaxed text-slate-400 sm:text-sm">
                Create an account, complete a couple of offers, and watch your balance update in real time. No minimum
                activity, no monthly fees.
              </p>
              <div className="mx-auto mt-6 grid max-w-md grid-cols-1 gap-2.5 sm:flex sm:max-w-none sm:justify-center">
                <Link href="/signup" className="btn-primary btn-lg w-full justify-center sm:w-auto">
                  Start earning free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/login" className="btn-ghost btn-lg w-full justify-center sm:w-auto">
                  Sign in
                </Link>
              </div>
              <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-slate-600">
                <Clock3 className="h-3 w-3" />
                Takes about 40 seconds to set up
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] py-8 sm:py-10">
        <div className="shell flex flex-col gap-5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BrandMark className="h-6 w-6" />
            <span className="text-slate-400">Cashcade</span>
            <span>· demo offer wall</span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link className="transition hover:text-slate-300" href="/signup">
              Create account
            </Link>
            <Link className="transition hover:text-slate-300" href="/login">
              Sign in
            </Link>
            <Link className="transition hover:text-slate-300" href="/download">
              Get the app
            </Link>
            <a className="transition hover:text-slate-300" href="#faq">
              FAQ
            </a>
            <span>Payouts by NOWPayments</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
