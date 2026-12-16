'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ChevronDown, TrendingUp } from '@/components/icons';
import { BrandMark } from '@/components/brand-mark';
import type { LandingFaq } from '@/lib/landing-types';

export function FaqAndFooter({
  siteName,
  faqs,
  signedIn,
  minCashoutLabel,
  maintenanceOn,
  demoPayouts,
}: {
  siteName: string;
  faqs: LandingFaq[];
  signedIn: boolean;
  minCashoutLabel: string;
  maintenanceOn: boolean;
  demoPayouts: boolean;
}) {
  const [openIndex, setOpenIndex] = useState<number>(0);
  const startHref = signedIn ? '/dashboard' : '/signup';

  return (
    <>
      <section id="faq" className="relative z-10 scroll-mt-20 py-11 sm:py-12 lg:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">Questions</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-[2rem]">
              Straight answers before you start.
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-400">
              The short version: complete real offers, get verified, and cash out in crypto. Here are the details
              people ask about most.
            </p>
          </div>

          <div className="mt-6 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]/70">
            {faqs.map((item, index) => {
              const open = openIndex === index;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(open ? -1 : index)}
                    aria-expanded={open}
                    className="flex min-h-[52px] w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[13px] font-semibold text-white transition hover:text-emerald-200 sm:px-5 sm:text-sm"
                  >
                    {item.question}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition duration-200 ${
                        open ? 'rotate-180 text-emerald-300' : ''
                      }`}
                    />
                  </button>
                  <div
                    className="grid transition-[grid-template-rows] duration-300 ease-out"
                    style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
                  >
                    <div className="overflow-hidden">
                      <p className="px-4 pb-4 text-[12.5px] leading-relaxed text-slate-400 sm:px-5 sm:text-[13px]">
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        <div className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-b from-[#101A18] to-[#0B0E14] p-8 text-center sm:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl"
              />
              <div className="relative">
                <span className="icon-tile relative mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.12] text-emerald-300 shadow-[0_0_28px_-8px_rgba(52,211,153,0.55)]">
                  <TrendingUp className="relative z-10 h-6 w-6" />
                </span>
                <h2 className="mx-auto mt-4 max-w-xl text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  Your first {minCashoutLabel} is a few tasks away.
                </h2>
                <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-slate-400">
                  Create an account, complete a couple of offers, and watch your balance update in real time. No
                  minimum activity and no monthly fees.
                </p>
                <div className="mx-auto mt-6 flex max-w-md flex-col gap-2.5 sm:flex-row sm:justify-center">
                  <Link
                    href={startHref}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-6 text-sm font-bold text-[#04130D] shadow-[0_0_30px_rgba(16,185,129,0.3)] transition-all hover:brightness-110 active:scale-[0.99] sm:text-base"
                  >
                    {signedIn ? 'Open dashboard' : 'Start earning free'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={signedIn ? '/dashboard/offers' : '/login'}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/10 bg-[#11151E] px-5 text-sm font-medium text-slate-200 transition hover:bg-[#171C28] sm:text-base"
                  >
                    {signedIn ? 'Browse offers' : 'Sign in'}
                  </Link>
                </div>
                <p className="mt-4 text-[10.5px] text-slate-500">
                  No minimum activity · No monthly fees · Trackable on-chain
                </p>
              </div>
            </div>
          </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] py-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-2.5">
            <BrandMark className="h-7 w-7" animated={false} />
            <div>
              <p className="text-[13px] font-semibold text-slate-200">{siteName}</p>
              <p className="mt-0.5">Verified rewards &amp; on-chain crypto payouts</p>
              <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    maintenanceOn ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${maintenanceOn ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  />
                  {maintenanceOn ? 'Maintenance mode active' : 'All systems operational'}
                </span>
                <span className="text-slate-700">·</span>
                <span className="text-slate-500">
                  {demoPayouts ? 'Demo payout engine active' : 'Payouts powered by NOWPayments'}
                </span>
              </p>
            </div>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link className="transition hover:text-slate-200" href={signedIn ? '/dashboard' : '/signup'}>
              {signedIn ? 'Dashboard' : 'Create account'}
            </Link>
            <Link className="transition hover:text-slate-200" href={signedIn ? '/dashboard/cashout' : '/login'}>
              {signedIn ? 'Cash out' : 'Sign in'}
            </Link>
            <a className="transition hover:text-slate-200" href="#offers">
              Offers
            </a>
            <a className="transition hover:text-slate-200" href="#faq">
              FAQ
            </a>
            <a className="transition hover:text-slate-200" href="#payouts">
              Payouts via NOWPayments
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}
