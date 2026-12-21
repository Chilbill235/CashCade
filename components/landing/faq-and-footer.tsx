'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown } from '@/components/icons';
import { BrandLogo } from '@/components/brand/BrandLogo';
import type { LandingFaq } from '@/lib/landing-types';
import { useLandingSession } from './landing-session';

export function FaqAndFooter({
  siteName,
  faqs,
  signedIn,
}: {
  siteName: string;
  faqs: LandingFaq[];
  signedIn: boolean;
}) {
  const [openIndex, setOpenIndex] = useState<number>(0);
  const live = useLandingSession();

  return (
    <>
      <section id="faq" className="relative z-10 scroll-mt-20 pb-8 pt-6">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">Questions</p>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
              Straight answers before you start.
            </h2>
          </div>

          <div className="mt-4 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]/70">
            {faqs.map((item, index) => {
              const open = openIndex === index;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(open ? -1 : index)}
                    aria-expanded={open}
                    className="flex min-h-[44px] w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[13px] font-semibold text-white transition hover:text-emerald-200"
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
                      <p className="px-4 pb-3.5 text-[12.5px] leading-relaxed text-slate-400">{item.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.07] py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link
            href="/"
            className="inline-flex w-fit min-h-[44px] items-center rounded-lg transition hover:opacity-90"
            aria-label={`${siteName} home`}
          >
            <BrandLogo
              siteName={siteName}
              markClassName="h-7 w-7"
              nameClassName="font-display text-sm font-semibold tracking-[-0.03em] text-slate-200"
              animated={false}
            />
          </Link>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a className="inline-flex min-h-[44px] items-center transition hover:text-slate-200" href="#offers">
              Offers
            </a>
            <a className="inline-flex min-h-[44px] items-center transition hover:text-slate-200" href="#calculator">
              Calculator
            </a>
            <a className="inline-flex min-h-[44px] items-center transition hover:text-slate-200" href="#payouts">
              Payouts
            </a>
            <Link
              className="inline-flex min-h-[44px] items-center font-semibold text-emerald-300 transition hover:text-emerald-200"
              href={(live ? live.signedIn : signedIn) ? '/dashboard' : '/login'}
            >
              {(live ? live.signedIn : signedIn) ? 'Dashboard' : 'Sign in'}
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
